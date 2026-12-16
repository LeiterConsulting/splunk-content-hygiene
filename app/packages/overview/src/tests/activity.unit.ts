import { accountChoices, activityLimited, activityQuery, activitySummary, buildActivity } from '../services/activity';
import { USER_USAGE_ROW_CAP } from '../services/userUsage';
import { accountEvidence, indexOwnership } from '../services/accountEvidence';
import { object } from './milestoneFixtures';

const apps = ['one', 'two'];
const end = Date.parse('2026-12-09T12:00:00Z') / 1000;
const start = end - 30 * 86400;
const day = Date.parse('2026-12-07T00:00:00Z') / 1000;
const objects = apps.map(app => ({ ...object(app, 'Report'), app, canonicalName: 'same' }));
const catalogs = new Map(objects.map(o => [o.app, [{ app: o.app, owner: o.owner, name: o.canonicalName, sharing: 'app' }]]));
const job = { kind: 'scheduled_jobs', day, first_seen: day + 30, last_seen: day + 60, account: 'observed', hits: 2,
    seen_app: apps[0], content_name: 'same' };
const directory = { readAt: new Date(end * 1000).toISOString(), accounts: new Map(), roles: new Map([['observed', ['role-a', 'role-b']],
    ['other', ['role-a']], ['not-observed', ['role-a', 'unseen']]]) };
const build = (results: Array<Record<string, unknown>>, current = catalogs) => buildActivity(apps, 'scan-fixture', 30, end, objects, null,
    [{ kind: 'saved_search_execution', catalogs: current, telemetry: { results } }], directory);

test('uses a bounded fixed job search with no actor filter or returned job IDs', () => {
    const query = activityQuery('saved_search_execution', apps, start, end);
    expect(query).toContain('app IN ("one","two")');
    expect(query).toContain('by job seen_app content_name');
    expect(query).toContain('head 4001');
    expect(query.split('\n').at(-1)).not.toMatch(/job|sid|user|_raw/);
    [[], ['a','A'], ['bad"| inputlookup foo'], ['1','2','3','4']].forEach(invalid =>
        expect(() => activityQuery('dashboard_view', invalid, start, end)).toThrow('Invalid app'));
});

test('same name in different apps stays distinct, overlapping roles never multiply jobs', () => {
    const report = build([job, { ...job, account: 'other' }, { ...job, kind: 'unverified_jobs', seen_app: 'two' }]);
    expect(report.assignments.get('not-observed')).toEqual(['role-a', 'unseen']);
    expect(report.members.get('role-a')).toBe(3);
    expect(report.members.get('unseen')).toBe(1);
    const result = activitySummary(report, 'role', 'role-a');
    expect(result.accounts).toBe(2);
    expect(result.apps).toBe(2);
    expect(result.objects.map(o => [o.objectId, o.accounts.size])).toEqual([['one', 2], ['two', 1]]);
    expect(result.weeks[0]).toMatchObject({ partial: true, counts: { scheduled_jobs: 4, unverified_jobs: 2 } });
    expect(activitySummary(report, 'account', 'observed').weeks[0].counts.scheduled_jobs).toBe(2);
    expect(activitySummary(report, 'role', 'role-a', 'two').weeks[0].counts.scheduled_jobs).toBe(0);
});

test('gaps and duplicates are not attributed to another object or time', () => {
    const report = build([job, job, { ...job, seen_app: 'elsewhere' }, { ...job, seen_app: 'two', last_seen: end },
        { ...job, day: day + 1 }, { ...job, kind: 'dashboard_requests' }, { ...job, content_name: 'absent' }]);
    expect(report).toMatchObject({ rows: [], omitted: 7, unmatched: 1 });
    expect(report.sources.every(s => s.coverage === 'unavailable')).toBe(true);
    expect(build([job], new Map()).missing).toHaveLength(2);
});

test('a busier account cannot remove a role when the oldest observation falls past the daily row limit', () => {
    const newer = Array.from({ length: USER_USAGE_ROW_CAP }, (_, i) => ({
        ...job, account: `newer-${i}`, last_seen: day + 90,
    }));
    const last = { ...job, account: 'not-observed' };
    const check = (rows: typeof newer) => buildActivity(['one'], 'scan-fixture', 30, end, objects, null,
        [{ kind: 'saved_search_execution', catalogs, telemetry: { results: rows } }], directory, false,
        [{ name: 'unseen', imports: [] }, { name: 'role-a', imports: [] }, { name: 'role-b', imports: [] }]);
    const full = check([...newer.slice(1), last]);
    expect(full.limited).toBe(false);
    expect(activitySummary(full, 'role', 'unseen').accounts).toBe(1);
    const clipped = check([...newer, last]);
    expect(clipped.limited).toBe(true);
    expect(activityLimited(clipped)).toBe(true);
    expect(clipped.members.get('unseen')).toBe(1);
    const summary = activitySummary(clipped, 'role', 'unseen');
    expect(summary.role?.members.get('not-observed')?.last).toBeNull();
    expect(summary.objects).toHaveLength(0);
});

test('a successful login is independent of lock state, direct assignment and activity', () => {
    expect(accountEvidence({ 'locked-out': true, roles: ['role', 'role'], last_successful_login: start - 10 }, end))
        .toEqual({ locked: true, assigned: ['role'], lastLogin: start - 10 });
    expect(accountEvidence({ 'locked-out': false, roles: [] }, end)).toEqual({ locked: false, assigned: [], lastLogin: null });
    [undefined, -1, 0, end + 1, NaN, end * 1000, String(end), true].forEach(value => {
        expect(accountEvidence({ 'locked-out': 'false', roles: ['*'], last_successful_login: value }, end))
            .toEqual({ locked: null, assigned: null, lastLogin: null });
    });
});

test('an import-only role survives cycles and diamonds; count every member and job once', () => {
    const roles = [{ name: 'reader', imports: ['role-a'] }, { name: 'role-a', imports: ['middle'] },
        { name: 'role-b', imports: ['reader'] }, { name: 'middle', imports: ['reader'] },
        { name: 'unseen', imports: [] }, { name: 'empty', imports: [] }];
    const inputs = [{ kind: 'saved_search_execution' as const, catalogs, telemetry: { results: [job] } }];
    const report = buildActivity(['one'], 'scan-fixture', 30, end, objects, null, inputs, directory, false, roles);
    const result = activitySummary(report, 'role', 'reader');
    expect(result.role).toMatchObject({ incomplete: false, directCount: 0, additional: 3 });
    expect(result.role?.members.get('observed')).toMatchObject({ via: ['role-a', 'role-b'], direct: false,
        counts: { scheduled_jobs: 2 }, last: job.last_seen });
    expect(result.totals.scheduled_jobs).toBe(2);
    expect(result.accounts).toBe(1);
    expect(result.objects[0].accounts.size).toBe(1);
    expect(result.weeks[0].counts.scheduled_jobs).toBe(2);
    expect(report.members.has('empty')).toBe(true);
    expect(activitySummary(report, 'role', 'empty').role?.members.size).toBe(0);
    expect(activitySummary(report, 'role', 'role-a').role).toMatchObject({ directCount: 3, additional: 0 });
    const cross = buildActivity(apps, 'scan-fixture', 30, end, objects, null, inputs, directory, false, roles);
    expect(activitySummary(cross, 'role', 'reader').accounts).toBe(0);
    const partial = buildActivity(['one'], 'scan-fixture', 30, end, objects, null, inputs, directory, false,
        [{ name: 'role-a', imports: null }, { name: 'role-b', imports: ['missing'] }]);
    expect(activitySummary(partial, 'role', 'role-a').role).toMatchObject({ incomplete: true, directCount: 3 });
});

test('owner, directory and actor selections stay distinct, scoped and case exact', () => {
    const report = build([job]);
    report.directory.set('Observed', accountEvidence(undefined, end));
    report.directory.set('reviewer', accountEvidence({ roles: ['role-a'] }, end));
    const { names, observed } = accountChoices(report);
    expect(names).toEqual(['Observed', 'observed', 'reviewer']);
    expect([...observed]).toEqual(['observed']);
    expect(report.ownership.get('reviewer')).toHaveLength(2);
    expect(report.ownership.has('observed')).toBe(false);
    expect(activitySummary(report, 'account', 'reviewer').objects).toHaveLength(0);
    expect(activitySummary(report, 'account', 'Observed').totals.scheduled_jobs).toBe(0);
    expect(activitySummary(report, 'account', 'observed').totals.scheduled_jobs).toBe(2);
    expect([...indexOwnership([{ ...objects[0], owner: 'system' }, { ...objects[0], owner: 'nobody' },
        { ...objects[0], inventoryScanId: 'old' }, { ...objects[0], sharing: 'user' }, objects[1]],
    ['one'], 'scan-fixture')]).toEqual([]);
});
