# Administration

## Access model

For optional agent queries, see [MCP Foundation](MCP.md). Existing role
assignments do not turn it on. Operators can check local status in Settings;
only administrators should manage the local override, capabilities and MCP tools.

The app uses the signed-in user's Splunk session. Inventory completeness is
therefore limited to REST resources that user is allowed to see.

The server enforces an explicit hygiene audience. Assign these roles only to
trusted operators authorized to see shared operational metadata and review notes:

| Role | View and export | Maintain reviews | Manage app-wide policies | Collect inventory and usage |
| --- | --- | --- | --- | --- |
| `content_hygiene_viewer` | Yes | No | No | No |
| `content_hygiene_reviewer` | Yes | Yes | No | No |
| `content_hygiene_operator` | Yes | Yes | Yes | Yes |
| `admin` / `sc_admin` | Yes | Yes | Yes | Yes |

No role is assigned automatically. Use the named role directly on an account
for the corresponding UI actions. These roles do not grant broader source REST
or index-search capabilities; collection still requires appropriate existing
permissions. Collection data is not exported to other apps. User-private objects
are excluded from the shared inventory. App/global metadata collected by an
operator is shared with the hygiene audience, not re-filtered per viewer. Treat
exports as internal operational data.

For initial evaluation, run scans with a suitably authorized operator. If a restricted role is
used, validate access to every supported REST resource and treat collector
warnings as a partial inventory—not as proof of absence.

Usage evidence additionally depends on search access to `_audit` (`audittrail`) for
saved-search activity and `_internal` `splunk_web_access` events for dashboard
access. Each source is evaluated independently. Missing permissions, retention
gaps, empty sources, and truncated results remain explicit and never become
evidence of inactivity.

The saved aggregate check, **Usage by user**, **User Activity** and
**Access & Entitlements** include bounded hourly source checks using
`tstats`. **Who uses this?** and **Observed downstream usage** show source
spans instead; a span cannot establish hourly completeness.
The hourly check uses the caller's access to the same index and
sourcetype, not an app-owned service account. A missing or restricted check
cannot support an inactivity finding. A quiet source may legitimately fail
the hourly test. Do not widen permissions just to obtain a complete result.
An upgrade does not trigger a scan or rewrite review baselines.

For the saved aggregate check to **verify object identity**, the collecting
operator also needs existing `admin_all_objects` visibility. The app reads
names and access metadata across app namespaces from `saved/searches` and
`data/ui/views` (200 per page, at most 10,000 entries per catalog). Private
copies can affect matching but are not added to the shared inventory.
Without this access or a consistent catalog, source hours can still be
reported, but the app cannot verify use or inactivity for that source's
objects. No capabilities are added.

**Usage by user** is separate from the saved aggregate overlay. It requires an
operator with existing `admin_all_objects` visibility to check for private
and exported name collisions, plus the existing native source permissions.
The app-local `content_hygiene_review` capability controls the save coordinator;
it does not grant native search, directory or catalog access. The app passes no
elevated credentials for activity checks. Named
results stay in the open browser panel; no account activity or role assignment
is added to the shared store. Directory failure limits role filtering rather
than being interpreted as no roles. Named search jobs currently use the legacy
`audittrail` stream; other audit formats are not interpreted by this panel.

**User Activity** applies the same operator and all-object boundary to
one to three apps from a single inventory. It reads the visible user
directory for current direct roles, lock state and last successful login.
It checks Web requests, legacy audit and successful scheduler jobs.
For one app it also reads names and `imported_roles` from
`authorization/roles` under the caller's existing permissions. Failure of
that read leaves direct assignments available. A user-directory failure
prevents member attribution without removing saved owners or observed names.
A missing app catalog
withholds affected objects. Account and role selections never enter
investigation history, exports, app diagnostics or the shared usage overlay.

**Investigate role impact** rechecks the operator and all-object boundary.
It reads current assignments, lock state, role imports and capabilities,
app state, and app and object read rules using the caller's session.
It compares paths in memory; it does not modify roles or run additional
activity searches. The result cannot predict data access or job execution.

**Check retirement impact** rechecks the same permissions for one app and
reads the selected saved graph. Current listings come from `data/ui/views`
and `saved/searches`, including `is_scheduled` and `disabled` for searches.
The check uses at most two more fixed one-shot searches. Results group
observations by object, not person. No reassignment, role change, schedule
edit, review write or new collection is involved.

Explorer’s **Who uses this?** uses the same permission boundary for one exact
shared object. It uses successful scheduler records as corroboration for
scheduled jobs and never treats a skipped run as a success. It does not widen
permissions, enable additional audit sources, or store named results.

**Roles recorded at event time** in **Who uses this?** uses only
`audittrailv2` search events with an explicit actor, role set, exact app,
saved-search name and job ID. It never joins to legacy audit by time or
account name. No audit settings or directory group configuration are changed.
Missing, malformed or incomplete structured evidence stays unverified.

**Access & Entitlements** uses the same caller checks. In addition to the
object catalog and direct activity sources it reads current account roles
and lock status from `authentication/users`, role imports and capabilities
from `authorization/roles`, and the app's read ACL and disabled flag from
`apps/local`. If the caller cannot read a source, treat its evidence as
unverified. Do not expand privileges to fill a gap. A full directory may
not be visible even to a caller who can inspect every knowledge object.
This panel can show accounts with no observed activity. It checks current
read grants, not roles at event time. The role import paths it displays do
not change the role checks for operating Content Hygiene itself.
See Splunk's [object permissions](https://help.splunk.com/en/splunk-enterprise/manage-knowledge-objects/knowledge-management-manual/10.0/get-started-with-knowledge-objects/manage-knowledge-object-permissions)
and [role inheritance and capabilities](https://help.splunk.com/en/splunk-enterprise/administer/admin-manual/10.2/configuration-file-reference/10.2.8-configuration-file-reference/authorize.conf).

**Observed downstream usage** uses the same permission boundary and reads
aggregate weekly counts only. It verifies one saved path per dependent and
each candidate’s current catalog identity, reads at most 24 supported objects,
and runs at most two one-shot telemetry searches per request. It does not
request account names, roles, or raw events, and does not update app-local
records or change removal scoring.

## Collected resources

- Installed apps
- Saved searches, reports, and alerts
- Classic and Dashboard Studio view definitions
- Macros
- Lookup definitions and REST-visible lookup files
- Automatic lookup rules and supported shared field extractions, aliases,
  calculated fields, and transforms
- Shared event types, tag bindings, workflow actions, and navigation menus
- Data models
- Indexes
- Sourcetypes
- Users for ownership correlation
- Saved-search execution observations from `_audit`
- Dashboard-access observations from `splunk_web_access`
- For applicable live panels only: successful scheduler jobs from
  `_internal`, structured search audit roles from `_audit`, and current
  account, role and permission evidence. These reads are not inventory
  collectors and add no account activity to the shared usage overlay.

No arbitrary filesystem scan, external network service, or shell/subprocess
command runs in the installed app. A narrow Python REST coordinator serializes
app-local review writes using a runtime lock under
`$SPLUNK_HOME/var/run/splunk/content_hygiene/`. The Splunk service account must be
able to create this directory and its lock file. The lock releases when the
process exits; do not delete it while saves are active.

## KV Store collections

- `ch_objects`: normalized, immutable scan-qualified objects
- `ch_edges`: directional dependency evidence
- `ch_findings`: scan-specific findings
- `ch_owners`: ownership summaries
- `ch_usage_evidence`: per-object usage observations, window coverage, and
  provenance
- `ch_scan_runs`: lifecycle, counts, warnings, and checkpoints
- `ch_reviews`: preserved legacy decisions, read-only to the application
- `ch_review_revisions`: accepted review revisions, evidence captures, and
  archive/restore history
- `ch_app_policy_revisions`: independent exact-app retention policy revisions,
  with server-attributed actor/time and recoverable disable/archive/reactivation
- `ch_settings`: scan lock and verified inventory manifest
- `ch_exemptions`: reserved app-owned configuration state
- `ch_investigations`: optional personal investigation definitions. The UI
  uses the signed-in user's data namespace, not the shared inventory namespace.
  The existing hygiene audience, including viewers, can maintain personal
  settings. No new source permissions, scan rights or review rights are needed.

**Personal view storage.** This is an app-level collection with per-user
data requests, not a separate collection or encryption boundary per person.
Splunk administrators with broader access may be able to read user namespaces.
Keep the collection private to this app and include it in normal backups.
The UI checks the current account and role, rejects shared or unexpected
records, and requests only a bounded list. Avoid concurrent edits in separate
tabs. Readback and stale record checks are not a transactional lock.
The app never uses these definitions to run SPL or change scan retention.
See [Splunk KV Store namespaces](https://help.splunk.com/en/splunk-enterprise/rest-api-reference/10.6/kv-store-endpoints/kv-store-endpoint-descriptions).

Every snapshot uses new storage keys. Counts and reference integrity are
verified before an operational manifest is published. Failed or cancelled runs
cannot overwrite the baseline. A bounded or incomplete scan does not replace
an established complete baseline. A 30-minute app-local lock prevents overlap;
an expired or superseded lock cannot publish a snapshot. Cancel stops further
browser requests; an already accepted server request may finish.

After publication, retention preserves the baseline, the latest run, three
recent immutable inventory snapshots, and three recent usage runs with their
inventory bases. Superseded derived records are retired by exact app-owned scan
ID; scan summaries and durable reviews remain. Legacy pre-0.4 snapshots are not
trusted as baselines and their derived cache is retired after a verified scan.

Investigations using **Unresolved references** or **Review changes** do not
extend scan retention. Export any evidence you need to keep before its scan is
retired. Keep CSV/JSON exports in approved storage; they can include object
names, namespaces, and source locations.
Retirement refuses malformed or missing scan identities and can never issue an
empty deletion filter. KV checkpoints preserve full documents because Splunk's
update endpoint replaces records rather than applying partial merges.

Review journals are not retired with scan snapshots. The application inserts a
new deterministic object/sequence key for every accepted edit. The server-side
coordinator serializes and rechecks saves, admitting only one successor. KV
duplicate-key rejection alone is not an atomicity guarantee. The app never updates or deletes accepted journal
documents. Reviewer/operator KV permissions are collection-level and still allow
direct REST modification outside the app. The journal is not a tamper-proof audit;
new revision reviewer names/times come from the authenticated server context and
server clock, and KV `_user` is the shared storage namespace, not the reviewer.
Restrict direct KV access accordingly. All app editors must use the coordinator;
direct raw KV modification is outside its conflict-safety contract.

This is application-level serialization, not a database transaction or a
cross-host lock. A process, transport, or storage failure can leave a save outcome
uncertain. Writes are not replayed; missing, duplicate, or inconsistent journal
history blocks subsequent edits. Preserve drafts and both collections for
administrative recovery rather than deleting conflicting decisions.

The coordinator accepts the `content_hygiene_review` capability or existing
administrative `admin_all_objects`, verifies the named role, and uses the caller's existing
collection permissions. It receives no system token and has no customer-content
write destination. Coordinated saves require a standalone POSIX search head;
search-head clusters and Windows coordination are not supported.
The app capability is inherited by reviewer/operator roles and explicitly enabled
for existing `admin`/`sc_admin` roles so administrators can assign the app roles.
It grants no customer-source capability.

Back up `ch_reviews` and `ch_review_revisions` together. Do not prune individual
revisions: sequence integrity, preserved legacy origins, and evidence references
are required to reconstruct current decisions. Revisions retain compact decision
snapshots; evidence payloads are referenced rather than copied on ordinary edits.
Library loading validates all compact revision headers, then fetches heads and
referenced captures in bounded batches. History details load 20 at a time. This
reduces payload duplication but does not make journal growth free or establish an
unlimited-scale guarantee.

Back up `ch_app_policy_revisions` as well. It is independent from individual
decisions and never retired with scans. Policy writes use the same serialized
coordinator but require the operator/admin role and exact collection permission;
reviewer authority alone cannot manage a policy. The server validates expected
parents and current full-preview app configuration/ACL scope before activation.
Disabling/archiving preserves the last scope and works for missing apps. Policy
history is not tamper-proof against privileged direct KV modification. The UI
requires consistent complete keyset reads; duplicate, gapped, malformed or
over-capacity history is unavailable, never silently treated as no protection.
There is a 10,000-policy-revision safety capacity across all apps, with a warning
at 9,000. Plan supported backup/recovery or capacity work before exhaustion;
do not delete individual revisions as a workaround. Policy/history displays page
25 rows, and full history exports are separate from snapshot/Library backups.

Saved usage runs share the scan lock but are stored separately from inventory
snapshots. Splunk returns object-level aggregates and source coverage for
these checks, not raw search text or actor lists. The app saves counts,
outcomes, timestamps, coverage and attribution with their scan provenance.
The live account panels are separate and do not update these records.

## Operational guidance

- Begin with a bounded scan after install or upgrade.
- Schedule complete scans through an operator workflow only after evaluating
  their effect on the search head; automatic scheduling is not included.
- Keep the initiating browser tab open.
- Investigate visible-record counts that reach the 10,000 cap.
- Preserve and review scan warnings with exported reports.
- Start with a 30-day usage window, inspect search-head impact, and expand to
  90 or 180 days only when retention and workload permit.
- **Collect usage evidence** has a 140-second browser limit per source
  search and a 10,000-row activity cap. A timeout, warning or cap makes
  that source incomplete.
- Live telemetry requests have a 130-second browser limit per search.
  **Usage by user** and **User Activity** process up to 4,000 activity
  rows per search. **Access & Entitlements** and **Who uses this?**
  process up to 4,000 direct account/week/activity-kind rows for the
  object. These are row limits, not counts of individual events or users.
  Try a shorter window or fewer apps if results are limited.
- Treat a complete window with zero observations as investigation evidence,
  never as automatic removal authorization.
- Usage evidence expires for decision-making seven days after its window ends.
  Inventory mismatches and later object modifications also invalidate it.
  Historical evidence is labeled and cannot establish current readiness.
- Back up app-owned KV Store data under the same policy as other internal
  operational metadata.
- Treat review notes and assignees as potentially sensitive.

## Troubleshooting

**No snapshot is shown after upgrade:** run a complete scan from Settings to
establish an immutable baseline. Existing reviews remain available. The app
intentionally has no fallback dataset.

**A scan is partial:** inspect the collector warning and the signed-in user's
capabilities. Re-run after correcting access; do not interpret unseen objects
as absent.

**A scan appears locked:** wait for the active browser-session scan to finish.
An abandoned lock expires after 30 minutes.

**A relationship is unresolved:** inspect its confidence, evidence, and source
location. Dynamic names, tokenized SPL, app namespaces, and incomplete
collector visibility can prevent resolution.

**Usage coverage is partial or unavailable:** verify that the initiating role
can search `_audit` and `_internal`, then compare the requested window with
local retention. The app intentionally leaves affected objects unclassified
rather than converting missing telemetry into “unused.”

**Review updates fail:** verify KV Store health and the assigned hygiene role's
write access to `content_hygiene` collection `ch_review_revisions`. Do not enable
legacy writes as a workaround. See [Troubleshooting](TROUBLESHOOTING.md).
