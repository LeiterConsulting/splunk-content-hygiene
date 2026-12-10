import { ContentObject, ReviewRecord, ScanSummary } from '../types';
import { PolicyProtection } from './appPolicies';
import { compareReviewEvidence, reviewValidityLabels } from './reviewEvidence';
import { reviewStageOptions } from './reviews';
import { evidenceWindowFresh, usageValidity } from './usage';
import { SHARED_STATIC_POLICY } from './dependencyCoverage';

export type BriefAction = 'changes' | 'usage' | 'coverage' | 'relationships' | 'decision' | 'scan';
export interface BriefIdentity { objectId: string; name: string; objectType: string; app: string }
export interface InvestigationBriefInput {
    identity: BriefIdentity;
    object?: ContentObject | null;
    scan?: ScanSummary | null;
    review?: ReviewRecord | null;
    reviewsVerified?: boolean;
    protection?: PolicyProtection | null;
    now?: number;
}
export const BRIEF_LIMITATION = 'This is a summary of saved scan results. It can miss dependencies and does not approve removal. Suggested checks open evidence without running a scan or saving a decision.';
export const BRIEF_TEXT_LIMIT = 320;
export const BRIEF_REASON_LIMIT = 6;
const compact = (value: string): string => value.length > BRIEF_TEXT_LIMIT
    ? `${value.slice(0, BRIEF_TEXT_LIMIT)}… [summary; inspect full evidence]` : value;
const stamp = (value: string | null | undefined): string | null => value && Number.isFinite(Date.parse(value)) ? value : null;
const count = (value: number | undefined): number | null => Number.isSafeInteger(value) && value! >= 0 ? value! : null;
const whyLabels: Record<ContentObject['healthStatus'], string> = {
    active: 'The scan did not flag this object for cleanup.',
    dormant: 'The scan flagged this object for review. It may still be in use.',
    orphaned: 'The scan found a possible problem with this object’s links.',
    broken: 'The scan could not resolve a reference. Check it before considering removal.',
    unowned: 'Confirm who owns this object before planning cleanup.',
    protected: 'Built-in or system content is protected from routine cleanup.',
    unknown: 'The scan did not have enough evidence to classify this object.',
};

/** Selected cached object only. No graph reconstruction, native reads or writes. */
export function investigationBrief(input: InvestigationBriefInput) {
    const { identity, scan, protection } = input;
    const now = input.now ?? Date.now();
    const supplied = input.object;
    const matched = Boolean(supplied && supplied.objectId === identity.objectId);
    const scopeMismatch = Boolean(matched && scan && supplied!.inventoryScanId && supplied!.inventoryScanId !== scan.scanId);
    const object = matched && scan && !scopeMismatch ? supplied! : null;
    const matchedReview = input.review?.objectId === identity.objectId ? input.review : null;
    const reviewsVerified = input.reviewsVerified !== false;
    const review = matchedReview && !reviewsVerified ? { ...matchedReview, persistenceIssue: 'The saved review library has not been verified; its retained decision is not a current confirmation.' } : matchedReview;
    const comparison = compareReviewEvidence(review, object, scan, now);
    const capturedAt = stamp(scan?.completedAt ?? scan?.startedAt);
    const snapshotRecent = Boolean(capturedAt && evidenceWindowFresh(capturedAt, now));
    let presence = 'not_observed';
    if (object) { presence = 'captured'; }
    else if (!scan || scopeMismatch || supplied && !matched) { presence = 'unavailable'; }
    const validity = object ? usageValidity(object, scan?.scanId, now) : null;
    const usage = object?.usageEvidence;
    let usageLabel = 'Current activity is unknown because the scan could not verify this object.';
    if (validity === 'unsupported') { usageLabel = 'Activity cannot be measured directly for this type. Check what uses it.'; }
    else if (validity === 'not_measured') { usageLabel = 'Activity has not been checked.'; }
    else if (validity && validity !== 'current') { usageLabel = 'The activity results are too old or do not match this scan.'; }
    else if (usage) {
        if (usage.observationCount > 0) { usageLabel = `${usage.observationCount.toLocaleString()} activity records in ${usage.windowDays} days (${usage.coverage} log coverage).`; }
        else if (usage.coverage === 'complete') { usageLabel = 'No activity found in the period checked. The object may still be in use.'; }
        else { usageLabel = 'No activity found, but the logs do not cover the full period.'; }
    }
    const issues: string[] = [];
    if (!reviewsVerified) { issues.push('Saved review status is unverified while the library is loading or unavailable; no missing decision is inferred.'); }
    if (!object) {
        if (scopeMismatch || supplied && !matched) { issues.push('The evidence belongs to a different object or scan.'); }
        else if (scan) { issues.push('This scan did not see the object. It may have been renamed, removed, or hidden from the scan.'); }
        else { issues.push('Scan results are unavailable. A saved decision does not tell us whether the object still exists.'); }
    }
    if (review && comparison.status !== 'current') { issues.push(...comparison.reasons, ...comparison.limitations); }
    if (input.review && !review) { issues.push('The supplied review belongs to another identity; no decision is inferred from it.'); }
    if (scan && !snapshotRecent) { issues.push('The scan is more than seven days old, or its date is unknown.'); }
    if (scan?.retainedBaseline) { issues.push('The newer check did not replace these earlier scan results.'); }
    const scanUnusable = Boolean(scan && (scan.errors.length || !['succeeded', 'partial'].includes(scan.status) || !['complete', 'partial'].includes(scan.analysisStatus)));
    if (scanUnusable) { issues.push('The snapshot reports collection/analysis failure or errors. Inspect scan coverage before interpreting missing evidence.'); }
    if (object) { issues.push(...(object.reviewEvidence?.limitations ?? [])); }
    const coverage = object?.reviewEvidence?.coverage;
    if (object && !coverage) { issues.push('Object-scoped configuration, access and relationship coverage is not recorded in this snapshot.'); }
    if (coverage && coverage.policy !== SHARED_STATIC_POLICY) { issues.push('This snapshot predates the current dependency-coverage policy; expanded coverage has not been verified.'); }
    if (coverage) {
        const areas = [['configuration', 'Configuration'], ['access', 'Access'], ['inbound', 'Incoming relationships'], ['outbound', 'Outgoing relationships']] as const;
        areas.forEach(([key, label]) => {
            if (coverage[key].status !== 'complete') {
                issues.push(`${label} coverage is ${coverage[key].status}; ${coverage[key].reasons[0] ?? 'inspect the captured coverage details'}`);
            }
        });
    }
    if (object?.analysisWarnings?.length) { issues.push(`${object.analysisWarnings.length} captured parser/analysis limitation(s); inspect the source evidence before interpreting missing links.`); }
    if (object && (validity === 'not_measured' || validity && !['current', 'unsupported'].includes(validity) || validity === 'current' && usage?.coverage !== 'complete')) { issues.push(usageLabel); }
    if (object && validity === 'unsupported') { issues.push('Direct activity is not measured for this type. Calling searches or dashboards and external consumers require separate investigation.'); }
    const policyMismatch = Boolean(protection?.policy && protection.policy.app_id !== identity.app);
    let protectionLabel: string | null = null;
    if (policyMismatch) { protectionLabel = 'Retention policy scope cannot be matched to this identity; protection is unverified.'; }
    else if (protection?.conflict) { protectionLabel = 'Saved eligibility conflicts with app retention. Both remain unchanged; resolve protection explicitly before cleanup.'; }
    else if (protection?.status === 'retained') { protectionLabel = 'An app-wide rule protects this object. Your saved decision is separate.'; }
    else if (protection && ['scope_unverified', 'store_unverified'].includes(protection.status)) { protectionLabel = 'App retention protection cannot be verified; absence of protection is not established.'; }
    if (protectionLabel && (policyMismatch || protection?.conflict || protection?.status === 'scope_unverified' || protection?.status === 'store_unverified')) { issues.unshift(protectionLabel); }
    if (object?.protected) { protectionLabel = ['Built-in/system protection applies.', protectionLabel].filter(Boolean).join(' '); }
    const incoming = object ? count(object.inboundReferences) : null;
    const outgoing = object ? count(object.outboundReferences) : null;
    if (object && (incoming === null || outgoing === null)) { issues.push('Captured relationship counts cannot be verified. Unknown counts are not zero links.'); }
    let nextCheck: { action: BriefAction; label: string; reason: string };
    if (!object) { nextCheck = review ? { action: 'changes', label: 'View evidence and changes', reason: 'Check the saved review and what the scan could see.' }
        : { action: 'scan', label: 'Check what the scan could see', reason: 'Check when the scan ran and what it could read.' }; }
    else if (review && ['needs_review', 'cannot_verify'].includes(comparison.status)) { nextCheck = { action: 'changes', label: 'View evidence and changes', reason: 'Check what changed or could not be checked before relying on the saved decision.' }; }
    else if (!reviewsVerified) { nextCheck = { action: 'decision', label: 'View saved review status', reason: 'Check whether the library loaded before assuming there is no saved decision.' }; }
    else if (policyMismatch || protection?.conflict || protection?.status === 'scope_unverified' || protection?.status === 'store_unverified') { nextCheck = { action: 'decision', label: 'View decision and protection', reason: 'Check the review and the rule that may protect this object.' }; }
    else if (!snapshotRecent || scan?.retainedBaseline || scanUnusable) { nextCheck = { action: 'scan', label: 'Check the scan date and warnings', reason: 'Before using these results, check whether the scan is recent and complete.' }; }
    else if (validity && !['current', 'unsupported'].includes(validity) || validity === 'current' && usage?.coverage !== 'complete') { nextCheck = { action: 'usage', label: 'View usage evidence', reason: 'Check the dates and coverage before drawing a conclusion about activity.' }; }
    else if (!coverage || coverage.policy !== SHARED_STATIC_POLICY || Object.values(coverage).some(area => typeof area === 'object' && area.status !== 'complete') || object.analysisWarnings?.length || object.reviewEvidence?.limitations.length || incoming === null || outgoing === null) { nextCheck = { action: 'coverage', label: 'View dependency evidence', reason: 'Check what the scan could read and what links it might have missed.' }; }
    else { nextCheck = { action: 'relationships', label: 'Show all links for this object', reason: 'See the links this scan found, without filters. The links do not show what actually ran.' }; }
    const allIssues = [...new Set(issues)];
    const evidenceStatus = !reviewsVerified && !review ? 'cannot_verify' : comparison.status;
    let stageLabel = reviewsVerified ? 'No saved decision' : 'Unknown — library not verified';
    if (review) { stageLabel = reviewStageOptions.find(row => row.value === review.stage)?.label ?? 'Unknown saved stage'; }
    let ageState = 'unavailable';
    if (scan) { ageState = snapshotRecent ? 'recent' : 'historical_or_invalid'; }
    return {
        version: 1 as const,
        asOf: Number.isFinite(now) && Math.abs(now) <= 8640000000000000 ? new Date(now).toISOString() : null,
        object: { objectId: identity.objectId, name: identity.name, objectType: identity.objectType, app: identity.app, presence, healthStatus: object?.healthStatus ?? null },
        snapshot: { scanId: scan?.scanId ?? null, capturedAt, ageState, retainedBaseline: Boolean(scan?.retainedBaseline), globalWarningCount: scan?.warningCount ?? null },
        decision: { stage: review?.stage ?? null, label: `${review?.removed ? 'Archived — ' : ''}${stageLabel}`, archived: Boolean(review?.removed), verified: reviewsVerified, evidenceStatus, evidenceLabel: reviewValidityLabels[evidenceStatus] },
        why: { summary: object ? whyLabels[object.healthStatus] : 'The app can show the selected identity but cannot confirm its current state.', recordedReason: object?.evidence[0] ? compact(object.evidence[0]) : null },
        known: { incoming, outgoing, usageValidity: validity, usageLabel, usageWindowEnded: usage?.windowEnd ?? null },
        uncertainty: { count: allIssues.length, summaries: allIssues.slice(0, BRIEF_REASON_LIMIT).map(compact), moreAvailable: allIssues.length > BRIEF_REASON_LIMIT || allIssues.some(row => row.length > BRIEF_TEXT_LIMIT), preview: allIssues.length ? compact(allIssues[0]) : 'No additional issue recorded in these captured checks; runtime and external consumers remain unverified.' },
        protection: protectionLabel,
        nextCheck,
        limitation: BRIEF_LIMITATION,
    };
}
export type InvestigationBriefReport = ReturnType<typeof investigationBrief>;

export function investigationBriefCsv(report: InvestigationBriefReport) {
    return {
        columns: ['Summary version', 'Summary as of', 'Object ID', 'Name', 'Type', 'App', 'Current presence', 'Captured health status', 'Snapshot scan ID', 'Snapshot captured', 'Snapshot age state', 'Retained baseline', 'Environment-wide collector warnings', 'Saved decision stage', 'Saved decision', 'Archived decision', 'Review library verified', 'Evidence status', 'Evidence status label', 'Why review', 'Recorded reason summary', 'Captured incoming links', 'Captured outgoing links', 'Usage validity', 'Usage summary', 'Usage window ended', 'Protection', 'Uncertainty count', 'Uncertainty preview', 'Uncertainty summaries', 'More evidence available', 'Next check', 'Next check action', 'Next check reason', 'Summary limitation'],
        rows: [[report.version, report.asOf, report.object.objectId, report.object.name, report.object.objectType, report.object.app, report.object.presence, report.object.healthStatus, report.snapshot.scanId, report.snapshot.capturedAt, report.snapshot.ageState, report.snapshot.retainedBaseline, report.snapshot.globalWarningCount, report.decision.stage, report.decision.label, report.decision.archived, report.decision.verified, report.decision.evidenceStatus, report.decision.evidenceLabel, report.why.summary, report.why.recordedReason, report.known.incoming, report.known.outgoing, report.known.usageValidity, report.known.usageLabel, report.known.usageWindowEnded, report.protection, report.uncertainty.count, report.uncertainty.preview, JSON.stringify(report.uncertainty.summaries), report.uncertainty.moreAvailable, report.nextCheck.label, report.nextCheck.action, report.nextCheck.reason, report.limitation]],
    };
}
