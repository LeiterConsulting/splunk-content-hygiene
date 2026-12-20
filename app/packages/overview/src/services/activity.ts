import type { ContentObject, ObjectUsageKind, UsageActivityKind, UsageCoverage, UsageWindowDays } from '../types';
import { jobAccounts, monday, objectUsageType, usageWeeks, USAGE_WEEK } from './objectUsage';
import { auditNameGuard, coverageSearch, readHours, sourceCoverageForWindow } from './usageCoverage';
import { usageIdentities, USER_USAGE_APP, USER_USAGE_ROW_CAP } from './userUsage';
import type { UsageCatalog, UsageTelemetry } from './userUsage';
import { indexOwnership, type DirectoryEvidence, type OwnedObject } from './accountEvidence';
import { roleImportGraph, type RoleImports } from './entitlements';
import { compareDashboardUse, type AppAdoption } from './appAdoption';

export const APP_LIMIT = 3;
export const validApps = (apps: string[]) => Array.isArray(apps) && apps.length > 0 && apps.length <= APP_LIMIT &&
    apps.every(app => typeof app === 'string' && USER_USAGE_APP.test(app)) && new Set(apps.map(app => app.toLowerCase())).size === apps.length;
const streams = (kind: UsageActivityKind): Array<UsageActivityKind | 'scheduler'> =>
    kind === 'dashboard_view' ? [kind] : [kind, 'scheduler'];

export function activityQuery(kind: UsageActivityKind, apps: string[], start: number, end: number): string {
    if (!validApps(apps)) { throw new Error('Invalid app selection.'); }
    const list = apps.map(app => JSON.stringify(app)).join(',');
    const pipeline = kind === 'dashboard_view' ?
        `search index=_internal sourcetype=splunk_web_access method=GET status=200
| eval route=coalesce(uri_path,uri,path)
| rex field=route "^(?:/[a-z]{2}-[A-Z]{2})?/app/(?<seen_app>[^/?#]+)/(?<seen_view>[^/?#]+)(?:[?#].*)?$"
| where in(seen_app,${list})
| eval content_name=urldecode(seen_view), account=user, event_time=_time, kind="dashboard_requests"` :
        `search (index=_internal sourcetype=scheduler app IN (${list}) savedsearch_name=* status=success) OR (index=_audit sourcetype=audittrail action=search (info=granted OR info=completed) savedsearch_name=* (app IN (${list}) OR search_app IN (${list})))
${auditNameGuard}
| eval scheduler=if(sourcetype="scheduler",1,0), seen_app=coalesce(app,search_app), content_name=savedsearch_name, job=if(scheduler=1,sid,coalesce(search_id,sid))
| where (isnull(app) OR isnull(search_app) OR app=search_app) AND in(seen_app,${list}) AND len(job)>0
${jobAccounts(' seen_app content_name')}`;
    return `${pipeline}
| where len(trim(account))>0 AND account!="-" AND lower(account)!="unknown"
| eval day=floor(event_time/86400)*86400
| stats count as hits min(event_time) as first_seen max(event_time) as last_seen by seen_app content_name kind account day
| sort 0 -last_seen seen_app content_name kind account
| head ${USER_USAGE_ROW_CAP + 1}
${streams(kind).map(stream => `| append [ ${coverageSearch(stream, start, end)} | eval kind="coverage", stream="${stream}" ]`).join('\n')}
| fields seen_app content_name kind account day hits first_seen last_seen stream events first last hours`;
}

interface ActivityRow {
    objectId: string; name: string; app: string; type: string; kind: ObjectUsageKind;
    account: string; day: number; hits: number; first: number; last: number;
}
interface ActivityInput {
    kind: UsageActivityKind; catalogs: Map<string, UsageCatalog | null>; telemetry: UsageTelemetry | null;
    dashboardInventoryVerified?: boolean;
}
export interface ActivityReport {
    adoption?: AppAdoption;
    apps: string[]; scanId: string; days: UsageWindowDays; start: number; end: number;
    rows: ActivityRow[]; assignments: Map<string, string[]>; members: Map<string, number>;
    rolesReadAt: string | null; incompleteDirectory: boolean;
    directory: Map<string, DirectoryEvidence>;
    roleCatalog: RoleImports[] | null;
    ownership: Map<string, OwnedObject[]>;
    scanCompleted: string | null; scanLimited: boolean;
    sources: Array<{ stream: UsageActivityKind | 'scheduler'; hours: number | null; coverage: UsageCoverage }>;
    omitted: number; unmatched: number; limited: boolean; missing: string[];
}
const iso = (seconds: number) => new Date(seconds * 1000).toISOString();
const numeric = (value: unknown) => typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;

export function buildActivity(apps: string[], scanId: string, days: UsageWindowDays, end: number,
    objects: ContentObject[], completedAt: string | null, inputs: ActivityInput[],
    directory: { readAt: string; roles: Map<string, string[]>; accounts: Map<string, DirectoryEvidence>; incomplete?: boolean } | null,
    scanLimited = false, roleCatalog: RoleImports[] | null = null): ActivityReport {
    const start = end - days * 86400;
    const result: ActivityReport = { apps, scanId, days, start, end, rows: [], sources: [], omitted: 0, unmatched: 0, limited: false, missing: [],
        rolesReadAt: directory?.readAt ?? null, incompleteDirectory: !directory || Boolean(directory.incomplete),
        directory: directory?.accounts ?? new Map(), ownership: indexOwnership(objects, apps, scanId),
        roleCatalog: apps.length === 1 ? roleCatalog : null,
        scanCompleted: completedAt, scanLimited, assignments: new Map(), members: new Map() };
    // Neither the picker nor membership depends on the newest activity rows surviving a cap.
    result.roleCatalog?.forEach(role => result.members.set(role.name, 0));
    directory?.roles.forEach((roles, account) => {
        const direct = [...new Set(roles)];
        result.assignments.set(account, direct);
        direct.forEach(role => result.members.set(role, (result.members.get(role) ?? 0) + 1));
    });
    inputs.forEach(({ kind, catalogs, telemetry, dashboardInventoryVerified }) => {
        const priorOmissions = result.omitted;
        const raw = telemetry?.results ?? [];
        const rows = raw.filter(row => row.kind !== 'coverage');
        const limited = rows.length > USER_USAGE_ROW_CAP || Boolean(telemetry?.messages?.some(m => ['WARN', 'ERROR', 'FATAL'].includes(m.type?.toUpperCase() ?? '')));
        result.limited ||= limited;
        streams(kind).forEach(stream => {
            const coverageRows = raw.filter(row => row.kind === 'coverage' && row.stream === stream);
            const span = coverageRows.length === 1 ? coverageRows[0] : null;
            const hours = readHours(span?.hours);
            const stamp = (value: unknown) => numeric(value) >= start && numeric(value) < end ? iso(numeric(value)) : null;
            const coverage = sourceCoverageForWindow(numeric(span?.events), stamp(span?.first), stamp(span?.last), iso(start), iso(end), hours);
            result.sources.push({ stream, hours, coverage: limited && coverage === 'complete' ? 'partial' : coverage });
        });
        const index = new Map<string, { object: ContentObject; since: number } | null>();
        apps.forEach(app => {
            const catalog = catalogs.get(app);
            if (!catalog) { result.missing.push(`${app} (${kind === 'dashboard_view' ? 'dashboards' : 'searches'})`); return; }
            const verify = usageIdentities(app, catalog, start, completedAt);
            objects.forEach(object => {
                if (object.app !== app || object.inventoryScanId !== scanId || objectUsageType(object) !== kind) { return; }
                const key = JSON.stringify([app, object.canonicalName]);
                if (index.has(key)) { index.set(key, null); return; }
                try { index.set(key, { object, since: Math.ceil(verify(object)) }); } catch { index.set(key, null); }
            });
        });
        const batch = new Map<string, ActivityRow | null>();
        rows.slice(0, USER_USAGE_ROW_CAP).forEach(row => {
            const { account, kind: evidence } = row;
            const match = index.get(JSON.stringify([row.seen_app, row.content_name]));
            if (match === undefined && typeof row.seen_app === 'string' && catalogs.get(row.seen_app)) {
                result.unmatched += 1;
            }
            const day = numeric(row.day);
            const hits = numeric(row.hits);
            const first = numeric(row.first_seen);
            const last = numeric(row.last_seen);
            if (!match || typeof account !== 'string' || !account.trim() || account.length > 256 ||
                ['-', 'unknown'].includes(account.trim().toLowerCase()) ||
                (kind === 'dashboard_view' ? evidence !== 'dashboard_requests' : evidence !== 'unverified_jobs' && evidence !== 'scheduled_jobs') ||
                !Number.isSafeInteger(day) || day % 86400 || !Number.isSafeInteger(hits) || hits <= 0 ||
                !(first >= Math.max(match.since, day) && first <= last && last < Math.min(end, day + 86400))) {
                result.omitted += 1; return;
            }
            const { objectId, name, app, objectType: type } = match.object;
            const key = JSON.stringify([objectId, evidence, account, day]);
            if (batch.has(key)) {
                result.omitted += batch.get(key) ? 2 : 1; batch.set(key, null); return;
            }
            batch.set(key, { objectId, name, app, type, account, kind: evidence as ObjectUsageKind, day, hits, first, last });
        });
        batch.forEach(row => { if (row) { result.rows.push(row); } });
        if (kind === 'dashboard_view' && apps.length === 1) {
            result.adoption = compareDashboardUse(result, catalogs.get(apps[0]), index, result.omitted - priorOmissions,
                dashboardInventoryVerified === true);
        }
    });
    return result;
}

export type Pivot = 'account' | 'role';
export function accountChoices(report: ActivityReport) {
    const observed = new Set(report.rows.map(row => row.account));
    const names = [...new Set([...observed, ...report.directory.keys(), ...report.ownership.keys()])].sort();
    return { names, observed };
}
function counts() { return { dashboard_requests: 0, scheduled_jobs: 0, unverified_jobs: 0 }; }

export function activityLimited(report: ActivityReport) {
    return report.limited || report.scanLimited || report.omitted > 0 || report.missing.length > 0 ||
        report.sources.some(source => source.coverage !== 'complete');
}

interface Member {
    account: string; direct: boolean; via: string[]; locked: boolean | null;
    last: number | null; counts: ReturnType<typeof counts>; owned: number; schedules: number;
}

// One reverse traversal from the chosen role. A person can have several
// importing assignments, but their observations must only be counted once.
function roleMembers(report: ActivityReport, selected: string) {
    const graph = roleImportGraph(report.roleCatalog ?? []);
    const paths = graph.paths([selected]);
    const members = new Map<string, Member>();
    let incomplete = !graph.visible.has(selected) || graph.incomplete();
    let directCount = 0;
    report.assignments.forEach((assigned, account) => {
        if (assigned.some(role => !graph.visible.has(role))) { incomplete = true; }
        const direct = assigned.includes(selected);
        const via = assigned.filter(role => role !== selected && paths.has(role));
        if (!direct && !via.length) { return; }
        if (direct) { directCount += 1; }
        const owned = report.ownership.get(account) ?? [];
        members.set(account, { account, direct, via, locked: report.directory.get(account)?.locked ?? null,
            counts: counts(), last: null, owned: owned.length,
            schedules: owned.filter(item => item.enabled === true && item.scheduled === true).length });
    });
    return { members, incomplete, directCount, additional: members.size - directCount };
}

export function activitySummary(report: ActivityReport, pivot: Pivot, selected: string, focus = '') {
    const role = pivot === 'role' && selected && report.apps.length === 1 ? roleMembers(report, selected) : null;
    const matches = report.rows.filter(row => {
        if (pivot === 'account') { return row.account === selected; }
        return role ? role.members.has(row.account) : report.assignments.get(row.account)?.includes(selected);
    });
    const objects = new Map<string, Pick<ActivityRow, 'objectId' | 'name' | 'app' | 'type' | 'last' | 'first'> &
        { accounts: Set<string>; counts: ReturnType<typeof counts>; days: Set<number> }>();
    const weeks = new Map(usageWeeks(report.start, report.end).map(period => [period.week, { ...period, counts: counts(), accounts: new Set<string>() }]));
    const accounts = new Set<string>();
    const apps = new Set<string>();
    const totals = counts();
    matches.forEach(row => {
        const { objectId, account, kind, hits, day, first, last, name, type, app } = row;
        const member = role?.members.get(account);
        if (member) {
            member.counts[kind] += hits;
            member.last = Math.max(member.last ?? 0, last);
        }
        const entry = objects.get(objectId) ?? { objectId, name, type, app, first, last,
            accounts: new Set<string>(), counts: counts(), days: new Set<number>() };
        entry.last = Math.max(entry.last, last);
        entry.first = Math.min(entry.first, first);
        entry.counts[kind] += hits;
        totals[kind] += hits;
        entry.accounts.add(account);
        entry.days.add(day);
        objects.set(objectId, entry);
        accounts.add(account);
        apps.add(app);
        if (focus && objectId !== focus) { return; }
        const week = weeks.get(Math.floor((day - monday) / USAGE_WEEK) * USAGE_WEEK + monday);
        if (week) { week.counts[kind] += hits; week.accounts.add(account); }
    });
    return { accounts: accounts.size, apps: apps.size, totals, role, focus: objects.get(focus), weeks: [...weeks.values()].reverse(),
        objects: [...objects.values()].sort((a, b) => b.accounts.size - a.accounts.size || b.days.size - a.days.size ||
            b.last - a.last || a.objectId.localeCompare(b.objectId)) };
}
