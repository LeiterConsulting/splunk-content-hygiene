import React from 'react';
import { cleanup, render, screen, within, waitForElementToBeRemoved } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { getTheme, SplunkThemeProvider } from '@splunk/themes';

import { ContentHygieneApp, readableTheme } from '../ContentHygieneApp';
// These assertions measure page behavior, not Jest/Babel's cold compilation of
// lazy chunks. Compile the real routes before timed tests without mocking them,
// changing production lazy loading, or relaxing readiness assertions/timeouts.
import '../pages/CandidatesPage';
import '../pages/DependencyPage';
import '../pages/OverviewPage';
import '../pages/OwnershipPage';
import '../pages/ReviewLibraryPage';
import '../pages/SettingsPage';
import '../pages/InUseContentPage';
import {
    InventoryClient,
    InventorySnapshot,
    ReviewClient,
    ReviewRecord,
    ScanSummary,
} from '../types';

async function selectChoice(
    user: ReturnType<typeof userEvent.setup>,
    label: string,
    option: string,
    scope: Pick<typeof screen, 'getByRole'> = screen,
): Promise<void> {
    const trigger = scope.getByRole('combobox', { name: label });
    await user.click(trigger);
    const filter = screen.queryByRole('combobox', { name: 'Filter' });
    if (filter) {
        expect(filter).not.toHaveAttribute('id', trigger.id);
        expect(filter).toHaveAttribute('data-content-hygiene-filter', 'true');
    }
    // Watch the actual popup through its exit animation. Recomputing the whole
    // Explorer accessibility tree on each mutation can starve that transition.
    const menu = await screen.findByRole('listbox');
    await user.click(await within(menu).findByRole('option', { name: option }));
    if (menu.isConnected) {
        await waitForElementToBeRemoved(menu);
    }
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
}

beforeEach(() => {
    window.history.replaceState(null, '', '/');
});

test.each(['light', 'dark'] as const)(
    'native selected-option descriptions use the strong readable foreground in %s mode',
    (colorScheme) => {
        const theme = getTheme({ family: 'enterprise', colorScheme });
        const customized = readableTheme(theme);
        expect(customized.contentColorDefault).toBe(theme.contentColorActive);
        expect(customized.contentColorMuted).toBe(theme.contentColorActive);
        // The real light-mode selected menu row is #e0e0e0. The ordinary
        // default foreground is only 4.38:1 there; placeholders and secondary
        // option descriptions must use the stronger native foreground.
        if (colorScheme === 'light') {
            const luminance = (hex: string): number => {
                const channels = hex.match(/[a-f\d]{2}/gi)!.map((channel) => {
                    const value = Number.parseInt(channel, 16) / 255;
                    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
                });
                return channels.reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
            };
            expect((luminance('#e0e0e0') + 0.05) / (luminance(customized.contentColorMuted) + 0.05)).toBeGreaterThanOrEqual(4.5);
        }
    },
);

const liveScan: ScanSummary = {
    scanId: 'scan-live-test',
    scanType: 'incremental',
    status: 'succeeded',
    startedAt: '2026-07-24T17:00:00Z',
    completedAt: '2026-07-24T17:00:04Z',
    objectCount: 2,
    edgeCount: 1,
    findingCount: 1,
    candidateCount: 1,
    warningCount: 0,
    warnings: [],
    errors: [],
    collectorCounts: {
        saved_searches: 1,
        dashboards: 1,
        owners: 1,
    },
    collectorTotals: {
        saved_searches: 1,
        dashboards: 1,
        owners: 1,
    },
    analysisStatus: 'complete',
    dataSource: 'live',
};

const liveSnapshot: InventorySnapshot = {
    scan: liveScan,
    usage: null,
    objects: [
        {
            objectId: 'saved_search::search::daily_error_review',
            canonicalName: 'daily_error_review',
            name: 'Daily Error Review',
            objectType: 'Saved Search',
            app: 'search',
            owner: 'analyst',
            sharing: 'app',
            enabled: true,
            scheduled: false,
            updated: '2026-07-24T15:00:00Z',
            lastUsed: '2026-07-24T16:00:00Z',
            usageEvidence: null,
            healthStatus: 'active',
            abandonmentConfidence: 8,
            removalImpact: 78,
            inboundReferences: 1,
            outboundReferences: 0,
            protected: false,
            evidence: ['Executed in the latest usage window'],
            suggestedAction: 'Keep and monitor',
        },
        {
            objectId: 'dashboard::search::retired_host_report',
            canonicalName: 'retired_host_report',
            name: 'Retired Host Report',
            objectType: 'Dashboard',
            app: 'search',
            owner: null,
            sharing: 'user',
            enabled: false,
            scheduled: null,
            updated: '2025-01-01T00:00:00Z',
            lastUsed: '2025-12-05T14:20:00Z',
            usageEvidence: null,
            healthStatus: 'dormant',
            abandonmentConfidence: 82,
            removalImpact: 22,
            inboundReferences: 0,
            outboundReferences: 1,
            protected: false,
            evidence: ['No observed views in the configured evidence window'],
            suggestedAction: 'Request owner review',
        },
    ],
    edges: [
        {
            edgeId: 'edge-live-test',
            sourceId: 'dashboard::search::retired_host_report',
            targetId: 'saved_search::search::daily_error_review',
            relation: 'references',
            confidence: 'high',
            evidence: 'Structured saved-search reference',
            sourceLocation: 'eai:data.search.ref',
            resolved: true,
        },
    ],
    findings: [
        {
            findingId: 'finding-live-test',
            objectId: 'dashboard::search::retired_host_report',
            findingType: 'cleanup_candidate',
            abandonmentConfidence: 82,
            removalImpact: 22,
            reasons: ['No observed views in the configured evidence window'],
            suggestedAction: 'Request owner review',
            createdAt: '2026-07-24T17:00:04Z',
        },
    ],
    owners: [
        {
            owner: 'analyst',
            status: 'not_locked',
            objectCount: 1,
            activeCount: 1,
            reviewCount: 0,
            unownedCount: 0,
        },
        {
            owner: 'Unowned',
            status: 'unowned',
            objectCount: 1,
            activeCount: 0,
            reviewCount: 1,
            unownedCount: 1,
        },
    ],
};

const usageSnapshot: InventorySnapshot = {
    ...liveSnapshot,
    usage: {
        runId: 'scan-usage-live',
        inventoryScanId: liveScan.scanId,
        status: 'succeeded',
        startedAt: '2026-04-25T17:00:00Z',
        completedAt: '2026-07-24T17:10:00Z',
        windowDays: 90,
        windowStart: '2026-04-25T17:00:00Z',
        windowEnd: '2026-07-24T17:00:00Z',
        coverage: 'complete',
        eligibleObjectCount: 2,
        fullyCoveredObjectCount: 2,
        observedObjectCount: 1,
        warningCount: 0,
        warnings: [],
        sources: [
            {
                sourceId: 'search_audit',
                label: 'Splunk search audit',
                activityKind: 'saved_search_execution',
                coverage: 'complete',
                coverageStart: '2026-04-25T17:00:00Z',
                coverageEnd: '2026-07-24T16:59:59Z',
                coveredHours: 2160,
                sourceEventCount: 3000,
                activityRecordCount: 1,
                matchedObjectCount: 1,
                truncated: false,
                warning: null,
            },
            {
                sourceId: 'dashboard_access',
                label: 'Splunk Web access log',
                activityKind: 'dashboard_view',
                coverage: 'complete',
                coverageStart: '2026-04-25T17:00:00Z',
                coverageEnd: '2026-07-24T16:59:59Z',
                coveredHours: 2160,
                sourceEventCount: 3000,
                activityRecordCount: 0,
                matchedObjectCount: 0,
                truncated: false,
                warning: null,
            },
        ],
        matchesCurrentInventory: true,
    },
    objects: liveSnapshot.objects.map((contentObject) => {
        const observed = contentObject.objectType === 'Saved Search';
        return {
            ...contentObject,
            lastUsed: observed ? '2026-07-24T16:00:00Z' : null,
            usageEvidence: {
                usageRunId: 'scan-usage-live',
                inventoryScanId: liveScan.scanId,
                sourceId: observed ? 'search_audit' : 'dashboard_access',
                sourceLabel: observed ? 'Splunk search audit' : 'Splunk Web access log',
                activityKind: observed
                    ? ('saved_search_execution' as const)
                    : ('dashboard_view' as const),
                windowDays: 90,
                windowStart: '2026-04-25T17:00:00Z',
                windowEnd: '2026-07-24T17:00:00Z',
                coverage: 'complete' as const,
                coverageStart: '2026-04-25T17:00:00Z',
                coverageEnd: '2026-07-24T16:59:59Z',
                coveredHours: 2160,
                sourceEventCount: 3000,
                attribution: 'verified' as const,
                lastSuccessful: observed ? '2026-07-24T15:00:00Z' : null,
                observationCount: observed ? 12 : 0,
                successfulCount: observed ? 11 : 0,
                failedCount: observed ? 1 : 0,
                skippedCount: 0,
                lastObserved: observed ? '2026-07-24T16:00:00Z' : null,
                evidence: [
                    observed
                        ? 'Observed 12 saved-search executions'
                        : 'No dashboard access was observed during the complete 90-day source window',
                ],
            },
        };
    }),
};

function inventoryByAppSnapshot(): InventorySnapshot {
    const appNames = [
        'alpha_tools',
        'bravo',
        'charlie',
        'delta',
        'echo',
        'foxtrot',
        'golf',
        'hotel',
        'india',
        'juliet',
        'kilo',
        'zeta',
    ];
    const objects = appNames.map((app, index) => ({
        objectId: `dashboard::${app}::overview`,
        canonicalName: 'overview',
        name: `${app} overview`,
        objectType: 'Dashboard',
        app,
        owner: 'analyst',
        sharing: 'app',
        enabled: true,
        scheduled: null,
        updated: '2026-07-24T15:00:00Z',
        lastUsed: '2026-07-24T16:00:00Z',
        usageEvidence: null,
        healthStatus: index === 0 ? ('dormant' as const) : ('active' as const),
        abandonmentConfidence: index === 0 ? 70 : 5,
        removalImpact: 10,
        inboundReferences: 0,
        outboundReferences: 0,
        protected: false,
        evidence: ['Live inventory test evidence'],
        suggestedAction: index === 0 ? 'Review' : 'Keep',
    }));
    objects.push({
        ...objects[objects.length - 1],
        objectId: 'saved_search::zeta::daily_review',
        canonicalName: 'daily_review',
        name: 'zeta daily review',
        objectType: 'Saved Search',
    });

    return {
        scan: {
            ...liveScan,
            scanId: 'scan-live-apps',
            objectCount: objects.length,
            edgeCount: 0,
            findingCount: 0,
            candidateCount: 0,
        },
        usage: null,
        objects,
        edges: [],
        findings: [],
        owners: [],
    };
}

function clientWithSnapshot(snapshot = liveSnapshot): InventoryClient {
    return {
        isAvailable: () => true,
        getLatestSnapshot: async () => snapshot,
        runBoundedScan: async () => snapshot,
        runFullScan: async () => snapshot,
        runUsageScan: async () => snapshot,
    };
}

function mutableReviewClient(): {
    client: ReviewClient;
    records: ReviewRecord[];
} {
    const records: ReviewRecord[] = [];
    const client: ReviewClient = {
        isAvailable: () => true,
        listReviews: async () => [...records],
        upsertReview: async (input) => {
            const now = '2026-07-24T18:00:00Z';
            const existing = records.find((record) => record.objectId === input.object.objectId);
            const saved: ReviewRecord = {
                objectId: input.object.objectId,
                objectName: input.object.name,
                canonicalName: input.object.canonicalName,
                objectType: input.object.objectType,
                app: input.object.app,
                owner: input.object.owner,
                healthStatusAtReview: input.object.healthStatus,
                usageCoverageAtReview: input.object.usageEvidence?.coverage ?? null,
                usageLastObservedAtReview: input.object.usageEvidence?.lastObserved ?? null,
                usageObservationCountAtReview: input.object.usageEvidence?.observationCount ?? null,
                usageRunIdAtReview: input.object.usageEvidence?.usageRunId ?? null,
                stage: input.stage,
                note: input.note,
                assignedTo: input.assignedTo,
                scanId: input.scanId,
                createdAt: existing?.createdAt ?? now,
                updatedAt: now,
                updatedBy: 'test-user',
            };
            records.splice(
                0,
                records.length,
                ...records.filter((record) => record.objectId !== saved.objectId),
                saved,
            );
            return saved;
        },
        deleteReview: async (objectId) => {
            const index = records.findIndex((record) => record.objectId === objectId);
            if (index >= 0) {
                records.splice(index, 1);
            }
        },
    };
    return { client, records };
}

test('renders an evidence-backed live overview without unsafe claims', async () => {
    render(<ContentHygieneApp page="overview" inventoryClient={clientWithSnapshot()} />);

    expect(
        await screen.findByRole('heading', { name: 'Environment Overview' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Saved inventory ready')).toBeInTheDocument();
    expect(screen.getByText('Retired Host Report')).toBeInTheDocument();
    expect(screen.queryByText(/safe to delete/i)).not.toBeInTheDocument();
});

test('sorts, paginates, searches, and expands live inventory by app', async () => {
    const user = userEvent.setup();
    render(
        <ContentHygieneApp
            page="overview"
            inventoryClient={clientWithSnapshot(inventoryByAppSnapshot())}
        />,
    );

    await screen.findByText('Saved inventory ready');
    const pagination = screen.getByRole('navigation', {
        name: 'Live inventory by app pagination',
    });
    expect(pagination).toHaveTextContent('1–10 of 12 apps · Page 1 of 2');
    expect(screen.getAllByTitle(/^Browse inventory for /)[0]).toHaveTextContent('zeta');

    await user.click(within(pagination).getByRole('button', { name: 'Next' }));
    expect(pagination).toHaveTextContent('11–12 of 12 apps · Page 2 of 2');
    expect(screen.getByTitle('Browse inventory for juliet')).toBeInTheDocument();
    expect(screen.getByTitle('Browse inventory for kilo')).toBeInTheDocument();

    await selectChoice(user, 'Sort by', 'App name');
    expect(pagination).toHaveTextContent('1–10 of 12 apps · Page 1 of 2');
    expect(screen.getAllByTitle(/^Browse inventory for /)[0]).toHaveTextContent(
        'alpha_tools',
    );

    await user.click(screen.getByRole('button', { name: 'Sort direction: A–Z' }));
    expect(screen.getAllByTitle(/^Browse inventory for /)[0]).toHaveTextContent('zeta');

    await selectChoice(user, 'Rows', '5');
    expect(pagination).toHaveTextContent('1–5 of 12 apps · Page 1 of 3');

    const appSearch = screen.getByRole('textbox', { name: 'Find app' });
    await user.type(appSearch, 'alpha tools');
    expect(pagination).toHaveTextContent('1–1 of 1 apps · Page 1 of 1');
    expect(screen.queryByTitle('Browse inventory for zeta')).not.toBeInTheDocument();

    await user.click(
        screen.getByRole('button', {
            name: /Show health breakdown for alpha_tools:/,
        }),
    );
    const breakdown = screen.getByRole('region', {
        name: 'Health breakdown for alpha_tools',
    });
    expect(within(breakdown).getByText('Needs review')).toBeInTheDocument();
    expect(within(breakdown).getByText('1 (100%)')).toBeInTheDocument();
    expect(
        within(breakdown).getByRole('button', {
            name: 'View app candidates',
        }),
    ).toBeInTheDocument();
});

test('filters live candidates and shows recorded finding evidence', async () => {
    const user = userEvent.setup();
    render(<ContentHygieneApp page="cleanup-candidates" inventoryClient={clientWithSnapshot()} />);

    await screen.findByText('Saved inventory ready');
    const search = screen.getByRole('textbox', { name: 'Search' });
    await user.type(search, 'retired host');

    expect(screen.getByRole('button', { name: 'Retired Host Report' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retired Host Report' }));
    expect(
        screen.getByText('No observed views in the configured evidence window'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /disable/i })).not.toBeInTheDocument();
});

test.each(['RETired_host-report', 'retired host report', 'content-admin'])(
    'candidate search matches technical names and readable separators: %s',
    async (query) => {
        const user = userEvent.setup();
        const snapshot = {
            ...liveSnapshot,
            objects: liveSnapshot.objects.map((object) => object.healthStatus === 'dormant'
                ? { ...object, name: 'retired_host-report', app: 'content-admin' } : object),
        };
        render(<ContentHygieneApp page="cleanup-candidates" inventoryClient={clientWithSnapshot(snapshot)} />);
        await screen.findByText('Saved inventory ready');
        await user.type(screen.getByRole('textbox', { name: 'Search' }), query);
        expect(screen.getByRole('button', { name: 'retired_host-report' })).toBeInTheDocument();
    },
);

test('keeps abandonment confidence and removal impact separate', async () => {
    const user = userEvent.setup();
    render(<ContentHygieneApp page="dependency-explorer" inventoryClient={clientWithSnapshot()} />);

    expect(await screen.findByText('Saved inventory ready')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show additional views' }));
    await user.click(screen.getByRole('tab', { name: 'Selected object' }));
    expect(screen.getByText('Confidence it may be unused', { selector: 'dt' })).toBeVisible();
    expect(screen.getAllByText('Removal impact').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText(/^Risk score$/i)).not.toBeInTheDocument();
});

test('explains removal blast radius and recommends a non-destructive sequence', async () => {
    const user = userEvent.setup();
    render(<ContentHygieneApp page="dependency-explorer" inventoryClient={clientWithSnapshot()} />);

    await screen.findByText('Saved inventory ready');
    await user.click(await screen.findByRole('tab', { name: 'Removal impact' }));
    expect(screen.getByRole('heading', { name: 'Impact of removal' })).toBeInTheDocument();
    expect(
        screen.getByText('Review the direct dependency below before considering removal.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Objects linked directly')).toBeInTheDocument();
    expect(screen.getByText('Address known dependencies first.')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Likely outcome' })).toBeInTheDocument();
    expect(
        screen.getByRole('heading', { name: 'Checklist before and after removal' }),
    ).toBeInTheDocument();
    expect(
        screen.getByText(/supported Splunk administration or deployment process/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Export investigation' }));
    expect(await screen.findByRole('menuitem', { name: 'Full removal impact CSV' })).toBeEnabled();
    expect(screen.getByRole('menuitem', { name: 'Full removal impact JSON' })).toBeEnabled();
    expect(
        screen.queryByRole('button', { name: /remove selected|delete selected/i }),
    ).not.toBeInTheDocument();
});

test('shows an honest empty state when no live snapshot exists', async () => {
    const unavailableClient: InventoryClient = {
        isAvailable: () => false,
        getLatestSnapshot: async () => null,
        runBoundedScan: async () => liveSnapshot,
        runFullScan: async () => liveSnapshot,
        runUsageScan: async () => liveSnapshot,
    };
    render(<ContentHygieneApp page="overview" inventoryClient={unavailableClient} />);

    expect(screen.getByText('No inventory scan yet')).toBeInTheDocument();
    expect(await screen.findByText('No inventory results yet')).toBeInTheDocument();
    expect(screen.queryByText(/demo data/i)).not.toBeInTheDocument();
});

test('runs a bounded live inventory from Settings and exposes its provenance', async () => {
    const user = userEvent.setup();
    const inventoryClient: InventoryClient = {
        isAvailable: () => true,
        getLatestSnapshot: async () => {
            throw new Error('Initial snapshot failed');
        },
        runBoundedScan: async (onProgress) => {
            onProgress?.({
                completedCollectors: 6,
                totalCollectors: 6,
                stage: 'Loading live inventory',
            });
            return liveSnapshot;
        },
        runFullScan: async () => liveSnapshot,
        runUsageScan: async () => liveSnapshot,
    };

    render(<ContentHygieneApp page="settings" inventoryClient={inventoryClient} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Initial snapshot failed');
    await user.click(screen.getByRole('button', { name: 'Run quick scan' }));

    expect(await screen.findByText('scan-live-test')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('Saved results from Splunk')).toBeInTheDocument();
    expect(screen.getByText('Splunk scan results')).toBeInTheDocument();
    expect(screen.getByText('Saved inventory ready')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run full inventory scan' })).toBeEnabled();
    expect(
        screen.getByText('Splunk Enterprise 10.2.5 or later on a standalone Linux x86-64 search head with KV Store.')
    ).toBeInTheDocument();
});

test('collects a selected usage window and displays source provenance', async () => {
    const user = userEvent.setup();
    const runUsageScan = jest.fn(async () => usageSnapshot);
    const inventoryClient: InventoryClient = {
        ...clientWithSnapshot(),
        runUsageScan,
    };

    render(<ContentHygieneApp page="settings" inventoryClient={inventoryClient} />);
    await screen.findByText('scan-live-test');
    await selectChoice(user, 'Days to check', '180 days');
    await user.click(screen.getByRole('button', { name: 'Collect usage evidence' }));

    expect(runUsageScan).toHaveBeenCalledWith(180, expect.any(Function));
    expect(await screen.findByText('scan-usage-live')).toBeInTheDocument();
    expect(screen.getByText(/Splunk search audit: Hourly checks passed/)).toBeInTheDocument();
    expect(screen.getByText(/not users’ raw searches or lists of users who ran them/)).toBeInTheDocument();
});

test('filters candidates by defensible usage-evidence state', async () => {
    const user = userEvent.setup();
    render(
        <ContentHygieneApp
            page="cleanup-candidates"
            inventoryClient={clientWithSnapshot(usageSnapshot)}
        />,
    );

    await screen.findByText('Saved inventory ready');
    await selectChoice(user, 'Usage evidence', 'No activity observed, checks passed');

    await user.click(screen.getByRole('button', { name: 'Retired Host Report' }));
    expect(screen.getByRole('heading', { name: 'Retired Host Report' })).toBeInTheDocument();
    expect(
        within(screen.getByLabelText('Usage evidence details')).getByText(/Hourly checks passed. No activity was linked/),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Investigation brief')).toHaveTextContent('No activity observed. Hourly checks passed.');
    expect(screen.queryByText('Daily Error Review')).not.toBeInTheDocument();
});

test('persists candidate confirmation workflow records in the app-local review library', async () => {
    const user = userEvent.setup();
    const reviews = mutableReviewClient();
    render(
        <ContentHygieneApp
            page="cleanup-candidates"
            inventoryClient={clientWithSnapshot()}
            reviewClient={reviews.client}
        />,
    );

    await screen.findByText('Saved inventory ready');
    await user.click(within(screen.getByRole('table')).getByRole('button', { name: 'Retired Host Report' }));
    await user.click(screen.getByRole('tab', { name: 'Review decision' }));
    const editor = within(screen.getByRole('tabpanel', { name: 'Review decision' }));
    await selectChoice(user, 'Confirmation stage', 'Investigating', editor);
    await user.type(editor.getByRole('textbox', { name: 'Assigned reviewer' }), 'platform-team');
    // Paste the note through the real input handler; this workflow checks
    // persistence, while reviewer entry still covers character-by-character edits.
    await user.click(editor.getByRole('textbox', { name: 'Investigation note' }));
    await user.paste('Confirm the dashboard reference with its owner.');
    expect(editor.getByRole('textbox', { name: 'Investigation note' })).toHaveValue(
        'Confirm the dashboard reference with its owner.',
    );
    expect(editor.getByRole('status')).toHaveTextContent('Unsaved review changes.');
    await user.click(editor.getByRole('button', { name: 'Add to review library' }));

    expect(
        await screen.findByText('Review record saved to the app-local library.'),
    ).toBeInTheDocument();
    expect(reviews.records).toHaveLength(1);
    expect(reviews.records[0]).toMatchObject({
        objectName: 'Retired Host Report',
        stage: 'investigating',
        assignedTo: 'platform-team',
    });

    cleanup();
    window.history.replaceState(null, '', '/');
    render(
        <ContentHygieneApp
            page="review-library"
            inventoryClient={clientWithSnapshot()}
            reviewClient={reviews.client}
        />,
    );

    expect(await screen.findByRole('heading', { name: 'Review Library' })).toBeInTheDocument();
    expect(await screen.findByText('platform-team')).toBeInTheDocument();
    await user.click(within(screen.getByRole('table')).getByRole('button', { name: 'Retired Host Report' }));
    await user.click(screen.getByRole('tab', { name: 'Review decision' }));
    expect(screen.getByRole('textbox', { name: 'Investigation note' })).toHaveValue(
        'Confirm the dashboard reference with its owner.',
    );
});

test('broadens center scope when drilling to a related object outside the review group', async () => {
    const user = userEvent.setup();
    const reviews = mutableReviewClient();
    reviews.records.push({
        objectId: 'dashboard::search::retired_host_report',
        objectName: 'Retired Host Report',
        canonicalName: 'retired_host_report',
        objectType: 'Dashboard',
        app: 'search',
        owner: null,
        healthStatusAtReview: 'dormant',
        usageCoverageAtReview: null,
        usageLastObservedAtReview: null,
        usageObservationCountAtReview: null,
        usageRunIdAtReview: null,
        stage: 'investigating',
        note: 'Dependency review',
        assignedTo: 'platform-team',
        scanId: liveScan.scanId,
        createdAt: '2026-07-24T17:00:00Z',
        updatedAt: '2026-07-24T18:00:00Z',
        updatedBy: 'test-user',
    });

    render(
        <ContentHygieneApp
            page="dependency-explorer"
            inventoryClient={clientWithSnapshot()}
            reviewClient={reviews.client}
        />,
    );

    await screen.findByText('Saved inventory ready');
    await user.click(screen.getByRole('button', { name: 'Filter objects' }));
    await selectChoice(user, 'Center group', 'Review stage: Investigating');
    await user.click(screen.getByRole('button', { name: 'Drill in' }));

    expect(screen.getByRole('combobox', { name: 'Center group' })).toHaveTextContent('All inventory objects');
    expect(
        screen.getByRole('heading', { name: 'Daily Error Review', level: 2 }),
    ).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Dependency drill path' })).toHaveTextContent(
        'Retired Host Report',
    );
});

test.each(['light', 'dark'] as const)(
    'link-style graph buttons retain an untinted surface when focused in %s mode',
    async (colorScheme) => {
        const user = userEvent.setup();
        render(
            <SplunkThemeProvider family="enterprise" colorScheme={colorScheme}>
                <ContentHygieneApp
                    page="dependency-explorer"
                    inventoryClient={clientWithSnapshot()}
                />
            </SplunkThemeProvider>,
        );
        const graph = within(await screen.findByRole('region', {
            name: 'Dependency graph centered on Daily Error Review',
        }));
        const graphButton = graph.getByRole('button', { name: 'Inspect Daily Error Review' });
        // Graph inspection opens a readable full-width object view and moves focus there.
        expect(window.getComputedStyle(graphButton).backgroundColor).toBe('rgba(0, 0, 0, 0)');
        expect(
            window.getComputedStyle(within(graphButton).getByText('Saved Search')).whiteSpace,
        ).toBe('normal');
        await user.click(graphButton);
        expect(screen.getByRole('complementary').querySelector('h2')).toHaveFocus();
    },
);

// Table and graph inspection have independent style/focus contracts. Exercise
// each directly rather than adding an unrelated tab round-trip to one deadline.
test.each(['light', 'dark'] as const)(
    'link-style relationship table buttons retain an untinted surface when focused in %s mode',
    async (colorScheme) => {
        const user = userEvent.setup();
        render(
            <SplunkThemeProvider family="enterprise" colorScheme={colorScheme}>
                <ContentHygieneApp
                    page="dependency-explorer"
                    inventoryClient={clientWithSnapshot()}
                />
            </SplunkThemeProvider>,
        );
        const table = within(await screen.findByRole('table'));
        const rowButton = table.getByRole('button', { name: 'Retired Host Report' });
        await user.click(rowButton);
        expect(screen.getByRole('complementary').querySelector('h2')).toHaveFocus();
        expect(window.getComputedStyle(rowButton).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    },
);

test.each(['light', 'dark'] as const)(
    'empty dependency scope remains recoverable in %s mode',
    async (colorScheme) => {
        const user = userEvent.setup();
        render(
            <SplunkThemeProvider family="enterprise" colorScheme={colorScheme}>
                <ContentHygieneApp
                    page="dependency-explorer"
                    inventoryClient={clientWithSnapshot()}
                />
            </SplunkThemeProvider>,
        );
        await screen.findByText('Saved inventory ready');
        await user.click(screen.getByRole('button', { name: 'Filter objects' }));
        await selectChoice(user, 'Center group', 'Candidate group: unowned');
        expect(screen.getByText('No objects match this center group')).toBeInTheDocument();
        expect(screen.getByRole('combobox', { name: 'Center group' })).toBeEnabled();
        await user.click(screen.getByRole('button', { name: 'Reset dependency scope' }));
        expect(screen.getByRole('tab', { name: /Relationships/ })).toBeInTheDocument();
        expect(window.location.search).toContain('group=all');
    },
);
