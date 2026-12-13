import React, { useContext, useRef, useState } from 'react';
import Checkbox from '@splunk/react-ui/Checkbox';
import { AppPolicyContext, AppRetentionLabel } from '../components/AppPolicyContext';
import { PolicyProtection } from '../services/appPolicies';
import {
    ButtonRow,
    Card,
    CardHeader,
    CardTitle,
    FactGrid,
    DetailLayout,
    DetailPanel,
    DetailSection,
    DetailTitle,
    EmptyState,
    EvidenceList,
    FilterBar,
    FilterField,
    Input,
    RowButton,
    Score,
    Select,
    SmallText,
    StyledButton,
    Table,
    TableScroller,
    WorkspaceHeader,
    WorkspaceNavigation,
} from '../AppStyles';
import { ResultPagination } from '../components/ResultPagination';
import { PageHeader } from '../components/PageHeader';
import { ReviewEditor } from '../components/ReviewEditor';
import { BulkReviewPanel } from '../components/BulkReviewPanel';
import { ExportMenu } from '../components/ExportMenu';
import { WorkspaceTabs } from '../components/WorkspaceTabs';
import { InvestigationBrief } from '../components/InvestigationBrief';
import { BriefAction } from '../services/investigationBrief';
import { focusInvestigation } from '../utils/focusInvestigation';
import { ReviewHistoryPanel } from '../components/ReviewHistoryPanel';
import { useReviewNavigation } from '../components/ReviewNavigationContext';
import { useSelectionFocus } from '../components/useSelectionFocus';
import { useSelectionLocation } from '../components/useSelectionLocation';
import { ReviewStageBadge } from '../components/ReviewStageBadge';
import { StatusBadge, statusLabels } from '../components/StatusBadge';
import { UsageEvidencePanel } from '../components/UsageEvidencePanel';
import { reviewStageOptions } from '../services/reviews';
import { assessUsage, usageEvidenceState, usageValidity } from '../services/usage';
import {
    ContentFinding,
    ContentObject,
    HealthStatus,
    InventorySnapshot,
    ReviewInput,
    ReviewRecord,
} from '../types';
import { downloadCsv } from '../utils/downloadCsv';
import { downloadJson } from '../utils/downloadJson';
import { navigateToView, readQueryParam } from '../utils/navigation';
import { ownerLabel } from '../utils/objectLabels';

const analyzedCandidateStatuses: HealthStatus[] = ['dormant', 'orphaned', 'broken', 'unowned'];
const candidateFindingTypes = new Set([
    'cleanup_candidate',
    'broken_reference',
    'unowned',
    'needs_review',
    'repair_required',
]);
const PAGE_SIZE = 50;

interface CandidatesPageProps {
    snapshot: InventorySnapshot | null;
    isLoading: boolean;
    reviews: ReviewRecord[];
    canWriteReviews: boolean;
    onSaveReview: (input: ReviewInput) => Promise<ReviewRecord>;
    onDeleteReview: (objectId: string, expectedRevisionId?: string | null) => Promise<void>;
}

function formatDate(value: string | null): string {
    if (!value) {
        return 'Unknown';
    }
    return new Intl.DateTimeFormat('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    }).format(new Date(value));
}

function formatScore(value: number | null | undefined): string {
    return value === null || value === undefined ? 'Unknown' : `${value}/100`;
}

function formatBoolean(value: boolean | null, nullLabel = 'Unknown'): string {
    if (value === null) {
        return nullLabel;
    }
    return value ? 'Yes' : 'No';
}

function firstFinding(
    findingsByObject: Map<string, ContentFinding[]>,
    objectId: string,
): ContentFinding | undefined {
    return findingsByObject.get(objectId)?.[0];
}

function findingReasons(findings: ContentFinding[]): string[] {
    return findings.reduce<string[]>((reasons, finding) => reasons.concat(finding.reasons), []);
}

function noCandidatesMessage(
    snapshot: InventorySnapshot | null,
    isLoading: boolean,
    candidateCount: number,
): string {
    if (!snapshot) {
        return isLoading
            ? 'Loading inventory…'
            : 'No scan results yet. Run an inventory scan from Settings.';
    }
    if (candidateCount > 0) {
        return 'Clear a filter to see more candidates.';
    }
    return snapshot.scan.analysisStatus === 'pending'
        ? 'The scan has not finished checking for candidates.'
        : 'This scan did not flag any candidates. That does not mean all objects are safe to remove.';
}

function exportCandidates(
    rows: ContentObject[],
    findingsByObject: Map<string, ContentFinding[]>,
    reviewByObject: Map<string, ReviewRecord>,
    protection: ReadonlyMap<string, PolicyProtection>,
): void {
    const header = [
        'Object ID',
        'Name',
        'Type',
        'App',
        'Owner',
        'Sharing',
        'Enabled',
        'Scheduled',
        'Status',
        'Finding types',
        'Abandonment confidence',
        'Removal impact',
        'Last successful run or request',
        'Usage validity',
        'Inventory scan ID',
        'Usage run ID',
        'Usage window ended',
        'Usage assessment', 'Activity evidence', 'Next activity check',
        'Usage coverage',
        'Usage source',
        'Usage window days',
        'Usage observations',
        'Successful executions',
        'Failed executions',
        'Skipped executions',
        'Evidence',
        'Review stage',
        'Assigned to',
        'Review note',
        'Review updated',
        'App policy protection (separate from individual decision)',
    ];
    downloadCsv(
        'content-hygiene-candidates.csv',
        header,
        rows.map((contentObject) => {
            const findings = findingsByObject.get(contentObject.objectId) ?? [];
            const primaryFinding = findings[0];
            const reasons = findings.length > 0 ? findingReasons(findings) : contentObject.evidence;
            const review = reviewByObject.get(contentObject.objectId);
            const assessment = assessUsage(contentObject);
            return [
                contentObject.objectId,
                contentObject.name,
                contentObject.objectType,
                contentObject.app,
                contentObject.owner,
                contentObject.sharing,
                contentObject.enabled,
                contentObject.scheduled,
                contentObject.healthStatus,
                findings.map((finding) => finding.findingType).join(' | '),
                primaryFinding?.abandonmentConfidence ?? contentObject.abandonmentConfidence,
                primaryFinding?.removalImpact ?? contentObject.removalImpact,
                contentObject.lastUsed,
                usageValidity(contentObject),
                contentObject.inventoryScanId ?? '',
                contentObject.usageEvidence?.usageRunId ?? '',
                contentObject.usageEvidence?.windowEnd ?? '',
                assessment.label, assessment.detail, assessment.next,
                contentObject.usageEvidence?.coverage ?? 'not measured',
                contentObject.usageEvidence?.sourceLabel ?? '',
                contentObject.usageEvidence?.windowDays ?? '',
                contentObject.usageEvidence?.observationCount ?? '',
                contentObject.usageEvidence?.successfulCount ?? '',
                contentObject.usageEvidence?.failedCount ?? '',
                contentObject.usageEvidence?.skippedCount ?? '',
                reasons.join(' | '),
                review?.stage ?? '',
                review?.assignedTo ?? '',
                review?.note ?? '',
                review?.updatedAt ?? '',
                JSON.stringify(protection.get(contentObject.objectId) ?? null),
            ];
        }),
    );
}

function exportCandidatesJson(
    rows: ContentObject[],
    findingsByObject: Map<string, ContentFinding[]>,
    reviewByObject: Map<string, ReviewRecord>,
    scanId: string | null,
    protection: ReadonlyMap<string, PolicyProtection>,
): void {
    downloadJson('content-hygiene-candidates.json', {
        scanId,
        exportedAt: new Date().toISOString(),
        candidates: rows.map((contentObject) => ({
            object: contentObject,
            findings: findingsByObject.get(contentObject.objectId) ?? [],
            review: reviewByObject.get(contentObject.objectId) ?? null,
            appPolicyProtection: protection.get(contentObject.objectId) ?? null,
        })),
    });
}

export function CandidatesPage({
    snapshot,
    isLoading,
    reviews,
    canWriteReviews,
    onSaveReview,
    onDeleteReview,
}: CandidatesPageProps): React.ReactElement {
    const { navigate } = useReviewNavigation();
    const policies = useContext(AppPolicyContext);
    const [policyFilter, setPolicyFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState(readQueryParam('status') || 'all');
    const [typeFilter, setTypeFilter] = useState('all');
    const [appFilter, setAppFilter] = useState(readQueryParam('app') || 'all');
    const [reviewFilter, setReviewFilter] = useState(readQueryParam('review') || 'all');
    const [usageFilter, setUsageFilter] = useState('all');
    const [sortOrder, setSortOrder] = useState('confidence');
    const [query, setQuery] = useState(readQueryParam('query'));
    const [selectedId, setSelectedId] = useState(readQueryParam('object'));
    const [workspaceTab, setWorkspaceTab] = useState({ objectId: '', panel: 'evidence' });
    const usageTarget = useRef<HTMLDivElement>(null);
    const decisionTarget = useRef<HTMLDivElement>(null);
    const [bulkSelection, setBulkSelection] = useState<{ scope: string; ids: Set<string> }>({ scope: '', ids: new Set() });
    useSelectionLocation(selectedId);
    const [page, setPage] = useState(0);
    const findingsByObject = new Map<string, ContentFinding[]>();
    const reviewByObject = new Map(reviews.map((review) => [review.objectId, review]));

    (snapshot?.findings ?? []).forEach((finding) => {
        const existing = findingsByObject.get(finding.objectId) ?? [];
        if (candidateFindingTypes.has(finding.findingType)) {
            existing.push(finding);
            findingsByObject.set(finding.objectId, existing);
        }
    });

    const candidates = (snapshot?.objects ?? []).filter(
        (contentObject) =>
            analyzedCandidateStatuses.includes(contentObject.healthStatus) ||
            findingsByObject.has(contentObject.objectId),
    );
    const candidateStatusOptions = Array.from(
        new Set(candidates.map((contentObject) => contentObject.healthStatus)),
    ).sort();
    const objectTypes = Array.from(
        new Set(candidates.map((contentObject) => contentObject.objectType)),
    ).sort();
    const apps = Array.from(new Set(candidates.map((contentObject) => contentObject.app))).sort();
    const normalizedQuery = query.trim().toLowerCase().replace(/[_-]+/g, ' ');
    const filteredCandidates = candidates
        .filter((contentObject) => {
            const matchesStatus =
                statusFilter === 'all' || contentObject.healthStatus === statusFilter;
            const matchesType = typeFilter === 'all' || contentObject.objectType === typeFilter;
            const matchesApp = appFilter === 'all' || contentObject.app === appFilter;
            const review = reviewByObject.get(contentObject.objectId);
            const matchesReview =
                reviewFilter === 'all' ||
                (reviewFilter === 'in_library' && Boolean(review)) ||
                (reviewFilter === 'not_in_library' && !review) ||
                review?.stage === reviewFilter;
            const usageState = usageEvidenceState(contentObject);
            const matchesUsage = usageFilter === 'all' || usageState === usageFilter;
            const policy = policies.protection.get(contentObject.objectId);
            const matchesPolicy = policyFilter === 'all' || policyFilter === 'conflict' && policy?.conflict ||
                (policyFilter === 'none' ? !policy?.blocksCleanup : policy?.status === policyFilter);
            const matchesQuery =
                normalizedQuery.length === 0 ||
                [contentObject.name, contentObject.app, ownerLabel(contentObject)].some((value) =>
                    value.toLowerCase().replace(/[_-]+/g, ' ').includes(normalizedQuery),
                );

            return (
                matchesStatus &&
                matchesType &&
                matchesApp &&
                matchesReview &&
                matchesUsage &&
                matchesPolicy &&
                matchesQuery
            );
        })
        .sort((left, right) => {
            const leftFinding = firstFinding(findingsByObject, left.objectId);
            const rightFinding = firstFinding(findingsByObject, right.objectId);
            if (sortOrder === 'impact') {
                return (
                    (rightFinding?.removalImpact ?? right.removalImpact ?? -1) -
                    (leftFinding?.removalImpact ?? left.removalImpact ?? -1)
                );
            }
            if (sortOrder === 'name') {
                return left.name.localeCompare(right.name);
            }
            if (sortOrder === 'last_used') {
                return (right.lastUsed ?? '').localeCompare(left.lastUsed ?? '');
            }
            return (
                (rightFinding?.abandonmentConfidence ?? right.abandonmentConfidence ?? -1) -
                (leftFinding?.abandonmentConfidence ?? left.abandonmentConfidence ?? -1)
            );
        });
    const totalPages = Math.max(1, Math.ceil(filteredCandidates.length / PAGE_SIZE));
    const currentPage = Math.min(page, totalPages - 1);
    const pageStart = currentPage * PAGE_SIZE;
    const pageCandidates = filteredCandidates.slice(pageStart, pageStart + PAGE_SIZE);
    // Paging/sorting preserve selection; a changed filter or scan cannot carry
    // hidden identities into a new decision scope.
    const bulkScope = JSON.stringify([snapshot?.scan.scanId, query, statusFilter, typeFilter, appFilter, reviewFilter, usageFilter, policyFilter, policies.store.verified, policies.store.heads.map(row => [row.app_id, row.revision_number])]);
    // Reset the interaction epoch before committing a different scope. Merely
    // hiding old IDs would resurrect them when a filter was later cleared.
    if (bulkSelection.scope !== bulkScope) { setBulkSelection({ scope: bulkScope, ids: new Set() }); }
    const bulkIds = bulkSelection.scope === bulkScope ? bulkSelection.ids : new Set<string>();
    const bulkObjects = filteredCandidates.filter((object) => bulkIds.has(object.objectId));
    const bulkVisibleIds = new Set(bulkObjects.map((object) => object.objectId));
    const allowedBulkIds = new Set(filteredCandidates.map((object) => object.objectId));
    const selectBulk = (ids: string[], checked: boolean): void => setBulkSelection((current) => {
        const next = new Set(current.scope === bulkScope ? [...current.ids].filter((id) => allowedBulkIds.has(id)) : []);
        ids.forEach((id) => { if (checked) { next.add(id); } else { next.delete(id); } });
        return { scope: bulkScope, ids: next };
    });
    const checkedOnPage = pageCandidates.filter((object) => bulkVisibleIds.has(object.objectId)).length;
    let pageChecked: boolean | 'indeterminate' = false;
    if (checkedOnPage > 0) { pageChecked = checkedOnPage === pageCandidates.length ? true : 'indeterminate'; }
    const selected = snapshot?.objects.find((contentObject) => contentObject.objectId === selectedId);
    const selectedIndex = filteredCandidates.findIndex((contentObject) => contentObject.objectId === selectedId);
    const { detailTitle, listTitle } = useSelectionFocus(selected?.objectId);
    const openCandidate = (objectId: string): void => navigate(() => setSelectedId(objectId));
    const selectedFindings = selected ? (findingsByObject.get(selected.objectId) ?? []) : [];
    const selectedFinding = selected
        ? firstFinding(findingsByObject, selected.objectId)
        : undefined;
    const selectedEvidence = Array.from(
        new Set(
            selectedFindings.length > 0
                ? findingReasons(selectedFindings)
                : (selected?.evidence ?? []),
        ),
    );
    const emptyMessage = noCandidatesMessage(snapshot, isLoading, candidates.length);
    let emptyHeading = 'No candidates shown';
    if (query.trim()) { emptyHeading = 'No candidates match your search'; }
    else if (candidates.length) { emptyHeading = 'No candidates match these filters'; }
    const briefAction = (action: BriefAction): void => {
        if (!selected) { return; }
        if (action === 'usage' || action === 'decision') {
            setWorkspaceTab({ objectId: selected.objectId, panel: action === 'usage' ? 'evidence' : 'review' });
            focusInvestigation(() => action === 'usage' ? usageTarget.current : decisionTarget.current, selected.objectId);
        } else if (action === 'changes') {
            navigate(() => navigateToView('reviews', { object: selected.objectId }));
        } else if (action === 'scan') {
            navigate(() => navigateToView('settings'));
        } else {
            navigate(() => navigateToView('dependencies', { object: selected.objectId, scan: snapshot?.scan.scanId, tab: action === 'coverage' ? 'object' : 'relationships' }));
        }
    };

    return (
        <>
            <PageHeader
                title="Cleanup Candidates"
                subtitle="Choose an object to see why it was flagged, what depends on it, and what to check before removal. This page does not change Splunk objects."
                actions={!selected ?
                    <ExportMenu label="Export filtered candidates" disabled={!filteredCandidates.length} items={[
                        { label: 'Candidates CSV', onClick: () =>
                                exportCandidates(
                                    filteredCandidates,
                                    findingsByObject,
                                    reviewByObject,
                                    policies.protection,
                                )
                            },
                        { label: 'Candidates JSON', onClick: () =>
                                exportCandidatesJson(
                                    filteredCandidates,
                                    findingsByObject,
                                    reviewByObject,
                                    snapshot?.scan.scanId ?? null,
                                    policies.protection,
                                )
                            },
                    ]} /> : undefined
                }
            />

            <div hidden={Boolean(selected)}><FilterBar
                onSubmit={(event) => {
                    event.preventDefault();
                }}
                aria-label="Candidate filters"
            >
                <FilterField>
                    Search
                    <Input
                        type="search"
                        value={query}
                        placeholder="Object, app, or owner"
                        onChange={(event) => {
                            setQuery(event.currentTarget.value);
                            setPage(0);
                        }}
                    />
                </FilterField>
                <FilterField>
                    Status
                    <Select
                        value={statusFilter}
                        onChange={(event) => {
                            setStatusFilter(event.currentTarget.value);
                            setPage(0);
                        }}
                    >
                        <option value="all">All statuses</option>
                        {candidateStatusOptions.map((status) => (
                            <option value={status} key={status}>
                                {statusLabels[status]}
                            </option>
                        ))}
                    </Select>
                </FilterField>
                <FilterField>
                    Object type
                    <Select
                        value={typeFilter}
                        onChange={(event) => {
                            setTypeFilter(event.currentTarget.value);
                            setPage(0);
                        }}
                    >
                        <option value="all">All types</option>
                        {objectTypes.map((objectType) => (
                            <option value={objectType} key={objectType}>
                                {objectType}
                            </option>
                        ))}
                    </Select>
                </FilterField>
                <FilterField>
                    App
                    <Select
                        value={appFilter}
                        onChange={(event) => {
                            setAppFilter(event.currentTarget.value);
                            setPage(0);
                        }}
                    >
                        <option value="all">All apps</option>
                        {apps.map((app) => (
                            <option value={app} key={app}>
                                {app}
                            </option>
                        ))}
                    </Select>
                </FilterField>
                <FilterField>
                    Review stage
                    <Select
                        value={reviewFilter}
                        onChange={(event) => {
                            setReviewFilter(event.currentTarget.value);
                            setPage(0);
                        }}
                    >
                        <option value="all">All review states</option>
                        <option value="not_in_library">Not in library</option>
                        <option value="in_library">Any library record</option>
                        {reviewStageOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                                {option.label}
                            </option>
                        ))}
                    </Select>
                </FilterField>
                <FilterField>Policy protection<Select value={policyFilter} onChange={event => { setPolicyFilter(event.currentTarget.value); setPage(0); }}>
                    <option value="all">All policy states</option><option value="retained">Retained by app policy</option>
                    <option value="conflict">Policy / individual decision conflict</option><option value="scope_unverified">Policy scope unverified</option>
                    <option value="store_unverified">Policy history unavailable</option><option value="none">No active policy protection</option>
                </Select></FilterField>
                <FilterField>
                    Usage evidence
                    <Select
                        value={usageFilter}
                        onChange={(event) => {
                            setUsageFilter(event.currentTarget.value);
                            setPage(0);
                        }}
                    >
                        <option value="all">All usage states</option>
                        <option value="observed">Successful run or dashboard request</option>
                        <option value="attempted">No verified success</option>
                        <option value="conflict">Conflicting evidence</option>
                        <option value="unverified">Identity not verified</option>
                        <option value="no_observations_complete">
                            No activity observed, checks passed
                        </option>
                        <option value="partial">Partial window</option>
                        <option value="unavailable">Source unavailable</option>
                        <option value="not_measured">Not measured</option>
                        <option value="historical">Historical or invalidated evidence</option>
                        <option value="unsupported">Direct telemetry not supported</option>
                    </Select>
                </FilterField>
                <FilterField>
                    Sort
                    <Select
                        value={sortOrder}
                        onChange={(event) => {
                            setSortOrder(event.currentTarget.value);
                            setPage(0);
                        }}
                    >
                        <option value="confidence">Confidence, high first</option>
                        <option value="impact">Impact, high first</option>
                        <option value="last_used">Last success or request, newest first</option>
                        <option value="name">Name</option>
                    </Select>
                </FilterField>
                <StyledButton
                    type="button"
                    onClick={() => {
                        setStatusFilter('all');
                        setTypeFilter('all');
                        setAppFilter('all');
                        setReviewFilter('all');
                        setUsageFilter('all');
                        setPolicyFilter('all');
                        setSortOrder('confidence');
                        setQuery('');
                        setPage(0);
                    }}
                >
                    Clear filters
                </StyledButton>
            </FilterBar>
            </div>

            {!selected && filteredCandidates.length ? <ButtonRow role="region" aria-label="Bulk candidate selection">
                <span>{bulkObjects.length} selected of {filteredCandidates.length} filtered candidates</span>
                <StyledButton disabled={!canWriteReviews || !filteredCandidates.length} onClick={() => selectBulk(filteredCandidates.map((object) => object.objectId), true)}>Select all {filteredCandidates.length} filtered results</StyledButton>
                <StyledButton disabled={!bulkObjects.length} onClick={() => setBulkSelection({ scope: bulkScope, ids: new Set() })}>Clear selection</StyledButton>
                <BulkReviewPanel objects={bulkObjects} scanId={snapshot?.scan.scanId ?? ''} reviews={reviews} canWrite={canWriteReviews} onSave={onSaveReview} />
            </ButtonRow> : null}

            <DetailLayout>
                <Card hidden={Boolean(selected)}>
                    <CardHeader>
                        <CardTitle ref={listTitle} tabIndex={-1}>
                            {filteredCandidates.length} candidate
                            {filteredCandidates.length === 1 ? '' : 's'}
                        </CardTitle>
                        {filteredCandidates.length > 0 ? (
                            <ResultPagination
                                page={currentPage}
                                pageSize={PAGE_SIZE}
                                total={filteredCandidates.length}
                                onChange={setPage}
                            />
                        ) : null}
                    </CardHeader>
                    {filteredCandidates.length === 0 ? (
                        <EmptyState>
                            <div>
                                <strong>{emptyHeading}</strong>
                                <p>{emptyMessage}</p>
                                {snapshot ? <><p>This list only includes objects flagged for review. Search the inventory to find any object the scan saw.</p>
                                    <StyledButton onClick={() => navigate(() => navigateToView('overview', { app: appFilter === 'all' ? null : appFilter }))}>
                                        {appFilter === 'all' ? 'Search all inventory' : 'Browse app inventory'}
                                    </StyledButton></> : null}
                            </div>
                        </EmptyState>
                    ) : (
                        <TableScroller>
                            <Table className="candidate-selection-table">
                                <thead>
                                    <tr>
                                        <th scope="col"><Checkbox aria-label="Select all on this page" checked={pageChecked} disabled={!canWriteReviews} onChange={(_event, data) => selectBulk(pageCandidates.map((object) => object.objectId), data.checked)} /></th>
                                        <th scope="col">Object</th>
                                        <th scope="col">Type</th>
                                        <th scope="col">Owner</th>
                                        <th scope="col">Last success or request</th>
                                        <th scope="col">Status</th>
                                        <th scope="col">Review</th>
                                        <th scope="col">Confidence it may be unused</th>
                                        <th scope="col">Removal impact</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {pageCandidates.map((contentObject) => {
                                        const finding = firstFinding(
                                            findingsByObject,
                                            contentObject.objectId,
                                        );
                                        return (
                                            <tr key={contentObject.objectId}>
                                                <td><Checkbox aria-label={`Select ${contentObject.name} in ${contentObject.app}`} checked={bulkVisibleIds.has(contentObject.objectId)} disabled={!canWriteReviews} onChange={(_event, data) => selectBulk([contentObject.objectId], data.checked)} /></td>
                                                <td>
                                                    <RowButton
                                                        type="button"
                                                        onClick={() =>
                                                            openCandidate(contentObject.objectId)
                                                        }
                                                    >
                                                        {contentObject.name}
                                                    </RowButton>
                                                    <div>{contentObject.app}</div>
                                                </td>
                                                <td>{contentObject.objectType}</td>
                                                <td>{ownerLabel(contentObject)}</td>
                                                <td>{formatDate(contentObject.lastUsed)}</td>
                                                <td>
                                                    <StatusBadge
                                                        status={contentObject.healthStatus}
                                                    />
                                                    <div><AppRetentionLabel objectId={contentObject.objectId} /></div>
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
                                                        'Not in library'
                                                    )}
                                                </td>
                                                <td>
                                                    <Score>
                                                        {finding?.abandonmentConfidence ??
                                                            contentObject.abandonmentConfidence ??
                                                            '—'}
                                                    </Score>
                                                </td>
                                                <td>
                                                    <Score>
                                                        {finding?.removalImpact ??
                                                            contentObject.removalImpact ??
                                                            '—'}
                                                    </Score>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </Table>
                        </TableScroller>
                    )}
                </Card>

                {selected ? (
                    <div data-investigation-workspace>
                    <WorkspaceNavigation aria-label="Candidate navigation">
                        <StyledButton onClick={() => navigate(() => {
                            if (selectedIndex >= 0) { setPage(Math.floor(selectedIndex / PAGE_SIZE)); }
                            setSelectedId('');
                        })}>Back to candidates</StyledButton>
                        <ButtonRow>
                            <span>{selectedIndex >= 0 ? `${selectedIndex + 1} of ${filteredCandidates.length} filtered candidates` : 'Inventory object · outside current candidate filters'}</span>
                            <StyledButton disabled={selectedIndex <= 0} onClick={() => openCandidate(filteredCandidates[selectedIndex - 1].objectId)}>Previous candidate</StyledButton>
                            <StyledButton disabled={selectedIndex < 0 || selectedIndex >= filteredCandidates.length - 1} onClick={() => openCandidate(filteredCandidates[selectedIndex + 1].objectId)}>Next candidate</StyledButton>
                        </ButtonRow>
                    </WorkspaceNavigation>
                    <DetailPanel aria-label={`Details for ${selected.name}`} data-investigation-object-id={selected.objectId}>
                        <WorkspaceHeader>
                            <div>
                            <DetailTitle ref={detailTitle} tabIndex={-1}>{selected.name}</DetailTitle>
                            <p>{selected.objectType} · {selected.app} · {ownerLabel(selected)}</p>
                            <StatusBadge status={selected.healthStatus} />
                            </div>
                            <ButtonRow>
                                <StyledButton type="button" $primary onClick={() => navigate(() => navigateToView('dependencies', { object: selected.objectId, scan: snapshot?.scan.scanId }))}>Explore dependencies</StyledButton>
                                <StyledButton type="button" onClick={() => navigate(() => navigateToView('dependencies', { object: selected.objectId, scan: snapshot?.scan.scanId, tab: 'impact' }))}>Assess removal impact</StyledButton>
                                <ExportMenu label="Export this object" items={[
                                    { label: 'Selected finding CSV', onClick: () => exportCandidates([selected], findingsByObject, reviewByObject, policies.protection) },
                                    { label: 'Selected finding JSON', onClick: () => exportCandidatesJson([selected], findingsByObject, reviewByObject, snapshot?.scan.scanId ?? null, policies.protection) },
                                ]} />
                            </ButtonRow>
                        </WorkspaceHeader>
                        <DetailSection><InvestigationBrief identity={selected} object={selected} scan={snapshot?.scan}
                            review={reviewByObject.get(selected.objectId)} reviewsVerified={policies.reviewsVerified} protection={policies.protection.get(selected.objectId)} onAction={briefAction} /></DetailSection>
                        <WorkspaceTabs key={selected.objectId} activePanelId={workspaceTab.objectId === selected.objectId ? workspaceTab.panel : 'evidence'}
                            onChange={(_event, data) => setWorkspaceTab({ objectId: selected.objectId, panel: data.activePanelId ?? 'evidence' })}>
                        <WorkspaceTabs.Panel panelId="evidence" label="Candidate evidence" inset={false}>
                        <DetailSection>
                            <FactGrid>
                                <dt>Type</dt>
                                <dd>{selected.objectType}</dd>
                                <dt>App</dt>
                                <dd>{selected.app}</dd>
                                <dt>Owner</dt>
                                <dd>{ownerLabel(selected)}</dd>
                                <dt>Sharing</dt>
                                <dd>{selected.sharing ?? 'Unknown'}</dd>
                                <dt>Enabled</dt>
                                <dd>{formatBoolean(selected.enabled)}</dd>
                                <dt>Scheduled</dt>
                                <dd>{formatBoolean(selected.scheduled, 'Not applicable')}</dd>
                                <dt>Last modified</dt>
                                <dd>{formatDate(selected.updated)}</dd>
                                <dt>Last successful run or request</dt>
                                <dd>{formatDate(selected.lastUsed)}</dd>
                                <dt>Inbound refs</dt>
                                <dd>{selected.inboundReferences}</dd>
                                <dt>Outbound refs</dt>
                                <dd>{selected.outboundReferences}</dd>
                            </FactGrid>
                        </DetailSection>
                        <DetailSection>
                            <div ref={usageTarget} tabIndex={-1} aria-label="Usage evidence details"><UsageEvidencePanel contentObject={selected} /></div>
                        </DetailSection>
                        <DetailSection>
                            <strong>Why this was flagged</strong>
                            <EvidenceList>
                                {selectedEvidence.map((evidence) => (
                                    <li key={evidence}>{evidence}</li>
                                ))}
                            </EvidenceList>
                        </DetailSection>
                        <DetailSection>
                            <strong>What the scores mean</strong>
                            <SmallText>The scores help decide what to review first. A high score does not mean an object is safe to remove.</SmallText>
                            <FactGrid>
                                <dt>Confidence it may be unused</dt>
                                <dd>
                                    {formatScore(
                                        selectedFinding?.abandonmentConfidence ??
                                            selected.abandonmentConfidence,
                                    )}
                                </dd>
                                <dt>Removal impact</dt>
                                <dd>
                                    {formatScore(
                                        selectedFinding?.removalImpact ?? selected.removalImpact,
                                    )}
                                </dd>
                            </FactGrid>
                        </DetailSection>
                        <DetailSection>
                            <strong>What to check next</strong>
                            <p>{selectedFinding?.suggestedAction ?? selected.suggestedAction}</p>
                        </DetailSection>
                        </WorkspaceTabs.Panel>
                        <WorkspaceTabs.Panel panelId="review" label="Review decision">
                            <div ref={decisionTarget} tabIndex={-1} aria-label="Review decision details">
                            <ReviewEditor
                                key={selected.objectId}
                                contentObject={selected}
                                review={reviewByObject.get(selected.objectId) ?? null}
                                scanId={snapshot?.scan.scanId ?? ''}
                                canWrite={canWriteReviews}
                                onSave={onSaveReview}
                                onDelete={onDeleteReview}
                                showHistory={false}
                            />
                            </div>
                        </WorkspaceTabs.Panel>
                        <WorkspaceTabs.Panel panelId="history" label="Revision history" secondary>
                            <ReviewHistoryPanel objectId={selected.objectId} />
                        </WorkspaceTabs.Panel>
                        </WorkspaceTabs>
                    </DetailPanel>
                    </div>
                ) : null}
            </DetailLayout>
        </>
    );
}
