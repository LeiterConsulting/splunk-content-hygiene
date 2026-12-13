import React from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SplunkThemeProvider } from '@splunk/themes';
import { OverviewPage } from '../pages/OverviewPage';
import { ActivityPanel } from '../components/ActivityPanel';
import { OverviewWorkspace } from '../components/OverviewWorkspace';
import type { ActivityReport } from '../services/activity';
import { object, snapshot } from './milestoneFixtures';

const data = snapshot([object('first', 'Dashboard'), { ...object('next', 'Report'), app: 'second' }]);
const time = Date.parse('2026-12-07T00:00:00Z') / 1000;
const first = { account: 'fixture-person', objectId: 'first', name: 'First dashboard', app: 'example', type: 'Dashboard',
    first: time, last: time, day: time, hits: 1, kind: 'dashboard_requests' as const };
const report: ActivityReport = { scanId: data.scan.scanId, apps: ['example', 'second'], days: 30,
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
    expect(screen.getByText(/1 observed account of 3 currently assigned/)).toBeVisible();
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
    expect(screen.queryByText('Observed activity')).not.toBeInTheDocument();
});
