import type { UsageActivityKind, UsageCoverage, UsageEvidence } from '../types';

const HOUR = 3600000;

// Legacy audit can auto-extract savedsearch_name from the SPL being audited.
// An assignment inside that text is not independent evidence of a named job.
// Do not let an investigation manufacture another observation of its target.
export const auditNameGuard = `| where sourcetype="scheduler" OR (mvcount(savedsearch_name)=1 AND NOT match(coalesce(mvjoin(search," "),""),"(?i)savedsearch_name[[:space:]]*="))`;

// Count only whole clock hours inside the exact search interval. Check the
// two boundaries separately. A quiet hour is a limitation, not a diagnosis.
export function expectedHours(start: string, end: string): number {
    return Math.floor(Date.parse(end) / HOUR) - Math.ceil(Date.parse(start) / HOUR);
}

export function readHours(value: unknown): number | null {
    if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+$/.test(value))) { return null; }
    const hours = Number(value);
    return Number.isSafeInteger(hours) && hours >= 0 ? hours : null;
}

export function hourlyDetail(start: string, end: string, hours?: number | null): string {
    const expected = expectedHours(start, end);
    return hours == null || !(expected > 0) || hours > expected ? 'Hourly coverage not verified' :
        `Source events in ${hours.toLocaleString()} of ${expected.toLocaleString()} full hours`;
}

export function sourceCoverageForWindow(
    events: number, first: string | null, last: string | null,
    start: string, end: string, hours?: number | null,
): UsageCoverage {
    if (!(events > 0)) { return 'unavailable'; }
    const from = Date.parse(start);
    const to = Date.parse(end);
    const earliest = Date.parse(first ?? '');
    const latest = Date.parse(last ?? '');
    if (![30, 90, 180].includes((to - from) / 86400000) ||
        !Number.isSafeInteger(events) || hours == null || hours !== expectedHours(start, end) || events < hours ||
        !(from <= earliest && earliest < from + HOUR && latest >= to - HOUR && latest < to)) {
        return 'partial';
    }
    return 'complete';
}

export function validObservation(usage: UsageEvidence): boolean {
    const seen = Date.parse(usage.lastObserved ?? '');
    return Number.isSafeInteger(usage.observationCount) && usage.observationCount > 0 &&
        seen >= Date.parse(usage.windowStart) && seen < Date.parse(usage.windowEnd);
}

export function contradictory(usage: UsageEvidence): boolean {
    const { observationCount: count, successfulCount: ok, failedCount: failed, skippedCount: skipped } = usage;
    return usage.attribution === 'conflict' ||
        ![count, ok, failed, skipped].every(n => Number.isSafeInteger(n) && n >= 0) ||
        ok + failed + skipped > count ||
        (count === 0 && Boolean(usage.lastObserved)) || (ok === 0 && Boolean(usage.lastSuccessful)) ||
        Boolean(usage.lastSuccessful && !(Date.parse(usage.lastSuccessful) >= Date.parse(usage.windowStart) &&
            Date.parse(usage.lastSuccessful) <= Date.parse(usage.lastObserved ?? '')));
}

export function successfulObservation(usage: UsageEvidence): string | null {
    if (usage.attribution !== 'verified' || !validObservation(usage) || contradictory(usage) ||
        usage.coverage === 'unavailable' || !usage.successfulCount) { return null; }
    // A later failure must not make an older success look recent.
    return usage.lastSuccessful ?? (usage.successfulCount === usage.observationCount ? usage.lastObserved : null);
}

export function hasCompleteUsageWindow(usage?: UsageEvidence | null): usage is UsageEvidence & { coverage: 'complete' } {
    return Boolean(usage && usage.attribution === 'verified' && !contradictory(usage) && usage.coverage === 'complete' &&
        Date.parse(usage.windowEnd) - Date.parse(usage.windowStart) === usage.windowDays * 86400000 &&
        sourceCoverageForWindow(usage.sourceEventCount, usage.coverageStart, usage.coverageEnd,
            usage.windowStart, usage.windowEnd, usage.coveredHours) === 'complete' &&
        (validObservation(usage) || (usage.observationCount === 0 && !usage.lastObserved &&
            !usage.successfulCount && !usage.failedCount && !usage.skippedCount)));
}

export function coverageSearch(kind: UsageActivityKind | 'scheduler', start: number, end: number): string {
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start <= 0 ||
        ![30, 90, 180].includes((end - start) / 86400)) { throw new Error('Invalid usage interval.'); }
    const source = {
        dashboard_view: 'index=_internal sourcetype=splunk_web_access',
        saved_search_execution: 'index=_audit sourcetype=audittrail',
        scheduler: 'index=_internal sourcetype=scheduler',
    }[kind];
    return `| tstats count min(_time) AS first max(_time) AS last WHERE ${source} earliest=${start} latest=${end} BY _time span=1h
| stats sum(count) as events min(first) as first max(last) as last dc(eval(if(_time>=${start} AND _time+3600<=${end} AND count>0,_time,null()))) as hours`;
}
