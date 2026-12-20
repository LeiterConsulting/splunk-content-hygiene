import { buildActivity } from '../services/activity';
import { activePair, compareRoleImpact, type ImpactInputs } from '../services/roleImpact';
import { now, object, snapshot } from './milestoneFixtures';

const end = now / 1000;
const updated = '2026-10-01T00:00:00Z';
const view = { ...object('view', 'Dashboard'), updated };
const data = snapshot([view]);
const rule = { name: 'view', app: 'example', owner: 'reviewer', sharing: 'app', updated, readRoles: ['reader'] };
const report = buildActivity(['example'], data.scan.scanId, 30, end, data.objects, data.scan.completedAt, [], null);
const role = (name: string, imports: string[] = [], bypass = false) => ({ name, imports, bypass });
const user = (...assigned: string[]) => ({ name: 'member', assigned, locked: false });
const input = { directory: [user('team', 'app')], roles: [role('team', ['reader']), role('reader'), role('app')],
    appRead: ['app'], disabled: false, dashboards: [rule], searches: [] };
const check = (patch: Partial<ImpactInputs> = {}, selected = 'reader') =>
    compareRoleImpact(report, selected, data, { ...input, ...patch });

test('app and object can have different grants; excluding a role severs imports as well as assignments', () => {
    const original = JSON.stringify(input);
    expect(check()).toMatchObject({ members: 1, direct: 0, pairs: [{ status: 'potential', membership: ['team', 'reader'],
        current: { object: { path: ['team', 'reader'] }, app: { path: ['app'] } },
        remaining: { object: null, app: { path: ['app'] } } }] });
    expect(check({}, 'app').pairs[0]).toMatchObject({ status: 'potential', remaining: { app: null, object: { path: ['team', 'reader'] } } });
    expect(JSON.stringify(input)).toEqual(original);
});

test('a longer independent route survives the shortest grant, even with cycles and direct plus inherited membership', () => {
    const result = check({ directory: [user('team', 'reader', 'app')],
        roles: [role('team', ['reader', 'bridge']), role('reader'), role('app'), role('bridge', ['backup']), role('backup', ['bridge'])],
        dashboards: [{ ...rule, readRoles: ['reader', 'backup'] }] });
    expect(result).toMatchObject({ members: 1, direct: 1, pairs: [{ status: 'alternative',
        through: { object: { path: ['reader'] } }, remaining: { object: { path: ['team', 'bridge', 'backup'] } } }] });
});

test('handles wildcard and administrative grants independently of selected role', () => {
    const wildcard = { ...rule, readRoles: ['*'] };
    expect(check({ dashboards: [wildcard], appRead: ['*'] }).pairs[0])
        .toMatchObject({ status: 'independent', remaining: { app: { kind: 'everyone' } } });
    expect(check({ dashboards: [wildcard], appRead: ['*'], directory: [user('reader')] }).pairs[0].status).toBe('unknown');
    expect(check({ roles: [...input.roles, role('super', [], true)], directory: [user('reader', 'super')] }).pairs[0])
        .toMatchObject({ status: 'alternative', remaining: { object: { kind: 'administrative' }, app: { kind: 'administrative' } } });
});

test('missing imports, unknown capabilities, shadowed names, lock and unavailable rules cannot establish potential loss', () => {
    const cases: Partial<ImpactInputs>[] = [{ roles: [...input.roles, role('missing', ['hidden'])] },
        { roles: [...input.roles, { ...role('partial'), bypass: null }] }, { directory: [{ ...user('reader', 'app'), locked: null }] },
        { directory: [{ ...user('reader', 'app'), locked: true }] }, { appRead: null }, { disabled: null }, { disabled: true },
        { dashboards: [rule, { ...rule, sharing: 'user' }] }, { dashboards: null }, { dashboards: [{ ...rule, owner: 'different' }] }];
    cases.forEach(patch => expect(check(patch).pairs[0].status).toEqual('unknown'));
    expect(check({ directory: [] })).toMatchObject({ members: 0, pairs: [], grants: [{ path: { kind: 'direct' } }] });
    expect(check({ directory: null }).limited.join(' ')).toContain('Directory');
});

test('a missing role on one object does not contaminate the next rule', () => {
    const another = { ...object('a', 'Dashboard'), updated };
    const result = compareRoleImpact(report, 'reader', snapshot([view, another]), { ...input, dashboards: [
        { ...rule, name: 'a', readRoles: ['gone', 'reader'] }, rule] });
    expect(result.pairs.map(p => p.status)).toEqual(['unknown', 'potential']);
});

test('unknown version withholds observations but keeps current listing grants, unverified jobs do not prove observed use', () => {
    const row = { account: 'member', name: view.name, objectId: view.objectId, app: view.app, type: view.objectType, day: 0,
        hits: 7, first: end - 200, last: end - 60, kind: 'unverified_jobs' as const };
    const r = { ...report, rows: [row] };
    const pair = compareRoleImpact(r, 'reader', data, input).pairs[0];
    expect(pair.other).toBe(7);
    expect(activePair(pair)).toBe(false);
    const used = { ...r, rows: [{ ...row, kind: 'dashboard_requests' as const }] };
    expect(activePair(compareRoleImpact(used, 'reader', data, input).pairs[0])).toBe(true);
    ['1970-01-01T00:00:00Z', '2026-10-20T00:00:00Z'].forEach(stamp => {
        expect(compareRoleImpact(used, 'reader', data, { ...input, dashboards: [{ ...rule, updated: stamp }] }).pairs[0])
            .toMatchObject({ status: 'potential', versionVerified: false, requests: 0, last: null });
    });
});

test('large cohorts stop at complete objects and disclose omissions; a different baseline is rejected', () => {
    const objects = Array.from({ length: 60 }, (_, i) => ({ ...object(String(i), 'Dashboard'), updated }));
    const directory = Array.from({ length: 201 }, (_, i) => ({ ...user('reader', 'app'), name: `user-${i}` }));
    const result = compareRoleImpact(report, 'reader', snapshot(objects), { ...input, directory,
        dashboards: objects.map(o => ({ ...rule, name: o.name })) });
    expect(result).toMatchObject({ checkedMembers: 200, checkedObjects: 50 });
    expect(result.pairs).toHaveLength(10000);
    expect(result.limited.join(' ')).toContain('capped');
    expect(() => compareRoleImpact({ ...report, scanId: 'other' }, 'reader', data, input)).toThrow('Inventory');
});
