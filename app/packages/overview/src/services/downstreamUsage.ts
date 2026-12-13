import type { DependencyIndex } from './dependencyGraph';
import type { ImpactedObject, RemovalImpactAnalysis } from './removalImpact';
import type { ContentObject, ObjectUsageKind, ObjectUsageScope, UsageActivityKind, UsageWindowDays } from '../types';
import type { UsageTelemetry } from './userUsage';
import { objectUsageType, USAGE_WEEK } from './objectUsage';
import { auditNameGuard } from './usageCoverage';

export const DOWNSTREAM_LIMIT = 24;
const monday = 4 * 86400;
const dashboardKinds: ObjectUsageKind[] = ['dashboard_requests'];
const searchKinds: ObjectUsageKind[] = ['scheduled_jobs', 'unverified_jobs'];
export const downstreamKinds = [...dashboardKinds, ...searchKinds];
export interface DownstreamCandidate { object: ContentObject; path: ImpactedObject; potential: boolean }
export interface DownstreamScope { scanId: string; scanCompletedAt: string | null; candidates: ContentObject[] }
export interface DownstreamWeek { week: number; kind: ObjectUsageKind; count: number }
export interface DownstreamResult { objectId: string; status: 'read' | 'identity_unverified' | 'source_unavailable'; weeks: DownstreamWeek[]; notBefore?: number }
export interface DownstreamReport { scanId: string; days: UsageWindowDays; start: number; end: number; rows: DownstreamResult[];
    sources: Array<{ label: string; first: number; last: number }>; limited: boolean }
export interface VerifiedDependent { scope: ObjectUsageScope; slot: number; notBefore: number }
export const downstreamIdentity = (object: ContentObject): string => JSON.stringify([objectUsageType(object), object.app, object.canonicalName.toLowerCase()]);

export function planDownstream(scope: ObjectUsageScope, analysis: RemovalImpactAnalysis, index: DependencyIndex) {
    const seen = new Set<string>();
    let excluded = 0;
    const measured: DownstreamCandidate[] = [];
    analysis.affectedObjects.forEach(path => {
        if (seen.has(path.objectId) || path.objectId === scope.object.objectId) { return; }
        seen.add(path.objectId);
        const object = index.objects.get(path.objectId);
        if (!object || object.inventoryScanId !== scope.scanId || !objectUsageType(object) || !path.resolved ||
            path.pathObjectIds[0] !== object.objectId || path.pathObjectIds[path.pathObjectIds.length - 1] !== scope.object.objectId ||
            !path.pathEdgeIds.length || path.pathEdgeIds.length !== path.pathObjectIds.length - 1 ||
            path.pathEdgeIds.some((id, i) => {
                const edge = index.edgeById.get(id);
                return !edge?.resolved || index.ambiguousEdgeIds.has(id) || edge.sourceId !== path.pathObjectIds[i] ||
                    edge.targetId !== path.pathObjectIds[i + 1] || ['owned_by', 'belongs_to'].includes(edge.relation) ||
                    index.objects.get(edge.targetId)?.inventoryScanId !== scope.scanId;
            })) { excluded += 1; return; }
        measured.push({ object, path, potential: path.conditional || path.confidence === 'low' || path.confidence === 'unknown' ||
            !['static_only', 'shared_caller'].includes(path.pathContext.status) });
    });
    const counts = new Map<string, number>();
    measured.forEach(({ object }) => { const key = downstreamIdentity(object); counts.set(key, (counts.get(key) ?? 0) + 1); });
    const unique = measured.filter(({ object }) => counts.get(downstreamIdentity(object)) === 1);
    unique.sort((a, b) => Number(a.potential) - Number(b.potential) || a.path.depth - b.path.depth ||
        a.object.app.localeCompare(b.object.app) || a.object.canonicalName.localeCompare(b.object.canonicalName) || a.object.objectId.localeCompare(b.object.objectId));
    return { candidates: unique.slice(0, DOWNSTREAM_LIMIT), eligible: unique.length, excluded: excluded + measured.length - unique.length };
}

export function downstreamQuery(type: UsageActivityKind, verified: VerifiedDependent[]): string {
    if (!verified.length || verified.length > DOWNSTREAM_LIMIT || new Set(verified.map(item => item.slot)).size !== verified.length ||
        verified.some(({ scope, slot, notBefore }) => objectUsageType(scope.object) !== type || !Number.isSafeInteger(slot) ||
            slot < 0 || slot >= DOWNSTREAM_LIMIT || !Number.isSafeInteger(notBefore) || notBefore <= 0)) { throw new Error('Invalid downstream activity scope.'); }
    const dash = type === 'dashboard_view';
    const literal = (value: string): string => JSON.stringify(value);
    const appMatch = [...new Set(verified.map(item => literal(item.scope.object.app)))].join(',');
    const predicate = verified.map(({ scope: { object }, slot, notBefore }) =>
        `seen_app=${literal(object.app)} AND seen_name=${literal(object.canonicalName)} AND _time>=${notBefore},${slot}`).join(',');
    const scope = `| eval slot=case(${predicate})\n| where isnotnull(slot)`;
    const pipeline = dash ? `search index=_internal sourcetype=splunk_web_access method=GET status=200
| eval route=coalesce(uri_path,uri,path)
| rex field=route "^(?:/[a-z]{2}-[A-Z]{2})?/app/(?<seen_app>[^/?#]+)/(?<seen_view>[^/?#]+)(?:[?#].*)?$"
| eval seen_name=urldecode(seen_view)
${scope}
| eval event_time=_time, kind="dashboard_requests"` :
        `search (index=_internal sourcetype=scheduler status=success (app IN (${appMatch}))) OR (index=_audit sourcetype=audittrail action=search (info=granted OR info=completed) (app IN (${appMatch}) OR search_app IN (${appMatch})))
${auditNameGuard}
| eval scheduler=if(sourcetype="scheduler",1,0), seen_app=coalesce(app,search_app), seen_name=savedsearch_name, job=if(scheduler=1,sid,coalesce(search_id,sid))
| where isnull(app) OR isnull(search_app) OR app=search_app
${scope}
| where len(job)>0
| stats max(scheduler) as scheduled min(eval(if(scheduler=1,_time,null()))) as scheduler_time min(eval(if(scheduler=0,_time,null()))) as audit_time by slot job
| eval event_time=if(scheduled=1,scheduler_time,audit_time), kind=if(scheduled=1,"scheduled_jobs","unverified_jobs")`;
    const source = (index: string, filter: string, stream: string): string =>
        `| append [ | metadata type=sourcetypes index=${index} | search sourcetype=${filter} | stats min(firstTime) as first max(lastTime) as last | eval kind="source", stream="${stream}" ]`;
    return `${pipeline}
| eval week=floor((event_time-${monday})/${USAGE_WEEK})*${USAGE_WEEK}+${monday}
| stats count as hits by slot kind week
${dash ? source('_internal', 'splunk_web_access', 'web') : `${source('_internal', 'scheduler', 'scheduler')}\n${source('_audit', 'audittrail', 'audit')}`}
| fields slot kind week hits stream first last`;
}

export function parseDownstream(type: UsageActivityKind, verified: VerifiedDependent[], telemetry: UsageTelemetry, start: number, end: number) {
    const scoped = new Map(verified.map(item => [item.slot, item]));
    const kinds = type === 'dashboard_view' ? dashboardKinds : searchKinds;
    const labels = new Map(type === 'dashboard_view' ? [['web', 'Splunk Web']] : [['scheduler', 'Scheduler'], ['audit', 'Legacy search audit']]);
    const results = telemetry.results ?? [];
    const weeks = new Map<number, Map<string, DownstreamWeek>>();
    const invalid = new Set<string>();
    const sources: DownstreamReport['sources'] = [];
    let limited = Boolean(telemetry.messages?.some(message => ['WARN', 'ERROR', 'FATAL'].includes(message.type?.toUpperCase() ?? '')));
    labels.forEach((label, stream) => {
        const entries = results.filter(row => row.kind === 'source' && row.stream === stream);
        const first = Number(entries[0]?.first); const last = Number(entries[0]?.last);
        if (entries.length === 1 && Number.isSafeInteger(first) && Number.isSafeInteger(last) && first > 0 && first <= last && last < 8640000000000) {
            sources.push({ label, first, last });
        } else { limited = true; }
    });
    const budget = verified.length * 27 * kinds.length;
    const rows = results.filter(row => row.kind !== 'source');
    if (rows.length > budget) { limited = true; }
    rows.slice(0, budget).forEach(row => {
        const slot = /^\d+$/.test(String(row.slot)) ? Number(row.slot) : -1;
        const dependent = scoped.get(slot);
        const week = Number(row.week); const count = Number(row.hits); const kind = row.kind as ObjectUsageKind;
        if (!dependent || !kinds.includes(kind) || !Number.isSafeInteger(week) || (week - monday) % USAGE_WEEK ||
            week + USAGE_WEEK <= Math.max(dependent.notBefore, start) || week >= end || !Number.isSafeInteger(count) || count <= 0) { limited = true; return; }
        const key = `${kind}:${week}`; const token = `${slot}:${key}`;
        const found = weeks.get(slot) ?? new Map<string, DownstreamWeek>();
        if (found.has(key) || invalid.has(token)) { limited = true; invalid.add(token); found.delete(key); return; }
        found.set(key, { kind, week, count }); weeks.set(slot, found);
    });
    const objects: DownstreamResult[] = verified.map(({ scope, slot, notBefore }) => ({ objectId: scope.object.objectId,
        status: sources.length || weeks.get(slot)?.size ? 'read' : 'source_unavailable', weeks: [...(weeks.get(slot)?.values() ?? [])], notBefore }));
    return { objects, sources, limited };
}
