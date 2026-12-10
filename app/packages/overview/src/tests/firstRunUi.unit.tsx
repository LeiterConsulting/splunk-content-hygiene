import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SplunkThemeProvider } from '@splunk/themes';
import { OverviewPage } from '../pages/OverviewPage';
import { DependencyPage } from '../pages/DependencyPage';
import { ReviewLibraryPage } from '../pages/ReviewLibraryPage';
import { navigateToView } from '../utils/navigation';
import { edge, object, snapshot } from './milestoneFixtures';

jest.mock('../utils/navigation', () => ({ ...jest.requireActual('../utils/navigation'), navigateToView: jest.fn() }));
beforeEach(() => { window.history.replaceState(null, '', '/Overview'); jest.clearAllMocks(); });

const app = { ...object('toolkit', 'App'), name: 'AI Toolkit', app: 'Splunk_ML_Toolkit' };
const report = { ...object('report', 'Report'), name: 'Build Asset Table', app: app.app, protected: true, healthStatus: 'protected' as const };
const member = { ...object('a-member'), name: 'A bundled macro', app: app.app };
const data = snapshot([member, app, report], [edge(member.objectId, app.objectId, 'belongs_to'),
    edge(report.objectId, app.objectId, 'belongs_to')]);
const props = { snapshot: data, isLoading: false, reviews: [], canWriteReviews: false, onSaveReview: jest.fn(), onDeleteReview: jest.fn() };
const frame = (scheme: 'light' | 'dark', child: React.ReactNode) => <SplunkThemeProvider family="enterprise" colorScheme={scheme}>{child}</SplunkThemeProvider>;

test.each(['light', 'dark'] as const)('Overview finds protected objects and ranks an exact app ID above its members in %s', async scheme => {
    const user = userEvent.setup();
    render(frame(scheme, <OverviewPage {...props} />));
    const finder = screen.getByRole('combobox', { name: 'Find an object' });
    await user.click(finder);
    fireEvent.change(finder, { target: { value: 'Splunk_ML_Toolkit' } });
    const options = await screen.findAllByRole('option');
    expect(options[0]).toHaveTextContent('AI Toolkit');
    await user.click(options[0]);
    expect(navigateToView).toHaveBeenLastCalledWith('overview', { app: app.app });
    await user.clear(finder);
    await user.click(finder);
    fireEvent.change(finder, { target: { value: 'build asset' } });
    await user.keyboard('{ArrowDown}{Enter}');
    expect(navigateToView).toHaveBeenLastCalledWith('dependencies', { object: report.objectId, scan: data.scan.scanId });
});

test('an app name opens its full inventory instead of a candidate filter', async () => {
    const user = userEvent.setup();
    const { unmount } = render(frame('light', <OverviewPage {...props} />));
    await user.click(screen.getByRole('button', { name: app.app }));
    expect(navigateToView).toHaveBeenCalledWith('overview', { app: app.app });
    unmount();
    window.history.pushState(null, '', `/Overview?app=${app.app}`);
    render(frame('light', <OverviewPage {...props} />));
    expect(screen.getByRole('heading', { name: `App inventory: ${app.app}` })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Review app candidates' })).toHaveAttribute('href', `./CleanupCandidates?app=${app.app}`);
    const objects = within(screen.getByRole('region', { name: 'Objects in this app' }));
    expect(objects.getByRole('button', { name: report.name })).toBeVisible();
    expect(objects.getByText('Protected')).toBeVisible();
});

test('Explorer starts with membership evidence, opens the map on request, and does not recenter on no matches', async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, '', `/DependencyExplorer?object=${app.objectId}`);
    render(frame('dark', <DependencyPage {...props} />));
    expect(screen.getByText(/2 app membership links · 0 incoming configuration links · 0 potential incoming links/)).toBeVisible();
    expect(screen.getAllByText('App membership — not usage')).toHaveLength(2);
    expect(screen.queryByRole('region', { name: `Dependency graph centered on ${app.name}` })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show dependency map' }));
    expect(screen.getByRole('region', { name: `Dependency graph centered on ${app.name}` })).toBeVisible();
    const search = screen.getByRole('combobox', { name: 'Find an object' });
    fireEvent.change(search, { target: { value: 'no such object' } });
    expect(search).toHaveAccessibleDescription('No matching objects. Viewing AI Toolkit. Choose a result to switch objects.');
    expect(screen.getByRole('heading', { name: app.name })).toBeVisible();
});

test('empty Library shows a starting action instead of filters or bulk controls', () => {
    render(frame('light', <ReviewLibraryPage {...props} loadError={null} />));
    expect(screen.getByText('No saved reviews yet')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Find candidates' })).toBeVisible();
    expect(screen.queryByRole('form', { name: 'Review library filters' })).not.toBeInTheDocument();
});
