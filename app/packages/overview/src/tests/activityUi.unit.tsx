import React from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SplunkThemeProvider } from '@splunk/themes';
import { OverviewPage } from '../pages/OverviewPage';
import { OwnershipPage } from '../pages/OwnershipPage';
import { ActivityPanel } from '../components/ActivityPanel';
import { OverviewWorkspace } from '../components/OverviewWorkspace';
import type { ActivityReport } from '../services/activity';
import { planContinuity } from '../services/continuity';
import { compareRoleImpact } from '../services/roleImpact';
import { edge, object, snapshot } from './milestoneFixtures';

const data = snapshot([object('first', 'Dashboard'), { ...object('next', 'Report'), app: 'second' }]);
const time = Date.parse('2026-12-07T00:00:00Z') / 1000;
const first = { account: 'fixture-person', objectId: 'first', name: 'First dashboard', app: 'example', type: 'Dashboard',
    first: time, last: time, day: time, hits: 1, kind: 'dashboard_requests' as const };
const report: ActivityReport = { scanId: data.scan.scanId, apps: ['example', 'second'], days: 30,
    directory: new Map([[first.account, { assigned: ['fixture-role'], locked: false, lastLogin: time }]]),
    ownership: new Map(), roleCatalog: null, scanLimited: false, scanCompleted: null,
    start: time - 29 * 86400, end: time + 86400, assignments: new Map([[first.account, ['fixture-role']]]),
    members: new Map([['fixture-role', 3]]), rolesReadAt: new Date(time * 1000).toISOString(), incompleteDirectory: false,
    sources: [{ stream: 'scheduler', coverage: 'partial', hours: 45 }], missing: [], limited: false, omitted: 2, unmatched: 1,
    rows: [first, { ...first, app: 'second', name: 'Second report', type: 'Report', objectId: 'next', kind: 'scheduled_jobs' }] };
const read = jest.fn();
const client = { isAvailable: () => true, getLatestSnapshot: jest.fn(), runBoundedScan: jest.fn(), runFullScan: jest.fn(),
    runUsageScan: jest.fn(), readActivity: read };
beforeEach(() => {
    window.history.replaceState(null, '', '/Overview');
    read.mockReset().mockResolvedValue(report);
});
const userPick = async (user: ReturnType<typeof userEvent.setup>, label: string, name: string) => {
    await user.click(screen.getByRole('combobox', { name: label }));
    await user.click(screen.getByRole('option', { name }));
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument());
};
test.each(['light', 'dark'] as const)('explicit cross-app activity, role pivot, scoped trend and safe link in %s', async colorScheme => {
    const user = userEvent.setup();
    const open = jest.fn();
    render(<SplunkThemeProvider family="enterprise" colorScheme={colorScheme}><OverviewWorkspace>
        <OverviewPage snapshot={data} isLoading={false} reviews={[]} canCollect inventoryClient={client} openComparisonExplorer={open} />
    </OverviewWorkspace></SplunkThemeProvider>);
    const button = (name: string) => screen.getByRole('button', { name });
    await user.click(button('User Activity'));
    expect(button('User Activity')).toHaveFocus();
    await screen.findByRole('combobox', { name: 'First app' });
    expect(button('Load activity')).toBeDisabled();
    await userPick(user, 'First app', 'example');
    await userPick(user, 'App 2 (optional)', 'second');
    expect(read).not.toHaveBeenCalled();
    await user.click(button('Load activity'));
    expect(read).toHaveBeenCalledWith(report.apps, report.scanId, 30, expect.any(AbortSignal));
    await userPick(user, 'Account', first.account);
    expect(screen.getByText('2 objects across 2 apps')).toBeVisible();
    await userPick(user, 'Group by', 'Current role');
    await userPick(user, 'Current role', 'fixture-role');
    expect(screen.getByText(/1 observed account\. Counts include scheduler accounts/)).toBeVisible();
    expect(screen.queryByText(/of 3 currently assigned/)).not.toBeInTheDocument();
    await user.click(button('Weekly trend for Second report in second'));
    expect(screen.getByRole('heading', { name: 'Weekly trend · second / Second report' })).toHaveFocus();
    const weekly = within(screen.getByRole('region', { name: 'Weekly activity' }));
    expect(weekly.getByRole('row', { name: /2026-12-07/ })).toHaveTextContent('Scheduled1');
    const link = screen.getByRole('link', { name: 'Second report' });
    expect(link.getAttribute('href')).not.toMatch(/fixture-person|fixture-role/);
    await user.click(link);
    expect(open).toHaveBeenCalledWith({ object: 'next', scan: report.scanId, evidenceScan: '1', tab: 'object' });
    expect(JSON.stringify([window.history.state, { ...localStorage, ...sessionStorage }])).not.toMatch(/fixture-person|fixture-role/);
    act(() => window.dispatchEvent(new Event('pagehide')));
    expect(screen.queryByText(/fixture-person/)).not.toBeInTheDocument();
    expect(screen.queryByText(/fixture-role/)).not.toBeInTheDocument();
    expect(read).toHaveBeenCalledTimes(1);
}, 20000);

test('Back through pending permissions restores only the non-identifying scope for an authorized viewer', async () => {
    const user = userEvent.setup();
    const page = (allowed: boolean) => <SplunkThemeProvider family="enterprise" colorScheme="light">
        <OverviewPage snapshot={data} isLoading={false} reviews={[]} canCollect={allowed} inventoryClient={client} />
    </SplunkThemeProvider>;
    const before = render(page(true));
    await user.click(screen.getByRole('button', { name: 'User Activity' }));
    await userPick(user, 'First app', 'example');
    await userPick(user, 'App 2 (optional)', 'second');
    before.unmount();
    const { rerender } = render(page(false));
    expect(screen.queryByRole('button', { name: 'User Activity' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Load activity' })).not.toBeInTheDocument();
    rerender(page(true));
    expect(await screen.findByRole('button', { name: 'Load activity' })).toBeEnabled();
    expect(screen.getByRole('combobox', { name: 'App 2 (optional)' })).toHaveTextContent('second');
    expect(read).not.toHaveBeenCalled();
});

test('a scope change aborts a read and discards even a late response', async () => {
    let finish: (data: ActivityReport) => void = () => undefined;
    read.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const user = userEvent.setup();
    render(<SplunkThemeProvider family="enterprise" colorScheme="light">
        <ActivityPanel apps={report.apps} initialApp="example" scanId={report.scanId} read={read} />
    </SplunkThemeProvider>);
    await user.click(screen.getByRole('button', { name: 'Load activity' }));
    await userPick(user, 'Activity window', 'Last 90 days');
    expect(read.mock.calls[0][3].aborted).toBe(true);
    await act(async () => finish({ ...report, apps: ['example'] }));
    expect(screen.queryByText('Account and role evidence')).not.toBeInTheDocument();
});

test('large directory names outside the first page can be selected without storing the filter', async () => {
    const user = userEvent.setup();
    const directory = new Map(Array.from({ length: 130 }, (_, index) =>
        [`fixture-directory-${String(index).padStart(3, '0')}`, { locked: true, assigned: [], lastLogin: null }]));
    read.mockResolvedValue({ ...report, apps: ['example'], rows: [], directory });
    render(<SplunkThemeProvider family="enterprise" colorScheme="light">
        <ActivityPanel apps={report.apps} initialApp="example" scanId={report.scanId} read={read} />
    </SplunkThemeProvider>);
    await user.click(screen.getByRole('button', { name: 'Load activity' }));
    expect(screen.getByText(/Showing 100 of 130/)).toBeVisible();
    const filter = screen.getByLabelText('Filter names');
    await user.click(filter);
    await user.paste('fixture-directory-129');
    await userPick(user, 'Account', 'fixture-directory-129');
    expect(screen.getByText('Locked')).toBeVisible();
    expect(screen.getByText('None returned')).toBeVisible();
    expect(JSON.stringify([window.history.state, { ...localStorage, ...sessionStorage }])).not.toContain('fixture-directory');
    act(() => window.dispatchEvent(new Event('pagehide')));
    expect(filter).not.toBeInTheDocument();
}, 20000);

test('a named shared owner absent from scan directory is a check, not a disabled account', async () => {
    const user = userEvent.setup();
    const scan = snapshot([object('shared-macro')]);
    scan.owners = [{ owner: 'reviewer', status: 'not_returned', objectCount: 1, activeCount: 0, reviewCount: 0, unownedCount: 0 }];
    render(<SplunkThemeProvider family="enterprise" colorScheme="dark">
        <OwnershipPage snapshot={scan} isLoading={false} reviews={[]} />
    </SplunkThemeProvider>);
    expect(screen.getByText('Not returned by directory')).toBeVisible();
    expect(screen.getByRole('button', { name: 'shared-macro' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'reviewer' }));
    expect(screen.getByText('Directory evidence: Not returned by directory')).toBeVisible();
    expect(screen.getByText(/Check visibility and scan coverage/)).toBeVisible();
    expect(screen.queryByText(/account is disabled/)).not.toBeInTheDocument();
}, 20000);

test.each(['light', 'dark'] as const)('role change impact compares current paths on demand and clears scoped results in %s', async colorScheme => {
    const user = userEvent.setup();
    const open = jest.fn();
    const selected = 'fixture-role';
    const single = { ...report, apps: ['example'], scanCompleted: data.scan.completedAt, rows: [first],
        roleCatalog: [{ name: selected, imports: [] }, { name: 'empty', imports: [] }] };
    const result = compareRoleImpact(single, selected, data, {
        directory: [{ name: first.account, assigned: [selected], locked: false }],
        roles: [{ name: selected, imports: [], bypass: false }], appRead: [selected], disabled: false,
        dashboards: [{ name: 'first', owner: 'reviewer', app: 'example', sharing: 'app', readRoles: [selected], updated: '2026-10-01T12:00:00Z' }],
        searches: [],
    });
    const impact = jest.fn().mockResolvedValue(result);
    read.mockResolvedValue(single);
    render(<SplunkThemeProvider family="enterprise" colorScheme={colorScheme}>
        <ActivityPanel apps={report.apps} initialApp="example" scanId={report.scanId} read={read} readRoleImpact={impact} openExplorer={open} />
    </SplunkThemeProvider>);
    await user.click(screen.getByRole('button', { name: 'Load activity' }));
    await userPick(user, 'Group by', 'Current role');
    await userPick(user, 'Current role', selected);
    expect(impact).not.toHaveBeenCalled();
    const button = () => screen.getByRole('button', { name: 'Investigate role impact' });
    button().focus();
    await user.keyboard('{Enter}');
    expect(impact).toHaveBeenCalledWith(single, selected, expect.any(AbortSignal));
    const panel = within(screen.getByRole('region', { name: 'Role change impact' }));
    const table = within(await panel.findByRole('region', { name: 'Role impact results' }));
    expect(table.getByText(/1 potentially affected with observed use/)).toBeVisible();
    await user.click(table.getByText('Inspect objects (1)'));
    await user.click(table.getByText('Why this result?'));
    expect(table.getByText(/No alternative app and object/)).toBeVisible();
    await userPick(user, 'Start from', 'Objects');
    await userPick(user, 'Impact result', 'Potentially affected');
    const link = table.getByRole('link', { name: 'first' });
    expect(link.getAttribute('href')).not.toMatch(/fixture-role|fixture-person/);
    await user.click(link);
    expect(open).toHaveBeenCalledWith({ object: 'first', scan: report.scanId, tab: 'object', evidenceScan: '1' });
    await user.click(panel.getByRole('button', { name: 'Close role impact' }));
    expect(panel.queryByRole('region', { name: 'Role impact results' })).not.toBeInTheDocument();
    impact.mockResolvedValueOnce({ ...result, role: 'other' });
    await user.click(button());
    expect(await panel.findByText(/Could not verify this comparison/)).toBeVisible();
    impact.mockReturnValueOnce(new Promise(() => {}));
    await user.click(button());
    act(() => window.dispatchEvent(new Event('pagehide')));
    expect(impact.mock.calls[2][2].aborted).toBe(true);
    expect(screen.queryByRole('region', { name: 'Role change impact' })).not.toBeInTheDocument();
    expect(read).toHaveBeenCalledTimes(1);
    expect(JSON.stringify([window.history.state, { ...localStorage, ...sessionStorage }])).not.toMatch(/fixture-person|fixture-role/);
}, 30000);

test.each(['light', 'dark'] as const)('retirement checks are opt-in, scoped and discarded on exit in %s', async colorScheme => {
    const user = userEvent.setup();
    const open = jest.fn();
    const owned = { ...object('quiet-report', 'Report'), scheduled: true, owner: first.account };
    const scope = { scanId: report.scanId, account: first.account, end: report.end, app: 'example', days: report.days };
    const plan = planContinuity(scope, snapshot([owned, object('linked-view', 'Dashboard')], [edge('linked-view', owned.objectId)]), {
        dashboards: [], searches: [{ name: owned.name, app: 'example', sharing: 'app', owner: first.account, scheduled: true, disabled: false }],
    });
    const result = plan.finish([], false);
    const check = jest.fn().mockResolvedValue(result);
    read.mockResolvedValue({ ...report, apps: ['example'], rows: [], ownership: new Map([[first.account, [owned]]]) });
    render(<SplunkThemeProvider family="enterprise" colorScheme={colorScheme}>
        <ActivityPanel apps={report.apps} initialApp="example" scanId={report.scanId} read={read} readContinuity={check} openExplorer={open} />
    </SplunkThemeProvider>);
    await user.click(screen.getByRole('button', { name: 'Load activity' }));
    await userPick(user, 'Account', first.account);
    expect(check).not.toHaveBeenCalled();
    const button = () => screen.getByRole('button', { name: 'Check retirement impact' });
    button().focus();
    await user.keyboard('{Enter}');
    expect(check).toHaveBeenCalledWith(scope, expect.any(AbortSignal));
    const handoff = within(await screen.findByRole('region', { name: 'Handoff priorities' }));
    expect(handoff.getByText('Schedule enabled')).toBeVisible();
    expect(screen.getByText(/Scheduled reports and alerts may stop/)).toBeVisible();
    expect(handoff.getByText(/Saved path: linked-view → quiet-report/)).toBeVisible();
    await user.click(handoff.getByRole('link', { name: 'linked-view' }));
    expect(open).toHaveBeenCalledWith({ object: 'linked-view', scan: scope.scanId, evidenceScan: '1', tab: 'object' });
    await user.click(screen.getByRole('button', { name: 'Close retirement check' }));
    check.mockResolvedValueOnce({ ...result, account: 'different' });
    await user.click(button());
    expect(await screen.findByText(/Could not verify this check/)).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Handoff priorities' })).not.toBeInTheDocument();
    check.mockReturnValueOnce(new Promise(() => {}));
    await user.click(button());
    act(() => window.dispatchEvent(new Event('pagehide')));
    expect(check.mock.calls[2][1].aborted).toBe(true);
    expect(screen.queryByRole('region', { name: 'Ownership continuity' })).not.toBeInTheDocument();
    expect(JSON.stringify([window.history.state, { ...localStorage, ...sessionStorage }])).not.toMatch(/fixture-person|linked-view/);
}, 20000);

test.each(['light', 'dark'] as const)('quiet accounts and unmatched owners are investigable without inferring usage in %s', async colorScheme => {
    const user = userEvent.setup();
    const open = jest.fn();
    const owned = { ...object('quiet-report', 'Report'), scheduled: true };
    read.mockResolvedValue({ ...report, apps: ['example'], rows: [], members: new Map(), assignments: new Map(),
        ownership: new Map([['former-owner', [owned]]]) });
    render(<SplunkThemeProvider family="enterprise" colorScheme={colorScheme}>
        <ActivityPanel apps={report.apps} initialApp="example" scanId={report.scanId} read={read} openExplorer={open} />
    </SplunkThemeProvider>);
    await user.click(screen.getByRole('button', { name: 'Load activity' }));
    await userPick(user, 'Account', first.account);
    expect(screen.getByText('Not locked')).toBeVisible();
    expect(screen.getByText('fixture-role')).toBeVisible();
    expect(screen.getByText('2026-12-07 00:00 UTC')).toBeVisible();
    expect(screen.getByText(/No verified activity for this account/)).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Weekly activity' })).not.toBeInTheDocument();
    await userPick(user, 'Account', 'former-owner');
    expect(screen.getByText(/Not returned · check visibility/)).toBeVisible();
    expect(screen.queryByText('fixture-role')).not.toBeInTheDocument();
    expect(screen.getByText('1 shared · 1 enabled schedule')).toBeVisible();
    const link = screen.getByRole('link', { name: owned.name });
    expect(link.getAttribute('href')).not.toContain('former-owner');
    await user.click(link);
    expect(open).toHaveBeenCalledWith({ object: owned.objectId, scan: report.scanId, tab: 'object', evidenceScan: '1' });
    await user.click(screen.getByRole('button', { name: 'Clear results' }));
    expect(screen.queryByRole('region', { name: 'Account investigation' })).not.toBeInTheDocument();
    expect(JSON.stringify([window.history.state, { ...localStorage, ...sessionStorage }])).not.toMatch(/former-owner|fixture-person|fixture-role/);
}, 20000);

test.each(['light', 'dark'] as const)('one-app role investigation, member round trip and evidence limits in %s', async colorScheme => {
    const user = userEvent.setup();
    const root = 'fixture-import';
    const quiet = 'fixture-quiet';
    const single = { ...report, limited: true, apps: ['example'], rows: [first], roleCatalog: [
        { name: 'fixture-role', imports: [root] }, { name: root, imports: [] }, { name: 'empty', imports: [] }],
    members: new Map([['fixture-role', 1], [root, 1], ['empty', 0]]),
    assignments: new Map([...report.assignments, [quiet, [root]]]),
    directory: new Map([...report.directory, [quiet, { assigned: [root], locked: true, lastLogin: null }]]) };
    read.mockResolvedValue(single);
    render(<SplunkThemeProvider family="enterprise" colorScheme={colorScheme}>
        <ActivityPanel apps={report.apps} initialApp="example" scanId={report.scanId} read={read} />
    </SplunkThemeProvider>);
    await user.click(screen.getByRole('button', { name: 'Load activity' }));
    await userPick(user, 'Group by', 'Current role');
    await userPick(user, 'Current role', root);
    const region = within(screen.getByRole('region', { name: 'Role investigation' }));
    expect(region.getByText(/partial evidence/)).toBeVisible();
    expect(screen.getByText(/entire accounts or roles/)).toBeVisible();
    expect(region.getByText('Direct')).toBeVisible();
    expect(region.getByText('Imported through: fixture-role')).toBeVisible();
    expect(region.getByText('No observation returned')).toBeVisible();
    expect(screen.getByRole('link', { name: first.name })).toHaveAttribute('href', expect.stringContaining('scan=scan-'));
    await user.click(region.getByRole('button', { name: quiet }));
    expect(screen.getByRole('region', { name: 'Account investigation' })).toHaveTextContent('Locked');
    await user.click(screen.getByRole('button', { name: 'Back to role · fixture-import' }));
    expect(screen.getByRole('heading', { name: 'Role activity · fixture-import' })).toBeVisible();
    await userPick(user, 'Current role', 'empty');
    expect(screen.getByText(/No visible accounts matched/)).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Weekly activity' })).not.toBeInTheDocument();
    expect(read).toHaveBeenCalledTimes(1);
    expect(JSON.stringify([window.location.href, window.history.state, { ...localStorage, ...sessionStorage }]))
        .not.toMatch(/fixture-(import|person|quiet|role)/);
    act(() => { window.dispatchEvent(new Event('pagehide')); });
    expect(screen.queryByRole('region', { name: 'Role investigation' })).not.toBeInTheDocument();
}, 20000);
