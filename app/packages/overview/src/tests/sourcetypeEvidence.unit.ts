import { analyzeInventory, AnalysisCompleteness } from '../services/analysis';
import { buildDependencyIndex } from '../services/dependencyGraph';
import { objectDependencyEvidence, relationshipKind, savedSourcetype, unresolvedReferenceNote } from '../services/objectDependencyEvidence';
import { sourcetypeEvidence } from '../services/sourcetypeEvidence';
import { edge, now, object, snapshot } from './milestoneFixtures';

const source = object('saved_search::example::owner-report', 'Report');
const value = 'Vendor:Os.Log';
const reason = 'target inventory is incomplete or non-authoritative, so absence cannot be asserted';
const ref = (name = value) => ({
    ...edge(source.objectId, `missing::sourcetype::example::${name}`, 'searches'),
    evidence: `SPL searches sourcetype ${name}; ${reason}`, sourceLocation: 'search:22; search:45',
    resolved: false, confidence: 'unknown' as const,
});

test('projects the exact case, punctuation, and recorded source locations without changing the edge', () => {
    const link = ref();
    const data = snapshot([source], [link]); const before = JSON.stringify(data);
    const index = buildDependencyIndex(data.objects, data.edges);
    const projected = savedSourcetype(link, index);
    expect(projected).toMatchObject({ status: 'catalog_not_authoritative', field: 'sourcetype', value, sourceLocation: 'search:22; search:45' });
    expect(unresolvedReferenceNote(link, index)).toContain('not a missing-target finding');
    expect(relationshipKind(link, index)).toBe('unresolved');
    expect(objectDependencyEvidence(source, index, data.scan, now).directions[1]).toMatchObject({
        counts: { unresolved: 1, configured: 0 }, unresolvedExamples: [{ sourcetype: projected }],
    });
    expect(JSON.stringify(data)).toBe(before);
});

test.each([
    ref('windows:*'), ref('$tok$'), ref('$incomplete'), ref('blocked?'), ref('{dynamic}'), ref('with\tcontrol'),
    { ...ref(), resolved: true }, { ...ref(), relation: 'uses' }, { ...ref(), sourceLocation: null },
    { ...ref(), evidence: `SPL searches sourcetype ${value}; no matching target was found in the complete collector result` },
    { ...ref(), evidence: `SPL searches sourcetype ${value}; namespace visibility or multiple candidates prevent deterministic resolution` },
    { ...ref(), evidence: 'Unknown legacy evidence' }, { ...ref(), targetId: `missing::index::example::${value}` },
])('leaves unsupported or differently recorded evidence out of the filter (%j)', link => {
    expect(sourcetypeEvidence(link, false)).toBeNull();
});

test('ignores conflicts and missing source identities', () => {
    const link = ref();
    expect(savedSourcetype(link, buildDependencyIndex([], [link]))).toBeNull();
    expect(savedSourcetype(link, buildDependencyIndex([source], [link, { ...link, sourceLocation: 'other:21' }]))).toBeNull();
});

test('accepts real parser provenance and keeps a true missing index separate', () => {
    const generated = analyzeInventory([source], [{ objectId: source.objectId, kind: 'spl',
        text: `search index=absent sourcetype="${value}"`, sourceLocation: 'search' }], { indexes: true } as AnalysisCompleteness);
    const index = buildDependencyIndex(generated.objects, generated.edges);
    const selector = generated.edges.find(row => row.targetId.includes('::sourcetype::'))!;
    const missing = generated.edges.find(row => row.targetId.includes('::index::'))!;
    expect(savedSourcetype(selector, index)).toMatchObject({ value, sourceLocation: expect.stringMatching(/^search:\d+$/) });
    expect(savedSourcetype(missing, index)).toBeNull();
    expect(unresolvedReferenceNote(missing, index)).toContain('No matching target was found in the complete catalog');
});
