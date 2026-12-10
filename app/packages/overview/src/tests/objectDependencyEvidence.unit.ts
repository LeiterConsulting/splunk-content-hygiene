import { buildDependencyIndex, nodeFor } from '../services/dependencyGraph';
import { dependencyEvidenceCsv, objectDependencyEvidence, unresolvedReferenceNote } from '../services/objectDependencyEvidence';
import { analyzeRemovalImpact } from '../services/removalImpact';
import { EvidenceCoverageDimension } from '../types';
import { briefFixture } from './investigationBriefFixtures';
import { edge, object, snapshot, now } from './milestoneFixtures';

test('reason counts cover every distinct edge independently of the five examples and preserve direction', () => {
    const item = object('center', 'Report'); const peer = object('peer');
    const misses = Array.from({ length: 27 }, (_v, i) => ({ ...edge(item.objectId, `missing::index::example::i${i}`, 'searches'), resolved: false,
        evidence: 'Captured selector; no matching target was found in the complete collector result' }));
    const unverified = { ...edge(item.objectId, 'missing::sourcetype::example::combined', 'searches'), resolved: false,
        evidence: 'Captured selector; target inventory is incomplete or non-authoritative, so absence cannot be asserted' };
    const conflict = { ...misses[0], evidence: 'Conflicting saved text' };
    const graph = buildDependencyIndex([item, peer], [...misses, unverified, conflict, unverified, edge(peer.objectId, item.objectId),
        { ...edge('not-captured', item.objectId), evidence: 'Source missing' },
        { ...edge(item.objectId, item.objectId), resolved: false }]);
    const proof = objectDependencyEvidence(item, graph, snapshot([item]).scan, now);
    expect(proof.directions[0].unresolvedReasonCounts).toEqual([{ reason: 'endpoint_not_captured', count: 1 }, { reason: 'not_recorded', count: 1 }]);
    expect(proof.directions[1]).toMatchObject({ counts: { unresolved: 29 }, unresolvedReasonCounts: [
        { reason: 'catalog_no_match', count: 26 }, { reason: 'catalog_unverified', count: 1 },
        { reason: 'conflicting_records', count: 1 }, { reason: 'not_recorded', count: 1 },
    ] });
    expect(proof.directions[1].unresolvedExamples).toHaveLength(5);
    expect(proof.directions[1].unresolvedExamples[0].reasonCode).toBe('conflicting_records');
    const csv = dependencyEvidenceCsv(proof);
    expect(JSON.parse(String(csv.rows[1][csv.columns.indexOf('Unresolved reason counts')]))).toEqual(proof.directions[1].unresolvedReasonCounts);
});

function dim(status: EvidenceCoverageDimension['status'], reasons: string[] = [], sourceObjectIds: string[] = []): EvidenceCoverageDimension {
    return { status, reasons, sourceObjectIds, sourceCount: sourceObjectIds.length, digest: 'fixture' };
}

test('counts direct records by kind without counting membership as use or duplicate IDs as extra links', () => {
    const { item, data } = briefFixture('App', 'application');
    const peer = object('peer');
    const configured = edge(peer.objectId, item.objectId, 'links_to');
    const graph = buildDependencyIndex([item, peer], [configured, { ...configured },
        edge(peer.objectId, item.objectId, 'may_apply_field_alias'), edge(peer.objectId, item.objectId, 'belongs_to'),
        edge(peer.objectId, item.objectId, 'owned_by'), { ...edge(item.objectId, peer.objectId), resolved: false }]);
    const result = objectDependencyEvidence(item, graph, data.scan, now);
    expect(result.directions[0]).toMatchObject({ coverage: 'checked', counts: { configured: 1, potential: 1, unresolved: 0, membership: 1, ownership: 1 } });
    expect(result.directions[1]).toMatchObject({ coverage: 'partial', counts: { configured: 0, unresolved: 1 } });
    expect(result.next.kind).toBe('references');
});

test('distinguishes no results in a checked scope from no recorded coverage, including old and foreign receipts', () => {
    const { item, data } = briefFixture('Macro');
    const graph = buildDependencyIndex([item], []);
    const result = objectDependencyEvidence(item, graph, data.scan, now);
    expect(result.directions[0]).toMatchObject({ coverage: 'checked', summary: 'No dependency references found in the checked scope.' });
    const old = { ...item, reviewEvidence: { ...item.reviewEvidence!, coverage: { ...item.reviewEvidence!.coverage!, policy: 'shared-static-v9' as const } } };
    const oldReceipt = objectDependencyEvidence(old, graph, data.scan, now);
    expect(oldReceipt.scan.olderPolicy).toBe(true);
    expect(oldReceipt.directions[0].coverage).toBe('partial');
    expect(oldReceipt.next.kind).toBe('snapshot');
    const mismatch = objectDependencyEvidence(item, graph, { ...data.scan, scanId: 'another-scan' }, now);
    expect(mismatch.directions[0]).toMatchObject({ coverage: 'not_recorded', summary: 'No dependency references captured; coverage is not verified.', catalogs: [] });
    expect(mismatch.next.kind).toBe('snapshot');
});

test('a fresh scan with an object-specific scope limitation does not advise refreshing or interpret zero as absent', () => {
    const { item, data } = briefFixture('Automatic Lookup');
    item.reviewEvidence!.coverage!.inbound = dim('partial', ['Effective props precedence is not fully captured.']);
    const evidence = objectDependencyEvidence(item, buildDependencyIndex([item], []), data.scan, now);
    expect(evidence.directions[0]).toMatchObject({ coverage: 'partial', limitation: 'Effective props precedence is not fully captured.' });
    expect(evidence.next.kind).toBe('scope_limit');
});

test('identifies only scoped sources and does not turn zero counts or ambiguous errors into access denial', () => {
    const { item, data } = briefFixture('Macro');
    item.reviewEvidence!.coverage!.inbound = dim('partial', ['Potential source catalogs are incomplete: saved_searches, macros, dashboards, data_models.']);
    data.scan.warnings = ['Macros: full scan cached 10,000 of 50,000 visible records.',
        'Saved searches, reports, and alerts: Forbidden', 'Data models: Server error', 'Lookup definitions: Permission denied'];
    data.scan.collectorCounts = { saved_searches: 0, macros: 10000, data_models: 0 };
    data.scan.collectorTotals = { saved_searches: 0, macros: 50000, data_models: 0 };
    data.scan.collectorNativeCounts = { saved_searches: 0, macros: 10000, data_models: 0 };
    const result = objectDependencyEvidence(item, buildDependencyIndex([item], []), data.scan, now);
    expect(result.directions[0].catalogs.map(catalog => [catalog.id, catalog.status])).toEqual([
        ['saved_searches', 'access_denied'], ['macros', 'limited'], ['dashboards', 'not_recorded'], ['data_models', 'incomplete'],
    ]);
    expect(result.directions[1].catalogs).toEqual([]);
    expect(result.next).toMatchObject({ kind: 'catalog', title: 'Check collection: Saved searches, reports, and alerts' });
    const csv = dependencyEvidenceCsv(result);
    expect(csv.rows).toHaveLength(2);
    expect(csv.rows.every(row => row.length === csv.columns.length)).toBe(true);
    expect(JSON.parse(String(csv.rows[0][csv.columns.indexOf('Incomplete catalogs')]))).toEqual(result.directions[0].catalogs);
});

test('shows bounded parser sources and unresolved conflicts without changing impact or saved evidence', () => {
    const { item, saved, data } = briefFixture('Lookup Definition');
    const peer = object('caller');
    data.objects.push(peer);
    item.reviewEvidence!.coverage!.inbound = dim('partial', ['1 visible source object(s) could contain additional lookup references in this namespace.'], [peer.objectId]);
    peer.analysisWarnings = ['Dynamic SPL'];
    const capture = JSON.stringify([item, saved, data]);
    const original = analyzeRemovalImpact(item, data.objects, data.edges, [saved], data.scan, 3, now);
    const evidence = objectDependencyEvidence(item, buildDependencyIndex(data.objects, data.edges), data.scan, now);
    expect(evidence.next.kind).toBe('source');
    expect(evidence.directions[0].sourceExamples).toEqual([{ id: peer.objectId, name: peer.name, app: peer.app }]);
    expect(analyzeRemovalImpact(item, data.objects, data.edges, [saved], data.scan, 3, now)).toEqual(original);
    expect(JSON.stringify([item, saved, data])).toBe(capture);
    const link = edge(peer.objectId, item.objectId);
    const conflict = objectDependencyEvidence(item, buildDependencyIndex(data.objects, [link, { ...link, evidence: 'Inconsistent' }]), data.scan, now);
    expect(conflict.directions[0]).toMatchObject({ counts: { configured: 0, unresolved: 1 }, unresolvedExamples: [{ reason: 'conflicting_records' }] });
    expect(conflict.next.kind).toBe('references');
    const bare = snapshot([peer]);
    expect(objectDependencyEvidence(peer, buildDependencyIndex([peer], []), bare.scan, now).next.kind).toBe('source');
});

test('identifies namespace ambiguity without labeling it as an absent or confirmed target', () => {
    const { item, data } = briefFixture('Report');
    const unresolved = { ...edge(item.objectId, 'missing::macro::example::shared'), resolved: false,
        evidence: 'Captured argument; namespace visibility or multiple candidates prevent deterministic resolution' };
    const result = objectDependencyEvidence(item, buildDependencyIndex([item], [unresolved]), data.scan, now);
    expect(result.directions[1]).toMatchObject({ counts: { configured: 0, unresolved: 1 }, unresolvedExamples: [{ reason: 'ambiguous_scope' }] });
    expect(result.next.detail).toContain('ambiguous scope');
});

test('explains previously misclassified variable selectors without changing the saved graph', () => {
    const { item, data } = briefFixture('Dashboard');
    const legacy = (name: string) => ({ ...edge(item.objectId, `missing::index::example::${name}`, 'searches'), resolved: false,
        confidence: 'medium' as const, evidence: `SPL searches index ${name}; no matching target was found in the complete collector result` });
    const variable = legacy('$selection'); const literal = legacy('missing_literal');
    const graph = buildDependencyIndex([item], [variable, literal]);
    const raw = JSON.stringify([item, variable, literal, data.scan]);
    const result = objectDependencyEvidence(item, graph, data.scan, now);
    expect(result.directions[1]).toMatchObject({ coverage: 'partial', counts: { unresolved: 2 },
        limitation: expect.stringContaining('Index selection isn’t statically known'),
        unresolvedExamples: [expect.objectContaining({ evidence: variable.evidence }), expect.objectContaining({ evidence: literal.evidence })] });
    expect(unresolvedReferenceNote(variable, graph)).toContain('does not establish a missing index');
    expect(unresolvedReferenceNote(literal, graph)).toContain('No matching target was found');
    expect(nodeFor(variable.targetId, 1, graph, variable).status).toBe('unknown');
    expect(nodeFor(literal.targetId, 1, graph, literal).status).toBe('broken');
    expect(JSON.stringify([item, variable, literal, data.scan])).toBe(raw);
});
