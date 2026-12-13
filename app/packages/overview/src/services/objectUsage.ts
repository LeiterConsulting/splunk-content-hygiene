import type { ContentObject, ObjectUsageKind, ObjectUsageReport, ObjectUsageRow, ObjectUsageScope, UsageWindowDays } from '../types';
import { inventoryOwner, USER_USAGE_APP } from './userUsage';
import type { UsageCatalog, UsageTelemetry } from './userUsage';

const day = 86400;
export const USAGE_WEEK = 7 * day;
const monday = 4 * day; // Jan 5, 1970 UTC.
export const OBJECT_USAGE_CAP = 4000;
export const objectUsageLabels: Record<ObjectUsageKind, string> = {
    dashboard_requests: 'Dashboard requests', scheduled_jobs: 'Successful scheduled jobs', unverified_jobs: 'Named jobs (origin unverified)',
};
export function objectUsageType(object: ContentObject): 'dashboard_view' | 'saved_search_execution' | null {
    if (!object.sharing || !['app', 'global'].includes(object.sharing) || !USER_USAGE_APP.test(object.app) || !object.canonicalName ||
        object.canonicalName.length > 512 || [...object.canonicalName].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) { return null; }
    if (object.objectType === 'Dashboard') { return 'dashboard_view'; }
    return ['Saved Search', 'Report', 'Alert'].includes(object.objectType) ? 'saved_search_execution' : null;
}

function time(value: unknown): number | null {
    if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) { return null; }
    const epoch = Number(value);
    return Number.isFinite(epoch) && epoch > 0 && epoch < 8640000000000 ? epoch : null;
}
export function objectUsageStart(scope: ObjectUsageScope, catalog: Array<UsageCatalog[number] & { updated?: string }>, start: number): number {
    const { object } = scope;
    const matching = catalog.filter(entry => entry.name.toLowerCase() === object.canonicalName.toLowerCase() &&
        (entry.app === object.app || ['global', 'system'].includes(entry.sharing)));
    const [native] = matching;
    if (matching.length !== 1 || native.name !== object.canonicalName || native.app !== object.app || native.sharing !== object.sharing ||
        inventoryOwner(native.owner) !== object.owner) { throw new Error('Current catalog could not verify this exact shared object.'); }
    const updated = Date.parse(native.updated ?? '') / 1000;
    const savedUpdated = Date.parse(object.updated ?? '') / 1000;
    const completed = Date.parse(scope.scanCompletedAt ?? '') / 1000;
    if ((updated > 0 && updated > (savedUpdated || completed || 0)) || (savedUpdated > 0 && updated > 0 && updated !== savedUpdated)) {
        throw new Error('The live object no longer matches the saved definition timestamp.');
    }
    return Math.max(start, savedUpdated || 0, updated || 0);
}

export function objectUsageQuery(object: ContentObject, notBefore: number): string {
    const type = objectUsageType(object);
    if (!type || !Number.isSafeInteger(notBefore) || notBefore <= 0) { throw new Error('Invalid usage scope.'); }
    const app = JSON.stringify(object.app);
    const name = JSON.stringify(object.canonicalName);
    const dashboard = type === 'dashboard_view';
    const pipeline = dashboard ? `search index=_internal sourcetype=splunk_web_access method=GET status=200
| eval route=coalesce(uri_path,uri,path)
| rex field=route "^(?:/[a-z]{2}-[A-Z]{2})?/app/(?<seen_app>[^/?#]+)/(?<seen_view>[^/?#]+)(?:[?#].*)?$"
| where seen_app=${app} AND urldecode(seen_view)=${name} AND _time>=${notBefore}
| eval account=user, event_time=_time, kind="dashboard_requests"` :
        `search (index=_internal sourcetype=scheduler app=${app} savedsearch_name=${name} status=success) OR (index=_audit sourcetype=audittrail action=search (info=granted OR info=completed) savedsearch_name=${name} (app=${app} OR search_app=${app}))
| eval scheduler=if(sourcetype="scheduler",1,0), seen_app=coalesce(app,search_app), job=if(scheduler=1,sid,coalesce(search_id,sid))
| where isnull(app) OR isnull(search_app) OR app=search_app
| where seen_app=${app} AND savedsearch_name=${name} AND _time>=${notBefore} AND len(job)>0
| eval observed_user=if(len(trim(user))>0 AND user!="-" AND lower(user)!="unknown",user,null())
| stats max(scheduler) as scheduled values(eval(if(scheduler=1,observed_user,null()))) as scheduler_accounts values(eval(if(scheduler=0,observed_user,null()))) as audit_accounts min(eval(if(scheduler=1,_time,null()))) as scheduler_time min(eval(if(scheduler=0,_time,null()))) as audit_time by job
| eval accounts=if(scheduled=1,scheduler_accounts,audit_accounts), event_time=if(scheduled=1,scheduler_time,audit_time), kind=if(scheduled=1,"scheduled_jobs","unverified_jobs")
| where mvcount(accounts)=1
| eval account=mvindex(accounts,0)`;
    const metadata = (index: string, filter: string, source: string): string =>
        `| append [ | metadata type=sourcetypes index=${index} | search sourcetype=${filter} | stats min(firstTime) as first max(lastTime) as last | eval kind="source", stream="${source}" ]`;
    return `${pipeline}
| where len(trim(account))>0 AND account!="-" AND lower(account)!="unknown"
| eval week=floor((event_time-${monday})/${USAGE_WEEK})*${USAGE_WEEK}+${monday}
| stats count as hits max(event_time) as last_seen by kind account week
| sort 0 -week kind account
| head ${OBJECT_USAGE_CAP + 1}
${dashboard ? metadata('_internal', 'splunk_web_access', 'web') : `${metadata('_internal', 'scheduler', 'scheduler')}\n${metadata('_audit', 'audittrail', 'audit')}`}
| fields kind account week hits last_seen stream first last`;
}

export function buildObjectUsage(scope: ObjectUsageScope, windowDays: UsageWindowDays, end: number, notBefore: number,
    telemetry: UsageTelemetry, directory: { readAt: string; roles: Map<string, string[]> } | null): ObjectUsageReport {
    const start = end - windowDays * day;
    const dashboard = objectUsageType(scope.object) === 'dashboard_view';
    const kinds: ObjectUsageKind[] = dashboard ? ['dashboard_requests'] : ['scheduled_jobs', 'unverified_jobs'];
    const raw = telemetry.results ?? [];
    const activity = raw.filter(entry => entry.kind !== 'source');
    const rows = new Map<string, ObjectUsageRow>();
    const duplicates = new Set<string>();
    let limited = activity.length > OBJECT_USAGE_CAP || Boolean(telemetry.messages?.some(message =>
        ['WARN', 'ERROR', 'FATAL'].includes(message.type?.toUpperCase() ?? '')));
    activity.slice(0, OBJECT_USAGE_CAP).forEach(entry => {
        const { account } = entry;
        const kind = entry.kind as ObjectUsageKind;
        const week = time(entry.week);
        const count = time(entry.hits);
        const lastObserved = time(entry.last_seen);
        if (typeof account !== 'string' || !account.trim() || account.length > 256 || ['-', 'unknown'].includes(account.toLowerCase()) ||
            !kinds.includes(kind) || week === null || (week - monday) % USAGE_WEEK !== 0 || count === null || !Number.isSafeInteger(count) ||
            lastObserved === null || lastObserved < Math.max(start, notBefore, week) || lastObserved >= Math.min(end, week + USAGE_WEEK)) {
            limited = true; return;
        }
        const key = JSON.stringify([kind, account, week]);
        if (rows.has(key) || duplicates.has(key)) { rows.delete(key); duplicates.add(key); limited = true; return; }
        rows.set(key, { account, kind, week, count, lastObserved });
    });
    const sources = (dashboard ? [['web', 'Splunk Web']] : [['scheduler', 'Scheduler'], ['audit', 'Legacy search audit']]).map(([stream, label]) => {
        const matches = raw.filter(entry => entry.kind === 'source' && entry.stream === stream);
        const first = matches.length === 1 ? time(matches[0].first) : null;
        const last = matches.length === 1 ? time(matches[0].last) : null;
        return { label, first, last };
    });
    const accounts = [...new Set([...rows.values()].map(row => row.account))];
    return { objectId: scope.object.objectId, scanId: scope.scanId, windowDays, start, end, notBefore, kinds, rows: [...rows.values()],
        currentRoles: accounts.flatMap(account => directory?.roles.has(account) ? [{ account, roles: directory.roles.get(account)! }] : []),
        rolesReadAt: directory?.readAt ?? null, limited, sources };
}

export function usageWeeks(start: number, end: number): Array<{ week: number; partial: boolean }> {
    const result = [];
    for (let week = Math.floor((start - monday) / USAGE_WEEK) * USAGE_WEEK + monday; week < end && result.length < 27; week += USAGE_WEEK) {
        result.push({ week, partial: week < start || week + USAGE_WEEK > end });
    }
    return result;
}
