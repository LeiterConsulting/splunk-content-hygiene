import React from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SplunkThemeProvider } from '@splunk/themes';
import { ContentHygieneApp } from '../ContentHygieneApp';
import { UnresolvedQueuePanel } from '../components/UnresolvedQueuePanel';
import type { ChangeSnapshotInfo, InventoryClient } from '../types';
import { downloadCsv } from '../utils/downloadCsv';
import { downloadJson } from '../utils/downloadJson';
import { edge, object, review, snapshot } from './milestoneFixtures';

jest.mock('../utils/downloadCsv', () => ({ downloadCsv: jest.fn() }));
jest.mock('../utils/downloadJson', () => ({ downloadJson: jest.fn() }));
beforeEach(() => { jest.clearAllMocks(); window.history.replaceState(null, '', '/Overview?app=example'); });
const historicalId = 'scan-earlier';
const publishedId = 'scan-published';
const createInfo = (scanId: string, day: number): ChangeSnapshotInfo => ({
    scanId, completedAt: `2026-10-${day}T09:00:00Z`, limited: false, scopeDigest: null, collectorVersions: {},
});
function fixture() {
    const objects = Array.from({ length: 17 }, (_, i) => object(`source-${String(i).padStart(2, '0')}`, 'Report'));
    const historical = snapshot(objects, objects.map(item => ({ ...edge(item.objectId, 'missing::index::example::old_index', 'searches'),
        resolved: false, evidence: 'Stored; no matching target was found in the complete collector result' })));
    historical.edges.push({ ...edge(objects[0].objectId, 'missing::macro::another::peer'), resolved: false,
        evidence: 'Stored; namespace visibility or multiple candidates prevent deterministic resolution' });
    historical.scan.scanId = historicalId;
    const published = snapshot([object('newer-elsewhere')]); published.scan.scanId = publishedId;
    const client: InventoryClient = { isAvailable: () => true, getLatestSnapshot: jest.fn().mockResolvedValue(published),
        listChangeSnapshots: jest.fn().mockResolvedValue([createInfo(publishedId, 22), createInfo(historicalId, 21)]),
        getSavedDependencySnapshot: jest.fn().mockResolvedValue(historical), runBoundedScan: jest.fn(), runFullScan: jest.fn(), runUsageScan: jest.fn() };
    const decision = review(objects[0].objectId);
    const reviewClient = { isAvailable: () => true, listReviews: jest.fn().mockResolvedValue([decision]), upsertReview: jest.fn(), deleteReview: jest.fn() };
    return { client, historical, reviewClient, decision };
}

test.each(['light', 'dark'] as const)('exports all rows and opens then returns from the exact historical queue in %s', async scheme => {
    const user = userEvent.setup();
    const { client, historical, reviewClient, decision } = fixture();
    const original = JSON.stringify([historical, decision]);
    render(<SplunkThemeProvider family="enterprise" colorScheme={scheme}>
        <ContentHygieneApp page="overview" inventoryClient={client} reviewClient={reviewClient} />
    </SplunkThemeProvider>);
    await user.click(await screen.findByRole('button', { name: 'Unresolved references' }));
    const queue = () => within(screen.getByRole('region', { name: 'Unresolved reference queue' }));
    const picker = await screen.findByRole('combobox', { name: 'Queue saved scan' });
    await user.click(picker);
    await user.click(screen.getByRole('option', { name: /scan-earlier/ }));
    expect(client.getSavedDependencySnapshot).not.toHaveBeenCalled();
    await user.click(queue().getByRole('button', { name: 'Load queue' }));
    await screen.findByRole('link', { name: 'source-00' });
    const ranked = within(queue().getByRole('region', { name: 'Unresolved reasons ranked by affected objects' }));
    expect(ranked.getAllByRole('row')[1]).toHaveTextContent('No match in checked catalog');
    expect(ranked.getAllByRole('row')[1]).toHaveTextContent('17');
    expect(queue().queryByRole('link', { name: 'source-16' })).not.toBeInTheDocument();
    await user.click(queue().getByRole('button', { name: 'Export unresolved queue' }));
    await user.click(screen.getByRole('menuitem', { name: 'Unresolved queue CSV' }));
    expect(jest.mocked(downloadCsv).mock.calls[0][2]).toHaveLength(18);
    await user.click(queue().getByRole('button', { name: 'Export unresolved queue' }));
    await user.click(screen.getByRole('menuitem', { name: 'Unresolved queue JSON' }));
    expect(downloadJson).toHaveBeenCalledWith('content-hygiene-unresolved-queue.json', expect.objectContaining({ scanId: historicalId, affectedObjectCount: 17 }));
    await user.click(queue().getByRole('button', { name: 'Ambiguous match or visibility' }));
    const link = queue().getByRole('link', { name: 'source-00' });
    expect(link).toHaveAttribute('href', expect.stringContaining('reason=ambiguous_scope'));
    await user.click(link);
    expect(await screen.findByRole('heading', { name: 'Unresolved references' })).toBeVisible();
    const params = new URLSearchParams(window.location.search);
    expect(Object.fromEntries(params)).toMatchObject({ object: 'source-00', scan: historicalId, evidenceScan: '1', direction: 'outbound', reason: 'ambiguous_scope' });
    expect(within(screen.getByRole('table')).getByRole('button', { name: 'peer' })).toBeVisible();
    await act(async () => {
        await new Promise<void>(resolve => {
            window.addEventListener('popstate', () => resolve(), { once: true }); window.history.back();
        });
    });
    await waitFor(() => expect(queue().getByRole('button', { name: 'Ambiguous match or visibility' })).toHaveAttribute('aria-pressed', 'true'));
    expect(client.getSavedDependencySnapshot).toHaveBeenCalledTimes(3);
    expect(client.getSavedDependencySnapshot).toHaveBeenNthCalledWith(1, historicalId, 'queue');
    expect(client.getSavedDependencySnapshot).toHaveBeenNthCalledWith(2, historicalId);
    expect(client.getSavedDependencySnapshot).toHaveBeenNthCalledWith(3, historicalId, 'queue');
    expect(reviewClient.upsertReview).not.toHaveBeenCalled(); expect(reviewClient.deleteReview).not.toHaveBeenCalled();
    expect(client.runFullScan).not.toHaveBeenCalled();
    expect(JSON.stringify([historical, decision])).toBe(original);
}, 30000);

test('rejects a substituted scan and hides stale results when selection changes', async () => {
    const user = userEvent.setup();
    const { client } = fixture();
    render(<SplunkThemeProvider family="enterprise" colorScheme="light"><UnresolvedQueuePanel app="example"
        client={client} currentScanId={publishedId} /></SplunkThemeProvider>);
    await user.click(await screen.findByRole('button', { name: 'Load queue' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No other scan was used');
    expect(screen.queryByRole('button', { name: 'Export unresolved queue' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('combobox', { name: 'Queue saved scan' }));
    await user.click(screen.getByRole('option', { name: /scan-earlier/ }));
    await user.click(screen.getByRole('button', { name: 'Load queue' }));
    expect(await screen.findByRole('button', { name: 'Export unresolved queue' })).toBeVisible();
    await user.click(screen.getByRole('combobox', { name: 'Queue saved scan' }));
    await user.click(screen.getByRole('option', { name: /scan-published/ }));
    expect(screen.queryByRole('button', { name: 'Export unresolved queue' })).not.toBeInTheDocument();
}, 18000);

test.each(['light', 'dark'] as const)('finds and exports all target sources and restores the exact filtered target in %s', async scheme => {
    const user = userEvent.setup();
    const { client, historical, reviewClient } = fixture();
    const duplicate = { ...historical.edges[0], edgeId: 'another-literal-reference', targetId: 'missing::index::example::unrelated', sourceLocation: 'query:9' };
    historical.edges.push(duplicate);
    render(<SplunkThemeProvider family="enterprise" colorScheme={scheme}>
        <ContentHygieneApp page="overview" inventoryClient={client} reviewClient={reviewClient} />
    </SplunkThemeProvider>);
    await user.click(await screen.findByRole('button', { name: 'Unresolved references' }));
    await user.click(await screen.findByRole('combobox', { name: 'Queue saved scan' }));
    await user.click(screen.getByRole('option', { name: /scan-earlier/ }));
    await user.click(screen.getByRole('button', { name: 'Load queue' }));
    expect(await screen.findByRole('button', { name: 'By reason' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'By target' }));
    await user.type(screen.getByRole('textbox', { name: 'Find a target' }), 'old_index');
    await user.click(screen.getByRole('combobox', { name: 'Target reason' }));
    await user.click(screen.getByRole('option', { name: 'No match in checked catalog' }));
    expect(screen.queryByRole('button', { name: 'unrelated' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'old_index' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Export selected target' }));
    await user.click(screen.getByRole('menuitem', { name: 'Selected target CSV' }));
    expect(jest.mocked(downloadCsv).mock.calls[0][2]).toHaveLength(17);
    await user.click(screen.getByRole('button', { name: 'Export selected target' }));
    await user.click(screen.getByRole('menuitem', { name: 'Selected target JSON' }));
    expect(downloadJson).toHaveBeenCalledWith('content-hygiene-unresolved-target.json', expect.objectContaining({
        scanId: historicalId, target: expect.objectContaining({ name: 'old_index', affectedObjectCount: 17 }),
    }));
    await user.click(screen.getByRole('link', { name: 'source-00' }));
    expect(await screen.findByText('Showing one saved reference.')).toBeVisible();
    expect(new URLSearchParams(window.location.search).get('reference')).toBe(historical.edges[0].edgeId);
    const tables = screen.getAllByRole('table');
    expect(tables.some(table => within(table).queryByRole('button', { name: 'old_index' }))).toBe(true);
    expect(tables.some(table => within(table).queryByRole('button', { name: 'unrelated' }))).toBe(false);
    await act(async () => { await new Promise<void>(resolve => {
        window.addEventListener('popstate', () => resolve(), { once: true }); window.history.back();
    }); });
    expect(await screen.findByRole('textbox', { name: 'Find a target' })).toHaveValue('old_index');
    expect(screen.getByRole('combobox', { name: 'Target reason' })).toHaveTextContent('No match in checked catalog');
    expect(reviewClient.upsertReview).not.toHaveBeenCalled(); expect(client.runFullScan).not.toHaveBeenCalled();
}, 40000);
