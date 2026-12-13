import React from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SplunkThemeProvider } from '@splunk/themes';
import { UserUsagePanel } from '../components/UserUsagePanel';
import type { UserUsageReport } from '../types';

const report: UserUsageReport = { app: 'example', scanId: 'scan-current', windowDays: 90,
    windowStart: '2026-09-12T00:00:00Z', windowEnd: '2026-12-11T00:00:00Z', rolesReadAt: '2026-12-11T00:00:00Z',
    users: [{ account: 'test-operator', roles: ['admin'], activity: [{ objectId: 'dash-id', name: 'Example dashboard', kind: 'dashboard_view', count: 2, lastObserved: '2026-12-10T00:00:00Z' }] },
        { account: 'test-unmapped', roles: null, activity: [] }],
    sources: [{ kind: 'dashboard_view', coverage: 'partial', coverageStart: null, coverageEnd: null, omittedRows: 1 }] };

test.each(['light', 'dark'] as const)('opens an exact object with no account in navigation or storage (%s)', async colorScheme => {
    const user = userEvent.setup();
    const read = jest.fn().mockResolvedValue(report);
    const open = jest.fn();
    const { state } = window.history;
    render(<SplunkThemeProvider family="enterprise" colorScheme={colorScheme}>
        <UserUsagePanel app="example" scanId="scan-current" read={read} openExplorer={open} />
    </SplunkThemeProvider>);
    const days = screen.getByRole('combobox', { name: 'Activity window' });
    expect(days).toHaveTextContent('Last 30 days');
    await user.click(days); await user.click(screen.getByRole('option', { name: 'Last 90 days' }));
    expect(read).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Load usage' }));
    await screen.findByRole('button', { name: 'test-operator' });
    expect(read).toHaveBeenCalledWith('example', 'scan-current', 90, expect.any(AbortSignal));
    await user.click(screen.getByRole('combobox', { name: 'Current role' }));
    await user.click(screen.getByRole('option', { name: 'admin' }));
    expect(screen.queryByRole('button', { name: 'test-unmapped' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'test-operator' }));
    const link = within(screen.getByRole('region', { name: 'Observed content' })).getByRole('link', { name: 'Example dashboard' });
    expect(link.getAttribute('href')).not.toContain('test-operator');
    await user.click(link);
    expect(open).toHaveBeenCalledWith({ object: 'dash-id', scan: 'scan-current', tab: 'object', evidenceScan: '1' });
    expect(window.history.state).toEqual(state);
    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('test-operator');
    act(() => window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: false })));
    expect(screen.getByRole('region', { name: 'Observed accounts' })).toBeVisible();
    act(() => window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true })));
    expect(screen.queryByRole('region', { name: 'Observed accounts' })).not.toBeInTheDocument();
    expect(screen.queryByText('admin')).not.toBeInTheDocument();
    expect(read).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Load usage' }));
    expect(await screen.findByRole('button', { name: 'test-unmapped' })).toBeVisible();
    act(() => window.dispatchEvent(new Event('pagehide')));
    expect(screen.queryByRole('region', { name: 'Observed accounts' })).not.toBeInTheDocument();
}, 20000);

test('leaving aborts an outstanding read and ignores its late response', async () => {
    const user = userEvent.setup();
    let settle: (value: UserUsageReport) => void = () => undefined;
    const read = jest.fn().mockReturnValue(new Promise<UserUsageReport>(resolve => { settle = resolve; }));
    render(<SplunkThemeProvider family="enterprise" colorScheme="dark">
        <UserUsagePanel app="example" scanId="scan-current" read={read} />
    </SplunkThemeProvider>);
    await user.click(screen.getByRole('button', { name: 'Load usage' }));
    act(() => window.dispatchEvent(new Event('pagehide')));
    expect(read.mock.calls[0][3].aborted).toBe(true);
    await act(async () => settle({ ...report, windowDays: 30 }));
    expect(screen.queryByRole('region', { name: 'Observed accounts' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Load usage' })).toBeEnabled();
});

test('discards a pending result when the window changes', async () => {
    const user = userEvent.setup();
    let settle: (value: UserUsageReport) => void = () => undefined;
    const read = jest.fn(() => new Promise<UserUsageReport>(resolve => { settle = resolve; }));
    render(<SplunkThemeProvider family="enterprise" colorScheme="light"><UserUsagePanel app="example" scanId="scan-current" read={read} /></SplunkThemeProvider>);
    await user.click(screen.getByRole('button', { name: 'Load usage' }));
    await user.click(screen.getByRole('combobox', { name: 'Activity window' }));
    await user.click(screen.getByRole('option', { name: 'Last 180 days' }));
    await act(async () => settle(report));
    expect(screen.queryByRole('button', { name: 'test-operator' })).not.toBeInTheDocument();
}, 15000);
