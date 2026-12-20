import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SplunkThemeProvider } from '@splunk/themes';
import { OverviewPage } from '../pages/OverviewPage';
import { MyInvestigations } from '../components/MyInvestigations';
import { Investigation, InvestigationClient, SavedInvestigation } from '../services/investigations';
import { snapshot, object } from './milestoneFixtures';

const item: SavedInvestigation = { id: 'one', app: 'example', view: 'health', filter: 'repair', order: 'name' };
const data = snapshot([{ ...object('Broken'), healthStatus: 'broken' }, { ...object('Elsewhere'), app: 'other' }]);
const client = () => ({
    list: jest.fn().mockResolvedValue([item]), verify: jest.fn().mockResolvedValue(undefined),
    save: jest.fn().mockResolvedValue([item]), remove: jest.fn().mockResolvedValue([]),
});
const page = (api: InvestigationClient, start?: Investigation) => <SplunkThemeProvider family="enterprise" colorScheme="light">
    <OverviewPage snapshot={data} reviews={[]} isLoading={false} initialInvestigation={start} investigations={api} openInvestigation={jest.fn()} />
</SplunkThemeProvider>;
beforeEach(() => window.history.replaceState(null, '', '/Overview'));

test.each(['light', 'dark'] as const)('manage a private view, open without metadata and require explicit removal in %s', async scheme => {
    const api = client();
    const open = jest.fn();
    const user = userEvent.setup();
    render(<SplunkThemeProvider family="enterprise" colorScheme={scheme}>
        <MyInvestigations apps={['example', 'other']} client={api} open={open} />
    </SplunkThemeProvider>);
    const click = (name: string) => user.click(screen.getByRole('button', { name }));
    const pick = async (name: string, option: string) => {
        await user.click(screen.getByRole('combobox', { name }));
        await user.click(screen.getByRole('option', { name: option }));
    };
    expect(api.list).not.toHaveBeenCalled();
    screen.getByRole('button', { name: 'Saved views & templates' }).focus();
    await user.keyboard('{Enter}');
    await screen.findByRole('button', { name: 'Open' });
    await click('Open');
    expect(api.verify).toHaveBeenCalledWith(item, item);
    expect(open).toHaveBeenCalledWith({ app: 'example', view: 'health', filter: 'repair', order: 'name' });
    await click('Duplicate');
    expect(screen.getByRole('button', { name: 'Save investigation' })).toBeDisabled();
    await pick('App', 'other');
    await click('Save investigation');
    expect(api.save).toHaveBeenCalledWith(expect.objectContaining({ app: 'other' }), undefined);
    await click('Edit');
    await pick('Sort results', 'Repairs first');
    await click('Save changes');
    expect(api.save).toHaveBeenCalledWith(expect.objectContaining({ order: 'priority' }), item);
    await click('Remove');
    await click('Cancel');
    expect(api.remove).not.toHaveBeenCalled();
    await click('Remove');
    await click('Remove investigation');
    expect(api.remove).toHaveBeenCalledWith(item);
    expect(await screen.findByText(/No saved views yet/)).toBeVisible();
    await click('Use template');
    expect(screen.getByRole('button', { name: 'Open investigation' })).toBeDisabled();
    await pick('App', 'example');
    await click('Open investigation');
    expect(open).toHaveBeenLastCalledWith({ view: 'governance', app: 'example', order: 'priority', filter: 'unreviewed' });
});

test('an unavailable app never falls back to all apps or opens from a stale definition', async () => {
    const api = client();
    api.list.mockResolvedValue([{ ...item, app: 'gone' }]);
    const user = userEvent.setup();
    render(page(api));
    await user.click(screen.getByRole('button', { name: 'Saved views & templates' }));
    expect(await screen.findByRole('button', { name: 'Open' })).toBeDisabled();
    expect(screen.getByText(/App unavailable in this inventory/)).toBeVisible();
});

test.each([
    ['Environment Health', 'health', 'priority'], ['Content Optimization', 'optimization', 'all'],
    ['Dependency & Impact', 'impact', 'all'], ['Governance & Progress', 'governance', 'all'],
])('save from %s excludes textbox queries and scan identifiers', async (name, view, filter) => {
    const user = userEvent.setup();
    const api = client();
    api.list.mockResolvedValue([]);
    render(page(api));
    await user.click(screen.getByRole('button', { name }));
    await user.click(await screen.findByRole('combobox', { name: 'App' }));
    await user.click(screen.getByRole('option', { name: 'example' }));
    if (view !== 'governance') {
        const input = screen.getByRole('textbox', { name: 'Object name or type' });
        await user.click(input);
        await user.paste('unsaved text');
        expect(screen.getByRole('button', { name: 'Save investigation' })).toBeDisabled();
        await user.clear(input);
    }
    await user.click(screen.getByRole('button', { name: 'Save investigation' }));
    expect(await screen.findByText(/Saved to My Investigations/)).toBeVisible();
    expect(api.save).toHaveBeenCalledWith({ app: 'example', view, filter, order: 'priority' });
});

test('opening a saved perspective resets the previous search and pins current evidence', async () => {
    const { id, ...start } = item;
    render(page(client(), start));
    const results = within(screen.getByRole('region', { name: 'Environment Health results' }));
    expect(results.getByRole('link', { name: 'Broken' })).toHaveAttribute('href', expect.stringContaining('scan=scan-fixture'));
    expect(screen.getByRole('combobox', { name: 'Show' })).toHaveTextContent('Broken references');
    expect(screen.getByRole('combobox', { name: 'Sort results' })).toHaveTextContent('Object name');
    expect(screen.getByRole('textbox', { name: 'Object name or type' })).toHaveValue('');
    expect(id).toBe('one');
});
