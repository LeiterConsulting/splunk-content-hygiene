import type { UsageActivityKind } from '../types';
import { auditNameGuard, coverageSearch } from './usageCoverage';

// The saved scan never requests account names. The parent search and its
// coverage subsearch have identical, fixed bounds (latest is exclusive).
export function aggregateUsageQuery(kind: UsageActivityKind, start: number, end: number): string {
    const coverage = coverageSearch(kind, start, end);
    const activity = kind === 'dashboard_view' ? `search index=_internal sourcetype=splunk_web_access method=GET status=200
| eval request_path=coalesce(uri_path, uri, path)
| rex field=request_path "^(?:/[a-z]{2}-[A-Z]{2})?/app/(?<activity_app>[^/?#]+)/(?<activity_name>[^/?#]+)(?:[?#].*)?$"
| eval activity_name=urldecode(activity_name)
| where isnotnull(activity_app) AND isnotnull(activity_name)
| stats count as observation_count max(_time) as last_observed by activity_app activity_name
| eval successful_count=observation_count, failed_count=0, skipped_count=0, last_success=last_observed` : `search index=_audit sourcetype=audittrail action=search savedsearch_name=*
${auditNameGuard}
| eval activity_name=savedsearch_name, activity_app=if(isnotnull(app) AND isnotnull(search_app) AND app!=search_app,"unknown",coalesce(app, search_app, "unknown"))
| eval normalized_info=lower(coalesce(info, status, "unknown"))
| where isnotnull(activity_name) AND len(activity_name)>0
| eval job=coalesce(search_id, sid), activity_sid=coalesce(job, md5(_raw))
| stats max(_time) as execution_time max(eval(if(isnotnull(job) AND (normalized_info="completed" OR normalized_info="success"),_time,null()))) as finished values(normalized_info) as execution_info by activity_app activity_name activity_sid
| eval failed=if(mvfind(execution_info, "^(failed|failure|error)$")>=0,1,0), skipped=if(mvfind(execution_info, "^skipped$")>=0,1,0)
| eval conflict=if(failed+skipped+if(isnotnull(finished),1,0)>1,1,0), successful=if(isnotnull(finished) AND failed=0 AND skipped=0,1,0)
| stats count as observation_count sum(successful) as successful_count sum(failed) as failed_count sum(skipped) as skipped_count max(execution_time) as last_observed max(eval(if(successful=1,finished,null()))) as last_success max(conflict) as conflict by activity_app activity_name`;
    return `${activity}
| sort 0 - last_observed
| head 10000
| eval record_kind="activity"
| append [ ${coverage} | eval record_kind="coverage" ]
| fields record_kind activity_app activity_name observation_count successful_count failed_count skipped_count last_observed last_success conflict events first last hours`;
}
