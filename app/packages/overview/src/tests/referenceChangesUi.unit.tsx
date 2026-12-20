import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SplunkThemeProvider } from '@splunk/themes';
import { OverviewPage } from '../pages/OverviewPage';
import { clientFor, oldScan, newScan, recorded } from './referenceChangeFixtures';

beforeEach(() => { window.history.replaceState(null, '', '/Overview'); });

const a = recorded(oldScan, { source: ['old-macro'], another: ['persist'] });
const b = recorded(newScan, { source: ['new-macro'], another: ['persist'] });
const button = (name: string) => screen.getByRole('button', { name });
const page = (client: ReturnType<typeof clientFor>, open: jest.Mock, launch = true) =>
    <SplunkThemeProvider family="enterprise" colorScheme="dark">
        <OverviewPage snapshot={b} reviews={[]} isLoading={false} inventoryClient={client} openComparisonExplorer={open}
            initialInvestigation={launch ? { app: 'example', filter: 'repair', order: 'name', view: 'health' } : undefined} />
    </SplunkThemeProvider>;

test('a saved investigation opens on demand and restores the pinned pair and status, never the rows', async () => {
    const user = userEvent.setup();
    const client = clientFor(a, b);
    const open = jest.fn();
    const first = render(page(client, open));
    expect(client.listChangeSnapshots).not.toHaveBeenCalled();
    await user.click(button('Compare broken references'));
    await user.click(await screen.findByRole('button', { name: 'Compare findings' }));
    expect(await screen.findByText('Different missing targets')).toBeVisible();
    expect(screen.getByText('Recorded in both')).toBeVisible();
    await user.click(screen.getByRole('combobox', { name: 'Finding status' }));
    await user.click(screen.getByRole('option', { name: 'Different missing targets (1)' }));
    expect(screen.queryByText('Recorded in both')).not.toBeInTheDocument();
    const earlier = screen.getByRole('link', { name: /Inspect source in the earlier scan/ });
    expect(earlier).toHaveAttribute('href', expect.stringContaining('scan=scan-before'));
    await user.click(earlier);
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ scan: oldScan.scanId, object: 'source',
        reason: 'catalog_no_match', reference: a.edges[0].edgeId, evidenceScan: '1' }));
    expect(JSON.stringify(window.history.state)).not.toMatch(/new-macro|old-macro|persist/);
    first.unmount();
    render(page(client, open, false));
    expect(await screen.findByText('Different missing targets')).toBeVisible();
    expect(screen.queryByText('Recorded in both')).not.toBeInTheDocument();
    expect(client.getSavedDependencySnapshot).toHaveBeenCalledTimes(4);
    await user.click(screen.getByRole('combobox', { name: 'Later scan' }));
    await user.click(screen.getByRole('option', { name: /scan-before/ }));
    expect(screen.queryByText('Different missing targets')).not.toBeInTheDocument();
    expect(button('Compare findings')).toBeDisabled();
    await user.click(button('Close comparison'));
    expect(button('Compare broken references')).toBeVisible();
    expect(client.runFullScan).not.toHaveBeenCalled();
}, 15000);

test('missing and denied history have recovery controls, not a clean bill of health', async () => {
    const user = userEvent.setup();
    const client = clientFor(a, b);
    client.listChangeSnapshots.mockRejectedValueOnce(new Error('private detail')).mockResolvedValueOnce([newScan]);
    render(page(client, jest.fn()));
    await user.click(button('Compare broken references'));
    const panel = within(await screen.findByRole('region', { name: 'Broken reference changes' }));
    expect(await panel.findByRole('alert')).toHaveTextContent('Check your access');
    expect(screen.queryByText(/private detail/)).not.toBeInTheDocument();
    await user.click(button('Refresh scan list'));
    expect(await panel.findByText(/Two retained full scans/)).toBeVisible();
    await user.click(button('Refresh scan list'));
    client.getSavedDependencySnapshot.mockRejectedValueOnce(new Error('private detail'));
    await user.click(await panel.findByRole('button', { name: 'Compare findings' }));
    expect(await panel.findByRole('alert')).toHaveTextContent('Could not verify');
    expect(panel.queryByText(/private detail/)).not.toBeInTheDocument();
    expect(panel.queryByRole('table')).not.toBeInTheDocument();
}, 15000);
