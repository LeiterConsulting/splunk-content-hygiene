import { assessReview, needsRiskCheck } from '../services/decisionRisk';
import { governanceReport, governanceScope } from '../services/governance';
import { decisionFixture, link } from './decisionRiskFixtures';
import { now } from './milestoneFixtures';

test('one decision, multiple distinct sources, including another app and outside the candidate list', () => {
    const f = decisionFixture([link('replaced')], [link('other'), link('other', 'uses_lookup'),
        link('local'), link('maybe', 'may_apply_automatic_lookup'), link('subject'), link('container', 'belongs_to'),
        link('owner', 'owned_by'), link('outgoing', 'uses_macro', 'outbound')]);
    const { saved, data, objects, item } = f;
    const initial = JSON.stringify([saved, data]);
    const result = assessReview(saved, objects, data.scan, now);
    expect(result.risk?.callers.map(c => [c.id, c.kind])).toEqual([
        ['other', 'added'], ['local', 'added'], ['maybe', 'possible'],
    ]);
    const scope = governanceScope(data, item.app, [saved])!;
    const report = governanceReport(scope, data.scan, new Map([[item.objectId, item.reviewEvidence]]), new Map(), now);
    const risks = report.rows.filter(row => needsRiskCheck(row.risk));
    expect(risks).toHaveLength(1);
    expect(risks[0]).toMatchObject({ candidate: false, stage: 'confirmed_eligible',
        risk: result.risk, validity: 'needs_review' });
    expect(JSON.stringify(result.risk)).not.toMatch(/reviewer|original-team|Original rationale|usage-fixture/);
    expect(JSON.stringify([saved, data])).toBe(initial);
});

test.each([
    ['moved', [link('x')], [{ ...link('x'), sourceLocation: 'Clause 3' }], 'unchanged'],
    ['confidence', [link('x')], [{ ...link('x'), confidence: 'medium' as const }], 'unchanged'],
    ['replacement', [link('x')], [link('X')], 'added'],
    ['second use', [link('x')], [link('x'), link('x', 'uses_lookup')], 'unchanged'],
    ['stronger', [link('x', 'may_use_lookup')], [link('x', 'uses_lookup')], 'strengthened'],
    ['possible', [], [link('x', 'may_use_lookup')], 'possible'],
    ['unknown confidence', [], [{ ...link('x'), confidence: 'unknown' as const }], 'possible'],
    ['lost', [link('x')], [], 'unchanged'],
] as const)('%s uses source identity, not the link count', (_case, previous, latest, kind) => {
    const { saved, data, objects } = decisionFixture([...previous], [...latest]);
    const result = assessReview(saved, objects, data.scan, now);
    expect(result.risk?.kind).toBe(kind);
    expect(needsRiskCheck(result.risk)).toBe(kind !== 'unchanged');
});

test('missing, stale, ambiguous and truncated evidence never identifies new dependents or clears a decision', () => {
    const check = (alter: (f: ReturnType<typeof decisionFixture>) => void) => {
        const f = decisionFixture();
        alter(f);
        const result = assessReview(f.saved, f.objects, f.data.scan, now);
        expect(result.risk).toMatchObject({ kind: 'unknown', callers: [] });
        expect(needsRiskCheck(result.risk)).toBe(true);
    };
    check(({ saved }) => { Object.assign(saved, { evidenceBaseline: undefined }); });
    check(({ saved }) => { Object.assign(saved, { persistenceIssue: 'unavailable' }); });
    check(({ objects }) => { objects.delete('subject'); });
    check(({ objects }) => { objects.delete('other'); });
    check(({ baseline }) => { Object.assign(baseline, { relationshipsTruncated: true }); });
    check(({ current }) => { Object.assign(current, { relationshipCount: 3 }); });
    check(({ current }) => { Object.assign(current.relationships[0], { relation: 'other' }); });
    check(({ current }) => { Object.assign(current, { scopeDigest: '0'.repeat(64) }); });
    check(({ current }) => { Object.assign(current.coverage!.inbound, { status: 'partial' }); });
    check(({ baseline }) => { Object.assign(baseline, { version: 1 }); });
    check(({ baseline }) => { Object.assign(baseline, { scanId: 'scan-fixture' }); });
    check(({ data }) => { Object.assign(data.scan, { retainedBaseline: true }); });
    check(({ current }) => { Object.assign(current, { observedAt: '2020-01-01' }); });
    check(({ saved }) => { Object.assign(saved.evidenceBaseline!, { capturedAt: new Date(now + 5000).toISOString() }); });
});

test('a just-captured matching scan awaits comparison without a false alert', () => {
    const { saved, data, current, objects } = decisionFixture();
    saved.evidenceBaseline = { ...saved.evidenceBaseline!, evidence: current, capturedAt: current.observedAt };
    const result = assessReview(saved, objects, data.scan, now);
    expect(result.risk?.kind).toBe('waiting');
    expect(needsRiskCheck(result.risk)).toBe(false);
});

test('retained, archived and open reviews do not enter the risk queue', () => {
    const { saved, objects, data } = decisionFixture();
    const other = [{ ...saved, removed: true }, { ...saved, stage: 'retain' as const }, { ...saved, stage: 'triage' as const }];
    other.forEach(row => expect(assessReview(row, objects, data.scan, now).risk).toBeUndefined());
});
