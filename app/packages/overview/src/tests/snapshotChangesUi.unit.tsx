import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SplunkThemeProvider } from '@splunk/themes';
import { SnapshotChangesPanel } from '../components/SnapshotChangesPanel';
import { ChangeSnapshot, InventoryClient } from '../types';
import { downloadJson } from '../utils/downloadJson';
import { OverviewPage } from '../pages/OverviewPage';
import { object, snapshot } from './milestoneFixtures';

jest.mock('../utils/downloadJson', () => ({ downloadJson: jest.fn() }));
beforeEach(() => window.history.replaceState(null, '', '/Overview'));

const base = {
    objectId: 'macro::example::Test macro', name: 'Test macro', app: 'example', objectType: 'Macro',
    owner: 'owner', sharing: 'global', enabled: true, scheduled: null,
    configurationFingerprint: { version: 2 as const, digest: 'same', fields: [], accessComplete: true, accessDigest: 'old' },
};
const earlier: ChangeSnapshot = {
    info: { scanId: 'scan-earlier', completedAt: '2026-11-01T00:00:00.000Z', limited: true,
        scopeDigest: null, collectorVersions: { inventory: '1' } },
    objects: [base], edges: [],
};
const later: ChangeSnapshot = {
    info: { ...earlier.info, scanId: 'scan-later', completedAt: '2026-11-02T00:00:00.000Z' },
    objects: [{ ...base, sharing: 'app', configurationFingerprint: { ...base.configurationFingerprint, accessDigest: 'new' } }],
    edges: [],
};
function client(snapshots = [later.info, earlier.info]): InventoryClient {
    return {
        isAvailable: () => true, getLatestSnapshot: jest.fn(), runFullScan: jest.fn(),
        runBoundedScan: jest.fn(), runUsageScan: jest.fn(),
        listChangeSnapshots: jest.fn().mockResolvedValue(snapshots),
        getChangeSnapshot: jest.fn().mockImplementation((id: string) => Promise.resolve(id === earlier.info.scanId ? earlier : later)),
    };
}
function panel(api: InventoryClient, colorScheme: 'light' | 'dark'): React.ReactElement {
    return <SplunkThemeProvider family="enterprise" colorScheme={colorScheme}>
        <SnapshotChangesPanel client={api} apps={['example']} currentScanId="scan-later"
            currentIds={new Set([base.objectId])} onClose={jest.fn()} />
    </SplunkThemeProvider>;
}

test.each(['light', 'dark'] as const)('opens exact comparison, impact link and export without a scan in %s', async (colorScheme) => {
    const user = userEvent.setup();
    const api = client();
    render(panel(api, colorScheme));
    await user.click(await screen.findByRole('combobox', { name: 'App' }));
    await user.click(screen.getByRole('option', { name: 'example' }));
    await user.click(screen.getByRole('button', { name: 'Compare scans' }));
    expect(api.getChangeSnapshot).toHaveBeenCalledTimes(2);
    const findings = within(await screen.findByRole('region', { name: 'Snapshot change findings' }));
    const row = findings.getByRole('button', { name: 'Test macro' });
    row.focus();
    await user.keyboard('{Enter}');
    expect(row).toHaveAttribute('aria-expanded', 'true');
    const detail = within(screen.getByRole('region', { name: 'Change evidence for Test macro' }));
    expect(detail.getByText('owner / global')).toBeVisible();
    expect(detail.getByText('owner / app')).toBeVisible();
    expect(detail.getByRole('link', { name: 'Current removal impact' })).toHaveAttribute(
        'href', './DependencyExplorer?object=macro%3A%3Aexample%3A%3ATest%20macro&scan=scan-later&tab=impact',
    );
    expect(screen.getByText(/scans may have seen different objects/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Export change evidence' }));
    await user.click(screen.getByRole('menuitem', { name: 'Change evidence JSON' }));
    expect(downloadJson).toHaveBeenCalledWith('content-hygiene-changes.json', expect.objectContaining({
        app: 'example', earlier: 'scan-earlier', later: 'scan-later',
        rows: [expect.objectContaining({ accessChanged: true })],
    }));
    expect(api.runFullScan).not.toHaveBeenCalled();
    expect(api.runBoundedScan).not.toHaveBeenCalled();
});

test('requires two retained scans and does not select a substitute', async () => {
    const api = client([later.info]);
    render(panel(api, 'light'));
    expect(await screen.findByText(/two different full inventory scans/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Compare scans' })).not.toBeInTheDocument();
    expect(api.getChangeSnapshot).not.toHaveBeenCalled();
});

test('remounting the Overview history entry restores the comparison without retaining results in history', async () => {
    const user = userEvent.setup();
    const api = client();
    const data = snapshot([{ ...object(base.objectId), name: base.name }]);
    const page = () => <SplunkThemeProvider family="enterprise" colorScheme="light">
        <OverviewPage snapshot={data} isLoading={false} reviews={[]} inventoryClient={api} />
    </SplunkThemeProvider>;
    const { unmount } = render(page());
    await user.type(screen.getByRole('textbox', { name: 'Find app' }), 'example');
    await user.click(screen.getByRole('button', { name: 'Review changes' }));
    await user.click(await screen.findByRole('combobox', { name: 'App' }));
    await user.click(screen.getByRole('option', { name: 'example' }));
    await user.click(screen.getByRole('button', { name: 'Compare scans' }));
    const row = within(await screen.findByRole('region', { name: 'Snapshot change findings' }));
    await user.click(row.getByRole('button', { name: base.name }));
    const entry = window.history.state;
    expect(JSON.stringify(entry)).not.toContain('accessDigest');
    unmount();
    window.history.replaceState(null, '', './DependencyExplorer');
    window.history.replaceState(entry, '', './Overview');
    render(page());
    expect(screen.getByRole('textbox', { name: 'Find app' })).toHaveValue('example');
    expect(await screen.findByRole('region', { name: `Change evidence for ${base.name}` })).toBeVisible();
    expect(api.getChangeSnapshot).toHaveBeenCalledTimes(4);
    expect(api.runFullScan).not.toHaveBeenCalled();
});
