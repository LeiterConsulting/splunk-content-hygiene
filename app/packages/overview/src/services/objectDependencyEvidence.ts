import { ContentObject, DependencyEdge, EvidenceCoverageDimension, ScanSummary } from '../types';
import { isPotentialRelation } from '../utils/dependencySemantics';
import { SHARED_STATIC_POLICY } from './dependencyCoverage';
import { DependencyIndex } from './dependencyGraph';
import { isSavedVariableIndexReference, savedVariableIndexNote, unknownIndexSelection } from './indexSelectors';
import { lookupReadEvidence, LookupReadEvidence } from './lookupReadEvidence';
import { navigationTargetEvidence, NavigationTargetEvidence } from './navigationTargetEvidence';
import { sourcetypeEvidence, sourcetypeNotVerified, SourcetypeEvidence } from './sourcetypeEvidence';
import { evidenceWindowFresh } from './usage';

const catalogLabels: Record<string, string> = {
    apps: 'Installed apps', saved_searches: 'Saved searches, reports, and alerts', dashboards: 'Dashboards',
    macros: 'Macros', workflow_actions: 'Workflow actions', navigation: 'Navigation menus',
    lookup_definitions: 'Lookup definitions', automatic_lookups: 'Automatic lookup rules (props)',
    event_types: 'Event types', tag_bindings: 'Tag binding stanzas', field_extractions: 'Field extractions (props)',
    field_aliases: 'Field aliases (props)', calculated_fields: 'Calculated fields (props)', field_transforms: 'Field transforms',
    lookup_files: 'Lookup files', data_models: 'Data models', indexes: 'Indexes', sourcetypes: 'Sourcetypes',
};
const catalogLabelById = new Map(Object.entries(catalogLabels));
const MAX_WITNESSES = 5;
const MAX_DETAIL_LENGTH = 640;
const MAX_REASONS = 8;
const CATALOG_PREFIX = 'Potential source catalogs are incomplete: ';
export const relationshipKinds = ['configured', 'potential', 'unresolved', 'membership', 'ownership'] as const;
export type RelationshipKind = typeof relationshipKinds[number];
export const sourcetypeKindFilter = 'unverified_sourcetype';
export type RelationshipKindFilter = RelationshipKind | 'all' | typeof sourcetypeKindFilter;
export function readRelationshipKindFilter(value: string | null): RelationshipKindFilter {
    if (value === sourcetypeKindFilter) { return value; }
    return relationshipKinds.find(kind => kind === value) ?? 'all';
}
export const relationshipKindLabels: Record<RelationshipKind, string> = {
    configured: 'Configured', potential: 'Potential', unresolved: 'Unresolved', membership: 'App membership', ownership: 'Ownership',
};
export type EvidenceDirection = 'inbound' | 'outbound';
const directionLabels = { inbound: 'Incoming', outbound: 'Outgoing' };
export const unresolvedReasonCodes = ['catalog_no_match', 'catalog_unverified', 'ambiguous_scope', 'variable_index',
    'conflicting_records', 'endpoint_not_captured', 'not_recorded'] as const;
export type UnresolvedReasonCode = typeof unresolvedReasonCodes[number];
export const unresolvedReasonLabels: Record<UnresolvedReasonCode, string> = {
    catalog_no_match: 'No match in checked catalog',
    catalog_unverified: 'Catalog could not verify target',
    ambiguous_scope: 'Ambiguous match or visibility',
    variable_index: 'Variable-driven index',
    conflicting_records: 'Conflicting saved records',
    endpoint_not_captured: 'Linked object not in saved scan',
    not_recorded: 'Reason not recorded',
};
const unresolvedReasonNotes: Record<UnresolvedReasonCode, string> = {
    catalog_no_match: 'No matching target was found in the complete catalog read by this scan.',
    catalog_unverified: 'The saved scan could not verify its target inventory; this does not mean the target is missing.',
    ambiguous_scope: 'The saved scan could not distinguish namespace visibility from multiple possible matches.',
    variable_index: savedVariableIndexNote,
    conflicting_records: 'Conflicting records for this reference.',
    endpoint_not_captured: 'The saved link names an object not present in this snapshot. This does not establish deletion.',
    not_recorded: 'The saved scan did not record why the binding could not be verified.',
};
export function readUnresolvedReason(value: string | null): UnresolvedReasonCode | null {
    return unresolvedReasonCodes.find(reason => reason === value) ?? null;
}
const hasOwn = (value: object, key: string): boolean => Object.prototype.hasOwnProperty.call(value, key);
const boundedDetail = (value: string): string => value.length > MAX_DETAIL_LENGTH ? `${value.slice(0, MAX_DETAIL_LENGTH - 1)}…` : value;

export interface CoverageCatalog {
    id: string;
    label: string;
    status: 'access_denied' | 'limited' | 'incomplete' | 'not_recorded';
    nativeRead: number | null;
    nativeVisibleTotal: number | null;
    detail: string | null;
}

/** A reference with an uncertain target is unresolved, even if its original
 * relation expressed a potential match. Its raw relation remains in the graph. */
export function relationshipKind(edge: DependencyEdge, index: DependencyIndex): RelationshipKind {
    if (!edge.resolved || index.ambiguousEdgeIds.has(edge.edgeId) ||
        !index.objects.has(edge.sourceId) || !index.objects.has(edge.targetId)) { return 'unresolved'; }
    if (edge.relation === 'belongs_to') { return 'membership'; }
    if (edge.relation === 'owned_by') { return 'ownership'; }
    return isPotentialRelation(edge.relation) ? 'potential' : 'configured';
}

export function savedNavigationTarget(edge: DependencyEdge, index: DependencyIndex): NavigationTargetEvidence | null {
    return navigationTargetEvidence(edge, index.objects.get(edge.sourceId)?.objectType, index.navigationViews, index.ambiguousEdgeIds.has(edge.edgeId));
}

export function savedLookupRead(edge: DependencyEdge, index: DependencyIndex): LookupReadEvidence | null {
    if (!index.objects.has(edge.sourceId)) { return null; }
    return lookupReadEvidence(edge, index.lookupReads, index.ambiguousEdgeIds.has(edge.edgeId));
}

export function savedSourcetype(edge: DependencyEdge, index: DependencyIndex): SourcetypeEvidence | null {
    return sourcetypeEvidence(edge, !index.objects.has(edge.sourceId) || index.ambiguousEdgeIds.has(edge.edgeId));
}

/** Interpret stored evidence only; this is not a new resolution decision. */
export function unresolvedReasonCode(edge: DependencyEdge, index: DependencyIndex): UnresolvedReasonCode | null {
    if (index.ambiguousEdgeIds.has(edge.edgeId)) { return 'conflicting_records'; }
    if (edge.resolved) {
        return index.objects.has(edge.sourceId) && index.objects.has(edge.targetId) ? null : 'endpoint_not_captured';
    }
    if (isSavedVariableIndexReference(edge)) { return 'variable_index'; }
    if (edge.evidence.endsWith('; namespace visibility or multiple candidates prevent deterministic resolution')) { return 'ambiguous_scope'; }
    if (edge.evidence.endsWith('; no matching target was found in the complete collector result')) { return 'catalog_no_match'; }
    if (edge.evidence.endsWith('; target inventory is incomplete or non-authoritative, so absence cannot be asserted')) { return 'catalog_unverified'; }
    return 'not_recorded';
}

/** A missing receipt is not evidence of target absence. */
export function unresolvedReferenceNote(edge: DependencyEdge, index: DependencyIndex): string {
    const code = unresolvedReasonCode(edge, index);
    if (code === 'ambiguous_scope' || code === 'catalog_no_match' || code === 'catalog_unverified') {
        const interpreted = savedNavigationTarget(edge, index) ?? savedLookupRead(edge, index);
        if (interpreted) { return interpreted.summary; }
        const sourcetype = savedSourcetype(edge, index);
        if (sourcetype) { return `${sourcetypeNotVerified}. ${sourcetype.summary}`; }
    }
    return unresolvedReasonNotes[code ?? 'not_recorded'];
}

function countOrNull(value: number | undefined): number | null {
    return value !== undefined && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function coverageCatalog(id: string, scan: ScanSummary, warnings: string[]): CoverageCatalog {
    const label = catalogLabelById.get(id) ?? id;
    const prefix = `${label}: `;
    const messages = warnings.filter(line => line.startsWith(prefix)).map(line => line.slice(prefix.length));
    // Do not infer an HTTP outcome, a limit, or successful collection from a
    // record count alone. Failed collectors also persist zero counts.
    const access = messages.find(line => /\b(?:forbidden|permission denied|access (?:is )?denied|unauthori[sz]ed|(?:HTTP|status)\s+(?:401|403))\b/i.test(line));
    const bounded = messages.find(line => /^(?:bounded live scan|full scan) (?:read|cached)\b/i.test(line));
    const nativeRead = countOrNull(hasOwn(scan.collectorNativeCounts ?? {}, id) ? scan.collectorNativeCounts?.[id] : undefined);
    const nativeVisibleTotal = countOrNull(hasOwn(scan.collectorTotals, id) ? scan.collectorTotals[id] : undefined);
    const recorded = nativeRead !== null || nativeVisibleTotal !== null || hasOwn(scan.collectorCounts, id) || messages.length > 0;
    let status: CoverageCatalog['status'] = recorded ? 'incomplete' : 'not_recorded';
    if (access) { status = 'access_denied'; }
    else if (bounded && nativeRead !== null && nativeVisibleTotal !== null && nativeRead < nativeVisibleTotal) { status = 'limited'; }
    const detail = access ?? bounded ?? messages[0];
    return { id, label, status, nativeRead, nativeVisibleTotal, detail: detail ? boundedDetail(detail) : null };
}

function catalogIds(reasons: string[]): Set<string> {
    return new Set(reasons.filter(reason => reason.startsWith(CATALOG_PREFIX)).flatMap(reason =>
        reason.slice(CATALOG_PREFIX.length).replace(/\.$/, '').split(', ').filter(id => catalogLabelById.has(id))));
}

type CoverageStatus = 'checked' | 'partial' | 'unavailable' | 'not_recorded';
export interface DirectionEvidence {
    direction: EvidenceDirection;
    coverage: CoverageStatus;
    /** Direct relationship records, not unique objects or execution events. */
    counts: Record<RelationshipKind, number>;
    unresolvedReasonCounts: Array<{ reason: UnresolvedReasonCode; count: number }>;
    summary: string;
    limitation: string | null;
    reasons: string[];
    catalogs: CoverageCatalog[];
    sourceCount: number | null;
    sourceExamples: Array<{ id: string; name: string; app: string }>;
    unresolvedExamples: Array<{ id: string; sourceName: string; targetId: string; targetName: string; sourceLocation: string | null; evidence: string; reason: 'conflicting_records' | 'ambiguous_scope' | 'not_verified'; reasonCode: UnresolvedReasonCode; navigationTarget?: NavigationTargetEvidence; lookupRead?: LookupReadEvidence; sourcetype?: SourcetypeEvidence }>;
}

export type EvidenceCheck = 'references' | 'catalog' | 'source' | 'snapshot' | 'scope_limit' | 'checked_scope';

function directEvidence(object: ContentObject, direction: EvidenceDirection, dimension: EvidenceCoverageDimension | undefined,
    index: DependencyIndex, scan: ScanSummary, warnings: string[], olderPolicy: boolean): DirectionEvidence {
    const counts = { configured: 0, potential: 0, unresolved: 0, membership: 0, ownership: 0 };
    const seen = new Set<string>();
    const reasonCounts = new Map<UnresolvedReasonCode, number>();
    const unresolvedExamples: DirectionEvidence['unresolvedExamples'] = [];
    (index[direction].get(object.objectId) ?? []).forEach(edge => {
        if (seen.has(edge.edgeId)) { return; }
        seen.add(edge.edgeId);
        const kind = relationshipKind(edge, index);
        counts[kind] += 1;
        if (kind !== 'unresolved') { return; }
        const reasonCode = unresolvedReasonCode(edge, index) ?? 'not_recorded';
        reasonCounts.set(reasonCode, (reasonCounts.get(reasonCode) ?? 0) + 1);
        if (unresolvedExamples.length >= MAX_WITNESSES) { return; }
        const reason = reasonCode === 'conflicting_records' || reasonCode === 'ambiguous_scope' ? reasonCode : 'not_verified';
        const navigationTarget = savedNavigationTarget(edge, index);
        const lookupRead = savedLookupRead(edge, index);
        const sourcetype = savedSourcetype(edge, index);
        unresolvedExamples.push({ id: edge.edgeId, sourceName: index.objects.get(edge.sourceId)?.name ?? edge.sourceId,
            targetId: edge.targetId, targetName: index.objects.get(edge.targetId)?.name ?? edge.targetId,
            sourceLocation: edge.sourceLocation ? boundedDetail(edge.sourceLocation) : null, evidence: boundedDetail(edge.evidence), reason, reasonCode,
            ...(navigationTarget ? { navigationTarget } : {}), ...(lookupRead ? { lookupRead } : {}),
            ...(sourcetype ? { sourcetype } : {}) });
    });
    const reasons = (dimension?.reasons ?? []).slice(0, MAX_REASONS);
    const catalogs = [...catalogIds(reasons)].map(id => coverageCatalog(id, scan, warnings));
    const sourceExamples = (dimension?.status === 'partial' ? dimension.sourceObjectIds : []).slice(0, MAX_WITNESSES).flatMap(id => {
        const source = index.objects.get(id);
        return source ? [{ id, name: source.name, app: source.app }] : [];
    });
    let coverage: CoverageStatus = 'not_recorded';
    if (dimension?.status === 'unavailable') { coverage = 'unavailable'; }
    else if (dimension && (dimension.status === 'partial' || olderPolicy || counts.unresolved ||
        (direction === 'outbound' && object.analysisWarnings?.length))) { coverage = 'partial'; }
    else if (dimension?.status === 'complete') { coverage = 'checked'; }
    const observed = counts.configured + counts.potential + counts.unresolved;
    let summary = 'Captured references do not prove execution.';
    if (!observed) {
        summary = coverage === 'checked' ? 'No dependency references found in the checked scope.' : 'No dependency references captured; coverage is not verified.';
    } else if (coverage !== 'checked') {
        summary = 'The scan found these references, but it may have missed others.';
    }
    let limitation: string | null = null;
    if (reasonCounts.has('variable_index')) {
        limitation = `${unknownIndexSelection}. An index selector in this saved scan contains a variable marker.`;
    } else if (catalogs.length) {
        const first = catalogs.find(catalog => catalog.status === 'access_denied') ?? catalogs[0];
        limitation = `${first.label}: ${catalogCoverageLabels[first.status].toLowerCase()}.`;
    } else if (counts.unresolved) {
        limitation = 'At least one captured reference could not be verified in its namespace.';
    } else if (direction === 'outbound' && object.analysisWarnings?.length) {
        [limitation] = object.analysisWarnings;
    } else if (coverage === 'partial' || coverage === 'unavailable') {
        limitation = reasons[0] ?? null;
    }
    const unresolvedReasonCounts = unresolvedReasonCodes.flatMap(reason => {
        const count = reasonCounts.get(reason);
        return count ? [{ reason, count }] : [];
    });
    return { direction, coverage, counts, unresolvedReasonCounts, summary, limitation: limitation ? boundedDetail(limitation) : null,
        reasons: reasons.map(boundedDetail), catalogs, sourceCount: dimension?.sourceCount ?? null, sourceExamples, unresolvedExamples };
}

/** A read-only projection of the already loaded direct graph and scoped scan
 * receipts. It does not recalculate impact, run collectors, or alter evidence. */
export function objectDependencyEvidence(object: ContentObject, index: DependencyIndex, scan: ScanSummary, now: number) {
    const record = object.reviewEvidence;
    const scoped = record?.objectId === object.objectId && record.scanId === scan.scanId ? record.coverage : undefined;
    const olderPolicy = Boolean(scoped && scoped.policy !== SHARED_STATIC_POLICY);
    const capturedAt = scan.completedAt ?? scan.startedAt;
    const current = evidenceWindowFresh(capturedAt, now);
    const snapshotLimited = scan.status !== 'succeeded' || scan.analysisStatus !== 'complete' || scan.errors.length > 0;
    const warnings = [...scan.warnings, ...scan.errors];
    const inbound = directEvidence(object, 'inbound', scoped?.inbound, index, scan, warnings, olderPolicy);
    const outbound = directEvidence(object, 'outbound', scoped?.outbound, index, scan, warnings, olderPolicy);
    const directions = [inbound, outbound];
    const catalogs = directions.flatMap(value => value.catalogs);
    const catalog = catalogs.find(value => value.status === 'access_denied') ?? catalogs[0];
    const firstParserWarning = object.analysisWarnings?.[0];
    const parserWarning = firstParserWarning ? boundedDetail(firstParserWarning) : null;
    let next: { kind: EvidenceCheck; title: string; detail: string };
    if (inbound.counts.unresolved || outbound.counts.unresolved) {
        const ambiguous = directions.some(row => row.unresolvedReasonCounts.some(entry => entry.reason === 'ambiguous_scope'));
        next = { kind: 'references', title: 'Inspect the unresolved references', detail: ambiguous ?
            'At least one reference has ambiguous scope. Compare the captured target name, invoking app, and sharing to see if the binding can be verified.' :
            'Check the exact reference, app, sharing, and target name in the captured evidence. Do not assume the target is missing.' };
    } else if (catalog) {
        let detail = 'Check why this source was incomplete in the saved scan. Do not interpret missing references as absent.';
        if (catalog.status === 'access_denied') { detail = 'The saved scan reports denied access. Confirm the scan identity’s existing read scope; a refresh alone will not fix denied access.'; }
        else if (catalog.status === 'limited') { detail = 'The scan read fewer native entries than were visible. Check the scan type and source limit; even a full scan is bounded.'; }
        else if (catalog.status === 'not_recorded') { detail = 'This scan does not record the source. Check which sources the scan covered before interpreting missing references.'; }
        next = { kind: 'catalog', title: `Check collection: ${catalog.label}`, detail };
    } else if (parserWarning || directions.some(value => value.sourceExamples.length ||
        value.reasons.some(reason => /^\d+ visible source object\(s\) could contain additional /.test(reason)))) {
        next = { kind: 'source', title: 'Inspect the captured source diagnostics', detail: 'The scan recorded source limitations. Check the example sources or parser messages; rerunning a scan does not make unsupported syntax readable.' };
    } else if (!current || snapshotLimited || scan.retainedBaseline || olderPolicy || !scoped) {
        let detail = 'Verify which inventory and coverage policy supplied these links. Missing coverage is not a zero count of dependencies.';
        if (!current) { detail = 'The inventory is older than seven days or its date is unavailable. Check how current the evidence needs to be for this decision.'; }
        next = { kind: 'snapshot', title: 'Check the saved scan and its coverage', detail };
    } else if (directions.some(value => value.coverage !== 'checked')) {
        next = { kind: 'scope_limit', title: 'Verify the object’s coverage limit', detail: 'Check what the stored evidence leaves out for this direction. If the source is outside this scan’s supported scope, verify it independently before relying on this result.' };
    } else {
        next = { kind: 'checked_scope', title: 'Check outside the captured scope', detail: 'Review the displayed references and any remaining scope limits. Private, generated, and external consumers may not be represented.' };
    }
    return { version: 1 as const, objectId: object.objectId, objectName: object.name, app: object.app,
        scan: { id: scan.scanId, capturedAt, current, limited: snapshotLimited, retainedBaseline: Boolean(scan.retainedBaseline),
            coveragePolicy: scoped?.policy ?? null, olderPolicy },
        directions, parserWarning, next,
        limitation: 'Counts are direct relationship records in the saved graph, before display filters. They do not establish runtime use or approve removal.' };
}

export type ObjectDependencyEvidence = ReturnType<typeof objectDependencyEvidence>;
export const evidenceDirectionLabels = directionLabels;
export const evidenceCoverageLabels: Record<CoverageStatus, string> = {
    checked: 'Checked within supported scope', partial: 'Partial coverage', unavailable: 'Coverage unavailable', not_recorded: 'Coverage not recorded',
};
export const catalogCoverageLabels: Record<CoverageCatalog['status'], string> = {
    access_denied: 'Access denied', limited: 'Only part of the visible source was read', incomplete: 'Incomplete — cause not established', not_recorded: 'Not recorded',
};

export function dependencyEvidenceCsv(evidence: ObjectDependencyEvidence) {
    return { columns: ['Evidence version', 'Object ID', 'Object', 'App', 'Scan ID', 'Scan captured', 'Current scan date',
        'Scan limited', 'Retained baseline', 'Coverage policy', 'Older coverage policy', 'Direction', 'Coverage',
        'Configured', 'Potential', 'Unresolved', 'App membership', 'Ownership', 'Interpretation', 'Main coverage limit', 'Recorded reasons',
        'Incomplete catalogs', 'Scoped source count', 'Captured source examples', 'Unresolved reference examples',
        'Parser diagnostic example', 'Next check category', 'Next check', 'Next check detail', 'Limitation', 'Unresolved reason counts'],
    rows: evidence.directions.map(row => [evidence.version, evidence.objectId, evidence.objectName, evidence.app, evidence.scan.id,
        evidence.scan.capturedAt, evidence.scan.current, evidence.scan.limited, evidence.scan.retainedBaseline, evidence.scan.coveragePolicy,
        evidence.scan.olderPolicy, row.direction, row.coverage, ...relationshipKinds.map(kind => row.counts[kind]), row.summary, row.limitation,
        JSON.stringify(row.reasons), JSON.stringify(row.catalogs), row.sourceCount, JSON.stringify(row.sourceExamples),
        JSON.stringify(row.unresolvedExamples), evidence.parserWarning, evidence.next.kind, evidence.next.title, evidence.next.detail, evidence.limitation,
        JSON.stringify(row.unresolvedReasonCounts)]) };
}
