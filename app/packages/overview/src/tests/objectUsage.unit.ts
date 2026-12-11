import { buildObjectUsage, objectUsageQuery, objectUsageStart, objectUsageType, usageWeeks, USAGE_WEEK } from '../services/objectUsage';
import { object } from './milestoneFixtures';

const saved = { ...object('Example report', 'Report'), owner: null };
const scope = { object: saved, scanId: 'scan-example', scanCompletedAt: '2026-12-07T00:00:00Z' };
const catalog = [{ name: saved.canonicalName, app: saved.app, owner: 'nobody', sharing: 'app' }];
const monday = Date.parse('2026-12-07T00:00:00Z') / 1000;
const end = monday + USAGE_WEEK;
const start = end - 30 * 86400;
const observed = { kind: 'scheduled_jobs', week: String(monday), hits: '6', last_seen: String(monday + 300), account: 'fixture-account' };

test('withholds ambiguous private/exported names and a later definition', () => {
    expect(objectUsageStart(scope, catalog, start)).toBe(start);
    expect(() => objectUsageStart(scope, [...catalog, { ...catalog[0], sharing: 'user' }], start)).toThrow('exact shared object');
    expect(() => objectUsageStart(scope, [...catalog, { ...catalog[0], app: 'other', sharing: 'global' }], start)).toThrow('exact shared object');
    expect(() => objectUsageStart(scope, [{ ...catalog[0], updated: '2026-12-08T00:00:00Z' }], start)).toThrow('definition timestamp');
    expect(objectUsageType({ ...saved, sharing: 'user' })).toBeNull();
    expect(objectUsageType(object('Example macro'))).toBeNull();
});

test('scopes the fixed search, deduplicates by job before bucketing, and returns no raw IDs', () => {
    const query = objectUsageQuery({ ...saved, canonicalName: 'Example "quoted" | name*' }, start);
    expect(query).toContain('savedsearch_name="Example \\"quoted\\" | name*"');
    expect(query).toContain('sourcetype=scheduler app="example"');
    expect(query).toContain('status=success');
    expect(query.indexOf('by job')).toBeLessThan(query.indexOf('by kind account week'));
    expect(query.split('\n').at(-1)).toBe('| fields kind account week hits last_seen stream first last');
    expect(() => objectUsageQuery({ ...saved, canonicalName: 'new\nline' }, start)).toThrow('Invalid usage scope');
});

test('keeps scheduled and unverified activity separate and omits unrelated directory accounts', () => {
    const report = buildObjectUsage(scope, 30, end, start, { results: [observed, { ...observed, kind: 'unverified_jobs', hits: '2' },
        { ...observed, kind: 'unverified_jobs', account: 'missing-from-directory' }] },
    { readAt: new Date(end * 1000).toISOString(), roles: new Map([['fixture-account', ['power', 'user']], ['unrelated-account', ['admin']]]) });
    expect(report.rows.map(row => [row.kind, row.count])).toEqual([['scheduled_jobs', 6], ['unverified_jobs', 2], ['unverified_jobs', 6]]);
    expect(report.currentRoles).toEqual([{ account: 'fixture-account', roles: ['power', 'user'] }]);
    expect(report.sources.every(source => source.first === null)).toBe(true);
});

test('discards ambiguous or out-of-window rows and keeps unavailable weeks distinct from zero', () => {
    const report = buildObjectUsage(scope, 30, end, start, { results: [observed, observed, { ...observed, last_seen: String(end) }] }, null);
    expect(report.rows).toEqual([]);
    expect(report.limited).toBe(true);
    expect(usageWeeks(start, end).at(-1)).toEqual({ week: monday, partial: false });
    expect(usageWeeks(start, end).at(0)?.partial).toBe(true);
    expect(usageWeeks(end - 180 * 86400, end).length).toBeLessThanOrEqual(27);
});
