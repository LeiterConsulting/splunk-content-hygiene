import type { ContentObject, EventRoleEvidence } from '../types';
import { objectUsageType } from './objectUsage';
import type { UsageTelemetry } from './userUsage';

export const EVENT_ROLE_LIMIT = 500;
const rolePattern = '^[A-Za-z0-9_.-]{1,128}$';
const roleName = new RegExp(rolePattern);

export function eventRoleQuery(object: ContentObject, notBefore: number): string {
    if (objectUsageType(object) !== 'saved_search_execution' || !Number.isSafeInteger(notBefore) || notBefore <= 0) {
        throw new Error('Invalid structured audit scope.');
    }
    const app = JSON.stringify(object.app);
    const name = JSON.stringify(object.canonicalName);
    return `search index=_audit sourcetype=audittrailv2
| spath input=_raw path=action output=ch_action
| spath input=_raw path=data.type output=ch_type
| spath input=_raw path=result output=ch_result
| spath input=_raw path=data.attributes.app output=ch_app
| spath input=_raw path=data.attributes.savedsearch_name output=ch_name
| where ch_action="search" AND ch_type="search" AND ch_result="success" AND ch_app=${app} AND ch_name=${name} AND _time>=${notBefore}
| spath input=_raw path=data.attributes.search_id output=ch_job
| where mvcount(ch_job)=1 AND len(trim(ch_job))>0
| spath input=_raw path=actor.name output=ch_actor
| spath input=_raw path=actor.roles{} output=ch_roles
| eval ch_clean=mvfilter(match(ch_roles,"${rolePattern}"))
| eval ch_valid=if(mvcount(ch_actor)=1 AND len(trim(ch_actor))>0 AND ch_actor!="-" AND lower(ch_actor)!="unknown" AND mvcount(ch_roles)>0 AND mvcount(ch_roles)<=64 AND mvcount(ch_roles)=mvcount(ch_clean),1,0)
| eval ch_set=if(ch_valid=1,mvjoin(mvsort(mvdedup(ch_clean)),"|"),null()), ch_account=if(ch_valid=1,ch_actor,null())
| stats min(ch_valid) as ch_valid dc(ch_set) as ch_sets dc(ch_account) as ch_actors values(ch_set) as role_set values(ch_account) as account max(_time) as last_seen by ch_job
| eval kind=if(ch_valid=1 AND ch_sets=1 AND ch_actors=1,"roles","withheld")
| eval account=if(kind="roles",mvindex(account,0),"-"), role_set=if(kind="roles",mvindex(role_set,0),"-")
| stats count as jobs max(last_seen) as last_seen by kind account role_set
| sort 0 - last_seen account role_set
| head ${EVENT_ROLE_LIMIT + 1}
| fields kind account role_set jobs last_seen`;
}

const unverified = (limited = false): EventRoleEvidence => ({ status: 'not_verified', rows: [], withheldJobs: 0, limited });

export function parseEventRoles(telemetry: UsageTelemetry | null, start: number, end: number): EventRoleEvidence {
    if (!telemetry?.results) { return unverified(); }
    if (telemetry.results.length > EVENT_ROLE_LIMIT || telemetry.messages?.some(message =>
        ['WARN', 'ERROR', 'FATAL'].includes(message.type?.toUpperCase() ?? ''))) { return unverified(true); }
    const rows: EventRoleEvidence['rows'] = [];
    const seen = new Set<string>();
    let withheldJobs = 0;
    const valid = telemetry.results.every(row => {
        const { account } = row;
        const jobs = Number(row.jobs);
        const lastObserved = Number(row.last_seen);
        if (!Number.isSafeInteger(jobs) || jobs <= 0 || !Number.isFinite(lastObserved) || lastObserved < start || lastObserved >= end) { return false; }
        if (row.kind === 'withheld' && account === '-' && row.role_set === '-' && withheldJobs === 0) { withheldJobs = jobs; }
        else {
            if (row.kind !== 'roles' || typeof account !== 'string' || !account.trim() || account.length > 256 ||
                [...account].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) || ['-', 'unknown'].includes(account.toLowerCase()) ||
                typeof row.role_set !== 'string') { return false; }
            const roles = row.role_set.split('|');
            const key = JSON.stringify([account, [...roles].sort()]);
            if (roles.length > 64 || roles.some(role => !roleName.test(role)) || new Set(roles).size !== roles.length || seen.has(key)) { return false; }
            seen.add(key);
            rows.push({ account, roles, jobs, lastObserved });
        }
        return true;
    });
    if (!valid) { return unverified(true); }
    return { status: rows.length ? 'observed' : 'not_verified', rows, withheldJobs, limited: false };
}
