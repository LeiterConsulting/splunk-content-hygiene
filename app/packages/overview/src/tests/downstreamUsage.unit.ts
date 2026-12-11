import { buildDependencyIndex } from '../services/dependencyGraph';
import { DOWNSTREAM_LIMIT, planDownstream, downstreamQuery, parseDownstream } from '../services/downstreamUsage';
import { analyzeRemovalImpact } from '../services/removalImpact';
import { edge, object, snapshot } from './milestoneFixtures';

const root = object('Root macro');
const dash = object('Panel', 'Dashboard');
const report = object('Recurring report', 'Report');
const scope = { object: root, scanId: 'scan-fixture', scanCompletedAt: null };
const monday = Date.parse('2026-12-07T00:00:00Z') / 1000;
const start = monday - 86400;
const end = monday + 86400;

test('uses a contiguous saved inbound path, excludes membership and keeps potential paths distinct', () => {
    const helper = object('Helper'); const member = object('Member', 'Dashboard'); const invalid = object('Unresolved', 'Dashboard');
    const objects = [root, dash, report, helper, member, invalid];
    const edges = [edge(dash.objectId, helper.objectId), edge(helper.objectId, root.objectId),
        edge(report.objectId, root.objectId, 'may_use_lookup'), edge(member.objectId, root.objectId, 'belongs_to'),
        { ...edge(invalid.objectId, root.objectId), resolved: false }];
    const analysis = analyzeRemovalImpact(root, objects, edges, [], snapshot(objects, edges).scan);
    const plan = planDownstream(scope, analysis, buildDependencyIndex(objects, edges));
    expect(plan.candidates.map(row => [row.object.objectId, row.path.pathObjectIds, row.potential])).toEqual([
        [dash.objectId, [dash.objectId, helper.objectId, root.objectId], false],
        [report.objectId, [report.objectId, root.objectId], true],
    ]);
    expect(plan.excluded).toBe(3);
    expect(planDownstream({ ...scope, scanId: 'scan-other' }, analysis, buildDependencyIndex(objects, edges)).eligible).toBe(0);
});

test('bounds large graphs and withholds names that collide by case', () => {
    const dependents = Array.from({ length: 28 }, (_, i) => object(`Dashboard ${i}`, 'Dashboard'));
    const collision = { ...object('Collision', 'Dashboard'), canonicalName: 'dashboard 0' };
    const all = [...dependents, collision];
    const objects = [root, ...all];
    const edges = all.map(item => edge(item.objectId, root.objectId));
    const plan = planDownstream(scope, analyzeRemovalImpact(root, objects, edges, [], snapshot(objects, edges).scan), buildDependencyIndex(objects, edges));
    expect(plan.eligible).toBe(27);
    expect(plan.candidates).toHaveLength(DOWNSTREAM_LIMIT);
    expect(plan.excluded).toBe(2);
});

test('returns counts only, deduplicates scheduler and audit by scoped job, and rejects malformed rows', () => {
    const verified = [{ scope: { ...scope, object: report }, slot: 0, notBefore: start }];
    const query = downstreamQuery('saved_search_execution', verified);
    expect(query).toContain('seen_app="example" AND seen_name="Recurring report"');
    expect(query).toContain('by slot job');
    expect(query).toContain('status=success');
    expect(query.split('\n').at(-1)).toBe('| fields slot kind week hits stream first last');
    expect(query).not.toMatch(/\b(user|account|roles)\b/);
    const valid = { slot: '0', kind: 'scheduled_jobs', week: String(monday), hits: '4' };
    const parsed = parseDownstream('saved_search_execution', verified, { results: [valid, { ...valid, slot: '9' },
        { ...valid, kind: 'unverified_jobs' }, { ...valid, kind: 'unverified_jobs' },
        { kind: 'source', stream: 'scheduler', first: start, last: end - 1 }] }, start, end);
    expect(parsed.objects[0].weeks).toEqual([{ week: monday, kind: 'scheduled_jobs', count: 4 }]);
    expect(parsed.limited).toBe(true);
});
