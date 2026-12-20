# Content Hygiene

Content Hygiene inventories real Splunk metadata, traces dependencies, and
helps admins review removal impact and ownership gaps. It does not delete,
disable, reassign, archive, or rewrite customer knowledge objects.

## Installation and configuration

Use Splunk Enterprise 10.2.5 or later on a standalone Linux x86-64 search head
with healthy KV Store and Splunk's bundled Python 3. Splunk Cloud, search-head
clusters and Windows are not supported. No additional apps, credentials, external
data services or scheduled jobs are required.

1. Back up the deployment and app-local KV Store before upgrading. In Splunk Web,
   as an administrator, select **Apps → Manage Apps → Install app from file**.
   Install the archive, upgrading the existing `content_hygiene` app in place.
   Follow any restart prompt in an approved maintenance window.
2. Assign trusted users `content_hygiene_viewer` (read and export),
   `content_hygiene_reviewer` (also save decisions) or
   `content_hygiene_operator` (also scan and manage retention rules).
   Shared inventory and review notes are visible to this audience, not filtered
   again by each viewer's source permissions. Scans use the operator's own access.
3. As an administrator or operator open **Settings & Scan Status → Run quick
   scan**. Review warnings, then **Run full inventory scan**. Keep the tab open.
   A quick scan checks up to 100 entries per source; a full scan checks up to
   10,000. Confirm the scan time, coverage and counts before acting on results.

## Optional Splunk MCP Server integration

Disabled by default. No MCP installation or configuration is required for the UI.
Operators can check the local gate in Settings. The three GET tools check a saved
full inventory baseline, find visible objects in one approved app, and inspect
resolved direct links. They never run scans or return activity, owners or notes.
Splunk MCP Server controls tool registration and enablement separately. Never
use an inventory operator's token to answer another user's questions.
See the [administrator guide](https://github.com/LeiterConsulting/splunk-content-hygiene/blob/main/docs/MCP.md)
for local configuration, caller permissions and manual registration.

## Start an investigation

- **Overview → Find an object:** find an inventoried object even if it was not
  flagged for cleanup. Open an app to browse its saved inventory.
- **App inventory → Unresolved references:** choose a retained full scan. Rank
  unresolved references by reason or recorded target. Open the exact reference
  in Explorer, or export the complete queue or selected target as CSV or JSON.
- **Dependency Explorer → Assess removal impact:** inspect incoming and outgoing
  links, what might break, and what the saved evidence cannot verify.
- **Who uses this?** shows direct activity, current roles and separately
  verified structured event-time roles. **Observed downstream usage** shows
  trends for dependents. For one app, open **App inventory → Usage by user**.
- **Review changes:** compare two retained full scans for one app. Missing or
  incomparable observations do not establish that an object was deleted or fixed.
- **In-use Content:** inspect a bounded dependency footprint for attributable
  activity, Retain decisions, or a starting set you choose.
- **Review Library:** save or revisit a decision. Evidence freshness and
  app-wide retention policies are independent of that decision.

## Evidence and data

Default views use the verified inventory baseline. The queue, comparison, and pinned Explorer
investigations can reopen eligible retained snapshots; they do not substitute
another scan when the selected evidence is unavailable. On-demand usage evidence
is separate and only covers attributable saved-search and dashboard observations
from accessible native telemetry. There is no sample-data fallback.

Optional **Collect usage evidence** saves aggregate observations from
`_audit` and `_internal`. Live activity panels require operator/admin access,
existing `admin_all_objects` visibility and the applicable source permissions.
The app does not cache or export named activity. No data is sent to an external
analytics service. Protect exports as sensitive operational data.

Supported static evidence includes literal SPL and dashboard references, shared
event types and tags, declared field lineage, workflow and navigation targets,
and bounded automatic-lookup and props relationships. Configured or potential
links are not observed execution. Private layers, arbitrary expressions, and
runtime or external consumers are not fully visible. Missing activity or
unresolved references never establish removal eligibility.

New decisions, notes, and assignees are stored only in the app-local
`ch_review_revisions` journal; legacy `ch_reviews` records remain intact.
Exact-app retention policies use the separate `ch_app_policy_revisions` journal.
The authenticated coordinator rejects stale saves and preserves the user’s draft.
Archiving removes an active review or policy from the workspace without editing
customer content. Back up all three collections on upgrade. App history is not a
tamper-proof audit against privileged direct KV Store changes.

## Troubleshooting and support

- **No inventory:** check the assigned role, KV Store health and scan warnings.
  An unavailable snapshot is not an empty environment.
- **No activity or unverified roles:** check source visibility and retention.
  Historical roles require matching `audittrailv2` events. Current roles are
  not a substitute. Do not broaden permissions to fill a gap.
- **Save unavailable:** check role, coordinator activation and KV Store access.
  The Splunk service account needs its runtime lock directory under
  `$SPLUNK_HOME/var/run/splunk/content_hygiene`. Preserve the draft and reload
  saved history before retrying a conflict. Do not bypass the coordinator.

See the [user guide](https://github.com/LeiterConsulting/splunk-content-hygiene/blob/main/docs/USER_GUIDE.md)
and [troubleshooting](https://github.com/LeiterConsulting/splunk-content-hygiene/blob/main/docs/TROUBLESHOOTING.md).
Use [GitHub Issues](https://github.com/LeiterConsulting/splunk-content-hygiene/issues)
for best-effort support or [private security reporting](https://github.com/LeiterConsulting/splunk-content-hygiene/security/advisories/new)
for vulnerabilities. Never include credentials, customer content, named activity
or exported inventory in public reports.
