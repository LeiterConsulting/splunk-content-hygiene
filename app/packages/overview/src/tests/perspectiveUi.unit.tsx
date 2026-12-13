import React from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SplunkThemeProvider } from '@splunk/themes';
import { OverviewPage } from '../pages/OverviewPage';
import { ContentHygieneApp } from '../ContentHygieneApp';
import { OverviewWorkspace } from '../components/OverviewWorkspace';
import { object, now, review, snapshot, usage } from './milestoneFixtures';

beforeEach(() => {
    window.history.replaceState(null, '', '/Overview');
    jest.spyOn(Date, 'now').mockReturnValue(now);
});
afterEach(() => jest.restoreAllMocks());

const broken = { ...object('Broken report', 'Report'), healthStatus: 'broken' as const, usageEvidence: usage() };
const protectedObject = { ...object('System dashboard', 'Dashboard'), protected: true, healthStatus: 'protected' as const, inboundReferences: 7 };
const rows = snapshot([broken, protectedObject, { ...object('Regional', 'Report'), app: 'another' }]);
const read = jest.fn();
const client = { isAvailable: () => true, getLatestSnapshot: jest.fn(), getSavedDependencySnapshot: jest.fn(),
    runBoundedScan: jest.fn(), runFullScan: jest.fn(), runUsageScan: jest.fn(), readUserUsage: read };
const page = (scheme: 'light' | 'dark', data = rows, verified = true) =>
    <SplunkThemeProvider family="enterprise" colorScheme={scheme}>
        <OverviewPage snapshot={data} isLoading={false} inventoryClient={client} canCollect
            reviewsVerified={verified} reviews={[review(broken.objectId)]} />
    </SplunkThemeProvider>;

test.each(['light', 'dark'] as const)('switching questions preserves app scope and separates decisions in %s', async scheme => {
    const user = userEvent.setup();
    const { rerender } = render(page(scheme));
    const choose = (name: string) => user.click(screen.getByRole('button', { name }));
    await choose('Environment Health');
    expect(screen.getByRole('button', { name: 'Environment Health' })).toHaveFocus();
    const health = within(screen.getByRole('region', { name: 'Environment Health results' }));
    expect(health.getByRole('link', { name: broken.name })).toHaveAttribute('href', expect.stringContaining('tab=relationships'));
    expect(health.getByText('Successful execution')).toBeVisible();
    await user.click(screen.getByRole('combobox', { name: 'App' }));
    await user.click(screen.getByRole('option', { name: 'example' }));
    await choose('Content Optimization');
    expect(screen.getByText('Abandonment score: 40')).toBeVisible();
    expect(screen.getByRole('heading', { name: '1 object' })).toBeVisible();
    expect(screen.getByText('Retain')).toBeVisible();
    expect(screen.getByText('Successful execution')).toBeVisible();
    expect(screen.queryByText(protectedObject.name)).not.toBeInTheDocument();
    rerender(page(scheme, rows, false));
    expect(screen.getByText('Decision not verified')).toBeVisible();
    expect(screen.queryByText('Retain')).not.toBeInTheDocument();
    await choose('Dependency & Impact');
    expect(screen.getByRole('heading', { name: '2 objects' })).toBeVisible();
    expect(screen.getByText('Protected object')).toBeVisible();
    expect(screen.getAllByRole('link')[0]).toHaveAttribute('href',
        './DependencyExplorer?object=System%20dashboard&scan=scan-fixture&tab=impact&evidenceScan=1&activityRun=usage-fixture');
    await user.type(screen.getByRole('textbox', { name: 'Object name or type' }), 'unknown name');
    expect(screen.getByText('No objects match this view')).toBeVisible();
    await choose('Reset filters');
    expect(screen.getByRole('heading', { name: '3 objects' })).toBeVisible();
    await choose('Back to overview');
    expect(screen.getByRole('button', { name: 'Dependency & Impact' })).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'Environment Overview' })).toBeVisible();
    expect(read).not.toHaveBeenCalled();
    expect(client.runUsageScan).not.toHaveBeenCalled();
});

test.each(['light', 'dark'] as const)('stacking preserves the selected value, link and keyboard focus in %s', async scheme => {
    const user = userEvent.setup();
    const { container } = render(<OverviewWorkspace>{page(scheme)}</OverviewWorkspace>);
    const canvas = container.firstElementChild!;
    const resize = (width: number) => {
        Object.defineProperty(canvas, 'clientWidth', { value: width, configurable: true });
        act(() => { window.dispatchEvent(new Event('resize')); });
    };
    await user.click(screen.getByRole('button', { name: 'Dependency & Impact' }));
    const show = screen.getByRole('combobox', { name: 'Show' });
    await user.click(show);
    await user.click(screen.getByRole('option', { name: /Objects with incoming links/ }));
    const link = screen.getByRole('link', { name: protectedObject.name });
    const label = within(show).getByText('Objects with incoming links (1)');
    expect(getComputedStyle(label).whiteSpace).toBe('normal');
    expect(getComputedStyle(label).overflowWrap).toBe('anywhere');
    const countLabel = within(screen.getByRole('row', { name: /System dashboard/ })).getByText('Incoming links');
    expect(countLabel).not.toBeVisible();
    const box = screen.getByRole('textbox', { name: 'Object name or type' });
    await user.type(box, 'System');
    [502, 124, 302, 1014].forEach(width => {
        resize(width);
        expect(box).toHaveFocus();
        expect(box).toHaveValue('System');
        expect(screen.getByRole('link', { name: protectedObject.name })).toBe(link);
        expect(label).toHaveTextContent('Objects with incoming links (1)');
        expect(countLabel).toHaveStyle({ display: width < 820 ? 'block' : 'none' });
    });
    expect(read).not.toHaveBeenCalled();
});

test('scoped perspective cannot widen its app on reset or silently substitute another scan', async () => {
    window.history.replaceState(null, '', '/Overview?app=another');
    const user = userEvent.setup();
    const { rerender } = render(page('light'));
    await user.click(screen.getByRole('button', { name: 'Dependency & Impact' }));
    await user.click(screen.getByRole('button', { name: 'Reset filters' }));
    expect(screen.queryByRole('combobox', { name: 'App' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Regional' })).toBeVisible();
    expect(screen.queryByText(broken.name)).not.toBeInTheDocument();
    rerender(page('light', { ...rows, scan: { ...rows.scan, scanId: 'scan-next' }, usage: null }));
    expect(screen.getByRole('alert')).toHaveTextContent('saved inventory or usage check changed');
    expect(screen.queryByRole('link', { name: 'Regional' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Use updated evidence' }));
    expect(screen.getByRole('link', { name: 'Regional' })).toHaveAttribute('href', expect.stringContaining('scan=scan-next'));
    await user.click(screen.getByRole('button', { name: 'Back to app inventory' }));
    expect(screen.getByRole('heading', { name: 'App inventory: another' })).toBeVisible();
});

test('one Back restores the exact filter, search and page without saving evidence, decisions or accounts', async () => {
    const user = userEvent.setup();
    const data = snapshot(Array.from({ length: 24 }, (_, i) => ({ ...object(`Example ${String(i).padStart(2, '0')}`, 'Report'),
        inboundReferences: 1 })));
    const api = { ...client, getLatestSnapshot: jest.fn().mockResolvedValue(data),
        getSavedDependencySnapshot: jest.fn().mockResolvedValue({ ...data, usage: null }) };
    const reviews = { isAvailable: () => true, listReviews: jest.fn().mockResolvedValue([review('Example 21')]),
        upsertReview: jest.fn(), deleteReview: jest.fn() };
    jest.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    render(<SplunkThemeProvider family="enterprise" colorScheme="dark">
        <ContentHygieneApp page="overview" inventoryClient={api} reviewClient={reviews} />
    </SplunkThemeProvider>);
    await user.click(await screen.findByRole('button', { name: 'Dependency & Impact' }));
    await user.click(screen.getByRole('combobox', { name: 'Show' }));
    await user.click(screen.getByRole('option', { name: /Objects with incoming links/ }));
    // This test exercises history restoration. Apply the search once instead
    // of rerendering the entire first page for each intermediate prefix.
    await user.click(screen.getByRole('textbox', { name: 'Object name or type' }));
    await user.paste('Exam');
    await user.click(screen.getByRole('button', { name: /next/i }));
    expect(JSON.stringify(window.history.state)).not.toMatch(/Original rationale|Example 21|original-team|usageEvidence/);
    await user.click(screen.getByRole('link', { name: 'Example 21' }));
    expect(await screen.findByRole('heading', { name: 'Impact of removal' })).toBeVisible();
    expect(api.getSavedDependencySnapshot).toHaveBeenCalledWith(data.scan.scanId);
    expect(screen.getByText(/The usage check differs/)).toBeVisible();
    await act(async () => {
        const back = new Promise<void>(resolve => { window.addEventListener('popstate', () => resolve(), { once: true }); });
        window.history.back();
        await back;
    });
    expect(await screen.findByRole('heading', { name: 'Dependency & Impact' })).toBeVisible();
    expect(screen.getByRole('combobox', { name: 'Show' })).toHaveTextContent('Objects with incoming links');
    expect(screen.getByRole('textbox', { name: 'Object name or type' })).toHaveValue('Exam');
    expect(screen.getByRole('link', { name: 'Example 21' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Example 00' })).not.toBeInTheDocument();
    expect(read).not.toHaveBeenCalled();
    expect(reviews.upsertReview).not.toHaveBeenCalled();
    expect(reviews.deleteReview).not.toHaveBeenCalled();
});
