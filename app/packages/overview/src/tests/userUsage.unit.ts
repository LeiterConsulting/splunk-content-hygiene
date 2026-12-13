import { buildUserUsage, userUsageQuery, USER_USAGE_ROW_CAP } from '../services/userUsage';
import type { UsageCatalog } from '../services/userUsage';
import { object } from './milestoneFixtures';

const app = 'example';
const start = '2026-11-11T00:00:00.000Z';
const end = '2026-12-11T00:00:00.000Z';
const epoch = (value: string): number => Date.parse(value) / 1000;
const dashboard = { ...object('dash','Dashboard'), canonicalName: 'dash', sharing: 'app', owner: 'owner' };
const catalog: UsageCatalog = [{ name: 'dash', app, sharing: 'app', owner: 'owner' }];
const row = (account: string) => ({ kind: 'activity', activity_app: app, activity_name: 'dash', activity_user: account,
    hits: '3', firstHit: epoch(start), seen: epoch(end) - 10, raw: 'not exposed' });
const span = { kind: 'coverage', events: 800, hours: 720, first: epoch(start), last: epoch(end) - 1 };

test('joins exact shared identities, keeps role assignments current, and returns only minimal evidence', () => {
    const report = buildUserUsage(app, 'scan-current', 30, start, end, [dashboard], new Map([['known', ['power', 'user']]]), end,
        [{ kind: 'dashboard_view', catalog, telemetry: { results: [row('known'), row('unmapped'), span] } }]);
    expect(report.sources[0].coverage).toBe('complete');
    expect(report.users).toEqual([
        { account: 'known', roles: ['power', 'user'], activity: [{ objectId: dashboard.objectId, name: dashboard.name, kind: 'dashboard_view', count: 3, lastObserved: '2026-12-10T23:59:50.000Z' }] },
        { account: 'unmapped', roles: null, activity: [{ objectId: dashboard.objectId, name: dashboard.name, kind: 'dashboard_view', count: 3, lastObserved: '2026-12-10T23:59:50.000Z' }] },
    ]);
    expect(JSON.stringify(report)).not.toContain('not exposed');
});

test('withholds private shadows, exported conflicts, mixed object versions, duplicates and case guesses', () => {
    const reports = [
        { objects: [dashboard], catalog: [...catalog, { ...catalog[0], sharing: 'user', owner: 'private' }], rows: [row('known')] },
        { objects: [dashboard], catalog: [...catalog, { ...catalog[0], app: 'elsewhere', sharing: 'global' }], rows: [row('known')] },
        { objects: [{ ...dashboard, updated: '2026-11-12T00:00:00Z' }], catalog, rows: [row('known')] },
        { objects: [dashboard], catalog, rows: [{ ...row('known'), activity_name: 'Dash' }] },
        { objects: [dashboard], catalog, rows: [row('known'), row('known')] },
    ];
    reports.forEach(data => {
        const report = buildUserUsage(app, 'scan-current', 30, start, end, data.objects, null, null,
            [{ kind: 'dashboard_view', catalog: data.catalog, telemetry: { results: [...data.rows, span] } }]);
        expect(report.users).toEqual([]);
        expect(report.sources[0]).toMatchObject({ coverage: 'partial', omittedRows: data.rows.length });
    });
});

test('an internal gap limits the source, not the positive activity returned in memory', () => {
    const report = buildUserUsage(app, 'scan-current', 30, start, end, [dashboard], null, null,
        [{ kind: 'dashboard_view', catalog, telemetry: { results: [row('known'), { ...span, hours: 719 }] } }]);
    expect(report.sources[0]).toMatchObject({ coveredHours: 719, coverage: 'partial' });
    expect(report.users[0].activity[0].count).toBe(3);
});

test('matches the inventory owner normalization used for app-owned objects', () => {
    const match = buildUserUsage(app, 'scan-current', 30, start, end, [{ ...dashboard, owner: null }], null, null,
        [{ kind: 'dashboard_view', catalog: [{ ...catalog[0], owner: 'nobody' }], telemetry: { results: [row('known'), span] } }]);
    expect(match.users).toHaveLength(1);
});

test('reports blocked or capped sources separately; scopes the fixed read and rejects unsafe identifiers', () => {
    const report = buildUserUsage(app, 'scan-current', 30, start, end, [dashboard], null, null, [
        { kind: 'dashboard_view', catalog, telemetry: { results: [...Array.from({ length: USER_USAGE_ROW_CAP }, (_, i) => row(`account-${i}`)), span] } },
        { kind: 'saved_search_execution', catalog: null, telemetry: null },
    ]);
    expect(report.sources.map(source => source.coverage)).toEqual(['partial', 'unavailable']);
    expect(userUsageQuery('dashboard_view', app, epoch(start), epoch(end))).toContain('method=GET status=200');
    expect(userUsageQuery('saved_search_execution', app, epoch(start), epoch(end))).toContain('by activity_app activity_name activity_user job');
    expect(userUsageQuery('saved_search_execution', app, epoch(start), epoch(end))).toContain('activity_app="example"');
    expect(() => userUsageQuery('dashboard_view', 'app" | rest', epoch(start), epoch(end))).toThrow('Unsupported app');
});
