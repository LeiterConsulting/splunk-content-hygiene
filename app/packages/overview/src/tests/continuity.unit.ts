import { planContinuity } from '../services/continuity';
import { DOWNSTREAM_LIMIT } from '../services/downstreamUsage';
import { edge, now, object, snapshot } from './milestoneFixtures';

const scope = { account: 'reviewer', app: 'example', days: 30 as const, end: now / 1000, scanId: 'scan-fixture' };
const updated = '2026-10-01T12:00:00Z';
const owned = { ...object('task', 'Report'), scheduled: true, updated };
const dependent = { ...object('view', 'Dashboard'), owner: 'other', updated };
const search = { ...owned, sharing: 'app', disabled: false };
const dashboard = { name: dependent.name, owner: dependent.owner, app: dependent.app, updated, sharing: 'app' };
const catalogs = { searches: [search], dashboards: [dashboard] };

test('checks another account’s dependent once across roots, retains the saved path and separates jobs from attempts', () => {
    const via = { ...object('via'), owner: 'other' };
    const data = snapshot([object('root'), owned, via, dependent], [
        edge('view', 'via'), edge('via', 'root'), edge('root', 'via'), { ...edge('view', 'task'), confidence: 'low' },
    ]);
    const original = JSON.stringify(data);
    const plan = planContinuity(scope, data, catalogs);
    expect(plan.verified.map(v => v.scope.object.objectId)).toEqual(['task', 'view']);
    expect(plan.verified[0].notBefore).toBe(Date.parse(updated) / 1000);
    const result = plan.finish([
        { objectId: 'task', status: 'read', weeks: [{ week: 1, kind: 'unverified_jobs', count: 7 }] },
        { objectId: 'view', status: 'read', weeks: [{ week: 1, kind: 'dashboard_requests', count: 4 }] },
    ], false);
    expect(result).toMatchObject({ activeDependents: 1, checked: 2, owned: 2, rows: [
        { schedule: 'enabled', current: 'confirmed', paths: [{ potential: true, via: [] }] },
        { schedule: 'na', current: 'scan_only', paths: [{ potential: false, via: ['via'] }] },
    ] });
    expect(JSON.stringify(data)).toEqual(original);
});

test('unverified-origin jobs alone never count as observed dependent use', () => {
    const data = snapshot([owned, object('root')], [edge('task', 'root')]);
    const result = planContinuity(scope, data, catalogs).finish([
        { objectId: 'task', status: 'read', weeks: [{ week: 1, kind: 'unverified_jobs', count: 10 }] },
    ], false);
    expect(result.activeDependents).toBe(0);
    expect(result.rows[1].paths[0].activity?.weeks).toHaveLength(1);
});
test.each([
    { patch: { scheduled: false }, current: 'confirmed', schedule: 'off' },
    { patch: { disabled: true }, current: 'confirmed', schedule: 'disabled' },
    { patch: { disabled: undefined }, current: 'confirmed', schedule: 'unknown' },
    { patch: { updated: '2026-10-02T00:00:00Z' }, current: 'confirmed', schedule: 'enabled' },
    { patch: { owner: 'replacement' }, current: 'changed_owner', schedule: 'enabled' },
    { patch: { sharing: 'user' }, current: 'unverified', schedule: 'unknown' },
])('checks live schedules and ownership without transferring old execution evidence: $patch', ({ patch, current, schedule }) => {
    const plan = planContinuity(scope, snapshot([owned]), { dashboards: null, searches: [{ ...search, ...patch }] });
    expect(plan.verified).toHaveLength(0);
    expect(plan.finish([], false)).toMatchObject({ missingCatalogs: 1, rows: [{ current, schedule, savedSchedule: true }] });
});
test('exposes additional live schedules separately and fails closed on ambiguous and private entries', () => {
    const plan = planContinuity(scope, snapshot([owned, { ...object('private'), sharing: 'user' }]), {
        dashboards: [], searches: [search, { ...search, name: 'TASK', sharing: 'user' }, { ...search, name: 'new' }],
    });
    expect(plan.finish([], false)).toMatchObject({ additional: 1, additionalSchedules: ['new'], owned: 1,
        checked: 0, rows: [{ current: 'unverified', schedule: 'unknown' }] });
    const dup = planContinuity(scope, snapshot([owned, { ...owned, objectId: 'different' }]), catalogs);
    expect(dup.verified).toEqual([]);
    expect(dup.finish([], false).rows.every(r => r.current === 'unverified')).toBe(true);
});
test('excludes foreign, private, ambiguous and unresolved edges and non-content relationships', () => {
    const duplicate = edge('view', 'task');
    const plan = planContinuity(scope, snapshot([owned, dependent, { ...dependent, objectId: 'other', app: 'other' },
        { ...dependent, objectId: 'private', sharing: 'user' }], [duplicate, duplicate, edge('private', 'task'),
        edge('other', 'task'), { ...edge('view', 'task', 'ref'), resolved: false }, edge('view', 'task', 'owned_by')]), catalogs);
    expect(plan.finish([], false)).toMatchObject({ skippedEdges: 5, rows: [{ paths: [] }] });
});
test('limits roots, hops and queries, including when catalogs are unavailable', () => {
    const tasks = Array.from({ length: 51 }, (_, i) => ({ ...owned, objectId: String(i), name: String(i), canonicalName: String(i) }));
    const plan = planContinuity(scope, snapshot(tasks), { dashboards: [], searches: tasks.map(o => ({ ...search, name: o.name })) });
    expect(plan.verified).toHaveLength(DOWNSTREAM_LIMIT);
    expect(plan.finish([], false)).toMatchObject({ owned: 51, unchecked: 50 - DOWNSTREAM_LIMIT, graphLimited: true, activityLimited: true });
    const chain = ['a', 'b', 'c'].map(id => ({ ...object(id), owner: 'other' }));
    const data = snapshot([owned, ...chain, dependent], [edge('a', 'task'), edge('b', 'a'), edge('c', 'b'), edge('view', 'c')]);
    expect(planContinuity(scope, data, { dashboards: null, searches: null }).finish([], false))
        .toMatchObject({ missingCatalogs: 2, graphLimited: true, rows: [{ paths: [], schedule: 'unknown' }] });
});
test('rejects stale and incomplete inventory rather than substituting another scan', () => {
    expect(() => planContinuity(scope, snapshot([{ ...owned, inventoryScanId: 'scan-other' }]), catalogs)).toThrow();
    expect(() => planContinuity(scope, { ...snapshot([owned]), edges: [edge('x', 'task')] }, catalogs)).toThrow();
});
