import React from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SplunkThemeProvider } from '@splunk/themes';
import { EntitlementsPanel } from '../components/EntitlementsPanel';
import { compareAccess } from '../services/entitlements';
import { buildObjectUsage } from '../services/objectUsage';
import { object } from './milestoneFixtures';

const scope = { object: object('Fixture dashboard', 'Dashboard'), scanId: 'scan-sample', scanCompletedAt: null };
const week = Date.parse('2026-12-07T00:00:00Z') / 1000;
const data = { results: [{ kind: 'dashboard_requests', account: 'fixture-account', week, hits: 3, last_seen: week + 30 }] };
const report = compareAccess(buildObjectUsage(scope, 30, week + 86400, week - 29 * 86400, data, null), data,
    { app: ['*'], object: ['reader'], disabled: false },
    [{ name: 'fixture-account', assigned: ['staff'], locked: false }, { name: 'quiet', assigned: ['reader'], locked: false }],
    [{ name: 'staff', imports: ['reader'], bypass: false }, { name: 'reader', imports: [], bypass: false }]);

test.each(['light', 'dark'] as const)('shows inherited grants on demand, filters locally and forgets the comparison in %s', async colorScheme => {
    const user = userEvent.setup();
    const read = jest.fn().mockResolvedValue(report);
    render(<SplunkThemeProvider family="enterprise" colorScheme={colorScheme}><EntitlementsPanel scope={scope} read={read} /></SplunkThemeProvider>);
    expect(read).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Compare access' }));
    const results = within(await screen.findByRole('region', { name: 'Account comparison' }));
    expect(screen.queryByText('1 accounts')).not.toBeInTheDocument();
    expect(results.getByText('Object: Inherited: staff → reader')).toBeInTheDocument();
    expect(results.getByText('Dashboard requests: 3')).toBeInTheDocument();
    expect(results.getByText('quiet')).toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: 'Show accounts' }));
    await user.click(screen.getByRole('option', { name: 'Inherited grants' }));
    expect(results.queryByText('quiet')).not.toBeInTheDocument();
    expect(results.getByText('1 matching account')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Account or role' }), 'reader');
    expect(results.getByText('fixture-account')).toBeInTheDocument();
    expect(read).toHaveBeenCalledTimes(1);
    expect(window.location.href + JSON.stringify(window.history.state) + JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('fixture-account');
    act(() => window.dispatchEvent(new Event('pagehide')));
    expect(screen.queryByText('fixture-account')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
}, 20000);

test('cancels pending comparisons and refuses an unexpected scan', async () => {
    const user = userEvent.setup();
    let resolve = (_value: typeof report): void => undefined;
    const read = jest.fn().mockReturnValueOnce(new Promise(done => { resolve = done; })).mockResolvedValue({ ...report, scanId: 'scan-other' });
    render(<SplunkThemeProvider family="enterprise" colorScheme="light"><EntitlementsPanel scope={scope} read={read} /></SplunkThemeProvider>);
    await user.click(screen.getByRole('button', { name: 'Compare access' }));
    await user.click(screen.getByRole('button', { name: 'Cancel comparison' }));
    await act(async () => resolve(report));
    expect(read.mock.calls[0][2].aborted).toBe(true);
    expect(screen.queryByText('fixture-account')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Compare access' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Comparison unavailable');
    expect(screen.queryByText('fixture-account')).not.toBeInTheDocument();
}, 15000);
