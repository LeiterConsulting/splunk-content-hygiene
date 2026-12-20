import { readReferenceChanges } from '../services/referenceChanges';
import { clientFor, newScan, oldScan, recorded } from './referenceChangeFixtures';

test('counts exact app sources, not receipts, and compares case-sensitive target and relation identities', async () => {
    const a = recorded(oldScan, { first: [], same: ['X', 'Y'], changed: ['abc'], relation: ['Z'], gone: ['K'], missing: ['X'], other: ['A'] });
    const b = recorded(newScan, { first: ['Z'], same: ['Y', 'X'], changed: ['ABC'], relation: ['Z'], gone: [], other: ['A'] });
    b.edges.find(e => e.sourceId === 'relation')!.relation = 'calls_macro';
    b.edges.forEach(e => { e.sourceLocation = 'different'; e.edgeId += '-new'; });
    [a, b].forEach(data => { const other = data.objects.find(o => o.objectId === 'other')!; other.app = 'Example'; });
    const client = clientFor(a, b);
    const saved = JSON.stringify([a, b]);
    const report = await readReferenceChanges(client, 'example', oldScan, newScan);
    expect(report).toMatchObject({ earlierCount: 5, laterCount: 4, limited: false, limits: [] });
    expect(report.rows.map(r => [r.id, r.kind])).toEqual([
        ['first', 'new'], ['changed', 'changed'], ['relation', 'changed'], ['same', 'repeated'], ['gone', 'absent'], ['missing', 'unknown'],
    ]);
    expect(client.getSavedDependencySnapshot.mock.calls).toEqual([['scan-before', 'queue'], ['scan-after', 'queue']]);
    expect(JSON.stringify([a, b])).toBe(saved);
    expect(JSON.stringify(report)).not.toMatch(/reviewer|usage-fixture|abandonmentConfidence/);
});

test('limited scans corroborate positive evidence only; unknown scope and changed versions block comparison', async () => {
    const partial = { ...oldScan, limited: true };
    const earlier = recorded(partial, { seen: ['A'], before: ['B'], after: [], different: ['X'] });
    const later = recorded(newScan, { seen: ['A'], before: [], after: ['C'], different: ['Y'] });
    const run = (a: typeof oldScan) => readReferenceChanges(clientFor(earlier, later, [newScan, a]), 'example', a, newScan);
    const result = await run(partial);
    expect(result.rows.map(r => r.kind)).toEqual(['repeated', 'unknown', 'unknown', 'unknown']);
    expect((await run({ ...partial, scopeDigest: null })).rows.every(r => r.kind === 'unknown')).toBe(true);
    const legacy = { ...partial, collectorVersions: { dependency_analysis: '1.0' } };
    earlier.scan.collectorVersions = legacy.collectorVersions;
    expect((await run(legacy)).limits.join(' ')).toContain('versions');
});

test('uncertain, conflicting or absent target receipts never imply new or repaired references', async () => {
    const a = recorded(oldScan, { first: [], missing: ['X'], conflict: ['T'], unknown: ['Y'], noProof: [] });
    const b = recorded(newScan, { first: ['A'], missing: [], conflict: [], unknown: [], noProof: [] });
    a.objects.find(o => o.objectId === 'noProof')!.healthStatus = 'broken';
    a.edges[0].evidence = 'Unverified';
    a.edges.push({ ...a.edges[1], evidence: 'Conflict' });
    a.scan.edgeCount += 1;
    a.edges[2].relation = 'may_apply_automatic_lookup';
    b.edges[0].evidence = 'Ambiguous; namespace visibility or multiple candidates prevent deterministic resolution';
    const result = await readReferenceChanges(clientFor(a, b), 'example', oldScan, newScan);
    expect(result.rows).toHaveLength(5);
    expect(result.rows.every(row => row.kind === 'unknown')).toBe(true);
});

test('invalid pairs, retired evidence, mismatched IDs and orphaned findings fail closed', async () => {
    const a = recorded(oldScan, { first: ['X'] });
    const b = recorded(newScan, { first: [] });
    const client = clientFor(a, b);
    await expect(readReferenceChanges(client, 'example', newScan, oldScan)).rejects.toThrow('time order');
    expect(client.getSavedDependencySnapshot).not.toHaveBeenCalled();
    const run = () => readReferenceChanges(client, 'example', oldScan, newScan);
    client.listChangeSnapshots.mockResolvedValueOnce([newScan]);
    await expect(run()).rejects.toThrow('no longer available');
    client.getSavedDependencySnapshot.mockResolvedValueOnce(b);
    await expect(run()).rejects.toThrow('changed');
    a.findings[0].objectId = 'other';
    await expect(run()).rejects.toThrow('findings');
});
