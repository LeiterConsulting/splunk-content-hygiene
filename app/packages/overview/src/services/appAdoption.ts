import type { ContentObject, ScanSummary, UsageWindowDays } from '../types';
import type { ActivityReport } from './activity';
import type { UsageCatalog } from './userUsage';
import { hourlyDetail } from './usageCoverage';

const day = 86400;
const periodDays = { 30: 14, 90: 42, 180: 84 };

// The scan status covers every collector. Reconcile the dashboard collector
// independently, including the intentional exclusion of private views. Older
// snapshots without a native count cannot establish complete coverage.
export function dashboardInventoryVerified(scan: ScanSummary, objects: ContentObject[]) {
    const shared = scan.collectorCounts.dashboards;
    const native = scan.collectorNativeCounts?.dashboards;
    if (scan.scanType !== 'full' || !['succeeded', 'partial'].includes(scan.status) ||
        !['complete', 'partial'].includes(scan.analysisStatus) || scan.errors.length ||
        !Number.isFinite(Date.parse(scan.completedAt ?? '')) || scan.warningCount !== scan.warnings.length ||
        !Number.isSafeInteger(native) || native !== scan.collectorTotals.dashboards ||
        !Number.isSafeInteger(shared) || shared <= 0) { return false; }
    const warnings = scan.warnings.filter(message => message.startsWith('Dashboards:'));
    const excluded = warnings.length === 0 ? 0 : Number(warnings[0].match(
        /^Dashboards: ([1-9]\d*) private object\(s\) excluded from the shared hygiene inventory\.$/,
    )?.[1]);
    const dashboards = objects.filter(object => object.objectType === 'Dashboard');
    return warnings.length <= 1 && native === shared + excluded && dashboards.length === shared &&
        dashboards.every(object => object.inventoryScanId === scan.scanId);
}

function adoptionWindow(end: number, days: UsageWindowDays) {
    // Adjacent whole weeks have the same weekday mix. Never compare a partial UTC day.
    const stop = Math.floor(end / day) * day;
    const length = periodDays[days] * day;
    return { start: stop - 2 * length, split: stop - length, stop, days: periodDays[days] };
}

interface Period {
    accounts: number;
    dashboards: number;
    requests: number;
}

export type AppAdoption = { reasons: string[] } | {
    window: ReturnType<typeof adoptionWindow>;
    earlier: Period;
    recent: Period;
    returning: number;
};

// Reuse verified dashboard rows during the live read. No account or dashboard
// identifiers leave this calculation. Jobs and directory membership are unrelated.
export function compareDashboardUse(report: ActivityReport, catalog: UsageCatalog | null | undefined,
    index: ReadonlyMap<string, { object: ContentObject; since: number } | null>, omitted: number, verified: boolean): AppAdoption {
    const window = adoptionWindow(report.end, report.days);
    const reasons: string[] = [];
    const web = report.sources.filter(s => s.stream === 'dashboard_view');
    if (web.length !== 1 || web[0].coverage !== 'complete' || window.start < report.start) {
        const detail = hourlyDetail(new Date(report.start * 1000).toISOString(), new Date(report.end * 1000).toISOString(), web[0]?.hours);
        reasons.push(`Web activity is incomplete or unverified. ${detail}. Check hourly coverage, retention and search limits.`);
    }
    // The activity index has already checked native identity, owner, sharing,
    // private shadows and update equality. Also require proof of continuity
    // for dashboards with no observed requests, and no extra live dashboards.
    const shared = catalog?.filter(row => row.app === report.apps[0] && ['app', 'global'].includes(row.sharing));
    if (!verified || report.apps.length !== 1) {
        reasons.push('The saved dashboard inventory could not be verified. Check dashboard coverage in the full scan.');
    } else if (!shared) {
        reasons.push('The live dashboard list was unavailable. Check catalog access.');
    } else if (!index.size && !shared.length) {
        reasons.push('No shared dashboards were found for this app.');
    } else {
        let unmatched = shared.length !== index.size;
        let undated = false;
        let changed = false;
        shared.forEach(row => {
            const match = index.get(JSON.stringify([row.app, row.name]));
            if (!match) { unmatched = true; return; }
            const saved = Date.parse(match.object.updated ?? '');
            const live = Date.parse(row.updated ?? '');
            if (!(saved >= Date.UTC(1971, 0) && live >= Date.UTC(1971, 0))) { undated = true; }
            else if (match.since > window.start || live !== saved || saved > Date.parse(report.scanCompleted ?? '')) { changed = true; }
        });
        if (unmatched) { reasons.push('Some shared dashboards no longer match the scan or have ambiguous names. Check the live dashboard list.'); }
        if (undated) { reasons.push('Some dashboards have no usable modification date. Their history cannot be verified.'); }
        if (changed) { reasons.push('Some dashboard versions do not cover both periods. Try a shorter window.'); }
    }
    if (omitted) {
        reasons.push(`Dashboard rows withheld: ${omitted.toLocaleString()}. Check coverage for unmatched or ambiguous requests.`);
    }
    if (reasons.length) { return { reasons }; }
    const period = (start: number, end: number) => {
        const accounts = new Set<string>();
        const dashboards = new Set<string>();
        let requests = 0;
        report.rows.forEach(row => {
            if (row.kind !== 'dashboard_requests' || row.app !== report.apps[0] || row.day < start || row.day >= end) { return; }
            accounts.add(row.account);
            dashboards.add(row.objectId);
            requests += row.hits;
        });
        return { accounts, summary: { accounts: accounts.size, dashboards: dashboards.size, requests } };
    };
    const earlier = period(window.start, window.split);
    const recent = period(window.split, window.stop);
    if (![earlier.summary.requests, recent.summary.requests].every(Number.isSafeInteger)) {
        return { reasons: ['Request counts exceed the supported range. Try a shorter window.'] };
    }
    return { window, earlier: earlier.summary, recent: recent.summary,
        returning: [...recent.accounts].filter(account => earlier.accounts.has(account)).length };
}
