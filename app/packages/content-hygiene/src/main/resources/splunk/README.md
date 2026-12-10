# Splunk Content Hygiene

Splunk Content Hygiene inventories real Splunk metadata, traces dependencies, and
helps admins review removal impact and ownership gaps. It does not delete,
disable, reassign, archive, or rewrite customer knowledge objects.

## Start here

- **Overview → Find an object:** find an inventoried object even if it was not
  flagged for cleanup. Open an app to browse its saved inventory.
- **App inventory → Unresolved references:** choose a retained full scan. Rank
  unresolved references by reason or recorded target. Open the exact reference
  in Explorer, or export the complete queue or selected target as CSV or JSON.
- **Dependency Explorer → Assess removal impact:** inspect incoming and outgoing
  links, what might break, and what the saved evidence cannot verify.
- **Review changes:** compare two retained full scans for one app. Missing or
  incomparable observations do not establish that an object was deleted or fixed.
- **In-use Content:** inspect a bounded dependency footprint for attributable
  activity, Retain decisions, or a starting set you choose.
- **Review Library:** save or revisit a decision. Evidence freshness and
  app-wide retention policies are independent of that decision.

## Evidence and data

Run a quick scan from **Settings & Scan Status** to check access, then a full
scan for broader inventory and dependency analysis. Default views use the
verified inventory baseline. The queue, comparison, and pinned Explorer
investigations can reopen eligible retained snapshots; they do not substitute
another scan when the selected evidence is unavailable. On-demand usage evidence
is separate and only covers attributable saved-search and dashboard observations
from accessible native telemetry. There is no sample-data fallback.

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

## Requirements and support

- Splunk Enterprise 10.2.5 or later on a standalone Linux x86-64 search head
  with healthy KV Store. Windows review coordination, search-head clustering,
  and Splunk Cloud are outside the supported scope.
- An administrator for installation; assign trusted users an explicit
  `content_hygiene_viewer`, `content_hygiene_reviewer`, or
  `content_hygiene_operator` role. Operators need the underlying permissions
  for collection. These roles do not broaden access to source data.
- For current releases, qualification, and support, see the
  [project repository](https://github.com/LeiterConsulting/splunk-content-hygiene).
  Report problems without including credentials, customer data, or exported inventory.
