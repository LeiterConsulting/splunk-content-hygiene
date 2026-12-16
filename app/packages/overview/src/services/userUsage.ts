import { auditNameGuard, coverageSearch, readHours, sourceCoverageForWindow } from './usageCoverage';
import type { ContentObject, UsageActivityKind, UsageCoverage, UsageWindowDays, UserUsageReport } from '../types';

export const USER_USAGE_ROW_CAP = 4000;
export const USER_USAGE_APP = /^[A-Za-z0-9][A-Za-z0-9._-]{0,255}$/;
export const userUsageKinds = ['dashboard_view', 'saved_search_execution'] as const;
export type UsageRow = Record<string, unknown>;
export type UsageCatalog = { name: string; app: string; sharing: string; owner: string | null; updated?: string;
    readRoles?: unknown; scheduled?: boolean; disabled?: boolean }[];
export type UsageTelemetry = { results?: UsageRow[]; messages?: Array<{ type?: string }> };
export const inventoryOwner = (owner: string | null): string | null => !owner || ['nobody', 'system'].includes(owner) ? null : owner;

// The catalog includes private shadows and exports. Index once per app/type,
// not once per account or week. Never attach an observation to a newer definition.
export function usageIdentities(app: string, catalog: UsageCatalog, start: number, completedAt: string | null) {
    const names = new Map<string, UsageCatalog>();
    catalog.forEach(entry => {
        if (entry.app !== app && !['global', 'system'].includes(entry.sharing)) { return; }
        const folded = entry.name.toLowerCase();
        const list = names.get(folded) ?? [];
        list.push(entry); names.set(folded, list);
    });
    return (object: ContentObject): number => {
        const matching = names.get(object.canonicalName.toLowerCase()) ?? [];
        const [native] = matching;
        if (object.app !== app || matching.length !== 1 || native.name !== object.canonicalName || native.app !== app ||
            !['app', 'global'].includes(native.sharing) || native.sharing !== object.sharing || inventoryOwner(native.owner) !== object.owner) {
            throw new Error('Current catalog could not verify this exact shared object.');
        }
        const live = native.updated ? Date.parse(native.updated) / 1000 : 0;
        const saved = object.updated ? Date.parse(object.updated) / 1000 : 0;
        const completed = Date.parse(completedAt ?? '') / 1000;
        if (!Number.isFinite(live) || !Number.isFinite(saved) || (saved > 0 && live !== saved) ||
            (live > 0 && !(saved > 0) && !(live <= completed))) {
            throw new Error('The live object no longer matches the saved definition timestamp.');
        }
        return Math.max(start, live, saved);
    };
}

export function userUsageQuery(kind: UsageActivityKind, app: string, start: number, end: number): string {
    if (!USER_USAGE_APP.test(app)) { throw new Error('Unsupported app identifier.'); }
    const scope = JSON.stringify(app);
    // Constrain by app before aggregating. The only values returned are named
    // counts and timestamps; no SPL, network addresses, session IDs or job IDs.
    const scopeNamed = `| where activity_app=${scope} AND len(activity_name)>0 AND len(activity_user)>0 AND activity_user!="-" AND lower(activity_user)!="unknown"`;
    const search = kind === 'dashboard_view' ?
        `search index=_internal sourcetype=splunk_web_access method=GET status=200
| eval route=coalesce(uri_path,uri,path)
| rex field=route "^(?:/[a-z]{2}-[A-Z]{2})?/app/(?<activity_app>[^/?#]+)/(?<view>[^/?#]+)(?:[?#].*)?$"
| eval activity_name=urldecode(view), activity_user=user
${scopeNamed}
| stats count as hits min(_time) as firstHit max(_time) as seen by activity_app activity_name activity_user` :
        `search index=_audit sourcetype=audittrail action=search savedsearch_name=* (app=${scope} OR search_app=${scope})
${auditNameGuard}
| eval activity_app=coalesce(app, search_app), activity_name=savedsearch_name, activity_user=user, job=coalesce(search_id,sid)
| where isnull(app) OR isnull(search_app) OR app=search_app
${scopeNamed} AND activity_name!="*" AND lower(activity_name)!="unknown" AND len(job)>0
| stats min(_time) as started max(_time) as observed by activity_app activity_name activity_user job
| stats count as hits min(started) as firstHit max(observed) as seen by activity_app activity_name activity_user`;
    return `${search}
| sort 0 - seen activity_user activity_name
| head ${USER_USAGE_ROW_CAP}
| eval kind="activity"
| append [ ${coverageSearch(kind, start, end)} | eval kind="coverage" ]
| fields kind activity_app activity_name activity_user hits firstHit seen events first last hours`;
}

function observed(value: unknown): string | null {
    if ((typeof value !== 'string' || !value.trim()) && typeof value !== 'number') { return null; }
    const epoch = Number(value) * 1000;
    return Number.isFinite(epoch) && epoch > 0 && epoch < 8640000000000000 ? new Date(epoch).toISOString() : null;
}

function contentKind(object: ContentObject): UsageActivityKind | null {
    if (object.objectType === 'Dashboard') { return 'dashboard_view'; }
    return ['Saved Search', 'Report', 'Alert'].includes(object.objectType) ? 'saved_search_execution' : null;
}

export function buildUserUsage(app: string, scanId: string, windowDays: UsageWindowDays, windowStart: string, windowEnd: string,
    objects: ContentObject[], roles: Map<string, string[]> | null, rolesReadAt: string | null,
    inputs: { kind: UsageActivityKind; catalog: UsageCatalog | null; telemetry: UsageTelemetry | null }[],
    completedAt: string | null = null): UserUsageReport {
    const users = new Map<string, UserUsageReport['users'][number]>();
    const sources = inputs.map(({ kind, catalog, telemetry }) => {
        const candidates = new Map<string, ContentObject[]>();
        objects.forEach(object => {
            if (object.app !== app || contentKind(object) !== kind || object.sharing === 'user') { return; }
            const list = candidates.get(object.canonicalName) ?? [];
            list.push(object); candidates.set(object.canonicalName, list);
        });
        const verify = usageIdentities(app, catalog ?? [], Date.parse(windowStart) / 1000, completedAt);
        const rows = Array.isArray(telemetry?.results) ? telemetry.results : [];
        const spans = rows.filter(row => row.kind === 'coverage');
        const span = spans.length === 1 ? spans[0] : null;
        const coverageStart = observed(span?.first);
        const coverageEnd = observed(span?.last);
        const sourceIsVisible = Number(span?.events) > 0;
        const activity = rows.filter(row => row.kind === 'activity');
        const occurrences = new Map<string, number>();
        activity.forEach(({ activity_name: name, activity_user: user }) => {
            const key = JSON.stringify([name, user]); occurrences.set(key, (occurrences.get(key) ?? 0) + 1);
        });
        let omittedRows = 0;
        activity.slice(0, USER_USAGE_ROW_CAP).forEach(row => {
            const name = typeof row.activity_name === 'string' ? row.activity_name : '';
            const account = typeof row.activity_user === 'string' ? row.activity_user : '';
            const possible = candidates.get(name) ?? [];
            const count = Number(row.hits);
            const lastObserved = observed(row.seen);
            const firstObserved = observed(row.firstHit);
            if (!catalog || row.activity_app !== app || !account.trim() || account.length > 256 || ['-', 'unknown'].includes(account.toLowerCase()) ||
                possible.length !== 1 ||
                !Number.isSafeInteger(count) || count <= 0 || !lastObserved || !firstObserved || firstObserved < windowStart ||
                lastObserved >= windowEnd || firstObserved > lastObserved ||
                occurrences.get(JSON.stringify([name, account])) !== 1) {
                omittedRows += 1; return;
            }
            try {
                if (Date.parse(firstObserved) / 1000 < verify(possible[0])) { omittedRows += 1; return; }
            } catch { omittedRows += 1; return; }
            const entry = users.get(account) ?? { account, roles: roles?.get(account) ?? null, activity: [] };
            entry.activity.push({ objectId: possible[0].objectId, name: possible[0].name, kind, count, lastObserved });
            users.set(account, entry);
        });
        const coveredHours = readHours(span?.hours);
        const covers = sourceCoverageForWindow(Number(span?.events), coverageStart, coverageEnd, windowStart, windowEnd, coveredHours) === 'complete';
        const issues = telemetry?.messages?.some(message => ['WARN', 'ERROR', 'FATAL'].includes(message.type ?? ''));
        let coverage: UsageCoverage = 'partial';
        if (!catalog || !telemetry || (!sourceIsVisible && activity.length === 0)) { coverage = 'unavailable'; }
        else if (covers && rows.length === activity.length + 1 && !issues && activity.length < USER_USAGE_ROW_CAP && !omittedRows) { coverage = 'complete'; }
        return { kind, coverage, coverageStart, coverageEnd, coveredHours, omittedRows };
    });
    return { app, scanId, windowDays, windowStart, windowEnd, rolesReadAt, sources,
        users: [...users.values()].sort((a, b) => b.activity.length - a.activity.length || a.account.localeCompare(b.account)) };
}
