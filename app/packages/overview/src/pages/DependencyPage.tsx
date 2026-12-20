import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppPolicyContext, AppRetentionLabel, AppRetentionNotice } from '../components/AppPolicyContext';
import { PolicyProtection } from '../services/appPolicies';
import { WorkspaceTabs as TabLayout } from '../components/WorkspaceTabs';
import {
    Breadcrumbs,
    ButtonRow,
    Card,
    CardBody,
    CardHeader,
    CardTitle,
    DefinitionList,
    FactGrid,
    DetailLayout,
    DetailPanel,
    DetailSection,
    DetailTitle,
    EmptyState,
    FilterBar,
    FilterField,
    InlineNotice,
    RowButton,
    Select,
    SmallText,
    SpacedBlock,
    StyledButton,
    Table,
    TableScroller,
    WorkspaceHeader,
} from '../AppStyles';
import { DependencyGraph } from '../components/DependencyGraph';
import { DependencyEvidence, UnresolvedReferenceLink } from '../components/DependencyEvidence';
import { NavigationTargetDetails } from '../components/NavigationTargetDetails';
import { LookupReadDetails } from '../components/LookupReadDetails';
import { SourcetypeDetails } from '../components/SourcetypeDetails';
import { ObjectFinder } from '../components/ObjectFinder';
import { ResultPagination } from '../components/ResultPagination';
import { PageHeader } from '../components/PageHeader';
import { RemovalImpactPanel } from '../components/RemovalImpactPanel';
import { ReviewEditor } from '../components/ReviewEditor';
import { ExportMenu } from '../components/ExportMenu';
import { FieldLineagePanel } from '../components/FieldLineagePanel';
import { CallerContextPanel } from '../components/CallerContextPanel';
import { InvestigationBrief } from '../components/InvestigationBrief';
import { BriefAction } from '../services/investigationBrief';
import { focusInvestigation } from '../utils/focusInvestigation';
import { useReviewNavigation } from '../components/ReviewNavigationContext';
import { ReviewStageBadge } from '../components/ReviewStageBadge';
import { ReviewFreshnessBadge, ReviewFreshnessPanel } from '../components/ReviewFreshnessPanel';
import { useEvidenceClock } from '../components/useEvidenceClock';
import { StatusBadge } from '../components/StatusBadge';
import { UsageEvidencePanel } from '../components/UsageEvidencePanel';
import { buildDependencyIndex } from '../services/dependencyGraph';
import { dependencyEvidenceCsv, objectDependencyEvidence, ObjectDependencyEvidence, readRelationshipKindFilter, readUnresolvedReason, relationshipKind, RelationshipKind, relationshipKindLabels, relationshipKinds, savedLookupRead, savedNavigationTarget, savedSourcetype, sourcetypeKindFilter, unresolvedReasonCode, unresolvedReasonLabels, unresolvedReferenceNote } from '../services/objectDependencyEvidence';
import type { EvidenceDirection, UnresolvedReasonCode } from '../services/objectDependencyEvidence';
import type { NavigationTargetEvidence } from '../services/navigationTargetEvidence';
import type { LookupReadEvidence } from '../services/lookupReadEvidence';
import { sourcetypeNotVerified } from '../services/sourcetypeEvidence';
import type { SourcetypeEvidence } from '../services/sourcetypeEvidence';
import { isSavedVariableIndexReference } from '../services/indexSelectors';
import { createPathContextTracker, PathContextEvidence, PATH_CONTEXT_LABELS } from '../services/pathContext';
import { RemovalImpactAnalysis, analyzeRemovalImpact } from '../services/removalImpact';
import { reviewStageOptions } from '../services/reviews';
import { compareReviewEvidence, ReviewFreshness } from '../services/reviewEvidence';
import { assessReview, AssessedReview, needsRiskCheck } from '../services/decisionRisk';
import { assessUsage, usageEvidenceState, usageValidity } from '../services/usage';
import {
    ContentObject,
    DependencyEdge,
    HealthStatus,
    InventoryClient,
    InventorySnapshot,
    ReviewInput,
    ReviewRecord,
} from '../types';
import { downloadCsv } from '../utils/downloadCsv';
import { downloadJson } from '../utils/downloadJson';
import { navigateToView, readQueryParam, readQueryParams, serializeQuery } from '../utils/navigation';
import { ownerLabel } from '../utils/objectLabels';
import { candidateIndex, candidateStatuses } from '../services/candidateIndex';
import { isPotentialRelation } from '../utils/dependencySemantics';

const RELATIONSHIP_HISTORY = 'contentHygieneRelationshipList';

interface DependencyPageProps {
    snapshot: InventorySnapshot | null;
    isLoading: boolean;
    reviews: ReviewRecord[];
    canWriteReviews: boolean;
    onSaveReview: (input: ReviewInput) => Promise<ReviewRecord>;
    onDeleteReview: (objectId: string, expectedRevisionId?: string | null) => Promise<void>;
    onLocationChange?: () => void;
    savedScanError?: string | null;
    readObjectUsage?: InventoryClient['readObjectUsage'];
    readEntitlements?: InventoryClient['readEntitlements'];
    readDownstreamUsage?: InventoryClient['readDownstreamUsage'];
}

interface RelatedNode {
    edge: DependencyEdge;
    objectId: string;
    name: string;
    objectType: string;
    healthStatus: HealthStatus;
    contentObject: ContentObject | null;
    direction: 'inbound' | 'outbound';
}

function relationScopeLabel(row: RelatedNode): string {
    if (row.edge.relation === 'belongs_to') { return 'App membership — not usage'; }
    if (row.edge.relation === 'owned_by') { return 'Ownership — not usage'; }
    return row.direction === 'inbound' ? 'Incoming link' : 'Outgoing link';
}

function formatScore(value: number | null): string {
    return value === null ? 'Unknown' : `${value}/100`;
}

function unresolvedNode(
    edge: DependencyEdge,
    objectId: string,
    direction: RelatedNode['direction'],
): RelatedNode {
    const parts = objectId.split('::');
    const targetType = parts[1]?.replace(/_/g, ' ') ?? 'target';
    return {
        edge,
        objectId,
        name: parts.slice(3).join('::') || objectId,
        objectType: `Unresolved ${targetType}`,
        healthStatus: edge.confidence === 'unknown' || isSavedVariableIndexReference(edge) ? 'unknown' : 'broken',
        contentObject: null,
        direction,
    };
}

function matchesGroup(
    contentObject: ContentObject,
    group: string,
    candidateIds: Set<string>,
    reviewByObject: Map<string, ReviewRecord>,
    freshness: Map<string, AssessedReview>,
): boolean {
    if (group === 'all') {
        return true;
    }
    if (group === 'decisions_at_risk') { return needsRiskCheck(freshness.get(contentObject.objectId)?.risk); }
    if (group.startsWith('validity:')) {
        return freshness.get(contentObject.objectId)?.status === group.slice(9);
    }
    if (group === 'parser_gaps') {
        return Boolean(contentObject.analysisWarnings?.length);
    }
    if (group === 'context_gaps') { return Boolean(contentObject.callerContext?.counts.withheld); }
    if (group === 'context_unrecorded') {
        return ['Saved Search', 'Report', 'Alert', 'Dashboard'].includes(contentObject.objectType) && !contentObject.callerContext;
    }
    if (group === 'candidates') {
        return candidateIds.has(contentObject.objectId);
    }
    if (group === 'in_library') {
        return reviewByObject.has(contentObject.objectId);
    }
    if (group === 'usage_observed') {
        return usageEvidenceState(contentObject) === 'observed';
    }
    if (group === 'usage_attempted') { return usageEvidenceState(contentObject) === 'attempted'; }
    if (group === 'usage_conflict') { return usageEvidenceState(contentObject) === 'conflict'; }
    if (group === 'usage_no_observations_complete') {
        return usageEvidenceState(contentObject) === 'no_observations_complete';
    }
    if (group === 'usage_incomplete') {
        return ['conflict', 'unverified', 'partial', 'unavailable', 'not_measured', 'historical', 'unsupported'].includes(
            usageEvidenceState(contentObject),
        );
    }
    const review = reviewByObject.get(contentObject.objectId);
    if (review?.stage === group) {
        return true;
    }
    return contentObject.healthStatus === group;
}

function exportRelationships(
    selected: ContentObject,
    scanId: string,
    rows: RelatedNode[],
    reviewByObject: Map<string, ReviewRecord>,
    protection: ReadonlyMap<string, PolicyProtection>,
    contexts: ReadonlyMap<string, PathContextEvidence>,
    kinds: ReadonlyMap<string, RelationshipKind>,
    unresolvedDetails: ReadonlyMap<string, UnresolvedDetails>,
): void {
    downloadCsv(
        `content-hygiene-dependencies-${selected.name}.csv`,
        [
            'Center object ID',
            'Inventory scan ID',
            'Center object',
            'Direction',
            'Related object ID',
            'Related object',
            'Related type',
            'Related health',
            'Related review stage',
            'Related usage coverage',
            'Related activity assessment',
            'Related usage validity',
            'Related usage window ended',
            'Related usage observations',
            'Related last observed',
            'Relation',
            'Potential implicit relationship',
            'Confidence',
            'Resolved',
            'Evidence',
            'Source location',
            'Field relationship provenance', 'Center declared field facts', 'Related declared field facts',
            'Center app policy protection', 'Related app policy protection',
            'Directed relationship context (one hop)',
            'Relationship evidence kind',
            'Unresolved reference reason',
            'Requested navigation view evidence',
            'Requested lookup read evidence',
            'Sourcetype evidence',
            'Unresolved reason code',
        ],
        rows.map((row) => [
            selected.objectId,
            scanId,
            selected.name,
            row.direction,
            row.objectId,
            row.name,
            row.objectType,
            row.healthStatus,
            reviewByObject.get(row.objectId)?.stage ?? '',
            row.contentObject?.usageEvidence?.coverage ?? 'not measured',
            row.contentObject ? assessUsage(row.contentObject).label : 'Not verified',
            row.contentObject ? usageValidity(row.contentObject) : 'not_applicable',
            row.contentObject?.usageEvidence?.windowEnd ?? '',
            row.contentObject?.usageEvidence?.observationCount ?? '',
            row.contentObject?.lastUsed ?? '',
            row.edge.relation,
            isPotentialRelation(row.edge.relation),
            row.edge.confidence,
            row.edge.resolved,
            row.edge.evidence,
            row.edge.sourceLocation,
            row.edge.fieldProvenance ? JSON.stringify(row.edge.fieldProvenance) : '',
            selected.fieldLineage ? JSON.stringify(selected.fieldLineage) : '',
            row.contentObject?.fieldLineage ? JSON.stringify(row.contentObject.fieldLineage) : '',
            JSON.stringify(protection.get(selected.objectId) ?? null), JSON.stringify(protection.get(row.objectId) ?? null),
            JSON.stringify(contexts.get(row.edge.edgeId) ?? null),
            kinds.get(row.edge.edgeId) ?? '',
            unresolvedDetails.get(row.edge.edgeId)?.note ?? '',
            JSON.stringify(unresolvedDetails.get(row.edge.edgeId)?.navigationTarget) ?? '',
            JSON.stringify(unresolvedDetails.get(row.edge.edgeId)?.lookupRead) ?? '',
            JSON.stringify(unresolvedDetails.get(row.edge.edgeId)?.sourcetype) ?? '',
            unresolvedDetails.get(row.edge.edgeId)?.code ?? '',
        ]),
    );
}

interface UnresolvedDetails {
    note: string;
    code: UnresolvedReasonCode;
    navigationTarget?: NavigationTargetEvidence;
    lookupRead?: LookupReadEvidence;
    sourcetype?: SourcetypeEvidence;
}

function exportRemovalImpact(selected: ContentObject, analysis: RemovalImpactAnalysis): void {
    const rows = analysis.affectedObjects.length > 0 ? analysis.affectedObjects : [null];
    downloadCsv(
        `content-hygiene-removal-impact-${selected.name}.csv`,
        [
            'Selected object ID',
            'Inventory scan ID',
            'Selected usage validity',
            'Selected usage window ended',
            'Selected object',
            'Impact level',
            'Impact score',
            'Readiness',
            'Summary',
            'Activity assessment', 'Activity evidence', 'Next activity check',
            'Selected usage coverage',
            'Selected usage observations',
            'Selected last observed',
            'Affected object ID',
            'Affected object',
            'Affected type',
            'Affected app',
            'Depth',
            'Direct',
            'Path',
            'Relation',
            'Confidence',
            'Likely outcome',
            'Path contains potential implicit relationship',
            'Evidence',
            'Field relationship provenance', 'Selected declared field facts', 'Affected declared field facts',
            'Selected app policy protection', 'Affected app policy protection',
            'Chosen witness path context', 'Chosen witness edge IDs',
        ],
        rows.map((affected) => [
            selected.objectId,
            selected.inventoryScanId ?? '',
            usageValidity(selected),
            selected.usageEvidence?.windowEnd ?? '',
            selected.name,
            analysis.impactLevel,
            analysis.impactScore,
            analysis.readiness,
            analysis.summary,
            analysis.usageAssessment.label, analysis.usageAssessment.detail, analysis.usageAssessment.next,
            selected.usageEvidence?.coverage ?? 'not measured',
            selected.usageEvidence?.observationCount ?? '',
            selected.lastUsed ?? '',
            affected?.objectId ?? '',
            affected?.name ?? '',
            affected?.objectType ?? '',
            affected?.app ?? '',
            affected?.depth ?? '',
            affected?.direct ?? '',
            affected?.pathNames.join(' -> ') ?? '',
            affected?.relation ?? '',
            affected?.confidence ?? '',
            affected?.likelyOutcome ?? '',
            affected?.conditional ?? false,
            affected?.evidence ?? '',
            affected?.fieldProvenance ? JSON.stringify(affected.fieldProvenance) : '',
            selected.fieldLineage ? JSON.stringify(selected.fieldLineage) : '',
            affected?.fieldLineage ? JSON.stringify(affected.fieldLineage) : '',
            JSON.stringify(analysis.policyProtection ?? null), JSON.stringify(affected?.policyProtection ?? null),
            affected ? JSON.stringify(affected.pathContext) : '',
            affected ? JSON.stringify(affected.pathEdgeIds) : '',
        ]),
    );
}

function groupOptions(allLabel: string): React.ReactNode {
    return (
        <>
            <option value="all">{allLabel}</option>
            <option value="parser_gaps">Objects with parser/coverage gaps</option>
            <option value="context_gaps">Caller context: withheld</option>
            <option value="context_unrecorded">Caller context: not recorded</option>
            <option value="candidates">All cleanup candidates</option>
            {candidateStatuses.map((status) => (
                <option key={status} value={status}>
                    Candidate group: {status}
                </option>
            ))}
            <option value="in_library">Any review-library record</option>
            <option value="decisions_at_risk">Decisions at risk</option>
            <option value="validity:needs_review">Review evidence: needs re-review</option>
            <option value="validity:cannot_verify">Review evidence: cannot verify</option>
            <option value="validity:current">Review evidence: current</option>
            <option value="usage_observed">Usage: successful run or dashboard request</option>
            <option value="usage_attempted">Usage: no verified success</option>
            <option value="usage_conflict">Usage: conflicting evidence</option>
            <option value="usage_no_observations_complete">
                Usage: no activity observed, checks passed
            </option>
            <option value="usage_incomplete">Usage: incomplete, historical, or not measured</option>
            {reviewStageOptions.map((option) => (
                <option key={option.value} value={option.value}>
                    Review stage: {option.label}
                </option>
            ))}
        </>
    );
}

export function DependencyPage({
    snapshot,
    isLoading,
    reviews,
    canWriteReviews,
    onSaveReview,
    onDeleteReview,
    onLocationChange,
    savedScanError,
    readObjectUsage,
    readEntitlements,
    readDownstreamUsage,
}: DependencyPageProps): React.ReactElement {
    const { navigate } = useReviewNavigation();
    const policies = useContext(AppPolicyContext);
    const inspectionTitle = useRef<HTMLHeadingElement | null>(null);
    const focusInspection = useRef(false);
    const [selectedId, setSelectedId] = useState(() => readQueryParam('object'));
    const [requestedScanId, setRequestedScanId] = useState(() => readQueryParam('scan'));
    const [pinEvidenceScan, setPinEvidenceScan] = useState(() => readQueryParam('evidenceScan') === '1');
    const activityRun = readQueryParam('activityRun');
    const explorerPathname = useRef(window.location.pathname);
    const currentLocation = useRef(`${window.location.pathname}${window.location.search}${window.location.hash}`);
    const [inspectedId, setInspectedId] = useState(() => readQueryParam('inspect'));
    const [query, setQuery] = useState(() => readQueryParam('query'));
    const [direction, setDirection] = useState(() => readQueryParam('direction') || 'all');
    const [centerGroup, setCenterGroup] = useState(() => readQueryParam('group') || 'all');
    const [relatedGroup, setRelatedGroup] = useState(() => readQueryParam('related') || 'all');
    const [kindFilter, setKindFilter] = useState(() => readRelationshipKindFilter(readQueryParam('kind')));
    const [reasonFilter, setReasonFilter] = useState(() => readUnresolvedReason(readQueryParam('reason')));
    const activeReason = kindFilter === 'unresolved' ? reasonFilter : null;
    const [referenceFilter, setReferenceFilter] = useState(() => readQueryParam('reference'));
    const activeReference = kindFilter === 'unresolved' ? referenceFilter : '';
    const [tab, setTab] = useState(() =>
        ['impact', 'changes', 'object', 'review', 'context'].includes(readQueryParam('tab')) ? readQueryParam('tab') : 'relationships',
    );
    const [impactDepth, setImpactDepth] = useState(3);
    const [showCenterFilters, setShowCenterFilters] = useState(false);
    const [showRelationshipFilters, setShowRelationshipFilters] = useState(() => kindFilter !== 'all');
    const [graphChoice, setGraphChoice] = useState<{ objectId: string; filteredByKind: boolean; open: boolean } | null>(null);
    const relationshipsFiltered = direction !== 'all' || relatedGroup !== 'all' || kindFilter !== 'all';
    const centerFilterLabel = showCenterFilters ? 'Hide object filters' : 'Filter objects';
    const relationshipFilterLabel = showRelationshipFilters ? 'Hide relationship filters' : 'Filter relationships';
    const [page, setPage] = useState(0);
    const [trail, setTrail] = useState<string[]>([]);
    const evidenceNow = useEvidenceClock();
    const objects = snapshot?.objects ?? EMPTY_OBJECTS;
    const edges = snapshot?.edges ?? EMPTY_EDGES;
    const index = useMemo(() => buildDependencyIndex(objects, edges), [objects, edges]);
    const reviewByObject = useMemo(
        () => new Map(reviews.map((review) => [review.objectId, review])),
        [reviews],
    );
    const freshness = useMemo(() => new Map(reviews.map((review) => [review.objectId,
        assessReview(review, index.objects, snapshot?.scan, evidenceNow),
    ])), [reviews, index, snapshot?.scan, evidenceNow]);
    const selectedFreshness = (id: string): ReviewFreshness => freshness.get(id) ??
        compareReviewEvidence(null, index.objects.get(id), snapshot?.scan);
    const candidateIds = useMemo(() => new Set(candidateIndex(objects, snapshot?.findings ?? [])
        .candidates.map(item => item.objectId)), [snapshot, objects]);
    const eligible = useMemo(
        () =>
            objects.filter((item) => matchesGroup(item, centerGroup, candidateIds, reviewByObject, freshness)),
        [objects, centerGroup, candidateIds, reviewByObject, freshness],
    );
    const selectedFromId = index.objects.get(selectedId);
    const requestedOutsideGroup = Boolean(selectedFromId && !eligible.includes(selectedFromId));
    // A supplied identity is a request, never permission to choose an unrelated
    // object. Default centering is only for an entry without an object request.
    let selected: ContentObject | undefined;
    if (!isLoading) {
        if (selectedId) {
            if (!requestedOutsideGroup) { selected = selectedFromId; }
        } else {
            selected = eligible.find((item) => index.inbound.has(item.objectId) || index.outbound.has(item.objectId)) ?? eligible[0];
        }
    }
    const scan = snapshot?.scan;
    const centerEvidence = useMemo(() => selected && scan ? objectDependencyEvidence(selected, index, scan, evidenceNow) : null,
        [selected, index, scan, evidenceNow]);
    const [incoming, outgoing] = centerEvidence?.directions ?? [];
    const incomingCount = incoming ? Object.values(incoming.counts).reduce((sum, count) => sum + count, 0) : 0;
    const outgoingCount = outgoing ? Object.values(outgoing.counts).reduce((sum, count) => sum + count, 0) : 0;
    const adjacentEvidence = useMemo(() => {
        const values = new Map<string, { reason: UnresolvedReasonCode; sourcetype: SourcetypeEvidence | null }>();
        if (!selected) { return values; }
        // Index only the selected object's neighborhood; filtering, rendering
        // and exports use the same view of the saved evidence.
        const adjacent = new Map([...(index.inbound.get(selected.objectId) ?? []),
            ...(index.outbound.get(selected.objectId) ?? [])].map(edge => [edge.edgeId, edge]));
        adjacent.forEach(edge => {
            const reason = unresolvedReasonCode(edge, index);
            if (reason) { values.set(edge.edgeId, { reason, sourcetype: savedSourcetype(edge, index) }); }
        });
        return values;
    }, [index, selected]);
    const allows = useCallback(
        (id: string, edge: DependencyEdge) => {
            if (kindFilter === sourcetypeKindFilter) {
                if (!adjacentEvidence.get(edge.edgeId)?.sourcetype) { return false; }
            } else if (kindFilter !== 'all' && relationshipKind(edge, index) !== kindFilter) { return false; }
            if (activeReason && adjacentEvidence.get(edge.edgeId)?.reason !== activeReason) { return false; }
            if (activeReference && edge.edgeId !== activeReference) { return false; }
            const item = index.objects.get(id);
            return (
                relatedGroup === 'all' ||
                (item
                    ? matchesGroup(item, relatedGroup, candidateIds, reviewByObject, freshness)
                    : relatedGroup === 'broken' && edge.confidence !== 'unknown')
            );
        },
        [index, relatedGroup, kindFilter, activeReason, activeReference, candidateIds, reviewByObject, freshness, adjacentEvidence],
    );
    const relatedRows = useMemo<RelatedNode[]>(() => {
        if (!selected) {
            return [];
        }
        const rowsFor = (linkDirection: RelatedNode['direction']): RelatedNode[] => {
            if (direction !== 'all' && direction !== linkDirection) { return []; }
            const adjacent = index[linkDirection].get(selected.objectId) ?? [];
            return Array.from(new Map(adjacent.map(edge => [edge.edgeId, edge])).values()).flatMap(edge => {
                const id = linkDirection === 'outbound' ? edge.targetId : edge.sourceId;
                if (!allows(id, edge)) { return []; }
                const item = index.objects.get(id);
                return [item ? { edge, objectId: id, name: item.name, objectType: item.objectType,
                    healthStatus: item.healthStatus, contentObject: item, direction: linkDirection }
                    : unresolvedNode(edge, id, linkDirection)];
            }).sort((a, b) => a.name.localeCompare(b.name) || a.edge.edgeId.localeCompare(b.edge.edgeId));
        };
        return [...rowsFor('inbound'), ...rowsFor('outbound')];
    }, [selected, index, direction, allows]);
    const graphEdges = useMemo(() => Array.from(new Map(relatedRows.map(({ edge }) => [edge.edgeId, edge])).values()), [relatedRows]);
    const relationshipKindsById = useMemo(() => new Map(relatedRows.map(row => [row.edge.edgeId, relationshipKind(row.edge, index)])), [relatedRows, index]);
    const unresolvedDetails = useMemo(() => {
        const values = new Map<string, UnresolvedDetails>();
        relatedRows.forEach(({ edge }) => {
            if (relationshipKindsById.get(edge.edgeId) !== 'unresolved' || values.has(edge.edgeId)) { return; }
            const navigationTarget = savedNavigationTarget(edge, index);
            const lookupRead = savedLookupRead(edge, index);
            const evidence = adjacentEvidence.get(edge.edgeId);
            const sourcetype = evidence?.sourcetype;
            values.set(edge.edgeId, { code: evidence?.reason ?? 'not_recorded', note: navigationTarget?.summary ?? lookupRead?.summary ??
                (sourcetype ? `${sourcetypeNotVerified}. ${sourcetype.summary}` : unresolvedReferenceNote(edge, index)),
                ...(navigationTarget ? { navigationTarget } : {}), ...(lookupRead ? { lookupRead } : {}),
                ...(sourcetype ? { sourcetype } : {}) });
        });
        return values;
    }, [relatedRows, index, relationshipKindsById, adjacentEvidence]);
    let emptyRelationshipTitle = 'No relationships match these filters';
    if (relatedGroup === 'all' && kindFilter === 'all' && direction === 'inbound' && !incomingCount) { emptyRelationshipTitle = 'No incoming links found in this scan'; }
    else if (relatedGroup === 'all' && kindFilter === 'all' && direction === 'outbound' && !outgoingCount) { emptyRelationshipTitle = 'No outgoing links found in this scan'; }
    else if (!incomingCount && !outgoingCount) { emptyRelationshipTitle = 'No links found in this scan'; }
    if (kindFilter === sourcetypeKindFilter) { emptyRelationshipTitle = 'No unverified sourcetype references match these filters'; }
    const filteredByKind = kindFilter !== 'all';
    const showGraph = graphChoice && graphChoice.objectId === selected?.objectId && graphChoice.filteredByKind === filteredByKind ? graphChoice.open :
        !filteredByKind && selected?.objectType !== 'App' && relatedRows.length <= 12;
    const relationshipContexts = useMemo(() => {
        const tracker = createPathContextTracker(index.objects);
        return new Map(relatedRows.map(row => [row.edge.edgeId, tracker.path(row.edge.sourceId, [row.edge])]));
    }, [index, relatedRows]);
    let emptyTitle = 'No inventory scan results';
    let emptyExplanation = 'Run a full inventory scan in Settings to find objects and their dependencies.';
    if (snapshot) {
        emptyTitle = 'No objects match this center group';
        emptyExplanation = 'Clear a filter or choose another group.';
    }
    if (selectedId) {
        emptyTitle = 'Requested object is unavailable';
        emptyExplanation = 'This scan did not see the object. It may have changed or been hidden from the scan. This does not mean it was deleted. Choose another object or check the scan details.';
        if (requestedOutsideGroup) {
            emptyTitle = 'Requested object is outside the center group';
            emptyExplanation = 'The scan found this object, but it does not match your filter. Show it anyway or choose another object.';
        }
    }
    if (isLoading) {
        emptyTitle = 'Loading inventory…';
        emptyExplanation = 'Your selected object will stay selected while the scan results load.';
    }
    if (savedScanError) {
        emptyTitle = 'Saved dependency evidence is unavailable';
        emptyExplanation = savedScanError;
    }
    const detailId = inspectedId || selected?.objectId || '';
    const detail = index.objects.get(detailId);
    const inspectedEvidence = useMemo(() => {
        if (detail?.objectId === selected?.objectId) { return centerEvidence; }
        return detail && scan ? objectDependencyEvidence(detail, index, scan, evidenceNow) : null;
    }, [detail, selected?.objectId, index, scan, evidenceNow, centerEvidence]);
    const exportEvidence = tab === 'relationships' ? centerEvidence : inspectedEvidence;
    const impact = useMemo(
        () =>
            detail && scan
                ? analyzeRemovalImpact(detail, objects, edges, reviews, scan, impactDepth, evidenceNow, policies.protection)
                : null,
        [detail, objects, edges, reviews, scan, impactDepth, evidenceNow, policies.protection],
    );
    const unresolvedEvidence = index.inbound.get(detailId) ?? [];
    const unresolved =
        !detail && unresolvedEvidence[0]
            ? unresolvedNode(unresolvedEvidence[0], detailId, 'outbound')
            : null;
    const detailReview = reviewByObject.get(detailId) ?? null;
    const briefEvidenceTarget = useRef<HTMLDivElement>(null);
    const impactTarget = useRef<HTMLDivElement>(null);
    const briefUsageTarget = useRef<HTMLDivElement>(null);
    const briefDecisionTarget = useRef<HTMLDivElement>(null);
    const relationshipListTitle = useRef<HTMLHeadingElement>(null);
    useEffect(() => {
        if (focusInspection.current && tab === 'object') {
            inspectionTitle.current?.focus({ preventScroll: true });
            inspectionTitle.current?.scrollIntoView?.({ block: 'start' });
            focusInspection.current = false;
        }
    }, [detailId, tab]);
    const currentPage = Math.min(page, Math.max(0, Math.ceil(relatedRows.length / 25) - 1));
    const pageRows = relatedRows.slice(currentPage * 25, currentPage * 25 + 25);

    useEffect(() => {
        const params = readQueryParams();
        const values = {
            // An automatic preview is not an explicit object request. Only
            // deliberate selections become bookmarks and remain pinned.
            object: selectedId,
            scan: selectedId ? requestedScanId || scan?.scanId || '' : '',
            query,
            direction,
            group: centerGroup,
            related: relatedGroup,
            kind: filteredByKind ? kindFilter : '',
            reason: activeReason ?? '',
            reference: activeReference,
            evidenceScan: pinEvidenceScan ? '1' : '',
            inspect: inspectedId,
            tab,
        };
        Object.entries(values).forEach(([key, value]) => {
            if (value) {
                params.set(key, value);
            } else {
                params.delete(key);
            }
        });
        const search = serializeQuery(params);
        currentLocation.current = `${window.location.pathname}${search ? `?${search}` : ''}${window.location.hash}`;
        window.history.replaceState(window.history.state, '', currentLocation.current);
        onLocationChange?.();
    }, [selectedId, selected?.objectId, requestedScanId, scan?.scanId, query, direction, centerGroup, relatedGroup, kindFilter, filteredByKind, activeReason, activeReference, pinEvidenceScan, inspectedId, tab, onLocationChange]);

    useEffect(() => {
        const restoreRequest = (): void => {
            if (window.location.pathname !== explorerPathname.current) { return; }
            const destination = `${window.location.pathname}${window.location.search}${window.location.hash}`;
            const params = readQueryParams();
            const restoredKind = readRelationshipKindFilter(params.get('kind'));
            const listState = window.history.state?.[RELATIONSHIP_HISTORY];
            // Keep URL and visible center aligned if a review draft blocks Back.
            window.history.replaceState(window.history.state, '', currentLocation.current);
            navigate(() => {
                currentLocation.current = destination;
                window.history.replaceState(window.history.state, '', destination);
                setSelectedId(params.get('object') ?? '');
                setRequestedScanId(params.get('scan') ?? '');
                setPinEvidenceScan(params.get('evidenceScan') === '1');
                setQuery(params.get('query') ?? '');
                setDirection(params.get('direction') || 'all');
                setCenterGroup(params.get('group') || 'all');
                setRelatedGroup(params.get('related') || 'all');
                setKindFilter(restoredKind);
                setReasonFilter(readUnresolvedReason(params.get('reason')));
                setReferenceFilter(params.get('reference') ?? '');
                setShowRelationshipFilters(typeof listState?.filtersOpen === 'boolean' ? listState.filtersOpen : restoredKind !== 'all');
                const requestedTab = params.get('tab') ?? '';
                setTab(['impact', 'changes', 'object', 'review', 'context'].includes(requestedTab) ? requestedTab : 'relationships');
                setInspectedId(params.get('inspect') ?? ''); setTrail(Array.isArray(listState?.trail) ? listState.trail : []);
                setPage(Number.isSafeInteger(listState?.page) && listState.page >= 0 ? listState.page : 0);
            });
        };
        window.addEventListener('popstate', restoreRequest);
        return () => window.removeEventListener('popstate', restoreRequest);
    }, [navigate]);

    const drillTo = (id: string, resetScope = false): void => navigate(() => {
        const item = index.objects.get(id);
        if (!item) {
            return;
        }
        if (selected) {
            setTrail((current) => [...current, selected.objectId]);
        }
        if (!matchesGroup(item, centerGroup, candidateIds, reviewByObject, freshness)) {
            setCenterGroup('all');
        }
        setSelectedId(id);
        setRequestedScanId(scan?.scanId ?? '');
        setInspectedId('');
        setQuery('');
        setPage(0);
        setTab('relationships');
        setReasonFilter(null);
        setReferenceFilter('');
        if (resetScope) { setDirection('all'); setRelatedGroup('all'); setKindFilter('all'); }
    });
    const inspect = (id: string, nextTab = 'object'): void => {
        const action = (): void => {
            if (!selectedId && selected) {
                setSelectedId(selected.objectId); setRequestedScanId(scan?.scanId ?? '');
            }
            focusInspection.current = nextTab === 'object'; setInspectedId(id); setTab(nextTab);
        };
        if (id === detailId) { action(); } else { navigate(action); }
    };
    const resetRelationshipFilters = (): void => {
        setRelatedGroup('all'); setDirection('all'); setKindFilter('all'); setReasonFilter(null); setReferenceFilter(''); setPage(0);
    };
    const savedUnresolvedLink = (evidence: ObjectDependencyEvidence, scopeDirection: EvidenceDirection | 'all',
        reason: UnresolvedReasonCode | null): UnresolvedReferenceLink => {
        const { objectId, scan: savedScan } = evidence;
        const params = readQueryParams();
        Object.entries({ object: objectId, scan: savedScan.id, tab: 'relationships', direction: scopeDirection, group: 'all', related: 'all', kind: 'unresolved', evidenceScan: '1' })
            .forEach(([key, value]) => params.set(key, value));
        if (reason) { params.set('reason', reason); } else { params.delete('reason'); }
        params.delete('inspect'); params.delete('query'); params.delete('reference');
        const href = `${explorerPathname.current}?${serializeQuery(params)}`;
        return { href, onClick: (event) => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) { return; }
            event.preventDefault();
            event.stopPropagation();
            navigate(() => {
                if (href !== currentLocation.current) {
                    const { state } = window.history;
                    try {
                        window.history.replaceState({ ...state, [RELATIONSHIP_HISTORY]: { page: currentPage, filtersOpen: showRelationshipFilters, trail } }, '', currentLocation.current);
                        window.history.pushState({ ...state, [RELATIONSHIP_HISTORY]: { page: 0, filtersOpen: true, trail } }, '', href);
                    } catch { window.location.assign(href); return; }
                }
                setSelectedId(objectId); setRequestedScanId(savedScan.id); setInspectedId(''); setQuery(''); setTab('relationships');
                setCenterGroup('all'); setRelatedGroup('all'); setDirection(scopeDirection); setKindFilter('unresolved');
                setReasonFilter(reason); setReferenceFilter(''); setPage(0); setShowRelationshipFilters(true); setPinEvidenceScan(true);
                focusInvestigation(() => relationshipListTitle.current, objectId);
            });
        } };
    };
    const unresolvedLinkFor = (evidence: ObjectDependencyEvidence | null): UnresolvedReferenceLink | undefined => {
        if (evidence?.next.kind !== 'references') { return undefined; }
        if (tab === 'relationships' && selectedId === evidence.objectId && kindFilter === 'unresolved' &&
            direction === 'all' && relatedGroup === 'all' && !activeReason && pinEvidenceScan) { return undefined; }
        return savedUnresolvedLink(evidence, 'all', null);
    };
    const clear = (): void => navigate(() => {
        setCenterGroup('all');
        resetRelationshipFilters();
        setQuery('');
    });
    const briefAction = (action: BriefAction): void => {
        if (action === 'scan') { navigate(() => navigateToView('settings')); return; }
        if (action === 'relationships') {
            if (!detail) { return; }
            navigate(() => {
                if (selected && selected.objectId !== detail.objectId) { setTrail(current => [...current, selected.objectId]); }
                setSelectedId(detail.objectId); setRequestedScanId(scan?.scanId ?? '');
                setInspectedId(''); setCenterGroup('all'); resetRelationshipFilters(); setQuery(''); setTab('relationships');
            });
            return;
        }
        const panels = { changes: 'changes', decision: 'review', usage: 'object', coverage: 'object' };
        const targets = { changes: briefEvidenceTarget, decision: briefDecisionTarget, usage: briefUsageTarget, coverage: inspectionTitle };
        setTab(panels[action]);
        focusInvestigation(() => targets[action].current, detailId);
    };
    const brief = selected && tab !== 'impact' ? <InvestigationBrief identity={{ objectId: detailId,
        name: detail?.name ?? unresolved?.name ?? detailId, objectType: detail?.objectType ?? unresolved?.objectType ?? 'Unresolved identity',
        app: detail?.app ?? detailReview?.app ?? 'Unverified namespace' }} object={detail} scan={scan} review={detailReview}
        reviewsVerified={policies.reviewsVerified} protection={policies.protection.get(detailId)} onAction={briefAction}
        dependencyEvidence={tab === 'relationships' && detailId === selected.objectId ? centerEvidence : null} /> : null;
    let emptyAction = <StyledButton onClick={clear}>Reset dependency scope</StyledButton>;
    if (requestedOutsideGroup && !isLoading) {
        emptyAction = <StyledButton $primary onClick={() => navigate(() => setCenterGroup('all'))}>Show requested object</StyledButton>;
    } else if (savedScanError) {
        emptyAction = <StyledButton onClick={() => navigate(() => navigateToView('dependencies'))}>Open latest inventory</StyledButton>;
    }
    return (
        <>
            <PageHeader
                title="Dependency Explorer"
                subtitle="Find an object, inspect its captured links, and check what could break if it were removed."
                actions={
                    selected ? (
                        <ExportMenu label="Export investigation" items={[
                            { label: 'Filtered relationships CSV', disabled: !relatedRows.length,
                                onClick: () => exportRelationships(selected, scan?.scanId ?? '', relatedRows, reviewByObject, policies.protection, relationshipContexts, relationshipKindsById, unresolvedDetails) },
                            { label: 'Filtered relationships JSON', disabled: !relatedRows.length,
                                onClick: () =>
                                    downloadJson('content-hygiene-dependencies.json', {
                                        exportedAt: new Date().toISOString(),
                                        scanId: snapshot?.scan.scanId,
                                        centerObject: selected,
                                        dependencyEvidence: centerEvidence,
                                        centerAppPolicyProtection: policies.protection.get(selected.objectId) ?? null,
                                        ...(activeReason ? { unresolvedReasonFilter: activeReason, direction } : {}),
                                        relationships: relatedRows.map((row) => {
                                            const recorded = unresolvedDetails.get(row.edge.edgeId);
                                            return {
                                                ...row,
                                                evidenceKind: relationshipKindsById.get(row.edge.edgeId),
                                                unresolvedReason: recorded?.note ?? null,
                                                ...(recorded ? { unresolvedReasonCode: recorded.code } : {}),
                                                ...(recorded?.navigationTarget ? { navigationTarget: recorded.navigationTarget } : {}),
                                                ...(recorded?.lookupRead ? { lookupRead: recorded.lookupRead } : {}),
                                                ...(recorded?.sourcetype ? { sourcetype: recorded.sourcetype } : {}),
                                                pathContext: relationshipContexts.get(row.edge.edgeId),
                                                appPolicyProtection: policies.protection.get(row.objectId) ?? null,
                                                usageValidity: row.contentObject
                                                    ? usageValidity(row.contentObject)
                                                    : 'not_applicable',
                                            };
                                        }),
                                    })
                                },
                            { label: 'Dependency evidence CSV', disabled: !exportEvidence, onClick: () => {
                                if (exportEvidence) { const csv = dependencyEvidenceCsv(exportEvidence); downloadCsv('content-hygiene-dependency-evidence.csv', csv.columns, csv.rows); }
                            } },
                            { label: 'Dependency evidence JSON', disabled: !exportEvidence, onClick: () => {
                                if (exportEvidence) { downloadJson('content-hygiene-dependency-evidence.json', exportEvidence); }
                            } },
                            { label: 'Full removal impact CSV', disabled: !detail || !impact,
                                onClick: () => { if (detail && impact) { exportRemovalImpact(detail, impact); } } },
                            { label: 'Full removal impact JSON', disabled: !detail || !impact, onClick: () => {
                                if (detail && impact) {
                                    downloadJson('content-hygiene-impact.json', {
                                        exportedAt: new Date().toISOString(),
                                        scanId: snapshot?.scan.scanId,
                                        selectedObject: detail,
                                        usageValidity: usageValidity(detail),
                                        dependencyEvidence: inspectedEvidence,
                                        analysis: impact,
                                    });
                                }
                            } },
                        ]} />
                    ) : undefined
                }
            />
            {trail.length ? (
                <Breadcrumbs aria-label="Dependency drill path">
                    {trail.map((id, i) => (
                        <React.Fragment key={trail.slice(0, i + 1).join('>')}>
                            <RowButton
                                onClick={() => navigate(() => {
                                    setCenterGroup('all');
                                    setSelectedId(id);
                                    setRequestedScanId(scan?.scanId ?? '');
                                    setInspectedId('');
                                    setTrail((current) => current.slice(0, i));
                                    setPage(0);
                                })}
                            >
                                {index.objects.get(id)?.name ?? id}
                            </RowButton>
                            <span aria-hidden="true">›</span>
                        </React.Fragment>
                    ))}
                    <strong>{selected?.name}</strong>
                    <StyledButton onClick={() => setTrail([])}>Reset path</StyledButton>
                </Breadcrumbs>
            ) : null}
            <FilterBar
                aria-label="Dependency explorer controls"
                onSubmit={(event) => event.preventDefault()}
            >
                {showCenterFilters ? <FilterField>
                    Center group
                    <Select
                        value={centerGroup}
                        onChange={(event) => navigate(() => {
                            setCenterGroup(event.currentTarget.value);
                            setInspectedId('');
                            setTrail([]);
                            setPage(0);
                        })}
                    >
                        {groupOptions('All inventory objects')}
                    </Select>
                </FilterField> : null}
                <ObjectFinder label="Find an object" objects={eligible} query={query} current={selected} disabled={isLoading || !snapshot}
                    onQuery={setQuery} onPick={(item) => navigate(() => {
                        setSelectedId(item.objectId); setRequestedScanId(scan?.scanId ?? ''); setInspectedId('');
                        setTrail([]); setQuery(''); setPage(0); setKindFilter('all'); setReasonFilter(null); setReferenceFilter(''); setTab('relationships');
                    })} />
                <StyledButton aria-expanded={showCenterFilters} onClick={() => setShowCenterFilters((value) => !value)}>
                    {centerFilterLabel}{!showCenterFilters && centerGroup !== 'all' ? ' (active)' : ''}
                </StyledButton>
                {showCenterFilters && (centerGroup !== 'all' || query) ? <StyledButton onClick={clear}>Clear filters</StyledButton> : null}
            </FilterBar>
            {centerGroup === 'decisions_at_risk' || relatedGroup === 'decisions_at_risk' ?
                <SmallText role="status">{policies.reviewsVerified ?
                    'Shows Confirmed eligible objects with new, stronger, possible or unverified dependent evidence. Check Review Library for objects missing from this scan.' :
                    'Review Library is loading or unavailable. Decisions at risk cannot be verified.'}</SmallText> : null}
            {!isLoading && pinEvidenceScan && snapshot && activityRun && activityRun !== (snapshot.usage?.runId ?? 'none') ? (
                <InlineNotice role="alert">
                    <strong>The usage check differs from the one in Overview.</strong> The selected inventory is pinned, but
                    its original activity window is no longer shown. Check the dates before comparing these results.
                </InlineNotice>
            ) : null}
            {!isLoading && requestedScanId && scan && requestedScanId !== scan.scanId ? (
                <InlineNotice role="status">
                    <strong>Inventory changed since this link was opened</strong>
                    <p>This link came from scan {requestedScanId}. You are viewing scan {scan.scanId} for the same object. Check these results before relying on the earlier finding.</p>
                </InlineNotice>
            ) : null}
            {!selected ? (
                <Card>
                    <EmptyState>
                        <div>
                            <strong>{emptyTitle}</strong>
                            <p>{emptyExplanation}</p>
                            {selectedId ? <p style={{ overflowWrap: 'anywhere' }}>Requested identity: {selectedId}</p> : null}
                            {emptyAction}
                        </div>
                    </EmptyState>
                </Card>
            ) : (
                <DetailLayout>
                    <Card>
                        <WorkspaceHeader style={{ overflowWrap: 'anywhere' }}>
                            <div>
                                <SmallText>Dependency graph center</SmallText>
                                <DetailTitle>{selected.name}</DetailTitle>
                                <p>{selected.objectType} · {selected.app} · {selected.objectType === 'App' && incoming
                                    ? `${incoming.counts.membership} app membership links · ${incoming.counts.configured} incoming configuration links · ${incoming.counts.potential} potential incoming links · ${incoming.counts.unresolved} unresolved incoming references · `
                                    : `${incomingCount} incoming ${incomingCount === 1 ? 'link' : 'links'} · `}
                                    {outgoingCount} outgoing {outgoingCount === 1 ? 'link' : 'links'}</p>
                                {selected.objectType === 'App' && incoming?.counts.membership ? <SmallText>App membership shows where content belongs, not whether it ran or used another object.</SmallText> : null}
                                <StatusBadge status={selected.healthStatus} />
                                <div><AppRetentionLabel objectId={selected.objectId} /></div>
                                {detailId !== selected.objectId ? <SmallText>
                                    Inspecting <strong>{detail?.name ?? unresolved?.name ?? detailId}</strong>; the map remains centered here.
                                </SmallText> : null}
                                {impact && detail && tab !== 'impact' ? <p><strong>{impact.readinessLabel}.</strong> {impact.summary}</p> : null}
                                {detail?.analysisWarnings?.length && tab !== 'object' ? <SmallText>
                                    This object has {detail.analysisWarnings.length} recorded analysis {detail.analysisWarnings.length === 1 ? 'gap' : 'gaps'}.{' '}
                                    <RowButton onClick={() => inspect(detail.objectId)}>View object coverage gaps</RowButton>
                                </SmallText> : null}
                            </div>
                            <ButtonRow>
                                {tab !== 'impact' && detail
                                    ? <StyledButton $primary onClick={() => {
                                        setTab('impact');
                                        focusInvestigation(() => impactTarget.current, detailId);
                                    }}>Assess removal impact</StyledButton> : null}
                            </ButtonRow>
                        </WorkspaceHeader>
                        <AppRetentionNotice object={selected} />
                        {selected.fieldLineage || ['Automatic Lookup', 'Event Type', 'Tag Binding', 'Workflow Action', 'Navigation Menu'].includes(selected.objectType) || relatedRows.some((row) => isPotentialRelation(row.edge.relation)) ? (
                            <InlineNotice>
                                <strong>These links show what is configured, not what ran</strong>
                                <p>“Matches” and “excludes” describe settings. “May” means the link depends on conditions such as the app, event, or field. Open a link to see what to verify.</p>
                                {['Workflow Action', 'Navigation Menu'].includes(selected.objectType) ? <p>Navigation links show configured destinations, not clicks. The scan does not follow external or POST links and may miss destinations built at runtime.</p> : null}
                            </InlineNotice>
                        ) : null}
                    </Card>
                    <div>
                        <TabLayout
                            activePanelId={tab}
                            onChange={(_event, data) =>
                                setTab(data.activePanelId ?? 'relationships')
                            }
                            afterTabs={tab !== 'relationships' ? brief : null}
                        >
                            <TabLayout.Panel
                                panelId="relationships"
                                label="Relationships"
                                count={relatedRows.length}
                                inset={false}
                            >
                                <Card>
                                    <CardHeader>
                                        <CardTitle>
                                            {relatedRows.length} matching relationship
                                            {relatedRows.length === 1 ? '' : 's'}
                                        </CardTitle>
                                        <ButtonRow>{relatedRows.length ? <StyledButton aria-expanded={showGraph}
                                            onClick={() => setGraphChoice({ objectId: selected.objectId, filteredByKind, open: !showGraph })}>
                                            {showGraph ? 'Hide dependency map' : 'Show dependency map'}
                                        </StyledButton> : null}<StyledButton aria-expanded={showRelationshipFilters}
                                            onClick={() => setShowRelationshipFilters((value) => !value)}>
                                            {relationshipFilterLabel}{!showRelationshipFilters && relationshipsFiltered ? ' (active)' : ''}
                                        </StyledButton></ButtonRow>
                                    </CardHeader>
                                    <CardBody>
                                        <SmallText>Open an object for details, or choose “Drill in” to make it the center. Links do not prove usage. These filters do not affect removal impact.</SmallText>
                                        {showRelationshipFilters ? <FilterBar
                                            aria-label="Relationship filters" onSubmit={(event) => event.preventDefault()}>
                                            <FilterField>Direction<Select value={direction} onChange={(event) => {
                                                setDirection(event.currentTarget.value); setPage(0);
                                            }}>
                                                <option value="all">Both directions</option>
                                                <option value="inbound">Incoming links</option>
                                                <option value="outbound">Outgoing links</option>
                                            </Select></FilterField>
                                            <FilterField>Related-object group<Select value={relatedGroup} onChange={(event) => {
                                                setRelatedGroup(event.currentTarget.value); setPage(0);
                                            }}>{groupOptions('All related results')}</Select></FilterField>
                                            <FilterField>Evidence kind<Select value={kindFilter} onChange={(event) => {
                                                setKindFilter(readRelationshipKindFilter(event.currentTarget.value)); setReasonFilter(null); setReferenceFilter(''); setPage(0);
                                            }}>
                                                <option value="all">All evidence kinds</option>
                                                {relationshipKinds.map(kind => <option key={kind} value={kind}>{relationshipKindLabels[kind]}</option>)}
                                                <option value={sourcetypeKindFilter}>Unverified sourcetypes</option>
                                            </Select></FilterField>
                                            {relationshipsFiltered ? <StyledButton onClick={resetRelationshipFilters}>Reset relationship filters</StyledButton> : null}
                                        </FilterBar> : null}
                                        {activeReason ? <SmallText><strong>Unresolved reason:</strong> {unresolvedReasonLabels[activeReason]}{' '}
                                            <RowButton type="button" onClick={() => { setReasonFilter(null); setPage(0); }}>Clear reason filter</RowButton>
                                        </SmallText> : null}
                                        {activeReference ? <SmallText><strong>Showing one saved reference.</strong>{' '}
                                            <RowButton type="button" onClick={() => { setReferenceFilter(''); setPage(0); }}>Show other references</RowButton>
                                        </SmallText> : null}
                                        {tab === 'relationships' && centerEvidence ? <SpacedBlock><DependencyEvidence key={centerEvidence.objectId}
                                            evidence={centerEvidence} onInspectSource={(id) => inspect(id)} unresolvedLink={unresolvedLinkFor(centerEvidence)}
                                            reasonLink={(side, reason) => savedUnresolvedLink(centerEvidence, side, reason)} /></SpacedBlock> : null}
                                        {relatedRows.length && showGraph ? (
                                            <DependencyGraph
                                                key={selected.objectId}
                                                center={selected}
                                                index={index}
                                                edges={graphEdges}
                                                inspectedId={detailId}
                                                onInspect={inspect}
                                                allows={allows}
                                            />
                                        ) : null}
                                        {!relatedRows.length ? (
                                            <EmptyState>
                                                <div>
                                                    <strong>
                                                        {emptyRelationshipTitle}
                                                    </strong>
                                                    <p>
                                                        {direction === 'inbound' && !incomingCount && outgoingCount ? `The scan found ${outgoingCount} outgoing links. ` : ''}
                                                        No matching links does not mean there is no impact.
                                                    </p>
                                                    {relationshipsFiltered ? <StyledButton onClick={resetRelationshipFilters}>Show all relationships</StyledButton> : null}
                                                </div>
                                            </EmptyState>
                                        ) : null}
                                    </CardBody>
                                </Card>
                                {relatedRows.length ? (
                                    <SpacedBlock>
                                        <Card>
                                            <CardHeader>
                                                <CardTitle ref={relationshipListTitle} tabIndex={-1} data-investigation-object-id={selected.objectId}>
                                                    {kindFilter === 'unresolved' || kindFilter === sourcetypeKindFilter ? 'Unresolved references' : 'Relationship details'}
                                                </CardTitle>
                                                <ResultPagination
                                                    page={currentPage}
                                                    pageSize={25}
                                                    total={relatedRows.length}
                                                    onChange={setPage}
                                                />
                                            </CardHeader>
                                            <SmallText>
                                                Shows 25 links at a time. Exports include all links that match your filters.
                                            </SmallText>
                                            <TableScroller>
                                                <Table>
                                                    <thead>
                                                        <tr>
                                                            <th>Related object</th>
                                                            <th>How it is linked</th>
                                                            <th>Confidence</th>
                                                            <th>Evidence</th>
                                                            <th>Action</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {pageRows.map((row) => {
                                                            const recorded = unresolvedDetails.get(row.edge.edgeId);
                                                            const { navigationTarget, lookupRead, sourcetype } = recorded ?? {};
                                                            const variableIndex = isSavedVariableIndexReference(row.edge);
                                                            const referenceText = variableIndex ? recorded?.note : row.edge.evidence;
                                                            return (
                                                            <tr key={`${row.direction}:${row.edge.edgeId}`}>
                                                                <td>
                                                                    <RowButton
                                                                        onClick={() =>
                                                                            inspect(
                                                                                row.objectId,
                                                                            )
                                                                        }
                                                                    >
                                                                        {row.name}
                                                                    </RowButton>
                                                                    <div>
                                                                        {row.objectType} ·{' '}
                                                                        {row.contentObject?.app ?? navigationTarget?.requestedApp ?? lookupRead?.requestedApp ??
                                                                            'Unresolved target'}
                                                                    </div>
                                                                </td>
                                                                <td>
                                                                    {relationScopeLabel(row)}
                                                                    <div>
                                                                        {row.edge.relation.replace(
                                                                            /_/g,
                                                                            ' ',
                                                                        )}
                                                                    </div>
                                                                    {relationshipKindsById.get(row.edge.edgeId) === 'unresolved' ? <SmallText>Unresolved — binding not verified</SmallText> : null}
                                                                    {relationshipKindsById.get(row.edge.edgeId) === 'potential' ? <SmallText>Potential — not observed execution</SmallText> : null}
                                                                </td>
                                                                <td>
                                                                    {row.edge.confidence}
                                                                    <StatusBadge
                                                                        status={row.healthStatus}
                                                                    />
                                                                </td>
                                                                <td style={{ overflowWrap: 'anywhere' }}>
                                                                    {activeReason && recorded ? <SmallText><strong>{unresolvedReasonLabels[recorded.code]}</strong></SmallText> : null}
                                                                    {!sourcetype ? referenceText : null}
                                                                    {navigationTarget ? <NavigationTargetDetails evidence={navigationTarget} onInspect={(id) => inspect(id)} /> : null}
                                                                    {lookupRead ? <LookupReadDetails evidence={lookupRead} onInspect={(id) => inspect(id)} /> : null}
                                                                    {sourcetype ? <SourcetypeDetails evidence={sourcetype} /> : null}
                                                                    {recorded && !navigationTarget && !lookupRead && !sourcetype && !variableIndex
                                                                        ? <SmallText>{recorded.note}</SmallText> : null}
                                                                    {row.edge.sourceLocation && !sourcetype ? <SmallText>Source: {row.edge.sourceLocation}</SmallText> : null}
                                                                    {!row.edge.sourceLocation && recorded ? <SmallText>Source location was not recorded.</SmallText> : null}
                                                                    {relationshipContexts.get(row.edge.edgeId) ? <SmallText>{PATH_CONTEXT_LABELS[relationshipContexts.get(row.edge.edgeId)!.status]}</SmallText> : null}
                                                                </td>
                                                                <td>
                                                                    <StyledButton
                                                                        onClick={() =>
                                                                            drillTo(row.objectId)
                                                                        }
                                                                        disabled={
                                                                            !row.contentObject
                                                                        }
                                                                    >
                                                                        Drill in
                                                                    </StyledButton>
                                                                </td>
                                                            </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </Table>
                                            </TableScroller>
                                        </Card>
                                    </SpacedBlock>
                                ) : null}
                                <SpacedBlock>{brief}</SpacedBlock>
                            </TabLayout.Panel>
                            <TabLayout.Panel panelId="impact" label="Removal impact" inset={false}>
                                <div ref={impactTarget} tabIndex={-1} aria-label="Removal impact details" data-investigation-object-id={detailId}>
                                {impact && detail ? (
                                    <RemovalImpactPanel
                                        key={JSON.stringify([detail.objectId, scan?.scanId])}
                                        index={index}
                                        selected={detail}
                                        analysis={impact}
                                        dependencyEvidence={tab === 'impact' ? inspectedEvidence ?? undefined : undefined}
                                        objectUsageScope={tab === 'impact' && scan ? { object: detail, scanId: scan.scanId, scanCompletedAt: scan.completedAt } : undefined}
                                        readObjectUsage={readObjectUsage}
                                        readEntitlements={readEntitlements}
                                        readDownstreamUsage={readDownstreamUsage}
                                        onInspectEvidenceSource={(id) => inspect(id)}
                                        unresolvedLink={tab === 'impact' ? unresolvedLinkFor(inspectedEvidence) : undefined}
                                        reasonLink={tab === 'impact' && inspectedEvidence ?
                                            (side, reason) => savedUnresolvedLink(inspectedEvidence, side, reason) : undefined}
                                        depth={impactDepth}
                                        onDepthChange={setImpactDepth}
                                        onDrillTo={drillTo}
                                    />
                                ) : <InlineNotice>The scan could not match this reference to an object. Check the reference and scan limits before assessing removal.</InlineNotice>}
                                </div>
                            </TabLayout.Panel>
                            <TabLayout.Panel panelId="changes" label="Changes since review" inset={false} secondary>
                                <Card>
                                    <CardHeader><CardTitle>What changed since this review?</CardTitle></CardHeader>
                                    <CardBody>
                                        <div ref={briefEvidenceTarget} tabIndex={-1} aria-label="Review evidence details" data-investigation-object-id={detailId}>
                                        <SmallText>Investigated object: {detail?.name ?? unresolved?.name ?? detailId}</SmallText>
                                        <ReviewFreshnessPanel
                                            key={detailId}
                                            objectId={detailId}
                                            comparison={selectedFreshness(detailId)}
                                            canDrillTo={(id) => index.objects.has(id)}
                                            onDrillTo={(id) => drillTo(id, true)}
                                        />
                                        <InlineNotice>
                                            This compares all direct links found in the scans, even links hidden by a filter.
                                        </InlineNotice>
                                        </div>
                                    </CardBody>
                                </Card>
                            </TabLayout.Panel>
                            <TabLayout.Panel panelId="object" label="Selected object" inset={false} secondary>
                    <DetailPanel
                        aria-label={`Details for ${detail?.name ?? unresolved?.name ?? detailId}`}
                        data-investigation-object-id={detailId}
                    >
                        <DetailSection>
                            <DetailTitle ref={inspectionTitle} tabIndex={-1}>
                                {detail?.name ?? unresolved?.name ?? detailId}
                            </DetailTitle>
                            <SmallText>
                                {detailId === selected.objectId
                                    ? 'Center object'
                                    : `Selected for inspection · graph center remains ${selected.name}`}
                            </SmallText>
                            {detail ? (
                                <ButtonRow>
                                    <StatusBadge status={detail.healthStatus} />
                                    {detailReview ? (
                                        <ReviewStageBadge stage={detailReview.stage} />
                                    ) : null}
                                    <ReviewFreshnessBadge status={selectedFreshness(detail.objectId).status} />
                                    {detailId !== selected.objectId ? (
                                        <StyledButton $primary onClick={() => drillTo(detailId)}>
                                            Center on this object
                                        </StyledButton>
                                    ) : null}
                                    <StyledButton onClick={() => navigate(() => navigateToView('inuse', { object: detail.objectId, scan: snapshot?.scan.scanId }))}>Required content report</StyledButton>
                                    <StyledButton onClick={() => navigate(() => navigateToView('candidates', { object: detail.objectId }))}>View candidate evidence</StyledButton>
                                    {detailReview ? <StyledButton onClick={() => navigate(() => navigateToView('reviews', { object: detail.objectId }))}>Open in review library</StyledButton> : null}
                                </ButtonRow>
                            ) : (
                                <InlineNotice>
                                    The scan could not match this reference to an object. Check its app, source, and scan limits before assuming it is missing.
                                </InlineNotice>
                            )}
                        </DetailSection>
                        {detail ? (
                            <>
                                <DetailSection>
                                    <FactGrid>
                                        <dt>Type</dt>
                                        <dd>{detail.objectType}</dd>
                                        <dt>App</dt>
                                        <dd>{detail.app}</dd>
                                        <dt>Owner</dt>
                                        <dd>{ownerLabel(detail)}</dd>
                                        <dt>Links from other objects</dt>
                                        <dd>{detail.inboundReferences}</dd>
                                        <dt>Links to other objects</dt>
                                        <dd>{detail.outboundReferences}</dd>
                                        <dt>Confidence it may be unused</dt>
                                        <dd>{formatScore(detail.abandonmentConfidence)}</dd>
                                        <dt>Removal impact</dt>
                                        <dd>{formatScore(detail.removalImpact)}</dd>
                                    </FactGrid>
                                    {detail.analysisWarnings?.length ? (
                                        <InlineNotice>
                                            {detail.analysisWarnings.join('; ')}
                                        </InlineNotice>
                                    ) : null}
                                </DetailSection>
                                <DetailSection>
                                    <FieldLineagePanel object={detail} />
                                    <div ref={briefUsageTarget} tabIndex={-1} aria-label="Usage evidence details"><UsageEvidencePanel contentObject={detail} /></div>
                                </DetailSection>
                                <DetailSection>
                                    <strong>Recorded evidence</strong>
                                    <ul>
                                        {detail.evidence.map((item) => (
                                            <li key={item}>{item}</li>
                                        ))}
                                    </ul>
                                </DetailSection>
                            </>
                        ) : (
                            <DetailSection>
                                <DefinitionList>
                                    <dt>Target identity</dt>
                                    <dd>{detailId}</dd>
                                </DefinitionList>
                                <ul>
                                    {unresolvedEvidence.slice(0, 25).map((edge) => {
                                        const evidence = adjacentEvidence.get(edge.edgeId)?.sourcetype ?? savedSourcetype(edge, index);
                                        return <li key={edge.edgeId}>{evidence ? <SourcetypeDetails evidence={evidence} /> :
                                            <>{isSavedVariableIndexReference(edge) ? unresolvedReferenceNote(edge, index) : edge.evidence} [{edge.sourceLocation}]</>}</li>;
                                    })}
                                </ul>
                                <SmallText>
                                    {unresolvedEvidence.length} captured references. Relationship
                                    exports retain the complete evidence.
                                </SmallText>
                            </DetailSection>
                        )}
                    </DetailPanel>
                            </TabLayout.Panel>
                            <TabLayout.Panel panelId="context" label="Caller context" inset={false} secondary>
                                <Card><CardBody>{detail ? <CallerContextPanel key={detail.objectId} object={detail} /> :
                                    <InlineNotice>Unresolved identities have no captured caller source. Inspect a resolved search or dashboard; no current context is inferred.</InlineNotice>}</CardBody></Card>
                            </TabLayout.Panel>
                            <TabLayout.Panel panelId="review" label="Review decision" inset={false}>
                                <Card><CardHeader><CardTitle>Review {detail?.name ?? 'unresolved target'}</CardTitle></CardHeader><CardBody>
                                    <div ref={briefDecisionTarget} tabIndex={-1} aria-label="Review decision details" data-investigation-object-id={detailId}>
                                    {detail ? <ReviewEditor key={detail.objectId} contentObject={detail} review={detailReview}
                                        scanId={snapshot?.scan.scanId ?? ''} canWrite={canWriteReviews && !pinEvidenceScan}
                                        readOnlyReason={pinEvidenceScan ? <>This saved-scan investigation is read-only. <RowButton type="button"
                                            onClick={() => navigate(() => navigateToView('dependencies', { object: detailId, tab: 'review' }))}>Open latest inventory to review</RowButton></> : undefined}
                                        onSave={onSaveReview} onDelete={onDeleteReview} />
                                        : <InlineNotice>Unresolved targets cannot be added to the library. Inspect source evidence and namespace coverage first.</InlineNotice>}
                                    </div>
                                </CardBody></Card>
                            </TabLayout.Panel>
                        </TabLayout>
                    </div>
                </DetailLayout>
            )}
        </>
    );
}
const EMPTY_OBJECTS: ContentObject[] = [];
const EMPTY_EDGES: DependencyEdge[] = [];
