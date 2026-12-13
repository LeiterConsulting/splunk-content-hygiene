import { applyUsageEvidence, assessUsage, buildUsageEvidence, UsageActivityAggregate } from '../services/usage';
import { analyzeRemovalImpact } from '../services/removalImpact';
import { compareReviewEvidence } from '../services/reviewEvidence';
import { investigationBrief, investigationBriefCsv } from '../services/investigationBrief';
import { buildInUseReport } from '../services/inUseContent';
import { briefFixture } from './investigationBriefFixtures';
import { usage } from './milestoneFixtures';

const window = usage();
const source = { ...window, label: 'Audit', matchedObjectCount: 0, activityRecordCount: 1, truncated: false, warning: null };
const row: UsageActivityAggregate = { app: 'example', name: 'subject', user: null, observationCount: 1, successfulCount: 1,
    failedCount: 0, skippedCount: 0, lastObserved: window.lastObserved };
const native = { app: row.app, name: row.name, sharing: 'app', owner: 'reviewer' };

function investigate(activities: UsageActivityAggregate[], catalog: typeof native[] | null = [native], sharing = 'app') {
    const { item, saved, data, now, identity } = briefFixture('Report');
    item.sharing = sharing;
    item.reviewEvidence!.sharing = sharing;
    saved.evidenceBaseline!.evidence.sharing = sharing;
    saved.evidenceBaseline!.usageAtCapture = null;
    item.healthStatus = 'unknown';
    const before = JSON.stringify([saved, item]);
    const built = buildUsageEvidence([item], window.usageRunId, data.scan.scanId, 30, window.windowStart, window.windowEnd,
        [{ summary: source, activities, catalog }]);
    const applied = applyUsageEvidence([item], [], built.records, data.scan.scanId, now);
    const selected = applied.objects[0];
    const report = analyzeRemovalImpact(selected, [selected], [], [saved], data.scan, 3, now);
    const brief = investigationBrief({ identity, object: selected, review: saved, scan: data.scan, now });
    const assessment = assessUsage(selected, data.scan.scanId, now);
    const roots = buildInUseReport({ ...data, ...applied }, [], { includeRetained: false, successfulOnly: true, activity: 'all' }, now);
    expect(report.usageAssessment).toEqual(assessment);
    expect(investigationBriefCsv(brief).rows[0].join(' ')).toContain(assessment.label);
    expect(JSON.stringify([saved, item])).toBe(before);
    return { selected, report, assessment, roots, built, comparison: compareReviewEvidence(saved, selected, data.scan, now) };
}

test('same global report: a foreign invocation blocks an otherwise eligible recommendation', () => {
    const catalog = [{ ...native, sharing: 'global' }];
    const clean = investigate([], catalog, 'global');
    expect(clean.report.readiness).toBe('eligible_for_change_planning');
    const mixed = investigate([{ ...row, app: 'another' }], catalog, 'global');
    expect(mixed.report.readiness).not.toBe('eligible_for_change_planning');
    expect(mixed.comparison.status).not.toBe('current');
    expect(mixed.selected.healthStatus).toBe('unknown');
    expect(clean.selected.healthStatus).toBe('dormant');
    expect(mixed.assessment.state).toBe('conflict');
    expect(investigate([row], catalog, 'global').assessment.state).toBe('observed');
    expect(investigate([{ ...row, app: 'another' }]).assessment.state).toBe('no_observations_complete');
});

test.each([
    { ...native, sharing: 'user', owner: 'hidden-owner' },
    { ...native, app: 'another', sharing: 'global' },
    { ...native, name: 'SUBJECT' },
])('a shadow cannot supply either a clean zero or a verified match', shadow => {
    [[], [row]].forEach(activities => {
        const result = investigate(activities, [native, shadow]);
        expect(result.assessment.state).toBe('conflict');
        expect(result.roots.rootCount).toBe(0);
        expect(result.report.readiness).not.toBe('eligible_for_change_planning');
        expect(JSON.stringify(result.built)).not.toContain('hidden-owner');
    });
});

test('the native epoch placeholder matches an inventory without an update time', () => {
    const catalog = [{ ...native, updated: '1970-01-01T00:00:00+00:00' }];
    expect(investigate([row], catalog).assessment.state).toBe('observed');
    expect(investigate([], catalog).assessment.state).toBe('no_observations_complete');
});

test.each([null, [], [{ ...native, updated: 'malformed' }], [{ ...native, updated: window.windowEnd }]])('missing or changed identity cannot establish inactivity', catalog => {
    expect(investigate([], catalog).assessment.state).toBe('unverified');
});

test.each(['skippedCount', 'failedCount', 'unknown'])('attempt with %s is neither success nor a clean zero', outcome => {
    const result = investigate([{ ...row, successfulCount: 0, [outcome]: 1 }]);
    expect(result.assessment.state).toBe('attempted');
    expect(result.selected).toMatchObject({ healthStatus: 'unknown', lastUsed: null, abandonmentConfidence: 40 });
    expect(result.roots.rootCount).toBe(0);
    expect(result.report.readiness).not.toBe('eligible_for_change_planning');
});

test('mixed jobs use the last successful time, not the last attempt; contradictory counts block planning', () => {
    const mixed = investigate([{ ...row, lastSuccessful: window.lastSuccessful, observationCount: 2, failedCount: 1 }]);
    expect(mixed.selected.lastUsed).toEqual(window.lastSuccessful);
    expect(mixed.roots.rootCount).toBe(1);
    expect(mixed.assessment.detail).toContain('1 failed');
    const conflict = investigate([{ ...row, skippedCount: 1 }]);
    expect(conflict.assessment.state).toBe('conflict');
    expect(conflict.report.readiness).not.toBe('eligible_for_change_planning');
    expect(conflict.roots.rootCount).toBe(0);
});
