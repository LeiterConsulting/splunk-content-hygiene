import React from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SplunkThemeProvider } from '@splunk/themes';
import { ObjectUsagePanel } from '../components/ObjectUsagePanel';
import type { ObjectUsageReport } from '../types';
import { object } from './milestoneFixtures';

const scope = { object: object('Fixture report', 'Report'), scanId: 'scan-fixture', scanCompletedAt: null };
const week = Date.parse('2026-12-07T00:00:00Z') / 1000;
const end = week + 86400;
const report: ObjectUsageReport = { objectId: scope.object.objectId, scanId: scope.scanId, windowDays: 30, start: end - 30 * 86400, end,
    notBefore: end - 30 * 86400, kinds: ['scheduled_jobs', 'unverified_jobs'], limited: false, sources: [], rolesReadAt: '2026-12-08T00:00:00Z',
    currentRoles: [{ account: 'fixture-operator', roles: ['power'] }], rows: [{ account: 'fixture-operator', kind: 'scheduled_jobs', week, count: 6, lastObserved: week + 1 }] };

test.each(['light', 'dark'] as const)('renders scoped live observation and clears it on page exit in %s', async colorScheme => {
    const user = userEvent.setup();
    const read = jest.fn().mockResolvedValue(report);
    render(<SplunkThemeProvider family="enterprise" colorScheme={colorScheme}><ObjectUsagePanel scope={scope} read={read} /></SplunkThemeProvider>);
    expect(read).not.toHaveBeenCalled();
    expect(screen.getByRole('combobox', { name: 'Activity window' })).toHaveTextContent('Last 30 days');
    await user.click(screen.getByRole('button', { name: 'Load activity' }));
    const users = await screen.findByRole('region', { name: 'Observed accounts' });
    expect(within(users).getByText('fixture-operator')).toBeInTheDocument();
    expect(within(users).getByText('power')).toBeInTheDocument();
    const trend = screen.getByRole('region', { name: 'Weekly activity' });
    expect(within(trend).getByRole('columnheader', { name: 'Successful scheduled jobs' })).toBeInTheDocument();
    expect(within(trend).getByRole('columnheader', { name: 'Named jobs (origin unverified)' })).toBeInTheDocument();
    expect(within(trend).getByText('2026-12-07 (partial)')).toBeInTheDocument();
    expect(read).toHaveBeenCalledWith(scope, 30, expect.any(AbortSignal));
    expect(window.location.href + JSON.stringify(window.history.state) + JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('fixture-operator');
    act(() => window.dispatchEvent(new Event('pagehide')));
    expect(screen.queryByText('fixture-operator')).not.toBeInTheDocument();
}, 15000);

test('aborts a previous window query and never presents its late result', async () => {
    const user = userEvent.setup();
    let resolve = (_value: ObjectUsageReport): void => undefined;
    const read = jest.fn(() => new Promise<ObjectUsageReport>(done => { resolve = done; }));
    render(<SplunkThemeProvider family="enterprise" colorScheme="light"><ObjectUsagePanel scope={scope} read={read} /></SplunkThemeProvider>);
    await user.click(screen.getByRole('button', { name: 'Load activity' }));
    await user.click(screen.getByRole('combobox', { name: 'Activity window' }));
    await user.click(screen.getByRole('option', { name: 'Last 180 days' }));
    await act(async () => resolve(report));
    expect(screen.queryByText('fixture-operator')).not.toBeInTheDocument();
    expect(read).toHaveBeenCalledTimes(1);
}, 15000);
