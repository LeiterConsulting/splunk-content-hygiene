import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SplunkThemeProvider } from '@splunk/themes';
import { buildActivity } from '../services/activity';
import { DashboardAdoption } from '../components/AppAdoption';
import { ActivityPanel } from '../components/ActivityPanel';
import { dashboardInventoryVerified } from '../services/appAdoption';
import { object, snapshot } from './milestoneFixtures';
import type { UsageWindowDays } from '../types';

const day = 86400;
const today = Date.parse('2026-12-20T00:00:00Z') / 1000;
const end = today + 12 * 3600;
const updated = '2025-12-01T00:00:00Z';
const dashboards = ['one', 'two'].map(name => ({ ...object(name, 'Dashboard'), updated }));
const catalog = dashboards.map(({ app, owner, name }) => ({ app, owner, name, sharing: 'app', updated }));
const hit = (ago: number, account: string, name = 'one', hits = 1) => ({
    kind: 'dashboard_requests', seen_app: 'example', content_name: name, account, hits,
    day: today - day * ago, first_seen: today - day * ago, last_seen: today - day * ago + 10,
});
const requests = [hit(29, 'excluded'), hit(28, 'returning-account'), hit(15, 'earlier-account'),
    hit(14, 'returning-account', 'two', 4), hit(1, 'returning-account'), hit(0, 'excluded')];
function load({ days = 30 as UsageWindowDays, rows = requests, native = catalog, saved = dashboards, gaps = 0,
    warning = false, limited = false, apps = ['example'] } = {}) {
    const span = { kind: 'coverage', stream: 'dashboard_view', hours: days * 24 - gaps,
        first: end - days * day + 1, last: end - 1, events: 50000 };
    return buildActivity(apps, 'scan-fixture', days, end, saved, '2026-12-19T00:00:00Z', [
        { kind: 'dashboard_view', catalogs: new Map([['example', native]]), dashboardInventoryVerified: !limited,
            telemetry: { results: [...rows, span], messages: warning ? [{ type: 'WARN' }] : [] } },
        { kind: 'saved_search_execution', catalogs: new Map(), telemetry: null },
    ], null, limited);
}

test('only reconciled dashboard coverage can qualify a partial full scan', () => {
    const scan = { ...snapshot(dashboards).scan, status: 'partial' as const, analysisStatus: 'partial' as const,
        warningCount: 2, warnings: ['Owners: unavailable', 'Dashboards: 3 private object(s) excluded from the shared hygiene inventory.'],
        collectorCounts: { dashboards: 2 }, collectorNativeCounts: { dashboards: 5 }, collectorTotals: { dashboards: 5 } };
    expect(dashboardInventoryVerified(scan, dashboards)).toBe(true);
    expect(dashboardInventoryVerified(scan, dashboards.slice(1))).toBe(false);
    expect(dashboardInventoryVerified(scan, dashboards.map(item => ({ ...item, inventoryScanId: 'scan-other' })))).toBe(false);
    [
        { scanType: 'bounded' as const }, { status: 'failed' as const }, { completedAt: null }, { errors: ['failed'] },
        { collectorNativeCounts: undefined }, { collectorTotals: { dashboards: 6 } }, { collectorCounts: { dashboards: 3 } },
        { warningCount: 1, warnings: ['Dashboards: incomplete'] }, { warnings: [] },
        { warningCount: 3, warnings: [...scan.warnings, 'Dashboards: incomplete'] },
    ].forEach(changes => expect(dashboardInventoryVerified({ ...scan, ...changes }, dashboards)).toBe(false));
});

test('adjacent full weeks count names once, exclude partial days and do not retain names', () => {
    const { adoption } = load();
    expect(adoption).toEqual({
        window: { start: today - 28 * day, split: today - 14 * day, stop: today, days: 14 },
        earlier: { accounts: 2, dashboards: 1, requests: 2 },
        recent: { accounts: 1, dashboards: 2, requests: 5 }, returning: 1,
    });
    expect(JSON.stringify(adoption)).not.toMatch(/returning-account|earlier-account|excluded/);
    expect(load({ apps: ['example', 'second'] }).adoption).toBeUndefined();
});

test.each([[90, 42], [180, 84]] as const)('the %i day read compares two %i day periods', (days, length) => {
    expect(load({ days }).adoption).toMatchObject({ window: { start: today - 2 * length * day,
        split: today - length * day, days: length, stop: today } });
});

test('do not infer a trend across incomplete coverage, omitted evidence or an unstable dashboard set', () => {
    const changed = '2026-12-12T00:00:00Z';
    [
        load({ gaps: 1 }), load({ warning: true }), load({ limited: true }),
        load({ rows: [...requests, requests[1]] }), load({ rows: [hit(1, 'opaque', 'missing')] }),
        load({ native: catalog.slice(0, 1), rows: [] }),
        load({ native: [...catalog, { ...catalog[0], name: 'extra' }] }),
        load({ native: [...catalog, { ...catalog[0], sharing: 'user' }] }),
        load({ saved: dashboards.map(item => ({ ...item, updated: '' })) }),
        load({ saved: dashboards.map(item => ({ ...item, updated: changed })),
            native: catalog.map(item => ({ ...item, updated: changed })), rows: [] }),
    ].forEach(report => {
        expect(report.adoption).toEqual({ reasons: expect.arrayContaining([expect.any(String)]) });
    });
    expect(load({ rows: [] }).adoption).toMatchObject({ recent: { accounts: 0, requests: 0 } });
});

test('distinguish missing dates from changed dashboards, missing hours and unattributed rows', () => {
    const undated = '1970-01-01T00:00:00Z';
    const report = load({ gaps: 12, rows: [...requests, hit(1, 'unknown')],
        saved: dashboards.map(item => ({ ...item, updated: undated })),
        native: catalog.map(item => ({ ...item, updated: undated })) });
    expect(report.adoption).toEqual({ reasons: [
        expect.stringContaining('708 of 720'), expect.stringContaining('no usable modification date'),
        expect.stringContaining('rows withheld: 1'),
    ] });
    expect(report.rows).toHaveLength(requests.length);
    expect(JSON.stringify(report.adoption)).not.toMatch(/returning-account|earlier-account|excluded/);
});

test('a repeated account counts once per period, regardless of request volume and dashboard', () => {
    const report = load({ rows: [hit(27, 'initial'), hit(14, 'initial'), hit(8, 'initial', 'two'),
        hit(10, 'new', 'two', 6), hit(10, 'new', 'one', 5)] });
    expect(report.adoption).toMatchObject({ earlier: { accounts: 1, dashboards: 1, requests: 1 },
        recent: { accounts: 2, dashboards: 2, requests: 13 }, returning: 1 });
});

test.each(['light', 'dark'] as const)('keyboard access to aggregate results and clear reasons in %s', async colorScheme => {
    const user = userEvent.setup();
    const view = (gaps: number) => <SplunkThemeProvider family="enterprise" colorScheme={colorScheme}>
        <DashboardAdoption report={load({ gaps })} />
    </SplunkThemeProvider>;
    const { rerender } = render(view(0));
    await user.tab();
    expect(screen.getByRole('button', { name: /1 distinct account in/ })).toHaveFocus();
    await user.keyboard('{Enter}');
    const comparison = within(await screen.findByRole('region', { name: 'Dashboard use comparison' }));
    expect(comparison.getByText('Distinct accounts')).toBeVisible();
    expect(comparison.getByText('-1')).toBeVisible();
    expect(comparison.getByText('+3')).toBeVisible();
    expect(screen.getByText(/Accounts seen in both periods: 1/)).toBeVisible();
    rerender(view(1));
    expect(screen.queryByText(/Accounts seen in both/)).not.toBeInTheDocument();
    expect(screen.getByText(/Check hourly coverage/)).toBeVisible();
    expect(screen.getByText(/719 of 720/)).toBeVisible();
    expect(screen.getByText('Dashboard requests').nextElementSibling).toHaveTextContent('9');
    expect(screen.getByText(/counts may be incomplete/)).toBeVisible();
    expect(document.body.textContent).not.toMatch(/returning-account|earlier-account/);
});

test('one explicit read supplies the comparison and clearing activity clears the comparison', async () => {
    const user = userEvent.setup();
    const read = jest.fn().mockResolvedValue(load());
    render(<SplunkThemeProvider family="enterprise" colorScheme="light">
        <ActivityPanel apps={['example']} initialApp="example" scanId="scan-fixture" read={read} />
    </SplunkThemeProvider>);
    expect(read).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Load activity' }));
    await user.click(await screen.findByRole('button', { name: /Dashboard use/ }));
    expect(await screen.findByText(/Accounts seen in both/)).toBeVisible();
    expect(read).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Clear results' }));
    expect(screen.queryByRole('button', { name: /Dashboard use/ })).not.toBeInTheDocument();
    expect(JSON.stringify([window.history.state, { ...sessionStorage, ...localStorage }])).not.toMatch(/returning-account|earlier-account|adoption/);
});
