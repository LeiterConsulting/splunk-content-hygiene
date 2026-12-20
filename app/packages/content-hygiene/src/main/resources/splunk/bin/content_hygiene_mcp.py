"""Read-only snapshot tools. No shared session, result cache, or system token."""
import configparser
import datetime
import json
import os
import re
import time
from urllib.parse import urlencode

import splunk
from splunk import rest

KV = '/servicesNS/nobody/content_hygiene/storage/collections/data/'
APP_ID = re.compile(r'[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}')
SCAN_ID = re.compile(r'scan-[A-Za-z0-9-]{1,96}')
ROLES = {'admin', 'sc_admin', 'content_hygiene_viewer', 'content_hygiene_reviewer', 'content_hygiene_operator'}
CAPS = {'mcp_tool_execute', 'content_hygiene_mcp_read'}
# One native listing per family, using the caller, never an operator's saved ACL.
# Exclude synthetic identities (e.g. expanded tag assignments).
CATALOG = {
    'App': 'apps/local',
    'Dashboard': 'data/ui/views',
    'Macro': 'configs/conf-macros',
    'Alert': 'saved/searches',
    'Report': 'saved/searches',
    'Saved Search': 'saved/searches',
    'Lookup Definition': 'data/transforms/lookups',
    'Lookup File': 'data/lookup-table-files',
    'Data Model': 'datamodel/model',
    'Workflow Action': 'data/ui/workflow-actions',
    'Navigation Menu': 'data/ui/nav',
    'Automatic Lookup': 'data/props/lookups',
    'Event Type': 'saved/eventtypes',
    'Field Extraction': 'data/props/extractions',
    'Field Alias': 'data/props/fieldaliases',
    'Field Transform': 'data/transforms/extractions',
    'Calculated Field': 'data/props/calcfields',
    'Sourcetype': 'saved/sourcetypes',
    'Index': 'data/indexes',
}
RELATIONS = frozenset("""
belongs_to uses uses_file searches reads writes references invokes uses_lookup
navigates_to opens_view opens_app links_to_report uses_search_view
may_apply_field_extraction may_apply_automatic_lookup may_use_lookup may_apply_field_alias
may_apply_calculated_field may_read_aliased_field may_read_calculated_field may_read_extracted_field
may_use_field_transform matches_event_type excludes_event_type may_match_event_type
may_exclude_event_type may_match_tag may_exclude_tag may_tag_event_type tags_event_type
matches_tag excludes_tag
""".split())
BAD_REQUEST = 'Use only the documented parameters and bounds.'
DENIED = 'Content Hygiene query access is not enabled for this request.'
UNAVAILABLE = 'A verified full inventory baseline is unavailable. Check Settings in Content Hygiene.'
LIMITED = 'The verification budget was exceeded. No partial results returned.'


class Refused(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


def policy():
    """Read just this app's local override on every call, not global/merged settings."""
    config = configparser.ConfigParser(interpolation=None)
    try:
        path = os.path.join(os.environ['SPLUNK_HOME'], 'etc', 'apps', 'content_hygiene',
                            'local', 'content_hygiene_mcp.conf')
        with open(path, encoding='utf-8') as handle:
            config.read_file(handle)
        section = config['integration']
        apps = [name.strip() for name in section['apps'].split(',')]
        if (not config.defaults() and section['enabled'].lower() == 'true'
                and 1 <= len(apps) <= 100 and all(APP_ID.fullmatch(name) for name in apps)):
            return frozenset(apps)
    except (OSError, KeyError, configparser.Error, UnicodeError):
        pass
    return frozenset()


def parameters(query, tool):
    fields = {
        'state': set(), 'status': set(),
        'find': {'app', 'name', 'object_type', 'scan_id', 'limit', 'offset'},
        'dependencies': {'object_id', 'direction', 'scan_id', 'limit', 'offset'},
    }[tool]
    params = {}
    for pair in query:
        if not isinstance(pair, list) or len(pair) != 2:
            raise Refused(400, BAD_REQUEST)
        key, value = pair
        if (key in params or key not in fields | {'output_mode'} or not isinstance(value, str)
                or len(value) > 768 or not value.isprintable()):
            raise Refused(400, BAD_REQUEST)
        params[key] = value
    if params.pop('output_mode', 'json') != 'json':
        raise Refused(400, BAD_REQUEST)
    if tool in ('state', 'status'):
        return params
    if not SCAN_ID.fullmatch(params.get('scan_id', '')):
        raise Refused(400, BAD_REQUEST)
    if tool == 'find':
        if (not APP_ID.fullmatch(params.get('app', '')) or len(params.get('name', '')) > 256
                or (params.get('object_type') and params['object_type'] not in CATALOG)):
            raise Refused(400, BAD_REQUEST)
    elif not params.get('object_id') or params.get('direction', 'both') not in ('both', 'incoming', 'outgoing'):
        raise Refused(400, BAD_REQUEST)
    for key, default, minimum, maximum in (('limit', '20', 1, 50), ('offset', '0', 0, 50000)):
        raw = params.get(key, default)
        if not re.fullmatch(r'[0-9]{1,5}', raw) or not minimum <= int(raw) <= maximum:
            raise Refused(400, BAD_REQUEST)
        params[key] = int(raw)
    return params


class Reader:
    """One request; all paths are constants, all KV predicates are exact equality."""
    def __init__(self, token):
        self.token = token
        self.deadline = time.monotonic() + 25
        self.remaining = 64 * 1024 * 1024
        self.roles = frozenset()
        self.expanded_roles = None

    def get(self, path, **params):
        if time.monotonic() >= self.deadline:
            raise Refused(503, LIMITED)
        if not path.startswith(KV):
            params['output_mode'] = 'json'
        url = path + ('?' + urlencode(params) if params else '')
        response, raw = rest.simpleRequest(url, sessionKey=self.token, method='GET',
                                           rawResult=True, timeout=8)
        self.remaining -= len(raw)
        if self.remaining < 0:
            raise Refused(503, LIMITED)
        if int(response.status) != 200:
            raise Refused(503, UNAVAILABLE)
        return json.loads(raw)

    def authorize(self, state):
        caller = self.get('/services/authentication/current-context')['entry'][0]['content']
        roles, caps = caller.get('roles'), caller.get('capabilities')
        if (not caller.get('username') or not role_names(roles) or not ROLES.intersection(roles)
                or (not state and (not isinstance(caps, list) or not CAPS.issubset(caps)))):
            raise Refused(403, DENIED)
        self.roles = frozenset(roles)

    def read_granted(self, acl):
        # can_list controls Splunk Web Manager, not native read access. Even
        # a caller with list_all_objects must prove access to each identity.
        perms = acl.get('perms')
        grants = perms.get('read') if isinstance(perms, dict) else None
        if acl.get('can_read', True) is not True or not role_names(grants):
            return False
        if '*' in grants or self.roles.intersection(grants):
            return True
        # Only inspect role imports if the candidate needs them. Never use
        # inherited membership to satisfy the direct tool gate in authorize().
        if self.expanded_roles is None:
            self.expanded_roles = self.effective_roles()
        return bool(self.expanded_roles.intersection(grants))

    def effective_roles(self):
        imports = {}
        try:
            directory = self.listing('/services/authorization/roles', 'imported_roles')
        except splunk.AuthorizationFailed:
            return self.roles
        for row in directory:
            name = row.get('name')
            parents = row.get('content', {}).get('imported_roles')
            if isinstance(name, str) and name:
                imports[name] = parents if name not in imports and (parents == [] or role_names(parents)) else None
        seen = set(self.roles)
        pending = list(seen)
        while pending:
            for parent in imports.get(pending.pop()) or ():
                if imports.get(parent) is not None and parent not in seen:
                    seen.add(parent)
                    pending.append(parent)
        return seen

    def one(self, collection, key, fields):
        rows = self.get(KV + collection, query=json.dumps({'_key': key}), fields=fields, limit=2)
        if len(rows) != 1:
            raise Refused(409, UNAVAILABLE)
        return rows[0]

    def baseline(self):
        manifest = self.one('ch_settings', 'inventory_manifest_v2', 'baseline_scan_id')
        scan_id = manifest.get('baseline_scan_id')
        if not isinstance(scan_id, str) or not SCAN_ID.fullmatch(scan_id):
            raise Refused(409, UNAVAILABLE)
        scan = self.one('ch_scan_runs', scan_id, 'scan_id,snapshot_version,evidence_retired,scan_type,status,'
                        'completed_at,object_count,edge_count,analysis_status')
        if (scan.get('scan_id') != scan_id or scan.get('snapshot_version') != 2
                or scan.get('evidence_retired', False) is not False or scan.get('scan_type') != 'full'
                or scan.get('status') not in ('partial', 'succeeded')
                or type(scan.get('object_count')) is not int or scan['object_count'] < 1
                or type(scan.get('edge_count')) is not int or scan['edge_count'] < 0):
            raise Refused(409, UNAVAILABLE)
        if scan['object_count'] > 50000 or scan['edge_count'] > 50000:
            raise Refused(503, LIMITED)
        try:
            stamp = datetime.datetime.fromisoformat(scan['completed_at'].replace('Z', '+00:00'))
            if not stamp.tzinfo or stamp > datetime.datetime.now(datetime.timezone.utc):
                raise ValueError()
        except (ValueError, AttributeError, KeyError):
            raise Refused(409, UNAVAILABLE)
        return scan

    def rows(self, scan, collection, count, fields):
        scan_id = scan['scan_id']
        seen = set()
        while True:
            limit = min(2000, count + 1 - len(seen))
            batch = self.get(KV + collection, query=json.dumps({'scan_id': scan_id}), sort='_key:1',
                             fields='_key,scan_id,' + fields, skip=len(seen), limit=limit)
            for row in batch:
                if (row.get('scan_id') != scan_id or not row.get('_key') or row['_key'] in seen
                        or len(seen) >= count):
                    raise Refused(409, UNAVAILABLE)
                seen.add(row['_key'])
                yield row
            if len(batch) < limit:
                if len(seen) != count:
                    raise Refused(409, UNAVAILABLE)
                return

    def listing(self, path, field):
        page = self.get(path, count=10001, f=field)
        entries = page['entry']
        if len(entries) > 10000 or page['paging']['total'] != len(entries):
            raise Refused(503, LIMITED)
        return entries

    def catalog(self, endpoint):
        apps = endpoint == 'apps/local'
        path = ('/services/' if apps else '/servicesNS/-/-/') + endpoint
        visible = {}
        for entry in self.listing(path, 'disabled' if apps else 'name'):
            acl = entry.get('acl') or {}
            name = entry.get('name')
            app = name if apps else acl.get('app')
            if not name or not app or acl.get('sharing') not in ('app', 'global'):
                continue
            key = (app, name)
            enabled = not apps or entry['content'].get('disabled') is False
            visible[key] = acl if enabled and key not in visible else None
        return visible


def role_names(values):
    return isinstance(values, list) and bool(values) and all(
        isinstance(name, str) and name and name.strip() == name for name in values)


def eligible(row, allowed):
    kind, name, app = row.get('object_type'), row.get('name'), row.get('app')
    if (kind not in CATALOG or app not in allowed or row.get('sharing') not in ('app', 'global')
            or not isinstance(name, str) or not name.isprintable() or len(name) > 512
            or name != name.strip() or name.startswith('user:') or (kind == 'App' and name != app)):
        return False
    family = 'saved_search' if CATALOG[kind] == 'saved/searches' else kind.lower().replace(' ', '_')
    return row['object_id'] == '::'.join((family, app, name))


def authorized(reader, candidates, allowed):
    apps = reader.catalog('apps/local')
    catalogs = {'apps/local': apps}
    result = {}
    for row in candidates:
        if not eligible(row, allowed):
            continue
        app_acl = apps.get((row['app'], row['app']))
        if not app_acl or not reader.read_granted(app_acl):
            continue
        endpoint = CATALOG[row['object_type']]
        if endpoint not in catalogs:
            catalogs[endpoint] = reader.catalog(endpoint)
        acl = catalogs[endpoint].get((row['app'], row['name']))
        if acl and acl['sharing'] == row['sharing'] and reader.read_granted(acl):
            result[row['object_id']] = row
    return result


def snapshot(reader, scan, focus):
    objects = {}
    for row in reader.rows(scan, 'ch_objects', scan['object_count'], 'object_id,app,name,object_type,sharing'):
        if not row.get('object_id') or row['object_id'] in objects:
            raise Refused(409, UNAVAILABLE)
        objects[row['object_id']] = row
    links, seen = [], set()
    for edge in reader.rows(scan, 'ch_edges', scan['edge_count'],
                            'edge_id,source_id,target_id,resolved,relation,confidence'):
        if (not edge.get('edge_id') or edge['edge_id'] in seen or edge.get('source_id') not in objects
                or type(edge.get('resolved')) is not bool
                or (edge['resolved'] and edge.get('target_id') not in objects)):
            raise Refused(409, UNAVAILABLE)
        seen.add(edge['edge_id'])
        if focus and edge['resolved'] and focus in (edge['source_id'], edge['target_id']):
            links.append(edge)
    return objects, links


def identity(row, scan_id):
    data = {key: row[key] for key in ('object_id', 'app', 'object_type', 'name')}
    data['explorer'] = 'DependencyExplorer?' + urlencode({
        'object': row['object_id'], 'scan': scan_id, 'tab': 'relationships'})
    return data


def investigate(reader, scan, allowed, params, objects, links):
    scan_id = scan['scan_id']
    focus = params.get('object_id')
    if not focus:
        term = params.get('name', '').casefold()
        candidates = (r for r in objects.values() if r['app'] == params['app']
                      and (not params.get('object_type') or r['object_type'] == params['object_type'])
                      and term in r['name'].casefold())
        visible = authorized(reader, candidates, allowed)
        for key in sorted(visible):
            yield identity(visible[key], scan_id)
        return

    # Check the root first: even a catalog error on a hidden neighbor must
    # not reveal whether a guessed ID exists.
    roots = authorized(reader, [objects[focus]] if focus in objects else [], allowed)
    if focus not in roots:
        raise Refused(404, 'Object unavailable in the authorized scope.')
    direction = params.get('direction', 'both')
    edges = [e for e in links if (direction != 'incoming' or e['target_id'] == focus)
             and (direction != 'outgoing' or e['source_id'] == focus)]
    keys = {key for e in edges for key in (e['source_id'], e['target_id'])}
    visible = authorized(reader, (objects[k] for k in sorted(keys)), allowed)
    for edge in edges:
        source, target = edge['source_id'], edge['target_id']
        if source not in visible or target not in visible or edge['relation'] not in RELATIONS:
            continue
        confidence = edge.get('confidence')
        yield {'source': identity(visible[source], scan_id), 'target': identity(visible[target], scan_id),
               'relation': edge['relation'], 'resolved': True,
               'confidence': confidence if confidence in ('high', 'medium', 'low') else 'unknown'}


def execute(reader, tool, params, allowed):
    scan = reader.baseline()
    if params.get('scan_id', scan['scan_id']) != scan['scan_id']:
        raise Refused(409, 'Baseline changed or unavailable. Start again with ch_scan_status.')
    objects, links = snapshot(reader, scan, params.get('object_id'))
    complete = scan['status'] == 'succeeded' and scan.get('analysis_status') == 'complete'
    result = {
        'scan_id': scan['scan_id'], 'completed_at': scan['completed_at'],
        'coverage': 'complete' if complete else 'partial', 'scope': 'caller_filtered',
        'limitations': [
            'Historical inventory, not live usage or proof of removal safety.',
            'Only authorized shared objects and direct resolved links in supported catalogs are eligible. '
            'Unresolved, ambiguous, private and unverified endpoints are excluded.',
            'Coverage describes scan analysis, not caller visibility or current definitions.',
        ],
        'truncated': False, 'next_offset': None,
    }
    if tool != 'status':
        start, size = params['offset'], params['limit']
        rows = []
        for i, row in enumerate(investigate(reader, scan, allowed, params, objects, links)):
            if i >= start + size:
                result.update(truncated=True, next_offset=start + size)
                break
            if i >= start:
                rows.append(row)
        result['results'] = rows
    if reader.baseline() != scan:
        raise Refused(409, UNAVAILABLE)
    return result


class QueryHandler:
    tool = None

    def __init__(self, command_line=None, command_arg=None):
        super().__init__()

    def handle(self, in_string):
        try:
            request = json.loads(in_string)
            token = request.get('session', {}).get('authtoken')
            if not token:
                raise Refused(401, DENIED)
            if request.get('method') != 'GET':
                raise Refused(405, 'Only GET is supported.')
            allowed = policy()
            state = self.tool == 'state'
            if not state and not allowed:
                raise Refused(403, DENIED)
            reader = Reader(token)
            reader.authorize(state)
            params = parameters(request.get('query', []), self.tool)
            result = {'enabled': bool(allowed)} if state else execute(reader, self.tool, params, allowed)
            if not state and policy() != allowed:
                raise Refused(403, DENIED)
            return {'status': 200, 'headers': {'Cache-Control': 'no-store'}, 'payload': result}
        except Refused as error:
            return {'status': error.code, 'payload': {'messages': [{'type': 'ERROR', 'text': str(error)}]}}
        except Exception:
            # Do not disclose REST errors, query text, tokens, or saved data.
            return {'status': 503, 'payload': {'messages': [{'type': 'ERROR', 'text': UNAVAILABLE}]}}
