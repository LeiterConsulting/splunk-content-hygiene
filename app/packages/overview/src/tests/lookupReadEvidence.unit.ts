import { analyzeInventory, AnalysisCompleteness } from '../services/analysis';
import { buildDependencyIndex } from '../services/dependencyGraph';
import { objectDependencyEvidence, savedLookupRead, unresolvedReferenceNote } from '../services/objectDependencyEvidence';
import { analyzeRemovalImpact } from '../services/removalImpact';
import type { ContentObject, DependencyEdge } from '../types';
import { briefFixture } from './investigationBriefFixtures';
import { edge, now, object } from './milestoneFixtures';

const source = object('report', 'Report');
const name = 'directory.csv';
const reason = 'namespace visibility or multiple candidates prevent deterministic resolution';
const literal = (requested = name, kind = 'lookup_file'): DependencyEdge => ({
    ...edge(source.objectId, `missing::${kind}::example::${requested}`, 'reads'),
    resolved: false, confidence: 'unknown', sourceLocation: 'search:14',
    evidence: `SPL reads ${kind === 'lookup_file' ? 'lookup file' : 'lookup'} ${requested}; ${reason}`,
});
function entry(id: string, objectType: 'Lookup File' | 'Lookup Definition', app: string, sharing: string, canonicalName = name): ContentObject {
    return { ...object(id, objectType), name: id, canonicalName, app, sharing } as ContentObject;
}
const file = entry('file', 'Lookup File', 'example', 'app');
const definition = entry('definition', 'Lookup Definition', 'shared', 'global');
const foreign = entry('foreign-file', 'Lookup File', 'other', 'app');
const project = (rows: ContentObject[], link = literal()) => savedLookupRead(link, buildDependencyIndex([source, ...rows], [link]));

test('separates files from definitions and distinguishes current app, exports and foreign-local entries', () => {
    expect(project([file, definition, foreign])).toMatchObject({ requestedName: name, requestedApp: 'example', status: 'multiple_in_scope',
        files: { requestedAppCount: 1, exportedElsewhereCount: 0, otherAppLocalCount: 1, matches: [
            { id: 'file', location: 'requested_app' }, { id: 'foreign-file', location: 'other_app_local' },
        ] },
        definitions: { requestedAppCount: 0, exportedElsewhereCount: 1, otherAppLocalCount: 0,
            matches: [{ id: 'definition', location: 'exported_elsewhere' }] } });
    expect(project([foreign])?.status).toBe('other_app_only');
    expect(project([definition, foreign])?.status).toBe('one_in_scope_unverified');
    expect(project([])?.status).toBe('none_captured');
    expect(project([entry('global-here', 'Lookup File', 'example', 'global')])?.files)
        .toMatchObject({ requestedAppCount: 1, exportedElsewhereCount: 0 });
});

test('does not treat a definition name as a file, or include private, system or case-insensitive matches', () => {
    const opaque = literal('directory', 'lookup');
    expect(project([entry('wrong-type', 'Lookup File', 'example', 'app', 'directory'),
        entry('different-case', 'Lookup Definition', 'example', 'app', 'Directory'),
        entry('private', 'Lookup Definition', 'example', 'user', 'directory'),
        entry('system', 'Lookup Definition', 'example', 'system', 'directory')], opaque))
        .toMatchObject({ status: 'none_captured', files: { applicable: false, matches: [] }, definitions: { applicable: true, matches: [] } });
});

test('shows at most five examples per kind in stable order, favoring requested app and exported entries', () => {
    const others = Array.from({ length: 20 }, (_, i) => entry(`unscoped-${i}`, 'Lookup File', `other${i}`, 'app'));
    const rows = [file, definition, ...others, entry('exported-file', 'Lookup File', 'shared', 'global')];
    const result = project(rows);
    expect(project([...rows, file].reverse())).toEqual(result);
    expect(result?.files).toMatchObject({ requestedAppCount: 1, exportedElsewhereCount: 1, otherAppLocalCount: 20, omittedCount: 17 });
    expect(result?.files.matches).toHaveLength(5);
    expect(result?.files.matches.slice(0, 2).map(match => match.location)).toEqual(['requested_app', 'exported_elsewhere']);
});

test.each([
    { relation: 'writes' }, { relation: 'uses_file' }, { relation: 'may_use_lookup' }, { resolved: true },
    { evidence: 'Automatic lookup rule references directory.csv' }, { evidence: `SPL reads lookup file ${name}; unrecognized legacy text` },
    { sourceLocation: null }, literal('$token'), literal('$token$'), literal('*.csv'), literal('dir?.csv'), literal('{table}'),
    literal('directory', 'lookup_file'), literal('directory.csv', 'lookup'),
])('leaves nonliteral, out-of-scope or unverifiable provenance unchanged (%j)', changes => {
    expect(project([file, definition], { ...literal(), ...changes })).toBeNull();
});

test('preserves conflicted IDs, requires source identity and does not change the saved edge or decisions', () => {
    const { data, saved } = briefFixture('Report', source.objectId);
    const link = literal();
    const conflict = { ...link, sourceLocation: 'search:22' };
    expect(savedLookupRead(link, buildDependencyIndex([source, file], [link, conflict]))).toBeNull();
    expect(savedLookupRead(link, buildDependencyIndex([file], [link]))).toBeNull();
    data.objects.push(file, definition);
    data.edges.push(link);
    const before = JSON.stringify([data, saved]);
    const impact = analyzeRemovalImpact(data.objects[0], data.objects, data.edges, [saved], data.scan, 3, now);
    const index = buildDependencyIndex(data.objects, data.edges);
    const resolved = savedLookupRead(link, index);
    expect(unresolvedReferenceNote(link, index)).toBe(resolved?.summary);
    const evidence = objectDependencyEvidence(data.objects[0], index, data.scan, now);
    expect(evidence.directions[1]).toMatchObject({ counts: { unresolved: 1, configured: 0 }, unresolvedExamples: [{ lookupRead: resolved }] });
    expect(index.inbound.has(file.objectId) || index.inbound.has(definition.objectId)).toBe(false);
    expect(analyzeRemovalImpact(data.objects[0], data.objects, data.edges, [saved], data.scan, 3, now)).toEqual(impact);
    expect(JSON.stringify([data, saved])).toBe(before);
});

test('accepts an unresolved read produced by the real SPL parser and resolver', () => {
    const generated = analyzeInventory([source, file, entry('local-definition', 'Lookup Definition', 'example', 'app')], [{
        objectId: source.objectId, kind: 'spl', text: '| inputlookup directory.csv', sourceLocation: 'search',
    }], { lookup_files: true, lookup_definitions: true } as AnalysisCompleteness);
    const unresolved = generated.edges.find(link => link.relation === 'reads')!;
    expect(unresolved.resolved).toBe(false);
    expect(savedLookupRead(unresolved, buildDependencyIndex(generated.objects, generated.edges))?.status).toBe('multiple_in_scope');
});
