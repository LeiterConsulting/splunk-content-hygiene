import React from 'react';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SplunkThemeProvider } from '@splunk/themes';
import { ContentHygieneApp } from '../ContentHygieneApp';
import { DependencyPage } from '../pages/DependencyPage';
import { downloadCsv } from '../utils/downloadCsv';
import { downloadJson } from '../utils/downloadJson';
import { briefFixture } from './investigationBriefFixtures';
import { edge, object } from './milestoneFixtures';

jest.mock('../utils/downloadCsv', () => ({ downloadCsv: jest.fn() }));
jest.mock('../utils/downloadJson', () => ({ downloadJson: jest.fn() }));

beforeEach(() => { jest.clearAllMocks(); window.history.replaceState(null, '', '/DependencyExplorer'); });

test.each(['light', 'dark'] as const)('opens directional reason counts in the exact saved scan and exports beyond the page in %s', async scheme => {
    const user = userEvent.setup();
    const { item, data, saved } = briefFixture('Report', 'reason-center');
    const misses = Array.from({ length: 26 }, (_v, i) => ({
        ...edge(item.objectId, `missing::index::example::missing_${String(i).padStart(2, '0')}`, 'searches'), resolved: false,
        evidence: 'Captured selector; no matching target was found in the complete collector result', sourceLocation: `search:${i}`,
    }));
    data.edges.push(...misses, { ...edge(item.objectId, 'missing::index::example::other', 'searches'), resolved: false,
        evidence: 'Captured selector; target inventory is incomplete or non-authoritative, so absence cannot be asserted' });
    // The saved receipt, not stale object metadata, is authoritative in the relationship CSV.
    item.inventoryScanId = 'different-scan';
    const original = JSON.stringify([data, saved]);
    const onSaveReview = jest.fn(); const onDeleteReview = jest.fn();
    window.history.replaceState(null, '', `/DependencyExplorer?object=reason-center&kind=unresolved&scan=${data.scan.scanId}`);
    render(<SplunkThemeProvider family="enterprise" colorScheme={scheme}>
        <DependencyPage snapshot={data} isLoading={false} reviews={[saved]} canWriteReviews onSaveReview={onSaveReview} onDeleteReview={onDeleteReview} />
    </SplunkThemeProvider>);
    const count = screen.getByRole('link', { name: 'No match in checked catalog: 26' });
    const href = new URL(count.getAttribute('href')!, 'https://example.invalid');
    expect(Object.fromEntries(href.searchParams)).toMatchObject({ object: item.objectId, scan: data.scan.scanId, direction: 'outbound',
        kind: 'unresolved', reason: 'catalog_no_match', evidenceScan: '1' });
    count.focus(); await user.keyboard('{Enter}');
    const heading = screen.getByRole('heading', { name: 'Unresolved references' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByRole('button', { name: 'Clear reason filter' })).toBeVisible();
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(26);
    const exportMenu = async (name: string) => {
        await user.click(screen.getByRole('button', { name: 'Export investigation' }));
        await user.click(screen.getByRole('menuitem', { name }));
    };
    await exportMenu('Filtered relationships JSON');
    const json = jest.mocked(downloadJson).mock.calls[0][1] as { relationships: Array<{ unresolvedReasonCode: string; edge: unknown }> };
    expect(json).toMatchObject({ scanId: data.scan.scanId, unresolvedReasonFilter: 'catalog_no_match', direction: 'outbound' });
    expect(json.relationships.map(row => row.edge)).toEqual(misses);
    expect(json.relationships.every(row => row.unresolvedReasonCode === 'catalog_no_match')).toBe(true);
    await exportMenu('Filtered relationships CSV');
    const [, columns, csv] = jest.mocked(downloadCsv).mock.calls[0];
    expect(csv).toHaveLength(26);
    expect(csv.every(row => row[columns.indexOf('Unresolved reason code')] === 'catalog_no_match' &&
        row[columns.indexOf('Inventory scan ID')] === data.scan.scanId)).toBe(true);
    await act(async () => {
        await new Promise<void>(resolve => {
            window.addEventListener('popstate', () => resolve(), { once: true }); window.history.back();
        });
    });
    expect(new URLSearchParams(window.location.search).has('reason')).toBe(false);
    expect(new URLSearchParams(window.location.search).get('scan')).toBe(data.scan.scanId);
    expect(onSaveReview).not.toHaveBeenCalled(); expect(onDeleteReview).not.toHaveBeenCalled();
    expect(JSON.stringify([data, saved])).toBe(original);
}, 25000);

test.each(['light', 'dark'] as const)('filters to saved sourcetype evidence and exports exactly the matching rows in %s', async scheme => {
    const user = userEvent.setup();
    const { item, data, saved } = briefFixture('Report', 'report');
    const selector = { ...edge(item.objectId, 'missing::sourcetype::example::Vendor:Log', 'searches'), resolved: false, confidence: 'unknown' as const,
        evidence: 'SPL searches sourcetype Vendor:Log; target inventory is incomplete or non-authoritative, so absence cannot be asserted',
        sourceLocation: 'panel.dataSources.query:24; search:13' };
    const missing = { ...edge(item.objectId, 'missing::index::example::missing_index', 'searches'), resolved: false,
        evidence: 'SPL searches index missing_index; no matching target was found in the complete collector result', sourceLocation: 'search:7' };
    data.edges.push(selector, missing);
    const original = JSON.stringify([data, saved]);
    const onSaveReview = jest.fn(); const onDeleteReview = jest.fn();
    window.history.replaceState(null, '', `/DependencyExplorer?object=report&kind=unresolved&evidenceScan=1&scan=${data.scan.scanId}`);
    render(<SplunkThemeProvider family="enterprise" colorScheme={scheme}>
        <DependencyPage snapshot={data} isLoading={false} reviews={[saved]} canWriteReviews onSaveReview={onSaveReview} onDeleteReview={onDeleteReview} />
    </SplunkThemeProvider>);
    const table = within(screen.getByRole('table'));
    expect(table.getByText(/No matching target was found in the complete catalog/)).toBeVisible();
    await user.click(screen.getByRole('combobox', { name: 'Evidence kind' }));
    await user.click(screen.getByRole('option', { name: 'Unverified sourcetypes' }));
    expect(table.getAllByRole('row')).toHaveLength(2);
    expect(table.queryByRole('button', { name: 'missing_index' })).not.toBeInTheDocument();
    expect(table.getByText('Sourcetype not verified in this scan')).toBeVisible();
    expect(table.getByText(selector.sourceLocation, { exact: false })).toBeVisible();
    expect(table.getByRole('button', { name: 'Drill in' })).toBeDisabled();
    const params = new URLSearchParams(window.location.search);
    expect(params.get('kind')).toBe('unverified_sourcetype');
    expect(params.get('scan')).toBe(data.scan.scanId);
    expect(params.get('evidenceScan')).toBe('1');
    await user.click(screen.getByRole('button', { name: 'Export investigation' }));
    await user.click(screen.getByRole('menuitem', { name: 'Filtered relationships JSON' }));
    const exported = jest.mocked(downloadJson).mock.calls[0][1] as {
        relationships: Array<{ sourcetype: unknown }>; dependencyEvidence: { directions: Array<{ counts: { unresolved: number } }> };
    };
    expect(exported.relationships).toEqual([expect.objectContaining({ edge: selector, evidenceKind: 'unresolved', sourcetype: expect.objectContaining({
        field: 'sourcetype', value: 'Vendor:Log', sourceLocation: selector.sourceLocation,
    }) })]);
    expect(exported.dependencyEvidence.directions[1].counts.unresolved).toBe(2);
    await user.click(screen.getByRole('button', { name: 'Export investigation' }));
    await user.click(screen.getByRole('menuitem', { name: 'Filtered relationships CSV' }));
    const [, columns, rows] = jest.mocked(downloadCsv).mock.calls[0];
    expect(rows).toHaveLength(1);
    expect(JSON.parse(String(rows[0][columns.indexOf('Sourcetype evidence')]))).toEqual(exported.relationships[0].sourcetype);
    expect(onSaveReview).not.toHaveBeenCalled(); expect(onDeleteReview).not.toHaveBeenCalled();
    expect(JSON.stringify([data, saved])).toBe(original);
}, 20000);

test.each(['light', 'dark'] as const)('shows separate saved lookup file and definition matches without binding them in %s', async scheme => {
    const user = userEvent.setup();
    const { item, data, saved } = briefFixture('Report', 'report');
    const file = { ...object('lookup-file', 'Lookup File'), canonicalName: 'directory.csv', name: 'Directory CSV' };
    const definition = { ...object('lookup-definition', 'Lookup Definition'), canonicalName: 'directory.csv', name: 'Directory Definition',
        app: 'shared', sharing: 'global' };
    const link = { ...edge(item.objectId, 'missing::lookup_file::example::directory.csv', 'reads'), resolved: false,
        evidence: 'SPL reads lookup file directory.csv; namespace visibility or multiple candidates prevent deterministic resolution',
        sourceLocation: 'search:14' };
    data.objects.push(file, definition); data.edges.push(link);
    const original = JSON.stringify([data, saved]);
    const onSaveReview = jest.fn(); const onDeleteReview = jest.fn();
    window.history.replaceState(null, '', `/DependencyExplorer?object=report&kind=unresolved&evidenceScan=1&scan=${data.scan.scanId}`);
    render(<SplunkThemeProvider family="enterprise" colorScheme={scheme}>
        <DependencyPage snapshot={data} isLoading={false} reviews={[saved]} canWriteReviews onSaveReview={onSaveReview} onDeleteReview={onDeleteReview} />
    </SplunkThemeProvider>);
    const table = within(screen.getByRole('table'));
    expect(table.getByText(/captured both a lookup file and a lookup definition/)).toBeVisible();
    expect(table.getByRole('button', { name: 'Drill in' })).toBeDisabled();
    const exportFormat = async (label: string) => {
        await user.click(screen.getByRole('button', { name: 'Export investigation' }));
        await user.click(screen.getByRole('menuitem', { name: label }));
    };
    await exportFormat('Filtered relationships JSON');
    const exported = jest.mocked(downloadJson).mock.calls[0][1] as {
        relationships: Array<{ lookupRead: unknown; edge: unknown; evidenceKind: string }>;
        dependencyEvidence: { directions: Array<{ unresolvedExamples: Array<{lookupRead?: unknown}> }> };
    };
    expect(exported.relationships[0]).toMatchObject({ edge: link, evidenceKind: 'unresolved',
        lookupRead: { status: 'multiple_in_scope', files: { matches: [{ id: file.objectId }] },
            definitions: { matches: [{ id: definition.objectId }] } } });
    expect(exported.dependencyEvidence.directions[1].unresolvedExamples[0].lookupRead).toEqual(exported.relationships[0].lookupRead);
    await exportFormat('Filtered relationships CSV');
    const [, columns, rows] = jest.mocked(downloadCsv).mock.calls[0];
    expect(JSON.parse(String(rows[0][columns.indexOf('Requested lookup read evidence')]))).toEqual(exported.relationships[0].lookupRead);
    table.getByRole('button', { name: 'Show captured lookup matches' }).focus();
    await user.keyboard('{Enter}');
    const files = within(table.getByRole('region', { name: 'Lookup files' }));
    const definitions = within(table.getByRole('region', { name: 'Lookup definitions' }));
    expect(files.getByRole('button', { name: 'Inspect captured lookup file Directory CSV in example' })).toBeVisible();
    definitions.getByRole('button', { name: 'Inspect captured lookup definition Directory Definition in shared' }).focus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('complementary', { name: 'Details for Directory Definition' }).querySelector('h2')).toHaveFocus();
    expect(window.location.pathname).toBe('/DependencyExplorer');
    expect(new URLSearchParams(window.location.search).get('object')).toBe(item.objectId);
    expect(new URLSearchParams(window.location.search).get('scan')).toBe(data.scan.scanId);
    expect(new URLSearchParams(window.location.search).get('kind')).toBe('unresolved');
    expect(new URLSearchParams(window.location.search).get('inspect')).toBe(definition.objectId);
    expect(onSaveReview).not.toHaveBeenCalled(); expect(onDeleteReview).not.toHaveBeenCalled();
    expect(JSON.stringify([data, saved])).toBe(original);
}, 20000);

test.each(['light', 'dark'] as const)('explains a filtered zero without hiding unfiltered evidence and exports it in %s', async scheme => {
    const user = userEvent.setup();
    const { item, data, saved } = briefFixture('Macro', 'subject');
    const caller = object('caller');
    data.objects.push(caller);
    data.edges.push(edge(caller.objectId, item.objectId));
    data.scan.warnings = ['Macros: Forbidden', 'Lookup definitions: Forbidden'];
    data.scan.status = 'partial';
    item.reviewEvidence!.coverage!.inbound = { status: 'partial', digest: 'limited', sourceCount: 0, sourceObjectIds: [],
        reasons: ['Potential source catalogs are incomplete: macros.'] };
    window.history.replaceState(null, '', '/DependencyExplorer?object=subject&direction=outbound');
    const onSaveReview = jest.fn(); const onDeleteReview = jest.fn();
    render(<SplunkThemeProvider family="enterprise" colorScheme={scheme}>
        <DependencyPage snapshot={data} isLoading={false} reviews={[saved]} canWriteReviews onSaveReview={onSaveReview} onDeleteReview={onDeleteReview} />
    </SplunkThemeProvider>);
    const panel = () => within(screen.getByRole('region', { name: 'Dependency evidence' }));
    expect(screen.getByText('No outgoing links found in this scan')).toBeVisible();
    const incoming = within(panel().getByRole('region', { name: 'Incoming dependency evidence' }));
    expect(incoming.getByText('Incoming · Partial coverage')).toBeVisible();
    expect(incoming.getByText('1')).toBeVisible();
    expect(panel().getByText('Macros: access denied.')).toBeVisible();
    expect(panel().getByText('No dependency references found in the checked scope.')).toBeVisible();
    const expand = panel().getByRole('button', { name: 'Show dependency coverage details' });
    expand.focus(); await user.keyboard('{Enter}');
    expect(panel().getByText(/Potential source catalogs are incomplete: macros/)).toBeVisible();
    expect(panel().queryByText(/Lookup definitions/)).not.toBeInTheDocument();
    const exportMenu = async (format: string) => {
        await user.click(screen.getByRole('button', { name: 'Export investigation' }));
        await user.click(screen.getByRole('menuitem', { name: `Dependency evidence ${format}` }));
    };
    await exportMenu('JSON');
    expect(downloadJson).toHaveBeenCalledWith('content-hygiene-dependency-evidence.json', expect.objectContaining({
        objectId: item.objectId, directions: [expect.objectContaining({ counts: expect.objectContaining({ configured: 1 }),
            catalogs: [expect.objectContaining({ id: 'macros', status: 'access_denied' })] }), expect.objectContaining({ coverage: 'checked' })],
    }));
    const exported = jest.mocked(downloadJson).mock.calls[0][1];
    await user.click(screen.getByRole('button', { name: 'Assess removal impact' }));
    expect(panel().getByText('Macros: access denied.')).toBeVisible();
    expect(screen.getByText('Do not plan removal yet.')).toBeVisible();
    await exportMenu('CSV');
    const [filename, columns, rows] = jest.mocked(downloadCsv).mock.calls[0];
    expect(filename).toBe('content-hygiene-dependency-evidence.csv');
    expect(rows[0][columns.indexOf('Configured')]).toBe(1);
    expect(rows[0][columns.indexOf('Main coverage limit')]).toBe('Macros: access denied.');
    await exportMenu('JSON');
    expect(jest.mocked(downloadJson).mock.calls[1][1]).toEqual(exported);
    expect(onSaveReview).not.toHaveBeenCalled(); expect(onDeleteReview).not.toHaveBeenCalled();
}, 20000);

test('impact evidence and its export follow the inspected object rather than the map center', async () => {
    const user = userEvent.setup();
    const { item, data } = briefFixture('Macro', 'center');
    const peer = object('linked lookup', 'Lookup Definition');
    data.objects.push(peer);
    data.edges.push(edge(item.objectId, peer.objectId, 'uses_lookup'));
    window.history.replaceState(null, '', '/DependencyExplorer?object=center&inspect=linked%20lookup&tab=impact');
    render(<SplunkThemeProvider family="enterprise" colorScheme="light">
        <DependencyPage snapshot={data} isLoading={false} reviews={[]} canWriteReviews={false} onSaveReview={jest.fn()} onDeleteReview={jest.fn()} />
    </SplunkThemeProvider>);
    const evidence = within(screen.getByRole('region', { name: 'Dependency evidence' }));
    expect(evidence.getByText(/linked lookup · example · Scan collected/)).toBeVisible();
    expect(evidence.getByText('Incoming · Coverage not recorded')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Export investigation' }));
    await user.click(screen.getByRole('menuitem', { name: 'Full removal impact JSON' }));
    expect(downloadJson).toHaveBeenCalledWith('content-hygiene-impact.json', expect.objectContaining({
        selectedObject: expect.objectContaining({ objectId: peer.objectId }),
        dependencyEvidence: expect.objectContaining({ objectId: peer.objectId,
            directions: [expect.objectContaining({ coverage: 'not_recorded', counts: expect.objectContaining({ configured: 1 }) }), expect.anything()] }),
    }));
});

test.each(['light', 'dark'] as const)('opens the exact inspected object and unresolved list, then Back restores impact in %s', async scheme => {
    const user = userEvent.setup();
    const { item, data, saved } = briefFixture('App', 'center');
    const peer = object('linked report', 'Report');
    const unresolved = { ...edge(peer.objectId, 'missing::lookup::example::directory', 'may_use_lookup'),
        resolved: false, evidence: 'Literal argument; target inventory is incomplete or non-authoritative, so absence cannot be asserted', sourceLocation: 'panel:4 search' };
    const unknown = { ...edge(peer.objectId, 'missing::lookup::example::older', 'uses_lookup'), resolved: false, sourceLocation: null };
    data.objects.push(peer);
    data.edges.push(edge(peer.objectId, item.objectId, 'belongs_to'), unresolved, unknown);
    const initial = '/DependencyExplorer?object=center&inspect=linked%20report&tab=impact&direction=inbound';
    window.history.replaceState(null, '', initial);
    const onSaveReview = jest.fn(); const onDeleteReview = jest.fn();
    render(<SplunkThemeProvider family="enterprise" colorScheme={scheme}>
        <DependencyPage snapshot={data} isLoading={false} reviews={[saved]} canWriteReviews onSaveReview={onSaveReview} onDeleteReview={onDeleteReview} />
    </SplunkThemeProvider>);
    const jump = screen.getByRole('link', { name: 'Inspect the unresolved references' });
    expect(jump.getAttribute('href')).toMatch(/object=linked%20report/);
    expect(jump.getAttribute('href')).toContain(`scan=${data.scan.scanId}`);
    const push = jest.spyOn(window.history, 'pushState');
    try {
        jump.focus(); await user.keyboard('{Enter}');
        expect(push).toHaveBeenCalledTimes(1);
    } finally { push.mockRestore(); }
    const title = screen.getByRole('heading', { name: 'Unresolved references' });
    await waitFor(() => expect(title).toHaveFocus());
    expect(window.location.search).toContain('evidenceScan=1');
    expect(window.location.search).not.toContain('inspect=');
    expect(screen.getByRole('combobox', { name: 'Evidence kind' })).toHaveTextContent('Unresolved');
    const table = within(screen.getByRole('table'));
    expect(table.getAllByRole('row')).toHaveLength(3);
    expect(table.getByText('Source: panel:4 search')).toBeVisible();
    expect(table.getByText('The saved scan did not record why the binding could not be verified.')).toBeVisible();
    expect(table.getByText('Source location was not recorded.')).toBeVisible();
    const openExport = async (name: string) => {
        await user.click(screen.getByRole('button', { name: 'Export investigation' }));
        await user.click(screen.getByRole('menuitem', { name }));
    };
    await openExport('Filtered relationships JSON');
    const exportValue = jest.mocked(downloadJson).mock.calls[0][1] as { relationships: Array<{ evidenceKind: string; unresolvedReason: string }>; dependencyEvidence: { directions: Array<{ counts: object }> } };
    expect(exportValue.relationships).toHaveLength(2);
    expect(exportValue.relationships.every(row => row.evidenceKind === 'unresolved' && row.unresolvedReason)).toBe(true);
    expect(exportValue.dependencyEvidence.directions[1].counts).toMatchObject({ unresolved: 2, membership: 1 });
    await openExport('Filtered relationships CSV');
    const [, columns, rows] = jest.mocked(downloadCsv).mock.calls[0];
    expect(rows.map(row => row[columns.indexOf('Relationship evidence kind')])).toEqual(['unresolved', 'unresolved']);
    expect(rows.every(row => row[columns.indexOf('Unresolved reference reason')])).toBe(true);
    await act(async () => {
        await new Promise<void>(resolve => {
            window.addEventListener('popstate', () => resolve(), { once: true }); window.history.back();
        });
    });
    expect(screen.getByRole('tab', { name: 'Removal impact', selected: true })).toBeVisible();
    expect(window.location.search).toContain('object=center');
    expect(window.location.search).toContain('inspect=linked%20report');
    expect(window.location.search).toContain('direction=inbound');
    expect(window.location.search).not.toContain('kind=');
    expect(onSaveReview).not.toHaveBeenCalled(); expect(onDeleteReview).not.toHaveBeenCalled();
}, 20000);

test('the app header counts unresolved links separately, and a self-link is one row per direction', () => {
    const { item, data } = briefFixture('App', 'center');
    const peer = object('peer');
    data.objects.push(peer);
    data.edges.push({ ...edge(peer.objectId, item.objectId, 'may_use_lookup'), resolved: false },
        { ...edge(item.objectId, item.objectId), resolved: false });
    window.history.replaceState(null, '', '/DependencyExplorer?object=center&kind=unresolved');
    render(<SplunkThemeProvider family="enterprise" colorScheme="light">
        <DependencyPage snapshot={data} isLoading={false} reviews={[]} canWriteReviews={false} onSaveReview={jest.fn()} onDeleteReview={jest.fn()} />
    </SplunkThemeProvider>);
    expect(screen.getByText(/0 incoming configuration links · 0 potential incoming links · 2 unresolved incoming references · 1 outgoing link/)).toBeVisible();
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(4);
});

test.each([false, true])('a bookmarked evidence scope never substitutes the latest graph (available: %s)', async available => {
    const { item, data } = briefFixture('Report', 'subject');
    data.edges.push({ ...edge(item.objectId, 'missing::lookup::example::file', 'uses_lookup'), resolved: false });
    const inventoryClient = { isAvailable: () => true,
        getSavedDependencySnapshot: available ? jest.fn().mockResolvedValue(data) : jest.fn().mockRejectedValue(new Error('The saved scan is unavailable.')),
        getLatestSnapshot: jest.fn(), runBoundedScan: jest.fn(), runFullScan: jest.fn(), runUsageScan: jest.fn() };
    const reviewClient = { isAvailable: () => true, listReviews: jest.fn().mockResolvedValue([]), upsertReview: jest.fn(), deleteReview: jest.fn() };
    window.history.replaceState(null, '', `/DependencyExplorer?object=subject&scan=${data.scan.scanId}&kind=unresolved&evidenceScan=1`);
    render(<SplunkThemeProvider family="enterprise" colorScheme="light">
        <ContentHygieneApp page="dependency-explorer" inventoryClient={inventoryClient} reviewClient={reviewClient} />
    </SplunkThemeProvider>);
    if (available) {
        expect(await screen.findByRole('heading', { name: 'Unresolved references' })).toBeVisible();
    } else {
        expect(await screen.findByText('Saved dependency evidence is unavailable')).toBeVisible();
        expect(screen.getByRole('button', { name: 'Open latest inventory' })).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Export investigation' })).not.toBeInTheDocument();
    }
    expect(inventoryClient.getSavedDependencySnapshot).toHaveBeenCalledWith(data.scan.scanId);
    expect(inventoryClient.getLatestSnapshot).not.toHaveBeenCalled();
    expect(inventoryClient.runFullScan).not.toHaveBeenCalled();
    expect(reviewClient.upsertReview).not.toHaveBeenCalled();
}, 15000);

test.each(['light', 'dark'] as const)('inspects an exported candidate without following or resolving the route in %s', async scheme => {
    const user = userEvent.setup();
    const { item, data, saved } = briefFixture('Navigation Menu', 'menu');
    const exported = { ...object('shared-view', 'Dashboard'), canonicalName: 'reports', name: 'Reporting View', app: 'shared', sharing: 'global' };
    const link = { ...edge(item.objectId, 'missing::dashboard::example::reports', 'navigates_to'), resolved: false,
        evidence: 'Declared navigates to: view reports in exact app example. This is a configured interaction, not observed execution or activity.; namespace visibility or multiple candidates prevent deterministic resolution',
        sourceLocation: 'nav.view@name' };
    data.objects.push(exported); data.edges.push(link);
    const original = JSON.stringify([data, saved]);
    const onSaveReview = jest.fn(); const onDeleteReview = jest.fn();
    window.history.replaceState(null, '', `/DependencyExplorer?object=menu&kind=unresolved&evidenceScan=1&scan=${data.scan.scanId}`);
    render(<SplunkThemeProvider family="enterprise" colorScheme={scheme}>
        <DependencyPage snapshot={data} isLoading={false} reviews={[saved]} canWriteReviews onSaveReview={onSaveReview} onDeleteReview={onDeleteReview} />
    </SplunkThemeProvider>);
    const table = within(screen.getByRole('table'));
    expect(table.getByText(/matching exported view was captured in another app/)).toBeVisible();
    expect(table.getByText('Source: nav.view@name')).toBeVisible();
    expect(table.getByRole('button', { name: 'Drill in' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Export investigation' }));
    await user.click(screen.getByRole('menuitem', { name: 'Filtered relationships JSON' }));
    expect(downloadJson).toHaveBeenCalledWith('content-hygiene-dependencies.json', expect.objectContaining({ relationships: [expect.objectContaining({
        edge: link, evidenceKind: 'unresolved', navigationTarget: expect.objectContaining({ status: 'exported_elsewhere',
            matches: [expect.objectContaining({ id: exported.objectId, location: 'exported_elsewhere' })] }),
    })] }));
    await user.click(screen.getByRole('button', { name: 'Export investigation' }));
    await user.click(screen.getByRole('menuitem', { name: 'Filtered relationships CSV' }));
    const [, columns, rows] = jest.mocked(downloadCsv).mock.calls[0];
    expect(JSON.parse(String(rows[0][columns.indexOf('Requested navigation view evidence')]))).toMatchObject({ requestedApp: 'example', requestedView: 'reports' });
    table.getByRole('button', { name: 'Show captured view matches' }).focus();
    await user.keyboard('{Enter}');
    const open = table.getByRole('button', { name: 'Inspect captured view Reporting View in shared' });
    open.focus(); await user.keyboard('{Enter}');
    expect(screen.getByRole('complementary', { name: 'Details for Reporting View' }).querySelector('h2')).toHaveFocus();
    expect(window.location.pathname).toBe('/DependencyExplorer');
    expect(window.location.search).toContain('object=menu');
    expect(window.location.search).toContain(`scan=${data.scan.scanId}`);
    expect(window.location.search).toContain('inspect=shared-view');
    expect(window.location.search).toContain('kind=unresolved');
    expect(JSON.stringify([data, saved])).toBe(original);
    expect(onSaveReview).not.toHaveBeenCalled(); expect(onDeleteReview).not.toHaveBeenCalled();
}, 18000);
