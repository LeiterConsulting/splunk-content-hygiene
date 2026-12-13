import { contradictory, hasCompleteUsageWindow, sourceCoverageForWindow, successfulObservation, validObservation } from './usageCoverage';
import { inventoryOwner, UsageCatalog } from './userUsage';
import {
    ContentFinding,
    ContentObject,
    UsageActivityKind,
    UsageCoverage,
    UsageEvidence,
    UsageSourceSummary,
    UsageWindowDays,
} from '../types';

export const SEARCH_AUDIT_SOURCE_ID = 'search_audit';
export const DASHBOARD_ACCESS_SOURCE_ID = 'dashboard_access';

export { sourceCoverageForWindow } from './usageCoverage';

export interface UsageActivityAggregate {
    app: string;
    name: string;
    user: string | null;
    observationCount: number;
    successfulCount: number;
    failedCount: number;
    skippedCount: number;
    lastObserved: string | null;
    lastSuccessful?: string | null;
    conflict?: boolean;
}

export interface CollectedUsageSource {
    summary: UsageSourceSummary;
    activities: UsageActivityAggregate[];
    /** A transient native catalog, never part of the persisted summary. */
    catalog: UsageCatalog | null;
}

export interface BuiltUsageEvidence {
    records: Array<{ objectId: string; usage: UsageEvidence }>;
    sources: UsageSourceSummary[];
    warnings: string[];
}

export type UsageEvidenceState =
    | 'observed'
    | 'attempted'
    | 'conflict'
    | 'unverified'
    | 'no_observations_complete'
    | 'partial'
    | 'unavailable'
    | 'not_measured'
    | 'historical'
    | 'unsupported';

export const EVIDENCE_MAX_AGE_DAYS = 7;
export type UsageValidity =
    'current' | 'historical' | 'modified' | 'expired' | 'not_measured' | 'unsupported';

export function evidenceWindowFresh(windowEnd: string, now = Date.now()): boolean {
    const end = Date.parse(windowEnd);
    return (
        Number.isFinite(end) && end <= now + 300000 && now - end <= EVIDENCE_MAX_AGE_DAYS * 86400000
    );
}

/** One policy for classification, filtering, exports, and planning. */
export function usageValidity(
    contentObject: ContentObject,
    inventoryScanId = contentObject.inventoryScanId,
    now = Date.now(),
): UsageValidity {
    if (!usageSourceForObject(contentObject)) {
        return 'unsupported';
    }
    const usage = contentObject.usageEvidence;
    if (!usage) {
        return 'not_measured';
    }
    if (inventoryScanId && usage.inventoryScanId !== inventoryScanId) {
        return 'historical';
    }
    if (contentObject.updated && Date.parse(contentObject.updated) > Date.parse(usage.windowEnd)) {
        return 'modified';
    }
    if (!evidenceWindowFresh(usage.windowEnd, now)) {
        return 'expired';
    }
    return 'current';
}

function timestamp(value: string | null): number | null {
    if (!value) {
        return null;
    }
    const parsed = new Date(value).getTime();
    return Number.isFinite(parsed) ? parsed : null;
}

function unique(values: string[]): string[] {
    return Array.from(new Set(values));
}

function normalizedIdentity(app: string, name: string): string {
    return JSON.stringify([app.trim().toLowerCase(), name.trim().toLowerCase()]);
}

export function usageSourceForObject(contentObject: ContentObject): {
    sourceId: string;
    sourceLabel: string;
    activityKind: UsageActivityKind;
} | null {
    if (
        contentObject.objectType === 'Saved Search' ||
        contentObject.objectType === 'Report' ||
        contentObject.objectType === 'Alert'
    ) {
        return {
            sourceId: SEARCH_AUDIT_SOURCE_ID,
            sourceLabel: 'Splunk search audit',
            activityKind: 'saved_search_execution',
        };
    }
    if (contentObject.objectType === 'Dashboard') {
        return {
            sourceId: DASHBOARD_ACCESS_SOURCE_ID,
            sourceLabel: 'Splunk Web access log',
            activityKind: 'dashboard_view',
        };
    }
    return null;
}

export function checkedSource(summary: UsageSourceSummary, start: string, end: string): UsageSourceSummary {
    if (summary.coverage !== 'complete') { return summary; }
    const measured = sourceCoverageForWindow(summary.sourceEventCount, summary.coverageStart,
        summary.coverageEnd, start, end, summary.coveredHours);
    if (measured === 'complete' && !summary.truncated) { return summary; }
    return { ...summary, coverage: 'partial', warning: [summary.warning,
        'Hourly coverage was not verified for the full window. Run a new usage check.'].filter(Boolean).join(' ') };
}

type Attribution = NonNullable<UsageEvidence['attribution']>;
const exported = (item: { sharing: string | null }): boolean => item.sharing === 'global' || item.sharing === 'system';

// A whole visible catalog is needed even for a zero. A private shadow is
// deliberately absent from the saved inventory, and global names can run
// in a different app. Never write private catalog names or owners to KV.
function identityCheck(catalog: UsageCatalog | null): (item: ContentObject) => Attribution {
    const local = new Map<string, UsageCatalog>();
    const globals = new Map<string, UsageCatalog>();
    catalog?.forEach(entry => {
        const key = normalizedIdentity(entry.app, entry.name);
        const entries = local.get(key) ?? [];
        entries.push(entry);
        local.set(key, entries);
        if (exported(entry)) {
            const name = normalizedIdentity('', entry.name);
            const names = globals.get(name) ?? [];
            names.push(entry);
            globals.set(name, names);
        }
    });
    return item => {
        const entries = local.get(normalizedIdentity(item.app, item.canonicalName)) ?? [];
        const exports = globals.get(normalizedIdentity('', item.canonicalName)) ?? [];
        const match = entries[0];
        if (!match) { return 'unverified'; }
        if (entries.length !== 1 || exports.some(entry => entry !== match) ||
            match.name !== item.canonicalName || item.app !== match.app || match.sharing !== item.sharing ||
            inventoryOwner(match.owner) !== item.owner ||
            (item.sharing !== 'user' && !exported(item) && item.sharing !== 'app')) { return 'conflict'; }
        // Splunk emits the Unix epoch for many bundled definitions. Inventory
        // stores that sentinel as absent; it is not a post-scan modification.
        const updated = Date.parse(match.updated ?? '') === 0 ? null : match.updated;
        if ((item.updated || updated) && Date.parse(updated ?? '') !== Date.parse(item.updated ?? '')) { return 'unverified'; }
        return 'verified';
    };
}

function selectActivityObject(candidates: ContentObject[], activity: UsageActivityAggregate): ContentObject | null {
    if (candidates.length !== 1 || !activity.app || activity.app === 'unknown') { return null; }
    const item = candidates[0];
    return item.app === activity.app && item.canonicalName === activity.name && item.sharing !== 'user' ? item : null;
}

// Older saved windows have no hourly counts. Interpret them conservatively
// in memory without rewriting their records, review baselines or decisions.
function checkedUsage(usage: UsageEvidence): UsageEvidence {
    if (contradictory(usage)) {
        return { ...usage, attribution: 'conflict', coverage: 'partial',
            evidence: ['Activity could not be matched reliably. Check other apps, private copies and job outcomes.'] };
    }
    if (usage.attribution !== 'verified') {
        return { ...usage, attribution: 'unverified', coverage: usage.coverage === 'unavailable' ? 'unavailable' : 'partial',
            evidence: ['Object identity was not verified. Keep the reported counts as context and run a fresh usage check.'] };
    }
    if (usage.observationCount > 0 && !validObservation(usage)) {
        return { ...usage, lastObserved: null, coverage: 'partial',
            evidence: ['Activity was reported, but its time could not be verified. Do not infer inactivity.'] };
    }
    if (usage.coverage === 'complete' && !hasCompleteUsageWindow(usage)) {
        return { ...usage, coverage: 'partial', evidence: [
            'The saved check does not verify the full window. Run a new usage check before inferring inactivity.',
        ] };
    }
    return usage;
}

function observationEvidence(
    activityKind: UsageActivityKind,
    observationCount: number,
    windowDays: UsageWindowDays,
    lastObserved: string | null,
): string {
    let noun = 'saved-search audit records';
    if (activityKind === 'dashboard_view') {
        noun = observationCount === 1 ? 'dashboard access' : 'dashboard accesses';
    } else if (observationCount === 1) {
        noun = 'saved-search audit record';
    }
    return `Observed ${observationCount.toLocaleString()} ${noun} during the ${windowDays}-day evidence window${
        lastObserved ? `; the latest was ${lastObserved}` : ''
    }`;
}

function noObservationEvidence(
    activityKind: UsageActivityKind,
    coverage: UsageCoverage,
    windowDays: UsageWindowDays,
): string {
    const activity =
        activityKind === 'dashboard_view' ? 'dashboard access' : 'saved-search execution';
    if (coverage === 'complete') {
        return `No ${activity} was observed in ${windowDays} days with hourly checks passed; this is evidence for review, not proof that the object is unused`;
    }
    if (coverage === 'partial') {
        return `No ${activity} was observed, but the ${windowDays}-day source window is only partially covered`;
    }
    return `No ${activity} conclusion is available because the telemetry source could not establish coverage`;
}

export function buildUsageEvidence(
    objects: ContentObject[],
    usageRunId: string,
    inventoryScanId: string,
    windowDays: UsageWindowDays,
    windowStart: string,
    windowEnd: string,
    collectedSources: CollectedUsageSource[],
): BuiltUsageEvidence {
    const eligibleBySourceAndIdentity = new Map<string, ContentObject[]>();
    const byName = new Map<string, ContentObject[]>();
    const globals = new Map<string, ContentObject[]>();
    const checks = new Map(collectedSources.map(source => [source.summary.sourceId, identityCheck(source.catalog)]));
    const identities = new Map<string, Attribution>();
    objects.forEach((storedObject) => {
        const contentObject = storedObject;
        const source = usageSourceForObject(contentObject);
        if (!source) {
            return;
        }
        const key = `${source.sourceId}::${normalizedIdentity(
            contentObject.app,
            contentObject.canonicalName,
        )}`;
        const existing = eligibleBySourceAndIdentity.get(key) ?? [];
        existing.push(contentObject);
        eligibleBySourceAndIdentity.set(key, existing);
        const nameKey = normalizedIdentity(source.sourceId, contentObject.canonicalName);
        const names = byName.get(nameKey) ?? [];
        names.push(contentObject);
        byName.set(nameKey, names);
        if (exported(contentObject)) {
            const exportedNames = globals.get(nameKey) ?? [];
            exportedNames.push(contentObject);
            globals.set(nameKey, exportedNames);
        }
        identities.set(contentObject.objectId, checks.get(source.sourceId)?.(contentObject) ?? 'unverified');
    });

    const activityByObject = new Map<string, UsageActivityAggregate>();
    const matchedObjectIdsBySource = new Map<string, Set<string>>();
    const ambiguousObjects = new Set<string>();
    const invalidTimes = new Set<string>();
    const ambiguousCounts = new Map<string, number>();

    collectedSources.forEach((source) => {
        source.activities.forEach((activity) => {
            const key = `${source.summary.sourceId}::${normalizedIdentity(
                activity.app,
                activity.name,
            )}`;
            const nameKey = normalizedIdentity(source.summary.sourceId, activity.name);
            const candidates = !activity.app || activity.app === 'unknown'
                ? byName.get(nameKey) ?? []
                : [...new Set([...(eligibleBySourceAndIdentity.get(key) ?? []), ...(globals.get(nameKey) ?? [])])];
            const match = selectActivityObject(candidates, activity);
            if (!match || activity.conflict || identities.get(match.objectId) !== 'verified') {
                candidates.forEach(item => {
                    if (!match || activity.conflict || identities.get(item.objectId) === 'conflict') {
                        ambiguousObjects.add(item.objectId);
                    }
                });
                ambiguousCounts.set(
                    source.summary.sourceId,
                    (ambiguousCounts.get(source.summary.sourceId) ?? 0) + 1,
                );
                return;
            }
            const seen = Date.parse(activity.lastObserved ?? '');
            if (!(seen >= Date.parse(windowStart) && seen < Date.parse(windowEnd))) {
                invalidTimes.add(match.objectId);
            }
            const previous = activityByObject.get(match.objectId);
            activityByObject.set(match.objectId, {
                app: match.app,
                name: match.canonicalName,
                user: null,
                observationCount: (previous?.observationCount ?? 0) + activity.observationCount,
                successfulCount: (previous?.successfulCount ?? 0) + activity.successfulCount,
                failedCount: (previous?.failedCount ?? 0) + activity.failedCount,
                skippedCount: (previous?.skippedCount ?? 0) + activity.skippedCount,
                lastSuccessful: [previous?.lastSuccessful, activity.lastSuccessful]
                    .filter((date): date is string => Boolean(date)).sort().pop() ?? null,
                lastObserved:
                    !previous?.lastObserved ||
                    (activity.lastObserved && activity.lastObserved > previous.lastObserved)
                        ? activity.lastObserved
                        : previous.lastObserved,
            });
            const matched =
                matchedObjectIdsBySource.get(source.summary.sourceId) ?? new Set<string>();
            matched.add(match.objectId);
            matchedObjectIdsBySource.set(source.summary.sourceId, matched);
        });
    });

    const sources = collectedSources.map((source) => {
        const checked = checkedSource(source.summary, windowStart, windowEnd);
        const ambiguous = ambiguousCounts.get(source.summary.sourceId) ?? 0;
        const warningParts = [
            checked.warning,
            !source.catalog && checked.coverage !== 'unavailable' ? 'Object identities could not be verified. Check catalog visibility before interpreting activity.' : null,
            ambiguous > 0
                ? `${ambiguous.toLocaleString()} activity row${
                      ambiguous === 1 ? '' : 's'
                  } could not be mapped uniquely to an inventory object.`
                : null,
        ].filter((value): value is string => Boolean(value));
        return {
            ...checked,
            matchedObjectCount: matchedObjectIdsBySource.get(source.summary.sourceId)?.size ?? 0,
            warning: warningParts.length > 0 ? warningParts.join(' ') : null,
        };
    });

    const records = objects.reduce<Array<{ objectId: string; usage: UsageEvidence }>>(
        (builtRecords, contentObject) => {
            const sourceDescriptor = usageSourceForObject(contentObject);
            if (!sourceDescriptor) {
                return builtRecords;
            }
            const summary = sources.find(({ sourceId }) => sourceId === sourceDescriptor.sourceId);
            const activity = activityByObject.get(contentObject.objectId);
            const attribution = ambiguousObjects.has(contentObject.objectId) ? 'conflict' : identities.get(contentObject.objectId) ?? 'unverified';
            const ambiguous = attribution === 'conflict';
            const invalidTime = invalidTimes.has(contentObject.objectId);
            let coverage = summary?.coverage ?? 'unavailable';
            if (coverage === 'complete' && (attribution !== 'verified' || invalidTime)) { coverage = 'partial'; }
            const observationCount = activity?.observationCount ?? 0;
            const evidence = [
                ...(attribution === 'unverified' ? ['The live catalog could not confirm the saved object. Check visibility and compare a fresh inventory.'] : []),
                ...(ambiguous ? ['Activity could not be matched reliably. Check other apps, private copies and job outcomes.'] : []),
                ...(invalidTime ? ['Activity was reported, but its time could not be verified.'] : []),
                ...(attribution === 'verified' ? [observationCount > 0
                    ? observationEvidence(sourceDescriptor.activityKind, observationCount, windowDays, invalidTime ? null : activity?.lastObserved ?? null)
                    : noObservationEvidence(sourceDescriptor.activityKind, coverage, windowDays)] : []),
                `Usage provenance: ${sourceDescriptor.sourceLabel}; requested window ${windowStart} through ${windowEnd}`,
            ];
            if (summary?.coverageStart || summary?.coverageEnd) {
                evidence.push(
                    `Observed source coverage: ${
                        summary.coverageStart ?? 'unknown'
                    } through ${summary.coverageEnd ?? 'unknown'}`,
                );
            }
            builtRecords.push({
                objectId: contentObject.objectId,
                usage: {
                    usageRunId,
                    inventoryScanId,
                    attribution,
                    lastSuccessful: invalidTime ? null : activity?.lastSuccessful ?? null,
                    sourceId: sourceDescriptor.sourceId,
                    sourceLabel: sourceDescriptor.sourceLabel,
                    activityKind: sourceDescriptor.activityKind,
                    windowDays,
                    windowStart,
                    windowEnd,
                    coverage,
                    coverageStart: summary?.coverageStart ?? null,
                    coverageEnd: summary?.coverageEnd ?? null,
                    coveredHours: summary?.coveredHours ?? null,
                    sourceEventCount: summary?.sourceEventCount ?? 0,
                    observationCount,
                    successfulCount: activity?.successfulCount ?? 0,
                    failedCount: activity?.failedCount ?? 0,
                    skippedCount: activity?.skippedCount ?? 0,
                    lastObserved: invalidTime ? null : activity?.lastObserved ?? null,
                    evidence,
                },
            });
            return builtRecords;
        },
        [],
    );

    return {
        records,
        sources,
        warnings: sources.reduce<string[]>((sourceWarnings, source) => {
            if (source.warning) {
                sourceWarnings.push(`${source.label}: ${source.warning}`);
            }
            return sourceWarnings;
        }, []),
    };
}

function daysBetween(later: string, earlier: string): number | null {
    const laterTime = timestamp(later);
    const earlierTime = timestamp(earlier);
    if (laterTime === null || earlierTime === null) {
        return null;
    }
    return Math.max(0, Math.floor((laterTime - earlierTime) / 86400000));
}

function usageFinding(
    contentObject: ContentObject,
    usage: UsageEvidence,
    abandonmentConfidence: number,
    scheduledGap: boolean,
): ContentFinding {
    const reasons = [
        usage.evidence[0],
        scheduledGap
            ? 'The object is enabled and scheduled but no execution was observed in the complete telemetry window'
            : 'No inbound relationships were produced by the supported parsers',
        'Owner confirmation is still required; absence of observed activity is not proof of safe removal',
    ];
    return {
        findingId: `usage-no-observation::${contentObject.objectId}`,
        objectId: contentObject.objectId,
        findingType: 'needs_review',
        abandonmentConfidence,
        removalImpact: contentObject.removalImpact,
        reasons,
        suggestedAction: scheduledGap
            ? 'Validate the schedule, execution permissions, and scheduler health before considering cleanup'
            : 'Confirm intent with the owner and review usage and dependency evidence before any separate cleanup action',
        createdAt: usage.windowEnd,
    };
}

export function applyUsageEvidence(
    inputObjects: ContentObject[],
    inputFindings: ContentFinding[],
    evidenceRecords: Array<{ objectId: string; usage: UsageEvidence }>,
    currentInventoryScanId: string,
    now = Date.now(),
): { objects: ContentObject[]; findings: ContentFinding[] } {
    const usageByObject = new Map<string, UsageEvidence>();
    evidenceRecords.forEach(({ objectId, usage }) => {
        const prior = usageByObject.get(objectId);
        usageByObject.set(objectId, checkedUsage(prior ? { ...prior, attribution: 'conflict' } : usage));
    });
    const objects = inputObjects.map((contentObject) => ({
        ...contentObject,
        evidence: [...contentObject.evidence],
        usageEvidence: usageByObject.get(contentObject.objectId) ?? null,
        inventoryScanId: currentInventoryScanId,
    }));
    let findings = inputFindings.filter(
        (finding) => !finding.findingId.startsWith('usage-no-observation::'),
    );

    objects.forEach((storedObject) => {
        const contentObject = storedObject;
        const usage = contentObject.usageEvidence;
        if (!usage) {
            return;
        }
        contentObject.evidence = unique([...contentObject.evidence, ...usage.evidence]);
        contentObject.lastUsed = null;
        // A configuration-only label (enabled schedule or disabled with no
        // callers) cannot stand in for use or non-use once we show telemetry.
        if (!contentObject.protected && ['active', 'dormant'].includes(contentObject.healthStatus)) {
            contentObject.healthStatus = 'unknown';
        }

        if (usageValidity(contentObject, currentInventoryScanId, now) !== 'current') {
            contentObject.evidence = unique([
                ...contentObject.evidence,
                'Usage evidence predates the current object snapshot or its latest modification, or has expired; it cannot change current classification or readiness',
            ]);
            return;
        }

        const assessment = assessUsage(contentObject, currentInventoryScanId, now);
        if (assessment.state === 'observed') { contentObject.lastUsed = successfulObservation(usage); }
        // Retain observed evidence, but protected resources have no cleanup score.
        if (contentObject.protected) {
            return;
        }

        if (assessment.state === 'conflict' || assessment.state === 'unverified' ||
            assessment.state === 'attempted' || (usage.observationCount > 0 && !contentObject.lastUsed)) {
            if (contentObject.healthStatus === 'unknown') {
                contentObject.suggestedAction = assessment.next;
            }
            return;
        }
        if (contentObject.lastUsed) {
            const ageDays = daysBetween(usage.windowEnd, contentObject.lastUsed);
            const confidenceCeiling = ageDays !== null && ageDays <= 30 ? 5 : 20;
            contentObject.abandonmentConfidence = Math.min(
                contentObject.abandonmentConfidence ?? 100,
                confidenceCeiling,
            );
            if (contentObject.healthStatus === 'unknown') {
                contentObject.healthStatus = 'active';
                findings = findings.filter(
                    (finding) =>
                        finding.objectId !== contentObject.objectId ||
                        finding.findingType !== 'needs_review',
                );
            }
            contentObject.suggestedAction =
                'Review the observed activity and retain the object unless a separate investigation establishes a supported replacement or retirement plan';
            return;
        }

        if (assessment.state !== 'no_observations_complete') {
            return;
        }

        const scheduledGap = contentObject.scheduled === true && contentObject.enabled !== false;
        if (
            !contentObject.protected &&
            contentObject.healthStatus !== 'broken' &&
            contentObject.healthStatus !== 'unowned' &&
            !scheduledGap
        ) {
            contentObject.healthStatus = 'dormant';
        }
        const evidenceConfidence = Math.min(80, 50 + Math.round(usage.windowDays / 6));
        contentObject.abandonmentConfidence = Math.max(
            contentObject.abandonmentConfidence ?? 0,
            evidenceConfidence,
        );
        if (
            !contentObject.protected &&
            contentObject.healthStatus !== 'broken' &&
            contentObject.healthStatus !== 'unowned' &&
            (scheduledGap || contentObject.inboundReferences === 0)
        ) {
            findings = findings.filter(
                (finding) =>
                    finding.objectId !== contentObject.objectId ||
                    finding.findingType !== 'needs_review',
            );
            const finding = usageFinding(
                contentObject,
                usage,
                contentObject.abandonmentConfidence,
                scheduledGap,
            );
            findings.push(finding);
            contentObject.suggestedAction = finding.suggestedAction;
        }
    });

    return { objects, findings };
}

export function usageEvidenceState(item: ContentObject): UsageEvidenceState {
    return stateForWindow(item);
}

function stateForWindow(contentObject: ContentObject,
    inventoryScanId = contentObject.inventoryScanId, now = Date.now()): UsageEvidenceState {
    const usage = contentObject.usageEvidence;
    const validity = usageValidity(contentObject, inventoryScanId, now);
    if (validity === 'unsupported') { return 'unsupported'; }
    if (!usage) { return 'not_measured'; }
    if (validity !== 'current') { return 'historical'; }
    const source = usageSourceForObject(contentObject);
    if (contradictory(usage) || source?.activityKind !== usage.activityKind || source.sourceId !== usage.sourceId) { return 'conflict'; }
    if (usage.coverage === 'unavailable') { return 'unavailable'; }
    if (usage.attribution !== 'verified') { return 'unverified'; }
    if (usage.observationCount > 0) {
        if (!validObservation(usage)) { return 'partial'; }
        if (successfulObservation(usage)) { return 'observed'; }
        return usage.successfulCount > 0 ? 'partial' : 'attempted';
    }
    return hasCompleteUsageWindow(usage) ? 'no_observations_complete' : 'partial';
}

export interface UsageAssessment {
    state: UsageEvidenceState;
    label: string;
    detail: string;
    next: string;
}

/** Shared by the brief, impact report, object panel and exports. A dated
 * observation is independent of how much of the source window we saw. */
export function assessUsage(item: ContentObject, scanId = item.inventoryScanId, now = Date.now()): UsageAssessment {
    const state = stateForWindow(item, scanId, now);
    const answer = (label: string, detail: string, next: string): UsageAssessment => ({ state, label, detail, next });
    const usage = item.usageEvidence;
    if (state === 'unsupported') {
        return answer('Direct measurement unavailable', 'Activity cannot be measured directly for this type.',
            'Check dependent objects and ask the owner. A saved decision cannot verify use.');
    }
    if (!usage) { return answer('Not measured', 'Activity has not been checked.', 'Collect usage evidence in Settings.'); }
    if (state === 'historical') {
        return answer('Not current', 'The activity results are too old or do not match this scan.',
            'Collect a fresh usage window for the current inventory.');
    }
    if (state === 'conflict') {
        return answer('Conflicting evidence', 'The identity or outcome is ambiguous. Do not assume use or inactivity.',
            'Compare the app, sharing, private copies and job outcomes before deciding.');
    }
    if (state === 'unavailable') {
        return answer('Source unavailable', 'The logs could not be checked.', 'Check source visibility and retention.');
    }
    if (state === 'unverified') {
        return answer('Identity not verified', 'This check cannot tie activity to the saved object reliably.',
            'Check catalog visibility and run a fresh usage check against the current inventory.');
    }
    if (state === 'no_observations_complete') {
        return answer('No activity observed', 'Hourly checks passed. No activity was linked to this object. It may still be in use.',
            'Check dependent objects and confirm intent with the owner.');
    }
    if (state === 'partial') {
        const detail = usage.observationCount ? 'Activity was reported, but its time could not be verified.' :
            'The check could not verify the full period. Usage is unknown.';
        return answer('Insufficient evidence', detail, 'Check event times, search limits and log retention before deciding.');
    }
    const counts = `${usage.observationCount.toLocaleString()} activity records in ${usage.windowDays} days`;
    const limits = hasCompleteUsageWindow(usage) ? 'Hourly checks passed.' : 'The log window is limited.';
    if (usage.activityKind === 'dashboard_view') {
        return answer('Dashboard requested', `${counts}. A request does not prove someone read the dashboard. ${limits}`,
            'Confirm continued use with the owner.');
    }
    const unknown = usage.observationCount - usage.successfulCount - usage.failedCount - usage.skippedCount;
    const detail = `${counts}: ${usage.successfulCount} successful, ${usage.failedCount} failed, ${usage.skippedCount} skipped, ${unknown} unknown. ${limits}`;
    if (state === 'attempted') {
        return answer('No verified success', detail, 'Check the scheduler, permissions and job history. Attempts do not confirm successful use.');
    }
    return answer('Successful execution', detail, usage.failedCount || usage.skippedCount ?
        'Investigate failed or skipped runs and confirm the workload with its owner.' :
        'Confirm the workload and replacement plan with the owner. A successful job does not prove human use.');
}

export function usageCoverageLabel(coverage: UsageCoverage): string {
    if (coverage === 'complete') {
        return 'Hourly checks passed';
    }
    if (coverage === 'partial') {
        return 'Partial window';
    }
    return 'Unavailable';
}
