import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SplunkThemeProvider } from '@splunk/themes';
import { GovernancePanel } from '../components/GovernancePanel';
import { ReviewLibraryPage } from '../pages/ReviewLibraryPage';
import { DependencyPage } from '../pages/DependencyPage';
import { decisionFixture } from './decisionRiskFixtures';
import { now } from './milestoneFixtures';

beforeEach(() => {
    window.history.replaceState(null, '', '/Overview');
    jest.spyOn(Date, 'now').mockReturnValue(now);
});
afterEach(() => jest.restoreAllMocks());

test.each(['light', 'dark'] as const)('follow one confirmed review from governance into the exact scan in %s', async colorScheme => {
    const user = userEvent.setup();
    const { data, saved, item } = decisionFixture();
    const open = jest.fn();
    const client = { isAvailable: () => true, getLatestSnapshot: jest.fn(), runFullScan: jest.fn(), runUsageScan: jest.fn(),
        runBoundedScan: jest.fn(), readActivity: jest.fn(), readReviewEvidence: jest.fn().mockResolvedValue(new Map([[item.objectId, item.reviewEvidence]])) };
    const theme = (node: React.ReactNode) => <SplunkThemeProvider family="enterprise" colorScheme={colorScheme}>{node}</SplunkThemeProvider>;
    const props = { snapshot: data, reviews: [saved], canWriteReviews: false, isLoading: false, onSaveReview: jest.fn(), onDeleteReview: jest.fn() };
    const start = { view: 'governance' as const, app: item.app, order: 'priority' as const, filter: 'decisions_at_risk' };
    const { unmount } = render(theme(<GovernancePanel initialApp="" start={start} snapshot={data} reviews={[saved]}
        verified client={client} openExplorer={open} />));
    const list = within(await screen.findByRole('region', { name: 'Review worklist' }));
    expect(list.getByText('New dependent')).toBeVisible();
    expect(list.getByText('other · external')).toBeVisible();
    const review = list.getByRole('link', { name: 'subject' }).getAttribute('href')!;
    const explorer = list.getByRole('link', { name: 'Inspect changes for subject' });
    const url = explorer.getAttribute('href')!;
    explorer.focus();
    await user.keyboard('{Enter}');
    expect(open).toHaveBeenCalledWith({ object: 'subject', scan: 'scan-fixture', tab: 'changes', evidenceScan: '1' });
    expect(JSON.stringify(window.history.state)).not.toMatch(/original-team|reviewer|external|other/);
    expect(client.readActivity).not.toHaveBeenCalled();
    expect(client.runFullScan).not.toHaveBeenCalled();
    expect(client.readReviewEvidence).toHaveBeenCalledTimes(1);
    unmount();
    window.history.replaceState(null, '', review);
    const library = render(theme(<ReviewLibraryPage {...props} loadError={null} />));
    expect(within(screen.getByRole('region', { name: 'Decision risk' })).getByText(/New dependent · external/)).toBeVisible();
    library.unmount();
    window.history.replaceState(null, '', url);
    render(theme(<DependencyPage {...props} />));
    const evidence = within(screen.getByRole('region', { name: 'Decision risk' }));
    expect(evidence.getByText(/Search clause 1/)).toBeVisible();
    await user.click(evidence.getByRole('button', { name: 'Inspect other' }));
    expect(new URLSearchParams(window.location.search).get('object')).toBe('other');
    expect(new URLSearchParams(window.location.search).get('evidenceScan')).toBe('1');
    expect(props.onSaveReview).not.toHaveBeenCalled();
    expect(props.onDeleteReview).not.toHaveBeenCalled();
}, 20000);
