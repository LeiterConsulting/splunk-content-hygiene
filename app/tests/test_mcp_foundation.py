"""MCP Foundation contracts. No Splunk installation, customer data or credentials required."""
import configparser
import importlib.util
import json
import os
from pathlib import Path
import sys
import tempfile
import types
import unittest
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlsplit

ROOT = Path(__file__).resolve().parents[1] / 'packages/content-hygiene/src/main/resources/splunk'
modules = {key: types.ModuleType(key) for key in (
    'splunk', 'splunk.rest', 'splunk.persistconn', 'splunk.persistconn.application')}
modules['splunk'].rest = modules['splunk.rest']
modules['splunk'].AuthorizationFailed = PermissionError


class PersistentServerConnectionApplication:
    pass


modules['splunk.persistconn.application'].PersistentServerConnectionApplication = PersistentServerConnectionApplication
with patch.dict(sys.modules, modules):
    def handler(name):
        spec = importlib.util.spec_from_file_location(name, ROOT / 'bin' / ('content_hygiene_' + name + '.py'))
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        # Splunk rejects zero or multiple persistent application classes.
        only, = [cls for cls in vars(module).values() if isinstance(cls, type)
                 and cls is not PersistentServerConnectionApplication
                 and issubclass(cls, PersistentServerConnectionApplication)]
        return only, module._module

    ScanStatus, mcp = handler('ch_scan_status')
    FindObjects, _ = handler('ch_find_objects')
    Dependencies, _ = handler('ch_dependencies')
    IntegrationState, _ = handler('mcp_state')

SCAN = 'scan-fixture'
SHARED = 'dashboard::a::Home'
VISIBLE = 'macro::b::Visible'
HIDDEN = 'macro::b::Hidden'


def entry(name, app, readable=True, sharing='app'):
    return {'name': name, 'content': {'disabled': False},
            'acl': {'sharing': sharing, 'app': app, 'can_list': False,
                    'perms': {'read': ['content_hygiene_viewer' if readable else 'other']}}}


def obj(key, kind):
    _, app, name = key.split('::')
    return {'_key': key, 'object_id': key, 'object_type': kind, 'app': app, 'name': name,
            'scan_id': SCAN, 'sharing': 'app', 'owner': 'omit-me', 'source': 'omit-me'}


def edge(index, source, target, resolved=True):
    return {'_key': str(index), 'source_id': source, 'target_id': target, 'resolved': resolved,
            'edge_id': 'omit-me-' + str(index), 'relation': 'uses', 'confidence': 'medium',
            'scan_id': SCAN, 'evidence': 'omit-me', 'source_location': 'omit-me'}


class Foundation(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        env = patch.dict(os.environ, {'SPLUNK_HOME': tmp.name})
        env.start()
        self.addCleanup(env.stop)
        self.config = Path(tmp.name) / 'etc/apps/content_hygiene/local/content_hygiene_mcp.conf'
        self.config.parent.mkdir(parents=True)
        self.allow()
        self.context = {'username': 'fixture', 'roles': ['content_hygiene_viewer'], 'capabilities': sorted(mcp.CAPS)}
        self.scan = {'scan_id': SCAN, 'status': 'partial', 'scan_type': 'full', 'snapshot_version': 2,
                     'completed_at': '2025-01-01T00:00:00.000Z', 'object_count': 3, 'edge_count': 3}
        self.objects = [obj(SHARED, 'Dashboard'), obj(VISIBLE, 'Macro'), obj(HIDDEN, 'Macro')]
        self.edges = [edge(0, SHARED, HIDDEN), edge(1, SHARED, VISIBLE), edge(2, SHARED, 'omit-me', False)]
        self.catalogs = {'apps/local': [entry('a', 'a'), entry('b', 'b')],
                         'data/ui/views': [entry('Home', 'a')],
                         'configs/conf-macros': [entry('Visible', 'b'), entry('Hidden', 'b', False)]}
        self.imports = {'content_hygiene_viewer': ['user'], 'user': []}
        self.calls = []
        fake = patch.object(mcp.rest, 'simpleRequest', self.request, create=True)
        fake.start()
        self.addCleanup(fake.stop)

    def allow(self, apps='a,b', enabled='true'):
        self.config.write_text('[integration]\nenabled = ' + enabled + '\napps = ' + apps)

    def request(self, url, sessionKey, method, **kwargs):
        self.calls.append((method, sessionKey))
        path = urlsplit(url).path
        args = parse_qs(urlsplit(url).query)
        if path == '/services/authentication/current-context':
            data = {'entry': [{'content': self.context}]}
        elif path == '/services/authorization/roles':
            self.assertEqual(args['f'], ['imported_roles'])
            entries = [{'name': name, 'content': {'imported_roles': imports}}
                       for name, imports in self.imports.items()]
            data = {'entry': entries, 'paging': {'total': len(entries)}}
        elif path.startswith(mcp.KV):
            collection = path[len(mcp.KV):]
            data = {'ch_settings': [{'baseline_scan_id': SCAN}], 'ch_scan_runs': [self.scan],
                    'ch_objects': self.objects, 'ch_edges': self.edges}[collection]
            predicate = json.loads(args['query'][0])
            if collection in ('ch_objects', 'ch_edges'):
                self.assertEqual(predicate, {'scan_id': SCAN})
                start = int(args['skip'][0])
                data = data[start:start + int(args['limit'][0])]
            else:
                self.assertEqual(predicate, {'_key': SCAN if collection == 'ch_scan_runs' else 'inventory_manifest_v2'})
        else:
            entries = self.catalogs[path.replace('/servicesNS/-/-/', '').replace('/services/', '')]
            data = {'entry': entries, 'paging': {'total': len(entries)}}
        return types.SimpleNamespace(status=200), json.dumps(data)

    def call(self, handler, code=200, query=None, method='GET', token='caller', **params):
        result = handler().handle(json.dumps({
            'method': method, 'query': query if query is not None else list(params.items()),
            'session': {'authtoken': token}, 'system_authtoken': 'never-use'}))
        self.assertEqual(result['status'], code, result)
        self.assertNotIn('omit-me', json.dumps(result))
        self.assertTrue(all(pair == ('GET', 'caller') for pair in self.calls))
        return result['payload']

    def test_gate_disabled_missing_malformed_or_empty(self):
        self.config.unlink()
        self.call(ScanStatus, 403)
        for apps, flag in [('a', 'false'), ('a', '1'), ('*', 'true'), ('', 'true'), ('a,', 'true')]:
            self.allow(apps, flag)
            for handler in (ScanStatus, FindObjects, Dependencies):
                self.call(handler, 403)
        self.assertFalse(self.calls)
        self.assertEqual(self.call(IntegrationState), {'enabled': False})

    def test_require_current_identity_both_capabilities_and_app_role(self):
        self.call(ScanStatus, 401, token='')
        self.call(IntegrationState, 405, method='POST')
        for cap in mcp.CAPS:
            self.context['capabilities'] = [cap]
            self.call(ScanStatus, 403)
        self.context.update(roles=['user'], capabilities=sorted(mcp.CAPS))
        self.call(ScanStatus, 403)
        self.call(IntegrationState, 403)
        self.assertEqual(len(self.calls), 4)

    def test_status_is_projected_no_counts_no_notes(self):
        result = self.call(ScanStatus)
        self.assertEqual(result['coverage'], 'partial')
        self.assertNotIn('object_count', result)
        self.assertEqual(result['scan_id'], SCAN)
        self.assertFalse(result['truncated'])
        self.scan.update(status='succeeded', analysis_status='complete')
        self.assertEqual(self.call(ScanStatus)['coverage'], 'complete')

    def test_find_filters_before_pagination_and_drilldown(self):
        page = self.call(FindObjects, app='b', scan_id=SCAN, limit='1')
        self.assertFalse(page['truncated'])
        self.assertNotIn('Hidden', json.dumps(page))
        self.assertIn('scan=scan-fixture', page['results'][0]['explorer'])
        self.assertEqual(page['results'][0]['object_id'], VISIBLE)
        self.catalogs['configs/conf-macros'][1]['acl']['perms']['read'] = ['*']
        first = self.call(FindObjects, app='b', scan_id=SCAN, limit='1')
        self.assertEqual(first['next_offset'], 1)
        self.assertEqual(first['results'][0]['object_id'], HIDDEN)
        second = self.call(FindObjects, app='b', scan_id=SCAN, offset='1')
        self.assertEqual(second['results'], page['results'])
        self.assertEqual(self.call(FindObjects, app='b', scan_id=SCAN, name='isib')['results'], page['results'])

    def test_direct_edges_no_hidden_or_unresolved_targets(self):
        params = {'scan_id': SCAN, 'object_id': SHARED}
        result = self.call(Dependencies, direction='outgoing', limit='1', **params)
        self.assertFalse(result['truncated'])
        self.assertNotIn('Hidden', json.dumps(result))
        row, = result['results']
        self.assertEqual([row['source']['object_id'], row['target']['object_id'], row['confidence']],
                         [SHARED, VISIBLE, 'medium'])
        self.assertEqual(self.call(Dependencies, direction='incoming', **params)['results'], [])
        self.assertEqual(self.call(Dependencies, object_id=VISIBLE, scan_id=SCAN,
                                   direction='incoming')['results'], [row])
        denied = self.call(Dependencies, 404, object_id=HIDDEN, scan_id=SCAN)
        self.assertEqual(denied, self.call(Dependencies, 404, object_id='nonexistent', scan_id=SCAN))
        self.allow('a')
        self.assertEqual(self.call(Dependencies, **params)['results'], [])

    def test_ambiguous_private_and_unreadable_app_excluded(self):
        for duplicate in (entry('Visible', 'b'), entry('Visible', 'b', False)):
            self.catalogs['configs/conf-macros'].append(duplicate)
            self.assertEqual(self.call(FindObjects, app='b', scan_id=SCAN)['results'], [])
            self.catalogs['configs/conf-macros'].pop()
        self.catalogs['data/ui/views'][0]['acl']['sharing'] = 'user'
        self.call(Dependencies, 404, object_id=SHARED, scan_id=SCAN)
        self.catalogs['apps/local'][1]['acl']['perms']['read'] = ['other']
        self.assertEqual(self.call(FindObjects, app='b', scan_id=SCAN)['results'], [])

    def test_viewer_can_read_without_web_manager_listing_permission(self):
        app, view = self.catalogs['apps/local'][0], self.catalogs['data/ui/views'][0]
        app['acl']['app'] = 'system'
        self.assertFalse(app['acl']['can_list'])
        self.assertFalse(view['acl']['can_list'])
        self.assertEqual(self.call(FindObjects, app='a', scan_id=SCAN)['results'][0]['object_id'], SHARED)
        del view['acl']['can_list']
        links = self.call(Dependencies, object_id=SHARED, scan_id=SCAN)['results']
        self.assertEqual([link['target']['object_id'] for link in links], [VISIBLE])

    def test_web_manager_listing_and_write_permissions_never_authorize_reads(self):
        for row in (self.catalogs['apps/local'][1], self.catalogs['configs/conf-macros'][0]):
            for grant in (None, {}, {'read': []}, {'read': '*'}, {'read': [None, '*']},
                          {'read': ['other'], 'write': ['content_hygiene_viewer']}):
                with self.subTest(grant=grant), patch.dict(row['acl'], can_list=True, perms=grant):
                    self.assertEqual(self.call(FindObjects, app='b', scan_id=SCAN)['results'], [])
                    self.assertEqual(self.call(Dependencies, object_id=SHARED, scan_id=SCAN)['results'], [])
                    self.call(Dependencies, 404, object_id=VISIBLE, scan_id=SCAN)
            for denied in (False, 1, 'true', None):
                with patch.dict(row['acl'], can_list=True, can_read=denied):
                    self.assertEqual(self.call(FindObjects, app='b', scan_id=SCAN)['results'], [])

    def test_read_grants_follow_live_imports_without_granting_tool_access_by_import(self):
        self.imports['user'] = ['reader']
        self.imports['reader'] = ['user']
        self.catalogs['apps/local'][0]['acl']['perms']['read'] = ['*']
        self.catalogs['data/ui/views'][0]['acl']['perms']['read'] = ['reader']
        self.assertEqual(len(self.call(FindObjects, app='a', scan_id=SCAN)['results']), 1)
        self.imports['user'] = []
        self.assertEqual(self.call(FindObjects, app='a', scan_id=SCAN)['results'], [])
        self.imports['user'] = ['content_hygiene_viewer']
        self.context['roles'] = ['user']
        self.call(FindObjects, 403, app='a', scan_id=SCAN)

    def test_disabled_or_removed_app_and_missing_catalog_object_fail_closed(self):
        with patch.dict(self.catalogs['apps/local'][0]['content'], disabled=True):
            self.call(Dependencies, 404, object_id=SHARED, scan_id=SCAN)
        with patch.dict(self.catalogs, {'apps/local': []}):
            self.assertEqual(self.call(FindObjects, app='a', scan_id=SCAN)['results'], [])
        self.catalogs['data/ui/views'].clear()
        self.call(Dependencies, 404, object_id=SHARED, scan_id=SCAN)

    def test_role_directory_denied_keeps_only_proven_grants(self):
        self.catalogs['configs/conf-macros'][1]['acl']['perms']['read'] = ['user']

        def restricted(url, **kwargs):
            if urlsplit(url).path == '/services/authorization/roles':
                raise PermissionError('denied')
            return self.request(url, **kwargs)

        with patch.object(mcp.rest, 'simpleRequest', restricted):
            page = self.call(FindObjects, app='b', scan_id=SCAN)
            self.assertEqual([row['object_id'] for row in page['results']], [VISIBLE])
            self.call(Dependencies, 404, object_id=HIDDEN, scan_id=SCAN)

    def test_reject_stale_missing_corrupt_and_retired(self):
        self.call(FindObjects, 409, app='a', scan_id='scan-old')
        for key, value in [('object_count', 2), ('edge_count', 4), ('evidence_retired', True),
                           ('snapshot_version', 1), ('scan_type', 'bounded'), ('status', 'running'),
                           ('completed_at', 'bad')]:
            with patch.dict(self.scan, {key: value}):
                self.call(ScanStatus, 409)
        with patch.dict(self.edges[1], edge_id=self.edges[0]['edge_id']):
            self.call(ScanStatus, 409)
        with patch.dict(self.objects[1], scan_id='scan-other'):
            self.call(ScanStatus, 409)
        with patch.object(mcp.Reader, 'baseline',
                          side_effect=[self.scan, {**self.scan, 'scan_id': 'scan-new'}]):
            self.call(ScanStatus, 409)

    def test_gate_is_rechecked_and_errors_do_not_echo_data(self):
        with patch.object(mcp, 'policy', Mock(side_effect=[{'a'}, set()])):
            self.call(ScanStatus, 403)
        with patch.object(mcp.Reader, 'get', side_effect=RuntimeError('omit-me')):
            self.call(ScanStatus, 503)

    def test_strict_input(self):
        for fields in [{'limit': '0'}, {'limit': '51'}, {'offset': '-1'}, {'app': '*'}, {'name': '\n'},
                       {'owner': 'omit-me'}, {'query_filter': '{}'}, {'spl': '| search'}, {'app': '../x'}]:
            self.call(FindObjects, 400, **{'app': 'a', 'scan_id': SCAN, **fields})
        self.call(Dependencies, 400, direction='all', object_id=VISIBLE, scan_id=SCAN)
        self.call(ScanStatus, 400, query=[['output_mode', 'json'], ['output_mode', 'json']])
        self.call(ScanStatus, 405, method='POST')

    def test_mcp_config_changes_do_not_require_a_restart(self):
        app = configparser.ConfigParser(interpolation=None)
        app.read(ROOT / 'default/app.conf')
        for name in ('content_hygiene_mcp', 'tools'):
            self.assertEqual(app.get('triggers', 'reload.' + name, fallback=None), 'simple')

    def test_packaged_contract(self):
        conf = configparser.ConfigParser(interpolation=None)
        conf.read([ROOT / 'default' / (name + '.conf') for name in
                   ('restmap', 'tools', 'authorize', 'content_hygiene_mcp')])
        schema = json.loads((ROOT / 'static/tool_input_payload_signatures.json').read_text())
        self.assertEqual(set(schema), {'ch_scan_status', 'ch_find_objects', 'ch_dependencies'})
        self.assertEqual(set(s for s in conf if s.startswith('restmap:')), {'restmap:' + k for k in schema})
        self.assertFalse(conf.getboolean('integration', 'enabled'))
        self.assertFalse(any('content_hygiene_mcp_read' in conf[s] for s in conf if s.startswith('role_')))
        for name in schema:
            tool = conf['restmap:' + name]
            self.assertEqual(tool['method'], 'get')
            endpoint = conf['script:' + tool['endpoint_name']]
            self.assertTrue(endpoint.getboolean('requireAuthentication'))
            self.assertEqual(endpoint['max_content_length'], '8 KiB')
            self.assertFalse(endpoint.getboolean('passSystemAuth'))
            self.assertEqual(endpoint['capability'], 'content_hygiene_mcp_read')
            self.assertEqual(endpoint['match'], '/content_hygiene/' + name)
