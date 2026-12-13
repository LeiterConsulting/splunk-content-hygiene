import {
    CollectedUsageSource,
    applyUsageEvidence,
    buildUsageEvidence,
    sourceCoverageForWindow,
    usageEvidenceState,
} from '../services/usage';
import { ContentFinding, ContentObject, UsageEvidence, UsageSourceSummary } from '../types';

const inventoryScanId = 'scan-inventory-current';
const usageRunId = 'scan-usage-current';
const windowStart = '2026-04-29T12:00:00.000Z';
const windowEnd = '2026-07-28T12:00:00.000Z';

function contentObject(
    objectId: string,
    canonicalName: string,
    objectType: string,
    overrides: Partial<ContentObject> = {},
): ContentObject {
    return {
        objectId,
        canonicalName,
        name: canonicalName,
        objectType,
        app: 'search',
        owner: 'analyst',
        sharing: 'app',
        enabled: true,
        scheduled: false,
        updated: '2026-04-01T12:00:00.000Z',
        lastUsed: null,
        healthStatus: 'unknown',
        abandonmentConfidence: 30,
        removalImpact: 10,
        inboundReferences: 0,
        outboundReferences: 0,
        protected: false,
        evidence: ['Inventory evidence'],
        suggestedAction: 'Collect usage evidence',
        ...overrides,
        usageEvidence: overrides.usageEvidence ?? null,
    };
}

function sourceSummary(overrides: Partial<UsageSourceSummary> = {}): UsageSourceSummary {
    return {
        sourceId: 'search_audit',
        label: 'Splunk search audit',
        activityKind: 'saved_search_execution',
        coverage: 'complete',
        coverageStart: windowStart,
        coverageEnd: '2026-07-28T11:59:59.000Z',
        coveredHours: 2160,
        sourceEventCount: 3100,
        activityRecordCount: 1,
        matchedObjectCount: 0,
        truncated: false,
        warning: null,
        ...overrides,
    };
}

function evidence(overrides: Partial<UsageEvidence> = {}): UsageEvidence {
    return {
        usageRunId,
        attribution: 'verified',
        inventoryScanId,
        sourceId: 'search_audit',
        sourceLabel: 'Splunk search audit',
        activityKind: 'saved_search_execution',
        windowDays: 90,
        windowStart,
        windowEnd,
        coverage: 'complete',
        coverageStart: windowStart,
        coverageEnd: '2026-07-28T11:59:59.000Z',
        coveredHours: 2160,
        sourceEventCount: 3100,
        observationCount: 0,
        successfulCount: 0,
        failedCount: 0,
        skippedCount: 0,
        lastObserved: null,
        evidence: ['Measured from Splunk telemetry'],
        ...overrides,
    };
}

test.each([0, 8])(
    'protected resources retain null cleanup scores with %s observations',
    (observationCount) => {
        const object = contentObject('protected', 'protected', 'Saved Search', {
            protected: true,
            healthStatus: 'protected',
            abandonmentConfidence: null,
            removalImpact: null,
        });
        const applied = applyUsageEvidence(
            [object],
            [],
            [
                {
                    objectId: object.objectId,
                    usage: evidence({
                        observationCount,
                        lastObserved: observationCount ? windowEnd : null,
                    }),
                },
            ],
            inventoryScanId,
        );
        expect(applied.objects[0]).toMatchObject({
            healthStatus: 'protected',
            abandonmentConfidence: null,
            removalImpact: null,
        });
        expect(applied.objects[0].usageEvidence?.observationCount).toBe(observationCount);
        expect(applied.findings).toHaveLength(0);
    },
);

test('requires source records to span both ends of the requested window', () => {
    expect(
        sourceCoverageForWindow(
            3100,
            windowStart,
            '2026-07-28T11:30:00.000Z',
            windowStart,
            windowEnd,
            2160,
        ),
    ).toBe('complete');
    expect(
        sourceCoverageForWindow(100, '2026-06-01T00:00:00.000Z', windowEnd, windowStart, windowEnd),
    ).toBe('partial');
    expect(sourceCoverageForWindow(0, null, null, windowStart, windowEnd)).toBe('unavailable');
});

test.each([undefined, 0, 2, 2159, 2161])('missing or inconsistent hourly proof (%s) cannot turn zeros into inactivity', hours => {
    const item = contentObject('id', 'test', 'Report');
    const usage = evidence({ coveredHours: hours, evidence: ['Old complete-window claim'] });
    const before = JSON.stringify(usage);
    const result = applyUsageEvidence([item], [], [{ objectId: item.objectId, usage }], inventoryScanId);
    expect(usageEvidenceState(result.objects[0])).toBe('partial');
    expect(result.objects[0]).toMatchObject({ healthStatus: 'unknown', abandonmentConfidence: 30 });
    expect(result.findings).toEqual([]);
    expect(JSON.stringify(result)).not.toContain('Old complete-window claim');
    expect(JSON.stringify(usage)).toBe(before);
});

test.each([null, 'not a date', '2025-05-01T00:00:00Z', windowEnd])('a count without a usable timestamp (%s) is never dormant', lastObserved => {
    const item = contentObject('id', 'test', 'Report', { healthStatus: 'dormant' });
    const usage = evidence({ lastObserved, observationCount: 3 });
    const result = applyUsageEvidence([item], [], [{ objectId: item.objectId, usage }], inventoryScanId);
    expect(result.objects[0]).toMatchObject({ healthStatus: 'unknown', abandonmentConfidence: 30,
        usageEvidence: { coverage: 'partial', observationCount: 3, lastObserved: null } });
    expect(usageEvidenceState(result.objects[0])).toBe('partial');
    expect(result.findings).toEqual([]);
});

const catalog = (...items: ContentObject[]) => items.map(item => ({ app: item.app, name: item.canonicalName,
    owner: item.owner, sharing: item.sharing!, updated: item.updated ?? undefined }));

test.each(['search', 'unknown'])('a conflicting activity row in %s limits each plausible object, not the whole source', app => {
    const objects = ['Daily', 'daily', 'other'].map(name => contentObject(name, name, 'Report'));
    const built = buildUsageEvidence(objects, usageRunId, inventoryScanId, 90, windowStart, windowEnd, [{
        catalog: catalog(...objects), summary: sourceSummary(), activities: [{
            app, name: 'Daily', user: null, observationCount: 3, successfulCount: 3,
            failedCount: 0, skippedCount: 0, lastObserved: '2026-07-27T10:00:00Z',
        }],
    }]);
    const result = applyUsageEvidence(objects, [], built.records, inventoryScanId);
    expect(result.objects.map(usageEvidenceState)).toEqual(['conflict', 'conflict', 'no_observations_complete']);
    expect(result.objects.map(item => item.abandonmentConfidence)).toEqual([30, 30, 65]);
    expect(result.findings.map(item => item.objectId)).toEqual(['other']);
    expect(built.records[0].usage.evidence[0]).toContain('could not be matched');
});

test('matches attributable activity without persisting actor lists', () => {
    const savedSearch = contentObject(
        'saved_search::search::daily_review',
        'daily_review',
        'Saved Search',
    );
    const dashboard = contentObject('dashboard::search::operations', 'operations', 'Dashboard');
    const sources: CollectedUsageSource[] = [
        {
            catalog: catalog(savedSearch),
            summary: sourceSummary(),
            activities: [
                {
                    app: 'search',
                    name: 'daily_review',
                    user: 'reviewer',
                    observationCount: 14,
                    successfulCount: 12,
                    failedCount: 2,
                    skippedCount: 0,
                    lastObserved: '2026-07-27T10:00:00.000Z',
                },
            ],
        },
        {
            catalog: catalog(dashboard),
            summary: sourceSummary({
                sourceId: 'dashboard_access',
                label: 'Splunk Web access log',
                activityKind: 'dashboard_view',
                activityRecordCount: 0,
            }),
            activities: [],
        },
    ];

    const built = buildUsageEvidence(
        [savedSearch, dashboard],
        usageRunId,
        inventoryScanId,
        90,
        windowStart,
        windowEnd,
        sources,
    );

    expect(built.records).toHaveLength(2);
    expect(
        built.records.find(({ objectId }) => objectId === savedSearch.objectId)?.usage,
    ).toMatchObject({
        observationCount: 14,
        successfulCount: 12,
        failedCount: 2,
        lastObserved: '2026-07-27T10:00:00.000Z',
    });
    expect(
        built.records.find(({ objectId }) => objectId === dashboard.objectId)?.usage,
    ).toMatchObject({
        coverage: 'complete',
        observationCount: 0,
    });
    expect(JSON.stringify(built.records)).not.toContain('reviewer');
    expect(built.sources[0].matchedObjectCount).toBe(1);
});

test('does not use an actor name to disambiguate private copies in the shared aggregate', () => {
    const analyst = contentObject(
        'saved_search::search::user:analyst::daily_review',
        'daily_review',
        'Saved Search',
        { owner: 'analyst', sharing: 'user' },
    );
    const reviewer = contentObject(
        'saved_search::search::user:reviewer::daily_review',
        'daily_review',
        'Saved Search',
        { owner: 'reviewer', sharing: 'user' },
    );
    const built = buildUsageEvidence(
        [analyst, reviewer],
        usageRunId,
        inventoryScanId,
        90,
        windowStart,
        windowEnd,
        [
            {
                catalog: catalog(analyst, reviewer),
                summary: sourceSummary(),
                activities: [
                    {
                        app: 'search',
                        name: 'daily_review',
                        user: 'reviewer',
                        observationCount: 3,
                        successfulCount: 3,
                        failedCount: 0,
                        skippedCount: 0,
                        lastObserved: '2026-07-20T12:00:00.000Z',
                    },
                ],
            },
        ],
    );

    expect(
        built.records.find(({ objectId }) => objectId === analyst.objectId)?.usage.observationCount,
    ).toBe(0);
    expect(
        built.records.find(({ objectId }) => objectId === reviewer.objectId)?.usage
            .observationCount,
    ).toBe(0);
    expect(built.records.every(row => row.usage.attribution === 'conflict')).toBe(true);
});

test('observed activity removes a conservative dormant finding', () => {
    const object = contentObject(
        'saved_search::search::daily_review',
        'daily_review',
        'Saved Search',
        {
            healthStatus: 'dormant',
            abandonmentConfidence: 70,
        },
    );
    const finding: ContentFinding = {
        findingId: 'static-needs-review',
        objectId: object.objectId,
        findingType: 'needs_review',
        abandonmentConfidence: 70,
        removalImpact: 10,
        reasons: ['Usage telemetry is unavailable'],
        suggestedAction: 'Review',
        createdAt: windowEnd,
    };
    const applied = applyUsageEvidence(
        [object],
        [finding],
        [
            {
                objectId: object.objectId,
                usage: evidence({
                    observationCount: 8,
                    successfulCount: 8,
                    lastObserved: '2026-07-27T12:00:00.000Z',
                }),
            },
        ],
        inventoryScanId,
    );

    expect(applied.objects[0]).toMatchObject({
        healthStatus: 'active',
        abandonmentConfidence: 5,
        lastUsed: '2026-07-27T12:00:00.000Z',
    });
    expect(applied.findings).toHaveLength(0);
});

test('zero observations change classification only for a complete current window', () => {
    const object = contentObject('dashboard::search::operations', 'operations', 'Dashboard');
    const complete = applyUsageEvidence(
        [object],
        [],
        [
            {
                objectId: object.objectId,
                usage: evidence({
                    sourceId: 'dashboard_access',
                    sourceLabel: 'Splunk Web access log',
                    activityKind: 'dashboard_view',
                }),
            },
        ],
        inventoryScanId,
    );
    expect(complete.objects[0].healthStatus).toBe('dormant');
    expect(complete.objects[0].abandonmentConfidence).toBe(65);
    expect(complete.findings[0]).toMatchObject({
        findingType: 'needs_review',
        objectId: object.objectId,
    });

    const partial = applyUsageEvidence(
        [object],
        [],
        [
            {
                objectId: object.objectId,
                usage: evidence({
                    coverage: 'partial',
                    sourceId: 'dashboard_access',
                    sourceLabel: 'Splunk Web access log',
                    activityKind: 'dashboard_view',
                }),
            },
        ],
        inventoryScanId,
    );
    expect(partial.objects[0].healthStatus).toBe('unknown');
    expect(partial.findings).toHaveLength(0);
});

test.each(['active', 'dormant'] as const)('partial logs cannot confirm a configuration-only %s label', healthStatus => {
    const object = contentObject('search', 'operations', 'Report', { healthStatus });
    const result = applyUsageEvidence([object], [], [{ objectId: object.objectId,
        usage: evidence({ coverage: 'partial' }) }], inventoryScanId);
    expect(result.objects[0].healthStatus).toBe('unknown');
    expect(object.healthStatus).toBe(healthStatus);
});

test('evidence from an earlier inventory remains visible but does not rescore', () => {
    const object = contentObject('dashboard::search::operations', 'operations', 'Dashboard');
    const applied = applyUsageEvidence(
        [object],
        [],
        [
            {
                objectId: object.objectId,
                usage: evidence({
                    inventoryScanId: 'scan-inventory-earlier',
                }),
            },
        ],
        inventoryScanId,
    );

    expect(applied.objects[0].healthStatus).toBe('unknown');
    expect(applied.objects[0].usageEvidence).not.toBeNull();
    expect(applied.objects[0].evidence.join(' ')).toContain('predates the current object snapshot');
    expect(applied.findings).toHaveLength(0);
});
