import { compareAccess, roleNames } from '../services/entitlements';
import { activityQuery } from '../services/activity';
import { aggregateUsageQuery } from '../services/aggregateUsage';
import { downstreamQuery } from '../services/downstreamUsage';
import { userUsageQuery } from '../services/userUsage';
import { buildObjectUsage, objectUsageQuery } from '../services/objectUsage';
import { object } from './milestoneFixtures';

const scope = { object: object('Fixture report', 'Report'), scanId: 'scan-example', scanCompletedAt: null };
const week = Date.parse('2026-12-07T00:00:00Z') / 1000;
const end = week + 86400;
const start = end - 30 * 86400;
const account = 'fixture-operator';
const event = { kind: 'scheduled_jobs', week, hits: 4, last_seen: week + 60, account };
const source = { kind: 'source', first: start + 10, last: end - 200, events: 1500, hours: '720' };
const evidence = { results: [event, { ...event, kind: 'unverified_jobs', hits: 2 },
    { ...event, account: 'past-only' }, { ...source, stream: 'scheduler' }, { ...source, stream: 'audit' }] };
const usage = buildObjectUsage(scope, 30, end, start, evidence, null);
const rules = { object: ['reader'], app: ['app-reader'], disabled: false };
const role = (name: string, imports: string[] = [], bypass = false) => ({ name, imports, bypass });
const roles = [role('reader', ['staff']), role('app-reader'), role('staff', ['team', 'second']),
    role('team', ['reader']), role('second', ['team']), role('privileged', [], true), role('inheritor', ['privileged'])];
const user = (name: string, ...assigned: string[]) => ({ name, assigned, locked: false });
const directory = [user(account, 'staff', 'app-reader'), user('direct', 'reader', 'app-reader', 'team'), user('app-only', 'app-reader')];

test('every legacy audit consumer rejects names extracted from the investigation SPL before counting jobs', () => {
    const kind = 'saved_search_execution';
    const queries = [objectUsageQuery(scope.object, start, { start, end }), objectUsageQuery(scope.object, start),
        activityQuery(kind, ['example'], start, end), aggregateUsageQuery(kind, start, end),
        userUsageQuery(kind, 'example', start, end), downstreamQuery(kind, [{ scope, slot: 0, notBefore: start }])];
    queries.forEach(query => {
        const guard = query.indexOf('mvcount(savedsearch_name)=1 AND NOT match(coalesce(mvjoin(search');
        expect(guard).toBeGreaterThan(0);
        expect(guard).toBeLessThan(query.indexOf('| stats'));
        expect(query).toContain('(?i)savedsearch_name[[:space:]]*=');
        expect(query).toContain('where sourcetype="scheduler" OR');
    });
});

test('proves both grants, takes a shortest path through a cycle, and distinguishes observation from access', () => {
    const report = compareAccess(usage, evidence, rules, directory, roles);
    expect(report.activity).toBe('available');
    expect(report.directorySize).toBe(3);
    expect(report.rows).toHaveLength(4);
    expect(report.rows.find(row => row.account === account)).toMatchObject({ match: true,
        object: { kind: 'inherited', path: ['staff', 'team', 'reader'] }, app: { kind: 'direct', path: ['app-reader'] },
        counts: { scheduled_jobs: 4, unverified_jobs: 2 } });
    expect(report.rows.find(row => row.account === 'past-only')).toMatchObject({ match: false, assigned: null, last: week + 60 });
    expect(report.rows.find(row => row.account === 'direct')).toMatchObject({ object: { kind: 'direct' }, last: null });
    expect(report.rows.find(row => row.account === 'app-only')).toMatchObject({ match: false, object: null });
    expect(report.rolePaths.find(r => r.role === 'inheritor')?.object).toEqual({ kind: 'administrative', path: ['inheritor', 'privileged'] });
});

test('wildcards do not fill gaps in account, role, rule or app evidence', () => {
    const all = { object: ['*'], app: ['*'], disabled: false };
    const users = [user('yes', 'team'), { ...user('locked', 'team'), locked: true }, user('unknown', 'absent')];
    const report = compareAccess(usage, evidence, all, users, roles);
    expect(report.rows.filter(r => r.match).map(r => r.account)).toEqual(['yes']);
    expect(report.graphIncomplete).toBe(true);
    expect(compareAccess(usage, evidence, all, null, roles).directorySize).toBeNull();
    expect(compareAccess(usage, evidence, all, users, null).rolesAvailable).toBe(false);
    [{ ...all, object: null }, { ...all, app: null }, { ...all, disabled: true }, { ...all, disabled: null }].forEach(rule => {
        expect(compareAccess(usage, evidence, rule, users, roles).rows.some(row => row.match)).toBe(false);
    });
    expect(roleNames(['*'])).toBeNull();
    expect(roleNames(['*'], true)).toEqual(['*']);
    expect(roleNames(['reader', 5])).toBeNull();
    expect(roleNames('reader')).toBeNull();
});
test('stops at the role traversal bound without inferring a negative', () => {
    const chain = Array.from({ length: 33 }, (_, i) => role(String(i), i ? [String(i - 1)] : []));
    const result = compareAccess(usage, evidence, { ...rules, object: ['0'], app: ['*'] }, [user('deep', '32')], chain);
    expect(result.graphIncomplete).toBe(true);
    expect(result.rows.find(r => r.account === 'deep')?.object).toBeNull();
});

test('retains access during telemetry failure, warns about missing hours and bounds both sources', () => {
    const failed = compareAccess(buildObjectUsage(scope, 30, end, start, {}, null), null, rules, directory, roles);
    expect(failed.activity).toBe('unavailable');
    expect(failed.rows.filter(r => r.match)).toHaveLength(2);
    expect(compareAccess(usage, { results: evidence.results.slice(0, -1) }, rules, directory, roles).activity).toBe('limited');
    const spl = objectUsageQuery(scope.object, start, { start, end });
    expect(spl.match(/tstats count/g)).toHaveLength(2);
    expect(spl).toContain('hours events');
    expect(spl).not.toContain(account);
});
