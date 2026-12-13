import { analyzeRemovalImpact } from '../services/removalImpact';
import { attachReviewEvidence, configurationFingerprint } from '../services/reviewEvidence';
import { ContentObject, DependencyEdge, ReviewRecord, ScanSummary } from '../types';

const completeScan: ScanSummary = {
    scanId: 'scan-impact-test',
    scanType: 'full',
    status: 'succeeded',
    startedAt: '2026-07-28T12:00:00Z',
    completedAt: '2026-07-28T12:05:00Z',
    objectCount: 4,
    edgeCount: 3,
    findingCount: 0,
    candidateCount: 0,
    warningCount: 0,
    warnings: [],
    errors: [],
    collectorCounts: {},
    collectorTotals: {},
    analysisStatus: 'complete',
    dataSource: 'live',
};

function contentObject(
    objectId: string,
    name: string,
    objectType: string,
    overrides: Partial<ContentObject> = {},
): ContentObject {
    return {
        objectId,
        canonicalName: name.toLowerCase().replace(/\s+/g, '_'),
        name,
        objectType,
        app: 'search',
        owner: 'analyst',
        sharing: 'app',
        enabled: true,
        scheduled: false,
        updated: '2026-07-28T11:00:00Z',
        lastUsed: null,
        healthStatus: 'active',
        abandonmentConfidence: 10,
        removalImpact: 10,
        inboundReferences: 0,
        outboundReferences: 0,
        protected: false,
        evidence: [],
        suggestedAction: 'Review',
        ...overrides,
        usageEvidence: overrides.usageEvidence ?? null,
    };
}

function edge(
    edgeId: string,
    sourceId: string,
    targetId: string,
    relation = 'uses',
): DependencyEdge {
    return {
        edgeId,
        sourceId,
        targetId,
        relation,
        confidence: 'high',
        evidence: `${sourceId} ${relation} ${targetId}`,
        sourceLocation: 'search',
        resolved: true,
    };
}

function confirmedReview(object: ContentObject): ReviewRecord {
    return {
        objectId: object.objectId,
        objectName: object.name,
        canonicalName: object.canonicalName,
        objectType: object.objectType,
        app: object.app,
        owner: object.owner,
        healthStatusAtReview: object.healthStatus,
        usageCoverageAtReview: object.usageEvidence?.coverage ?? null,
        usageLastObservedAtReview:
            object.usageEvidence?.lastObserved ?? null,
        usageObservationCountAtReview:
            object.usageEvidence?.observationCount ?? null,
        usageRunIdAtReview: object.usageEvidence?.usageRunId ?? null,
        stage: 'confirmed_eligible',
        note: 'Approved for controlled change planning.',
        assignedTo: 'platform-team',
        scanId: completeScan.scanId,
        createdAt: '2026-07-28T12:06:00Z',
        updatedAt: '2026-07-28T12:06:00Z',
        updatedBy: 'reviewer',
        evidenceBaseline: object.reviewEvidence ? {
            capturedAt: '2026-07-28T12:06:00Z', capturedBy: 'reviewer', evidence: object.reviewEvidence,
        } : null,
    };
}

test('protection leads the assessment when the scan is also incomplete', () => {
    const protectedReport = contentObject('report', 'Protected report', 'Report', { protected: true });
    const impact = analyzeRemovalImpact(protectedReport, [protectedReport], [], [], { ...completeScan, analysisStatus: 'partial' });
    expect(impact.readiness).toBe('blocked');
    expect(impact.summary).toContain('A fresh scan does not remove protection');
    expect(impact.removalPlan.find(step => step.blocking)?.title).toBe('Keep the protected object in place');
});

test('app membership is a package-removal impact, not a configured consumer', () => {
    const app = contentObject('app', 'Test app', 'App');
    const report = contentObject('report', 'Test report', 'Report');
    const links = [edge('membership', report.objectId, app.objectId, 'belongs_to')];
    const appImpact = analyzeRemovalImpact(app, [app, report], links, [], completeScan);
    expect(appImpact.directDependents).toHaveLength(1);
    expect(appImpact.summary).toContain('by membership');
    const reportImpact = analyzeRemovalImpact(report, [app, report], links, [], completeScan);
    expect(reportImpact.dependencyFollowUps[0]).toMatchObject({ knownDependentCount: 0, potentiallyOrphaned: false });
    expect(reportImpact.dependencyFollowUps[0].recommendation).toContain('Membership does not establish usage');
});

test('calculates direct and transitive blast radius with readable paths', () => {
    const selected = contentObject('macro::search::a', 'Macro A', 'Macro', {
        inboundReferences: 1,
        outboundReferences: 1,
    });
    const direct = contentObject('saved_search::search::b', 'Saved Search B', 'Saved Search', {
        inboundReferences: 1,
        outboundReferences: 1,
    });
    const indirect = contentObject('dashboard::search::c', 'Dashboard C', 'Dashboard', {
        outboundReferences: 1,
    });
    const lookup = contentObject('lookup_definition::search::d', 'Lookup D', 'Lookup Definition', {
        inboundReferences: 1,
    });
    const analysis = analyzeRemovalImpact(
        selected,
        [selected, direct, indirect, lookup],
        [
            edge('edge-direct', direct.objectId, selected.objectId),
            edge('edge-indirect', indirect.objectId, direct.objectId, 'references'),
            edge('edge-follow-up', selected.objectId, lookup.objectId, 'reads'),
        ],
        [],
        completeScan,
        3,
    );

    expect(analysis.directDependents).toHaveLength(1);
    expect(analysis.directDependents[0]).toMatchObject({
        objectId: direct.objectId,
        depth: 1,
        direct: true,
    });
    expect(analysis.indirectDependents).toHaveLength(1);
    expect(analysis.indirectDependents[0].pathNames).toEqual([
        'Dashboard C',
        'Saved Search B',
        'Macro A',
    ]);
    expect(analysis.affectedAppCount).toBe(1);
    expect(analysis.readiness).toBe('dependencies_present');
    expect(analysis.summary).toBe('Review the direct dependency below before considering removal.');
    expect(analysis.dependencyFollowUps[0]).toMatchObject({
        objectId: lookup.objectId,
        potentiallyOrphaned: true,
        knownDependentCount: 1,
    });
});

test('handles dependency cycles without counting the selected object as impacted', () => {
    const selected = contentObject('macro::search::a', 'Macro A', 'Macro', {
        inboundReferences: 1,
        outboundReferences: 1,
    });
    const dependent = contentObject('saved_search::search::b', 'Saved Search B', 'Saved Search', {
        inboundReferences: 1,
        outboundReferences: 1,
    });
    const analysis = analyzeRemovalImpact(
        selected,
        [selected, dependent],
        [
            edge('edge-a', dependent.objectId, selected.objectId),
            edge('edge-b', selected.objectId, dependent.objectId),
        ],
        [],
        completeScan,
        5,
    );

    expect(analysis.affectedObjects.map(({ objectId }) => objectId)).toEqual([dependent.objectId]);
    expect(analysis.truncated).toBe(false);
});

test('blocks removal planning when protected content is in the blast radius', () => {
    const selected = contentObject('macro::search::a', 'Macro A', 'Macro', {
        inboundReferences: 1,
    });
    const protectedDashboard = contentObject(
        'dashboard::security::critical',
        'Security Overview',
        'Dashboard',
        {
            app: 'security',
            outboundReferences: 1,
            protected: true,
            healthStatus: 'protected',
        },
    );
    const analysis = analyzeRemovalImpact(
        selected,
        [selected, protectedDashboard],
        [edge('edge-protected', protectedDashboard.objectId, selected.objectId, 'references')],
        [],
        completeScan,
    );

    expect(analysis.impactLevel).toBe('critical');
    expect(analysis.protectedAffectedCount).toBe(1);
    expect(analysis.readiness).toBe('blocked');
    expect(analysis.potentialConsequences.join(' ')).toContain(
        'protected and must block routine removal planning',
    );
});

test('requires a complete scan even when the captured graph has no dependents', () => {
    const selected = contentObject('saved_search::search::a', 'Saved Search A', 'Saved Search');
    const partialScan: ScanSummary = {
        ...completeScan,
        status: 'partial',
        warningCount: 1,
        warnings: ['Saved search collector was incomplete'],
        analysisStatus: 'partial',
    };
    const analysis = analyzeRemovalImpact(
        selected,
        [selected],
        [],
        [confirmedReview(selected)],
        partialScan,
    );

    expect(analysis.impactLevel).toBe('unknown');
    expect(analysis.readiness).toBe('blocked');
    expect(analysis.caveats.join(' ')).toContain('latest scan is partial');
});

test('allows controlled change planning only after graph and review prerequisites', async () => {
    const selected = contentObject('saved_search::search::a', 'Report A', 'Saved Search', {
        removalImpact: 0,
        usageEvidence: {
            usageRunId: 'scan-usage-test',
            inventoryScanId: completeScan.scanId,
            sourceId: 'search_audit',
            attribution: 'verified',
            sourceLabel: 'Audit saved-search execution',
            activityKind: 'saved_search_execution',
            windowDays: 90,
            windowStart: '2026-04-29T12:00:00Z',
            windowEnd: '2026-07-28T12:00:00Z',
            coverage: 'complete',
            coverageStart: '2026-04-29T12:00:00Z',
            coverageEnd: '2026-07-28T11:59:59Z',
            coveredHours: 2160,
            sourceEventCount: 3000,
            observationCount: 0,
            successfulCount: 0,
            failedCount: 0,
            skippedCount: 0,
            lastObserved: null,
            evidence: ['No execution observed in a complete window'],
        },
    });
    const acl = { app: 'search', owner: 'analyst', sharing: 'app', perms: { read: ['user'], write: ['admin'] } };
    selected.configurationFingerprint = configurationFingerprint({ search: '| makeresults' }, acl);
    const parent = contentObject('app::search', 'Search', 'App', { configurationFingerprint: configurationFingerprint({}, acl) });
    const collectors = Object.fromEntries(['apps', 'macros', 'dashboards', 'lookup_definitions', 'lookup_files', 'saved_searches', 'data_models', 'indexes', 'sourcetypes', 'event_types', 'tag_bindings', 'workflow_actions', 'navigation'].map((name) => [name, true]));
    [selected.reviewEvidence] = (await attachReviewEvidence([selected, parent], [], {
        scanId: completeScan.scanId, observedAt: completeScan.startedAt, principal: 'operator',
        roles: ['operator'], mode: 'full', collectionComplete: true, analysisComplete: true, collectors: {},
        coverageContext: { collectors, identityKnown: true, privateObjects: [], gaps: [] },
    })).map((item) => item.reviewEvidence);
    const analysis = analyzeRemovalImpact(
        selected,
        [selected],
        [],
        [confirmedReview(selected)],
        completeScan,
    );

    expect(analysis.impactLevel).toBe('low');
    expect(analysis.readiness).toBe('eligible_for_change_planning');
    expect(analysis.removalPlan.find(({ phase }) => phase === 'execute')).toMatchObject({
        blocking: false,
    });
    expect(analysis.caveats[0]).toContain('read-only simulation');
});

test('honors retain decisions as explicit removal blockers', () => {
    const selected = contentObject('dashboard::search::a', 'Dashboard A', 'Dashboard', {
        removalImpact: 0,
    });
    const retainReview: ReviewRecord = {
        ...confirmedReview(selected),
        stage: 'retain',
        note: 'Owner confirmed this dashboard remains required.',
    };
    const analysis = analyzeRemovalImpact(selected, [selected], [], [retainReview], completeScan);

    expect(analysis.readiness).toBe('blocked');
    expect(analysis.summary).toContain('says to keep this object');
    expect(analysis.removalPlan.find(({ phase }) => phase === 'execute')).toMatchObject({
        blocking: true,
    });
});
