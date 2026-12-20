import React from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SplunkThemeProvider } from '@splunk/themes';
import { governanceChanges, governanceReport, governanceScope } from '../services/governance';
import { compareSnapshots } from '../services/snapshotChanges';
import { OverviewPage } from '../pages/OverviewPage';
import { GovernancePanel } from '../components/GovernancePanel';
import { AppPolicyContext } from '../components/AppPolicyContext';
import { appPolicyStore } from '../services/appPolicies';
import { object, review, snapshot, now } from './milestoneFixtures';
import { briefFixture } from './investigationBriefFixtures';
import type { InventoryClient } from '../types';

beforeEach(() => {
    window.history.replaceState(null, '', '/Overview');
    jest.spyOn(Date, 'now').mockReturnValue(now);
});
afterEach(() => jest.restoreAllMocks());

const { item, saved } = briefFixture();
const data = snapshot([item, object('awaiting'), object('pending'), object('stop'), object('uncertain'),
    { ...object('foreign'), app: 'other' }, { ...object('healthy'), healthStatus: 'active' }]);
const reviews = [saved, review('awaiting', { stage: 'awaiting_owner' }), review('pending', { removed: true }),
    review('stop', { stage: 'blocked' }), review('uncertain', { persistenceIssue: 'Invalid record' }),
    review('absent'), review('healthy', { stage: 'investigating' }), review('foreign', { app: 'other' })];
const evidence = new Map([[item.objectId, item.reviewEvidence]]);
const scope = governanceScope(data, 'example', reviews)!;

test('an unavailable policy store cannot look like a verified empty conflict list', async () => {
    const api = client();
    const ui = (verified: boolean) => <SplunkThemeProvider family="enterprise" colorScheme="light">
        <AppPolicyContext.Provider value={{ store: { ...appPolicyStore([]), verified }, protection: new Map(),
            loading: false, canManage: false, reviews, reviewsVerified: true }}>
            <GovernancePanel initialApp="" start={{ app: 'example', view: 'governance', filter: 'conflict', order: 'priority' }}
                snapshot={data} reviews={reviews} verified client={api} />
        </AppPolicyContext.Provider>
    </SplunkThemeProvider>;
    const { rerender } = render(ui(false));
    expect(await screen.findByText(/Retention conflicts cannot be verified/)).toBeVisible();
    expect(screen.queryByText('No matching reviews or candidates.')).not.toBeInTheDocument();
    rerender(ui(true));
    expect(screen.getByText('No matching reviews or candidates.')).toBeVisible();
});

test('decision progress, active review coverage and retention are independent', () => {
    const original = JSON.stringify([data, reviews]);
    const report = governanceReport(scope, data.scan, evidence, new Map(), now);
    expect(report).toMatchObject({ total: 5, active: 6,
        counts: { decided: 1, unreviewed: 1, open: 1, blocked: 1, uncertain: 1 } });
    expect(report.rows).toHaveLength(7);
    expect(report.rows.find(r => r.id === 'absent')).toMatchObject({ candidate: false, present: false, validity: 'cannot_verify' });
    expect(report.rows.find(r => r.id === 'pending')).toMatchObject({ work: 'unreviewed' });
    expect(report.rows.find(r => r.id === item.objectId)?.validity).toBe('current');
    const changed = governanceReport(scope, data.scan, new Map([[item.objectId, { ...item.reviewEvidence!, enabled: false }]]),
        new Map([[item.objectId, { status: 'retained', policy: null, conflict: true, blocksCleanup: true, detail: 'Retain' }]]), now);
    expect(changed.rows[0]).toMatchObject({ validity: 'needs_review', work: 'decided', policyConflict: true });
    expect(changed.counts).toEqual(report.counts);
    expect(JSON.stringify(report)).not.toMatch(/Original rationale|original-team|reviewer/);
    expect(JSON.stringify([data, reviews])).toEqual(original);
    expect(governanceScope(data, 'example', [...reviews, saved])).toBeNull();
    expect(governanceScope(data, 'example', [{ ...saved, app: 'another' }])).toBeNull();
});

const oldInfo = { scanId: 'scan-early', completedAt: '2026-10-12T00:00:00Z', scopeDigest: 'same',
    collectorVersions: { dashboards: '1' }, limited: true };
const earlier = { info: oldInfo, objects: [item, object('gone'), object('source')], edges: [] };
const later = { info: { ...oldInfo, scanId: 'scan-later', completedAt: '2026-10-24T00:00:00Z' },
    objects: [{ ...item, enabled: false }, object('added'), object('source')],
    edges: [{ sourceId: 'source', targetId: item.objectId, relation: 'uses_macro', confidence: 'high' as const, resolved: true, sourceLocation: null }] };

test('a link, visibility change or unmatched scan scope never establishes a verified edit', () => {
    const { rows } = compareSnapshots('example', earlier, later);
    const reviewed = new Set([item.objectId, 'gone']);
    expect(governanceChanges(rows, true, reviewed)).toEqual({ edits: 1, reviewed: 1, added: 1, missing: 1 });
    expect(governanceChanges(rows, false, reviewed)).toMatchObject({ edits: 0, reviewed: 0 });
});

function client(): InventoryClient {
    return { isAvailable: () => true, getLatestSnapshot: jest.fn(), runBoundedScan: jest.fn(), runFullScan: jest.fn(),
        runUsageScan: jest.fn(), readActivity: jest.fn(), readReviewEvidence: jest.fn().mockResolvedValue(evidence),
        listChangeSnapshots: jest.fn().mockResolvedValue([later.info, earlier.info]),
        getChangeSnapshot: jest.fn(async id => id === oldInfo.scanId ? earlier : later) };
}

test.each(['light', 'dark'] as const)('keyboard worklist, exact links and independent change evidence in %s', async colorScheme => {
    const api = client();
    const user = userEvent.setup();
    render(<SplunkThemeProvider family="enterprise" colorScheme={colorScheme}>
        <OverviewPage snapshot={data} isLoading={false} reviews={reviews} inventoryClient={api} canCollect />
    </SplunkThemeProvider>);
    screen.getByRole('button', { name: 'Governance & Progress' }).focus();
    await user.keyboard('{Enter}');
    await user.click(await screen.findByRole('combobox', { name: 'App' }));
    await user.click(screen.getByRole('option', { name: 'example' }));
    expect(await screen.findByText('1 of 5 candidates with a recorded decision')).toBeVisible();
    expect(api.readReviewEvidence).toHaveBeenCalledWith('scan-fixture', 'example', scope.toCheck, expect.any(AbortSignal));
    const list = within(screen.getByRole('region', { name: 'Review worklist' }));
    expect(list.getByRole('link', { name: 'pending' })).toHaveAttribute('href', './CleanupCandidates?app=example&object=pending');
    expect(list.getByRole('link', { name: 'absent' })).toHaveAttribute('href', './ReviewLibrary?object=absent');
    await user.click(screen.getByRole('combobox', { name: 'Show' }));
    await user.click(screen.getByRole('option', { name: 'Decision recorded (1)' }));
    expect(list.getAllByRole('link')).toHaveLength(1);
    expect(api.getChangeSnapshot).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Compare inventory changes' }));
    await user.click(await screen.findByRole('button', { name: 'Compare scans' }));
    expect(await screen.findByText('Recorded settings, access or state changed: 1')).toBeVisible();
    expect(screen.getByText(/With an active review now: 1/)).toBeVisible();
    expect(api.getChangeSnapshot).toHaveBeenCalledTimes(2);
    expect(api.readActivity).not.toHaveBeenCalled();
    expect(api.runFullScan).not.toHaveBeenCalled();
    expect(api.readReviewEvidence).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(window.history.state)).not.toMatch(/Original rationale|original-team|reviewer|confirmed_eligible/);
});

test('unverified library, failed evidence and stale responses never present unearned progress', async () => {
    const api = client();
    let signal: AbortSignal | undefined;
    jest.mocked(api.readReviewEvidence!).mockImplementationOnce((_scan, _app, _ids, abort) => {
        signal = abort;
        return new Promise(resolve => { abort.addEventListener('abort', () => resolve(new Map())); });
    }).mockRejectedValueOnce(new Error('Unavailable'));
    const view = (verified: boolean, app: string) =>
        <SplunkThemeProvider family="enterprise" colorScheme="light">
            <GovernancePanel key={app} initialApp={app} snapshot={data} reviews={reviews} verified={verified} client={api} />
        </SplunkThemeProvider>;
    const { rerender } = render(view(false, 'example'));
    expect(screen.queryByText(/candidates with a recorded decision/)).not.toBeInTheDocument();
    expect(api.readReviewEvidence).not.toHaveBeenCalled();
    rerender(view(true, 'example'));
    expect(screen.getByText(/Checking the saved evidence/)).toBeVisible();
    rerender(view(true, 'other'));
    expect(signal?.aborted).toBe(true);
    expect(await screen.findByRole('alert')).toHaveTextContent('Detailed review evidence is unavailable');
    expect(screen.getByText('Cannot verify')).toBeVisible();
    expect(screen.queryByText('Current')).not.toBeInTheDocument();
    expect(screen.queryByText('awaiting')).not.toBeInTheDocument();
});
