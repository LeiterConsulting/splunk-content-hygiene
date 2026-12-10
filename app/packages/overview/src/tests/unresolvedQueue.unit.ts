import { buildDependencyIndex } from '../services/dependencyGraph';
import { unresolvedReasonCode } from '../services/objectDependencyEvidence';
import { buildUnresolvedQueue, queueExplorerParams, unresolvedQueueCsv } from '../services/unresolvedQueue';
import { edge, object, snapshot } from './milestoneFixtures';

const missing = 'Captured argument; no matching target was found in the complete collector result';
const ambiguous = 'Captured argument; namespace visibility or multiple candidates prevent deterministic resolution';
const ref = (source: string, target: string, evidence: string) => ({ ...edge(source, target), evidence, resolved: false });

test('ranks by distinct source objects, counts the same object once overall, and preserves Explorer classifications', () => {
    const objects = [object('a'), object('b'), object('c'), { ...object('external'), app: 'another' },
        { ...object('similarly-named'), app: 'Example' }];
    const a = ref('a', 'missing::macro::another::a', missing);
    const edges = [a, a, ref('b', 'missing::macro::example::b', missing), ref('external', 'a', missing),
        ref('similarly-named', 'a', missing), edge('b', 'external'),
        ...Array.from({ length: 5 }, (_, i) => ref('a', `missing::macro::example::ambiguous-${i}`, ambiguous)),
        ref('a', 'a', 'Self reference'), edge('c', 'not-captured')];
    const data = snapshot(objects, edges);
    const before = JSON.stringify(data);
    const report = buildUnresolvedQueue('example', data);
    expect(report).toMatchObject({ app: 'example', scanId: data.scan.scanId, appObjectCount: 3,
        affectedObjectCount: 3, referenceCount: 9 });
    expect(report.groups.map(group => [group.reason, group.affectedObjectCount, group.referenceCount])).toEqual([
        ['catalog_no_match', 2, 2], ['ambiguous_scope', 1, 5], ['endpoint_not_captured', 1, 1], ['not_recorded', 1, 1],
    ]);
    const index = buildDependencyIndex(objects, edges);
    report.groups.forEach(group => group.objects.forEach(row => {
        const matching = new Set(index.outbound.get(row.objectId)!.filter(e => unresolvedReasonCode(e, index) === group.reason).map(e => e.edgeId));
        expect(matching.size).toBe(row.referenceCount);
    }));
    expect(queueExplorerParams(data.scan.scanId, 'a', 'catalog_no_match')).toMatchObject({
        object: 'a', scan: data.scan.scanId, evidenceScan: '1', kind: 'unresolved', direction: 'outbound', reason: 'catalog_no_match',
    });
    expect(unresolvedQueueCsv(report).rows).toHaveLength(5);
    expect(JSON.stringify(data)).toBe(before);
});

test('retains scope and limited evidence for empty results and keeps a conflict in one reason', () => {
    const a = ref('a', 'missing::macro::example::a', missing);
    const data = snapshot([object('a')], [a, { ...a, evidence: ambiguous }]);
    data.scan.status = 'partial';
    expect(buildUnresolvedQueue('example', data).groups[0]).toMatchObject({ reason: 'conflicting_records', referenceCount: 1 });
    const empty = buildUnresolvedQueue('unseen', data);
    expect(empty).toMatchObject({ limited: true, appObjectCount: 0, affectedObjectCount: 0, referenceCount: 0, groups: [] });
    const csv = unresolvedQueueCsv(empty);
    expect(csv.rows[0]).toHaveLength(csv.columns.length);
    expect(csv.rows[0].slice(0, 2)).toEqual(['unseen', data.scan.scanId]);
});
