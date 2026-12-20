import React, { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { evidenceWindowFresh } from '../services/usage';
import { candidateIndex } from '../services/candidateIndex';
import { InvestigationPerspective, usePerspective } from '../components/InvestigationPerspective';
import { MyInvestigations, SaveInvestigation } from '../components/MyInvestigations';
import type { Investigation, InvestigationClient } from '../services/investigations';
import {
    ButtonRow,
    Card,
    CardBody,
    CardHeader,
    CardTitle,
    CompositionBar,
    CompositionControl,
    CompositionControls,
    CompositionDetails,
    CompositionDetailsHeader,
    CompositionMetricGrid,
    CompositionPagination,
    CompositionRow,
    CompositionSegment,
    CompositionSummary,
    EmptyState,
    FilterBar,
    Input,
    Legend,
    LegendItem,
    MetricGrid,
    RowButton,
    Select,
    SmallText,
    StyledButton,
    Table,
    TableScroller,
    TwoColumnGrid,
} from '../AppStyles';
import { PageHeader } from '../components/PageHeader';
import { ObjectFinder, normalizeObjectQuery } from '../components/ObjectFinder';
import { ResultPagination } from '../components/ResultPagination';
import { ExportMenu } from '../components/ExportMenu';
import { ReviewStageBadge } from '../components/ReviewStageBadge';
import { StatusBadge } from '../components/StatusBadge';
import { SummaryMetric } from '../components/SummaryMetric';
import { AppComposition, ContentObject, InventoryClient, InventorySnapshot, ReviewRecord } from '../types';
import { downloadCsv } from '../utils/downloadCsv';
import { downloadJson } from '../utils/downloadJson';
import { OverviewExplorerParams, navigateToView, readQueryParam, viewPath } from '../utils/navigation';
import { readInvestigationHistory, useInvestigationHistory } from '../utils/investigationHistory';

const numberFormatter = new Intl.NumberFormat('en-US');
const GovernancePanel = lazy(() => import('../components/GovernancePanel')
    .then(module => ({ default: module.GovernancePanel })));
const appPageSizeOptions = [5, 10, 25];
const SnapshotChangesPanel = lazy(() => import('../components/SnapshotChangesPanel')
    .then((module) => ({ default: module.SnapshotChangesPanel })));
const UnresolvedQueuePanel = lazy(() => import('../components/UnresolvedQueuePanel')
    .then((module) => ({ default: module.UnresolvedQueuePanel })));
const UserUsagePanel = lazy(() => import('../components/UserUsagePanel')
    .then((module) => ({ default: module.UserUsagePanel })));
const ActivityPanel = lazy(() => import('../components/ActivityPanel')
    .then((module) => ({ default: module.ActivityPanel })));
const EMPTY_OBJECTS: ContentObject[] = [];
const EMPTY_FINDINGS: InventorySnapshot['findings'] = [];

type AppSortKey =
    | 'app'
    | 'objectCount'
    | 'activePercent'
    | 'reviewPercent'
    | 'concernPercent'
    | 'protectedPercent'
    | 'unknownPercent';
type SortDirection = 'asc' | 'desc';

interface OverviewPageProps {
    investigations?: InvestigationClient;
    initialInvestigation?: Investigation;
    openInvestigation?: (value: Investigation) => void;
    snapshot: InventorySnapshot | null;
    isLoading: boolean;
    inventoryUnavailable?: boolean;
    reviews: ReviewRecord[];
    reviewsVerified?: boolean;
    inventoryClient?: InventoryClient;
    canCollect?: boolean;
    openComparisonExplorer?: (params: OverviewExplorerParams) => void;
}

interface OverviewHistory {
    appQuery: string; appSortKey: AppSortKey; appSortDirection: SortDirection; appPageSize: number;
    appPage: number; selectedAppName: string | null; showChanges: boolean; objectQuery: string; inventoryPage: number;
    showQueue: boolean;
    showUserUsage: boolean;
}

function percentage(count: number, total: number): number {
    return total === 0 ? 0 : Math.round((count / total) * 100);
}

function buildAppComposition(objects: ContentObject[]): AppComposition[] {
    const byApp = new Map<string, ContentObject[]>();
    objects.forEach((contentObject) => {
        const appObjects = byApp.get(contentObject.app) ?? [];
        appObjects.push(contentObject);
        byApp.set(contentObject.app, appObjects);
    });

    return Array.from(byApp.entries())
        .map(([app, appObjects]) => {
            const total = appObjects.length;
            const statusCount = (statuses: ContentObject['healthStatus'][]): number =>
                appObjects.filter((contentObject) => statuses.includes(contentObject.healthStatus))
                    .length;
            const activeCount = statusCount(['active']);
            const reviewCount = statusCount(['dormant', 'unowned']);
            const concernCount = statusCount(['orphaned', 'broken']);
            const protectedCount = statusCount(['protected']);
            const unknownCount = statusCount(['unknown']);
            return {
                app,
                objectCount: total,
                activeCount,
                reviewCount,
                concernCount,
                protectedCount,
                unknownCount,
                activePercent: percentage(activeCount, total),
                reviewPercent: percentage(reviewCount, total),
                concernPercent: percentage(concernCount, total),
                protectedPercent: percentage(protectedCount, total),
                unknownPercent: percentage(unknownCount, total),
            };
        })
        .sort(
            (left, right) =>
                right.objectCount - left.objectCount || left.app.localeCompare(right.app),
        );
}

function sortAppComposition(
    rows: AppComposition[],
    sortKey: AppSortKey,
    direction: SortDirection,
): AppComposition[] {
    const directionMultiplier = direction === 'asc' ? 1 : -1;
    return [...rows].sort((left, right) => {
        const comparison =
            sortKey === 'app'
                ? left.app.localeCompare(right.app, undefined, {
                      numeric: true,
                      sensitivity: 'base',
                  })
                : appSortValue(left, sortKey) - appSortValue(right, sortKey);
        return (
            comparison * directionMultiplier ||
            left.app.localeCompare(right.app, undefined, {
                numeric: true,
                sensitivity: 'base',
            })
        );
    });
}

function appSortValue(app: AppComposition, sortKey: Exclude<AppSortKey, 'app'>): number {
    if (sortKey === 'objectCount') {
        return app.objectCount;
    }
    const statusCount = {
        activePercent: app.activeCount,
        reviewPercent: app.reviewCount,
        concernPercent: app.concernCount,
        protectedPercent: app.protectedCount,
        unknownPercent: app.unknownCount,
    }[sortKey];
    return app.objectCount === 0 ? 0 : statusCount / app.objectCount;
}

function normalizeAppSearch(value: string): string {
    return value.toLowerCase().replace(/[_-]+/g, ' ');
}

function sortDirectionLabel(sortKey: AppSortKey, direction: SortDirection): string {
    if (sortKey === 'app') {
        return direction === 'asc' ? 'A–Z' : 'Z–A';
    }
    return direction === 'asc' ? 'Low to high' : 'High to low';
}

export function OverviewPage({
    investigations, initialInvestigation, openInvestigation,
    snapshot,
    isLoading,
    inventoryUnavailable = false,
    reviews,
    reviewsVerified = true,
    inventoryClient,
    canCollect,
    openComparisonExplorer,
}: OverviewPageProps): React.ReactElement {
    const [restored] = useState(() => readInvestigationHistory<OverviewHistory>('overview'));
    const [appQuery, setAppQuery] = useState(restored.appQuery ?? '');
    const [appSortKey, setAppSortKey] = useState<AppSortKey>(restored.appSortKey ?? 'objectCount');
    const [appSortDirection, setAppSortDirection] = useState<SortDirection>(restored.appSortDirection ?? 'desc');
    const [appPageSize, setAppPageSize] = useState(restored.appPageSize ?? 10);
    const [appPage, setAppPage] = useState(restored.appPage ?? 0);
    const [selectedAppName, setSelectedAppName] = useState<string | null>(restored.selectedAppName ?? null);
    const [showChanges, setShowChanges] = useState(restored.showChanges ?? false);
    const [showQueue, setShowQueue] = useState(restored.showQueue ?? false);
    const [showUserUsage, setShowUserUsage] = useState(restored.showUserUsage ?? false);
    const [objectQuery, setObjectQuery] = useState(restored.objectQuery ?? '');
    const [inventoryPage, setInventoryPage] = useState(restored.inventoryPage ?? 0);
    const [appScope] = useState(() => readQueryParam('app'));
    const investigation = usePerspective(snapshot, appScope, Boolean(canCollect && inventoryClient?.readActivity), initialInvestigation);
    const [start, setStart] = useState(initialInvestigation);
    React.useEffect(() => {
        if (!investigation.governance) { setStart(undefined); }
    }, [investigation.governance]);
    const saveControl = (value: Investigation, query = '') => investigations ? <SaveInvestigation
        key={JSON.stringify([value, Boolean(query.trim())])} client={investigations} value={value} query={query} /> : null;
    useInvestigationHistory('overview', { appQuery, appSortKey, appSortDirection, appPageSize, appPage,
        selectedAppName, showChanges, objectQuery, inventoryPage, showQueue, showUserUsage });
    const changesButton = useRef<HTMLSpanElement | null>(null);
    const objects = snapshot?.objects ?? EMPTY_OBJECTS;
    const currentIds = useMemo(() => new Set(objects.map((object) => object.objectId)), [objects]);
    const findings = snapshot?.findings ?? EMPTY_FINDINGS;
    const currentUsage =
        snapshot?.usage?.matchesCurrentInventory && evidenceWindowFresh(snapshot.usage.windowEnd)
            ? snapshot.usage
            : null;
    const fullAppComposition = useMemo(() => buildAppComposition(objects), [objects]);
    const comparisonApps = useMemo(() => fullAppComposition.map((entry) => entry.app).sort(), [fullAppComposition]);
    const scopedObjects = useMemo(() => appScope ? objects.filter(object => object.app === appScope)
        .sort((a, b) => a.name.localeCompare(b.name) || a.objectId.localeCompare(b.objectId)) : objects, [appScope, objects]);
    const inventoryRows = useMemo(() => {
        const search = normalizeObjectQuery(objectQuery);
        return appScope && search ? scopedObjects.filter(object => [object.name, object.canonicalName, object.app, object.objectType]
            .some(value => normalizeObjectQuery(value).includes(search))) : scopedObjects;
    }, [appScope, scopedObjects, objectQuery]);
    const inventoryPageSize = 25;
    const currentInventoryPage = Math.min(inventoryPage, Math.max(0, Math.ceil(inventoryRows.length / inventoryPageSize) - 1));
    const openObject = (object: ContentObject): void => navigateToView('dependencies', { object: object.objectId, scan: snapshot?.scan.scanId });
    const comparison = showChanges && inventoryClient ? <Suspense fallback={<SmallText role="status">Opening comparison…</SmallText>}>
        <SnapshotChangesPanel client={inventoryClient} apps={comparisonApps} initialApp={appScope} openExplorer={openComparisonExplorer}
            currentScanId={snapshot?.scan.scanId ?? ''} currentIds={currentIds} onClose={() => {
                setShowChanges(false); changesButton.current?.querySelector('button')?.focus();
            }} />
    </Suspense> : null;
    const comparisonAction = inventoryClient?.listChangeSnapshots && inventoryClient?.getChangeSnapshot ? (
        <span ref={changesButton}>
            <StyledButton aria-expanded={showChanges} onClick={() => setShowChanges((value) => !value)}>
                {appScope ? 'Compare saved scans' : 'Review changes'}
            </StyledButton>
        </span>
    ) : null;
    const normalizedAppQuery = normalizeAppSearch(appQuery.trim());
    const filteredAppComposition = useMemo(() => fullAppComposition.filter((app) =>
        normalizeAppSearch(app.app).includes(normalizedAppQuery),
    ), [fullAppComposition, normalizedAppQuery]);
    const sortedAppComposition = useMemo(() => sortAppComposition(filteredAppComposition, appSortKey, appSortDirection),
        [filteredAppComposition, appSortKey, appSortDirection]);
    const appTotalPages = Math.max(1, Math.ceil(sortedAppComposition.length / appPageSize));
    const currentAppPage = Math.min(appPage, appTotalPages - 1);
    const appPageStart = currentAppPage * appPageSize;
    const appComposition = sortedAppComposition.slice(appPageStart, appPageStart + appPageSize);
    const selectedApp = filteredAppComposition.find((app) => app.app === selectedAppName) ?? null;
    const reviewByObject = useMemo(() => new Map(reviews.map((review) => [review.objectId, review])), [reviews]);
    const { reviewTargets, findingsByObject } = useMemo(() => {
        const index = candidateIndex(objects, findings);
        const score = (object: ContentObject): number => index.findingsByObject.get(object.objectId)?.[0]?.abandonmentConfidence ?? object.abandonmentConfidence ?? -1;
        const targets = index.candidates.sort((left, right) => score(right) - score(left)).slice(0, 5);
        return { reviewTargets: targets, findingsByObject: index.findingsByObject };
    }, [objects, findings]);
    const { protectedCount, unknownCount, ownershipGapCount } = useMemo(() => objects.reduce((counts, object) => ({
        protectedCount: counts.protectedCount + Number(object.protected),
        unknownCount: counts.unknownCount + Number(object.healthStatus === 'unknown'),
        ownershipGapCount: counts.ownershipGapCount + Number(object.owner === null && object.sharing === 'user'),
    }), { protectedCount: 0, unknownCount: 0, ownershipGapCount: 0 }), [objects]);

    const noCurrentUsageValue = snapshot?.usage ? 'Historical' : 'Not measured';
    const noCurrentUsageHint = snapshot?.usage
        ? `Earlier evidence ended ${new Date(snapshot.usage.windowEnd).toLocaleDateString()}; collect a fresh window`
        : 'Check recent activity in Settings';

    if (!snapshot) {
        const title = appScope ? `App inventory: ${appScope}` : 'Environment Overview';
        if (isLoading) {
            return <PageHeader title={title} subtitle="Checking for saved inventory…" />;
        }
        const canStart = canCollect && inventoryClient?.isAvailable() && !inventoryUnavailable;
        const firstStep = canStart ? 'Start your first investigation' : 'No inventory results yet';
        return <>
            <PageHeader title={title} subtitle="Find out what depends on a Splunk object and what could break if it changes." />
            <Card>
                <CardHeader>
                    <CardTitle>{inventoryUnavailable ? 'Could not open saved inventory' : firstStep}</CardTitle>
                    <ButtonRow>
                        <StyledButton to={viewPath('settings')} $primary>{canStart ? 'Open scan settings' : 'View scan status'}</StyledButton>
                        {appScope ? <StyledButton to={viewPath('overview')}>All apps</StyledButton> : null}
                        {reviews.length ? <StyledButton to={viewPath('reviews')}>Review library</StyledButton> : null}
                    </ButtonRow>
                </CardHeader>
                <CardBody>
                    {inventoryUnavailable ? <p>Check the scan status and your access before starting another scan. A loading error does not mean your inventory is empty.</p> : null}
                    {canStart ? <ol>
                        <li>In Settings, select <strong>Run quick scan</strong> to check access. Review any warnings.</li>
                        <li>Select <strong>Run full inventory scan</strong> to map dependencies. Keep the tab open until it finishes.</li>
                        <li>Return to Overview, find an object and select <strong>Assess removal impact</strong> in Dependency Explorer.</li>
                    </ol> : null}
                    {!inventoryUnavailable && !canStart ? <p>When a scan is available, return to Overview to find an object, explore its dependencies and check removal impact.</p> : null}
                </CardBody>
            </Card>
        </>;
    }

    if (investigation.governance) {
        return <>
            <PageHeader title="Governance & Progress" subtitle="Check review progress for one app. Compare inventory changes separately."
                actions={<StyledButton onClick={() => investigation.choose(null)}>{appScope ? 'Back to app inventory' : 'Back to overview'}</StyledButton>} />
            {investigation.chooser}
            <Suspense fallback={<SmallText role="status">Opening governance…</SmallText>}>
                <GovernancePanel key={snapshot.scan.scanId} snapshot={snapshot} initialApp={appScope} reviews={reviews}
                    start={start} saveControl={saveControl}
                    verified={reviewsVerified} client={inventoryClient} openExplorer={openComparisonExplorer} />
            </Suspense>
        </>;
    }
    if (investigation.activity && inventoryClient?.readActivity) {
        return <>
            <PageHeader title="User Activity" subtitle="Investigate accounts and current roles. Choose one app to include role imports."
                actions={<StyledButton onClick={() => investigation.choose(null)}>{appScope ? 'Back to app inventory' : 'Back to overview'}</StyledButton>} />
            {investigation.chooser}
            <Suspense fallback={<SmallText role="status">Opening User Activity…</SmallText>}>
                <ActivityPanel key={snapshot.scan.scanId} apps={comparisonApps} initialApp={appScope} scanId={snapshot.scan.scanId}
                    read={inventoryClient.readActivity} readContinuity={inventoryClient.readContinuity}
                    readRoleImpact={inventoryClient.readRoleImpact} openExplorer={openComparisonExplorer} />
            </Suspense>
        </>;
    }
    if (investigation.scope.view) {
        const { view, app, filter, order, query } = investigation.scope;
        return <InvestigationPerspective state={investigation} snapshot={snapshot} appScope={appScope} apps={comparisonApps}
            client={inventoryClient}
            saveControl={saveControl({ view, app, filter, order }, query)}
            reviews={reviews} reviewsVerified={reviewsVerified} openExplorer={openComparisonExplorer} />;
    }

    if (appScope) {
        let inventoryEmptyTitle = 'The scan found no objects in this app';
        if (isLoading) { inventoryEmptyTitle = 'Loading inventory…'; }
        else if (scopedObjects.length) { inventoryEmptyTitle = 'No matching objects'; }
        return <>
            <PageHeader title={`App inventory: ${appScope}`} subtitle="Browse objects found in this app, including protected objects and objects not flagged for cleanup."
                actions={<ButtonRow>
                    <StyledButton to={viewPath('overview')}>All apps</StyledButton>
                    <StyledButton to={viewPath('candidates', { app: appScope })}>Review app candidates</StyledButton>
                    {comparisonAction}
                    {inventoryClient?.listChangeSnapshots && inventoryClient.getSavedDependencySnapshot ?
                        <StyledButton aria-expanded={showQueue} onClick={() => setShowQueue(value => !value)}>
                            Unresolved references
                        </StyledButton> : null}
                    {canCollect && inventoryClient?.readUserUsage ?
                        <StyledButton aria-expanded={showUserUsage} onClick={() => setShowUserUsage(value => !value)}>
                            Usage by user
                        </StyledButton> : null}
                </ButtonRow>} />
            {investigation.chooser}
            <FilterBar aria-label="Search this app’s inventory" onSubmit={(event) => event.preventDefault()}>
                <ObjectFinder label="Find an object in this app" objects={scopedObjects} query={objectQuery} disabled={isLoading || !snapshot}
                    onQuery={(query) => { setObjectQuery(query); setInventoryPage(0); }} onPick={openObject} />
            </FilterBar>
            {comparison}
            {showQueue && inventoryClient ? <Suspense fallback={<SmallText role="status">Opening unresolved queue…</SmallText>}>
                <UnresolvedQueuePanel key={appScope} app={appScope} client={inventoryClient}
                    currentScanId={snapshot?.scan.scanId ?? ''} openExplorer={openComparisonExplorer} />
            </Suspense> : null}
            {showUserUsage && canCollect && inventoryClient?.readUserUsage ? <Suspense fallback={<SmallText role="status">Opening user usage…</SmallText>}>
                <UserUsagePanel key={JSON.stringify([appScope, snapshot?.scan.scanId])} app={appScope}
                    scanId={snapshot?.scan.scanId ?? ''} read={inventoryClient.readUserUsage} openExplorer={openComparisonExplorer} />
            </Suspense> : null}
            <Card>
                <CardHeader><CardTitle>{inventoryRows.length} {inventoryRows.length === 1 ? 'object' : 'objects'} {objectQuery.trim() ? 'matching' : 'found'}</CardTitle>
                    {inventoryRows.length > inventoryPageSize ? <ResultPagination page={currentInventoryPage} total={inventoryRows.length}
                        pageSize={inventoryPageSize} onChange={setInventoryPage} /> : null}
                </CardHeader>
                {inventoryRows.length ? <TableScroller role="region" aria-label="Objects in this app"><Table>
                    <thead><tr><th scope="col">Object</th><th scope="col">Type</th><th scope="col">Status</th></tr></thead>
                    <tbody>{inventoryRows.slice(currentInventoryPage * inventoryPageSize, (currentInventoryPage + 1) * inventoryPageSize).map(object => <tr key={object.objectId}>
                        <td><RowButton onClick={() => openObject(object)}>{object.name}</RowButton></td>
                        <td>{object.objectType}</td><td><StatusBadge status={object.healthStatus} /></td>
                    </tr>)}</tbody>
                </Table></TableScroller> : <EmptyState><div><strong>{inventoryEmptyTitle}</strong>
                    {!isLoading && !scopedObjects.length ? <p>The app may be hidden from this scan. This does not mean the app is empty.</p> : null}</div></EmptyState>}
            </Card>
        </>;
    }

    return (
        <>
            <PageHeader
                title="Environment Overview"
                subtitle="Choose an investigation or find an object in the saved inventory."
                actions={
                    <ButtonRow>
                        {comparisonAction}
                        <ExportMenu label="Export environment summary" disabled={!snapshot} items={[
                            { label: 'Environment summary CSV', onClick: () =>
                                downloadCsv(
                                    'content-hygiene-environment-summary.csv',
                                    [
                                        'App',
                                        'Objects',
                                        'Active percent',
                                        'Needs review percent',
                                        'Concern percent',
                                        'Protected percent',
                                        'Unknown percent',
                                    ],
                                    fullAppComposition.map((app) => [
                                        app.app,
                                        app.objectCount,
                                        app.activePercent,
                                        app.reviewPercent,
                                        app.concernPercent,
                                        app.protectedPercent,
                                        app.unknownPercent,
                                    ]),
                                )
                            },
                            { label: 'Environment summary JSON', onClick: () =>
                                downloadJson('content-hygiene-environment-summary.json', {
                                    exportedAt: new Date().toISOString(),
                                    scan: snapshot?.scan ?? null,
                                    usage: snapshot?.usage ?? null,
                                    summary: {
                                        objectCount: objects.length,
                                        relationshipCount: snapshot?.scan.edgeCount ?? 0,
                                        findingCount: findings.length,
                                        ownershipGapCount,
                                        protectedCount,
                                        unknownCount,
                                        reviewLibraryCount: reviewsVerified ? reviews.length : null,
                                    },
                                    appComposition: fullAppComposition,
                                })
                            },
                        ]} />
                        <StyledButton type="button" onClick={() => navigateToView('reviews')}>
                            Review library
                        </StyledButton>
                    </ButtonRow>
                }
            />

            {investigation.chooser}
            {investigations && openInvestigation ? <MyInvestigations client={investigations} apps={comparisonApps} open={openInvestigation} /> : null}
            <FilterBar aria-label="Find an inventory object" onSubmit={(event) => event.preventDefault()}>
                <ObjectFinder label="Find an object" objects={objects} query={objectQuery} disabled={isLoading || !snapshot}
                    scopeHelp="Search all objects in the saved inventory, not just cleanup candidates." onQuery={setObjectQuery}
                    onPick={(object) => object.objectType === 'App' ? navigateToView('overview', { app: object.app }) : openObject(object)} />
            </FilterBar>
            {comparison}
            <MetricGrid aria-label="Environment summary">
                <SummaryMetric
                    label="Objects found"
                    value={snapshot ? numberFormatter.format(objects.length) : '—'}
                    hint="Objects visible to the scan"
                />
                <SummaryMetric
                    label="Findings"
                    value={snapshot ? numberFormatter.format(findings.length) : '—'}
                    hint="Items the scan flagged, such as broken references"
                    accent="warning"
                />
                <SummaryMetric
                    label="Relationships"
                    value={snapshot ? numberFormatter.format(snapshot.scan.edgeCount) : '—'}
                    hint="Captured links, including app membership and potential dependencies"
                    accent="info"
                />
                <SummaryMetric
                    label="Ownership gaps"
                    value={snapshot ? numberFormatter.format(ownershipGapCount) : '—'}
                    hint="User-owned objects whose owner could not be found"
                    accent="info"
                />
                <SummaryMetric
                    label="Review library"
                    value={reviewsVerified ? numberFormatter.format(reviews.length) : '—'}
                    hint={reviewsVerified ? 'Decisions and notes saved in Content Hygiene' : 'Saved reviews not yet verified'}
                    accent="info"
                />
                <SummaryMetric
                    label="Usage evidence"
                    value={
                        currentUsage
                            ? `${numberFormatter.format(
                                  currentUsage.observedObjectCount,
                              )}/${numberFormatter.format(currentUsage.eligibleObjectCount)}`
                            : noCurrentUsageValue
                    }
                    hint={
                        currentUsage
                            ? `Objects with reported events / objects checked in ${currentUsage.windowDays} days · includes attempts, not just successes`
                            : noCurrentUsageHint
                    }
                    accent={currentUsage?.coverage === 'complete' ? 'neutral' : 'warning'}
                />
                <SummaryMetric
                    label="Status unknown"
                    value={snapshot ? numberFormatter.format(unknownCount) : '—'}
                    hint={`${numberFormatter.format(protectedCount)} protected objects are excluded from cleanup review`}
                    accent="positive"
                />
            </MetricGrid>

            <TwoColumnGrid>
                <Card>
                    <CardHeader>
                        <CardTitle>Inventory by app</CardTitle>
                        <Legend aria-label="Health legend">
                            <LegendItem $status="active">Active</LegendItem>
                            <LegendItem $status="dormant">Needs review</LegendItem>
                            <LegendItem $status="orphaned">Concern</LegendItem>
                            <LegendItem $status="protected">Protected</LegendItem>
                            <LegendItem $status="unknown">Unknown</LegendItem>
                        </Legend>
                    </CardHeader>
                    {fullAppComposition.length === 0 ? (
                        <EmptyState>
                            <div>
                                <strong>
                                    {isLoading
                                        ? 'Loading live inventory…'
                                        : 'No objects visible in this scan'}
                                </strong>
                                <p>Check the scan details and source permissions before assuming an app is missing.</p>
                            </div>
                        </EmptyState>
                    ) : (
                        <CardBody>
                            <CompositionControls
                                aria-label="Live inventory by app controls"
                                onSubmit={(event) => event.preventDefault()}
                            >
                                <CompositionControl>
                                    Find app
                                    <Input
                                        type="search"
                                        value={appQuery}
                                        placeholder="App name"
                                        onChange={(event) => {
                                            setAppQuery(event.currentTarget.value);
                                            setAppPage(0);
                                            setSelectedAppName(null);
                                        }}
                                    />
                                </CompositionControl>
                                <CompositionControl>
                                    Sort by
                                    <Select
                                        value={appSortKey}
                                        onChange={(event) => {
                                            const nextSortKey = event.currentTarget
                                                .value as AppSortKey;
                                            setAppSortKey(nextSortKey);
                                            setAppSortDirection(
                                                nextSortKey === 'app' ? 'asc' : 'desc',
                                            );
                                            setAppPage(0);
                                            setSelectedAppName(null);
                                        }}
                                    >
                                        <option value="objectCount">Object count</option>
                                        <option value="app">App name</option>
                                        <option value="activePercent">Active percent</option>
                                        <option value="reviewPercent">Needs review percent</option>
                                        <option value="concernPercent">Concern percent</option>
                                        <option value="protectedPercent">Protected percent</option>
                                        <option value="unknownPercent">Unknown percent</option>
                                    </Select>
                                </CompositionControl>
                                <CompositionControl>
                                    Rows
                                    <Select
                                        value={appPageSize}
                                        onChange={(event) => {
                                            setAppPageSize(Number(event.currentTarget.value));
                                            setAppPage(0);
                                            setSelectedAppName(null);
                                        }}
                                    >
                                        {appPageSizeOptions.map((pageSize) => (
                                            <option key={pageSize} value={pageSize}>
                                                {pageSize}
                                            </option>
                                        ))}
                                    </Select>
                                </CompositionControl>
                                <StyledButton
                                    type="button"
                                    aria-label={`Sort direction: ${sortDirectionLabel(
                                        appSortKey,
                                        appSortDirection,
                                    )}`}
                                    onClick={() => {
                                        setAppSortDirection((current) =>
                                            current === 'asc' ? 'desc' : 'asc',
                                        );
                                        setAppPage(0);
                                        setSelectedAppName(null);
                                    }}
                                >
                                    {sortDirectionLabel(appSortKey, appSortDirection)}
                                </StyledButton>
                            </CompositionControls>

                            {appComposition.length === 0 ? (
                                <EmptyState>
                                    <div>
                                        <strong>No matching apps</strong>
                                        <p>
                                            Clear or broaden the app-name search to restore live
                                            inventory rows.
                                        </p>
                                    </div>
                                </EmptyState>
                            ) : (
                                <>
                                    {appComposition.map((app) => (
                                        <CompositionRow
                                            key={app.app}
                                            $selected={selectedAppName === app.app}
                                        >
                                            <RowButton
                                                type="button"
                                                title={`Browse inventory for ${app.app}`}
                                                onClick={() =>
                                                    navigateToView('overview', {
                                                        app: app.app,
                                                    })
                                                }
                                            >
                                                {app.app}
                                            </RowButton>
                                            <CompositionBar
                                                type="button"
                                                aria-expanded={selectedAppName === app.app}
                                                aria-label={`Show health breakdown for ${app.app}: ${app.activePercent}% active, ${app.reviewPercent}% needs review, ${app.concernPercent}% concern, ${app.protectedPercent}% protected, ${app.unknownPercent}% unknown`}
                                                onClick={() =>
                                                    setSelectedAppName((current) =>
                                                        current === app.app ? null : app.app,
                                                    )
                                                }
                                            >
                                                <CompositionSegment
                                                    $percent={app.activePercent}
                                                    $status="active"
                                                />
                                                <CompositionSegment
                                                    $percent={app.reviewPercent}
                                                    $status="dormant"
                                                />
                                                <CompositionSegment
                                                    $percent={app.concernPercent}
                                                    $status="orphaned"
                                                />
                                                <CompositionSegment
                                                    $percent={app.protectedPercent}
                                                    $status="protected"
                                                />
                                                <CompositionSegment
                                                    $percent={app.unknownPercent}
                                                    $status="unknown"
                                                />
                                            </CompositionBar>
                                            <span
                                                aria-label={`${numberFormatter.format(
                                                    app.objectCount,
                                                )} objects`}
                                            >
                                                {numberFormatter.format(app.objectCount)}
                                            </span>
                                        </CompositionRow>
                                    ))}

                                    {selectedApp ? (
                                        <CompositionDetails
                                            aria-label={`Health breakdown for ${selectedApp.app}`}
                                        >
                                            <CompositionDetailsHeader>
                                                <strong>{selectedApp.app}</strong>
                                                <ButtonRow>
                                                    <StyledButton to={viewPath('overview', { app: selectedApp.app })}>Browse app objects</StyledButton>
                                                    <StyledButton
                                                        type="button"
                                                        onClick={() =>
                                                            navigateToView('candidates', {
                                                                app: selectedApp.app,
                                                            })
                                                        }
                                                    >
                                                        View app candidates
                                                    </StyledButton>
                                                    <StyledButton
                                                        type="button"
                                                        onClick={() => setSelectedAppName(null)}
                                                    >
                                                        Close
                                                    </StyledButton>
                                                </ButtonRow>
                                            </CompositionDetailsHeader>
                                            <CompositionMetricGrid>
                                                <div>
                                                    <dt>Active</dt>
                                                    <dd>
                                                        {selectedApp.activeCount} (
                                                        {selectedApp.activePercent}%)
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt>Needs review</dt>
                                                    <dd>
                                                        {selectedApp.reviewCount} (
                                                        {selectedApp.reviewPercent}%)
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt>Concern</dt>
                                                    <dd>
                                                        {selectedApp.concernCount} (
                                                        {selectedApp.concernPercent}%)
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt>Protected</dt>
                                                    <dd>
                                                        {selectedApp.protectedCount} (
                                                        {selectedApp.protectedPercent}
                                                        %)
                                                    </dd>
                                                </div>
                                                <div>
                                                    <dt>Unknown</dt>
                                                    <dd>
                                                        {selectedApp.unknownCount} (
                                                        {selectedApp.unknownPercent}%)
                                                    </dd>
                                                </div>
                                            </CompositionMetricGrid>
                                        </CompositionDetails>
                                    ) : null}

                                    <CompositionPagination aria-label="Live inventory by app pagination">
                                        <CompositionSummary aria-live="polite">
                                            {appPageStart + 1}–
                                            {Math.min(
                                                appPageStart + appPageSize,
                                                sortedAppComposition.length,
                                            )}{' '}
                                            of {sortedAppComposition.length} apps · Page{' '}
                                            {currentAppPage + 1} of {appTotalPages}
                                        </CompositionSummary>
                                        <ButtonRow>
                                            <StyledButton
                                                type="button"
                                                disabled={currentAppPage === 0}
                                                onClick={() => {
                                                    setAppPage(Math.max(0, currentAppPage - 1));
                                                    setSelectedAppName(null);
                                                }}
                                            >
                                                Previous
                                            </StyledButton>
                                            <StyledButton
                                                type="button"
                                                disabled={currentAppPage >= appTotalPages - 1}
                                                onClick={() => {
                                                    setAppPage(
                                                        Math.min(
                                                            appTotalPages - 1,
                                                            currentAppPage + 1,
                                                        ),
                                                    );
                                                    setSelectedAppName(null);
                                                }}
                                            >
                                                Next
                                            </StyledButton>
                                        </ButtonRow>
                                    </CompositionPagination>
                                </>
                            )}
                        </CardBody>
                    )}
                </Card>

                <Card>
                    <CardHeader>
                        <CardTitle>Objects to review</CardTitle>
                        <StyledButton type="button" onClick={() => navigateToView('candidates')}>
                            View all candidates
                        </StyledButton>
                    </CardHeader>
                    {reviewTargets.length === 0 ? (
                        <EmptyState>
                            <div>
                                <strong>No review candidates found</strong>
                                <p>
                                    {snapshot?.scan.analysisStatus === 'pending'
                                        ? 'The inventory is available, but analysis has not finished.'
                                        : 'The displayed scan did not flag candidates. This does not mean every object is safe to remove.'}
                                </p>
                            </div>
                        </EmptyState>
                    ) : (
                        <TableScroller>
                            <Table>
                                <thead>
                                    <tr>
                                        <th scope="col">Object</th>
                                        <th scope="col">Status</th>
                                        <th scope="col">Confidence</th>
                                        <th scope="col">Review</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {reviewTargets.map((contentObject) => (
                                        <tr key={contentObject.objectId}>
                                            <td>
                                                <RowButton
                                                    type="button"
                                                    onClick={() =>
                                                        navigateToView('candidates', {
                                                            object: contentObject.objectId,
                                                        })
                                                    }
                                                >
                                                    {contentObject.name}
                                                </RowButton>
                                                <div>{contentObject.app}</div>
                                            </td>
                                            <td>
                                                <StatusBadge status={contentObject.healthStatus} />
                                            </td>
                                            <td>
                                                {findingsByObject.get(contentObject.objectId)?.[0]
                                                    ?.abandonmentConfidence ??
                                                    contentObject.abandonmentConfidence ??
                                                    'Unknown'}
                                            </td>
                                            <td>
                                                {reviewByObject.has(contentObject.objectId) ? (
                                                    <ReviewStageBadge
                                                        stage={
                                                            reviewByObject.get(
                                                                contentObject.objectId,
                                                            )!.stage
                                                        }
                                                    />
                                                ) : (
                                                    '—'
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                        </TableScroller>
                    )}
                </Card>
            </TwoColumnGrid>
        </>
    );
}
