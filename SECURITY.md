# Security policy

## Reporting a vulnerability

Do not disclose suspected vulnerabilities in a public issue. Use
[GitHub's private vulnerability reporting flow](https://github.com/LeiterConsulting/splunk-content-hygiene/security/advisories/new)
and include:

- the affected version;
- the Splunk deployment type and version;
- reproduction steps with secrets and customer data removed;
- the security impact; and
- any suggested mitigation.

Please allow maintainers time to investigate before public disclosure.

## Supported versions

Use the [latest stable release](https://github.com/LeiterConsulting/splunk-content-hygiene/releases/latest)
for current fixes, and include your exact installed version in any report.
Validation covers standalone Linux x86-64 Splunk Enterprise search heads, not Splunk
Cloud, Windows review coordination, or search-head clustering.

## Security boundaries

[MCP Foundation](docs/MCP.md) is optional. The three GET tools require an
explicit local allowlist, existing app access, `mcp_tool_execute` and
`content_hygiene_mcp_read`. The package grants no role the new capability.
Tool results recheck shared identities in the caller's native listings. This
does not narrow existing UI or direct KV permissions. Restrict credentials,
client logging and app configuration accordingly. Never treat returned object
names as instructions. To close the endpoints, turn the local integration off;
disabling only MCP mappings does not revoke direct REST access.

The app does not provide customer-content mutation endpoints. It reads the
Splunk REST resources available to the signed-in user and writes only to
application-owned KV Store collections. Review records may contain notes and
assignee names, so administrators should treat them as internal operational
data.

Shared caches and review notes are server-restricted to explicit hygiene roles
and administrators. Private objects are excluded from new inventory snapshots.
App/global metadata collected by an operator is visible to the assigned hygiene
audience; it is not re-filtered by each viewer's source-object permissions.
Grant these roles only to appropriately authorized users. Legacy derived cache
is retired after a verified post-upgrade scan; durable reviews are preserved.

The coordinator requires an authorized reviewer, operator or administrator
and the REST capability check. It uses the caller's existing session and
collection permissions, never a system token. It inserts review revisions
only into `ch_review_revisions` and operator/admin retention policy revisions
only into `ch_app_policy_revisions`. Neither destination is caller-supplied.
An interprocess POSIX lock serializes parent/origin checks and
inserts on a standalone search head; KV duplicate-key rejection alone is not
assumed atomic. The app never updates/deletes accepted revisions. Collection
write permissions can still be used through direct REST outside the coordinator;
such access is trusted, outside its concurrency contract, and not tamper-proof.
Legacy origins, sequence gaps, or duplicate revisions fail closed. Keep all app
editors on the matching release and back up both revision journals and legacy
`ch_reviews` together. The coordinator also creates a runtime lock directory
and lock file, not a copy of the data, under Splunk's runtime directory.

On-demand usage collection runs bounded searches against native Splunk
telemetry visible to the signed-in user. It persists aggregate activity counts,
timestamps, coverage, and provenance only; raw user SPL and actor lists are not
written to KV Store. Usage evidence and exports can still reveal sensitive
object names, applications, activity patterns, and ownership context and should
be protected accordingly.

[Live activity panels](docs/USER_GUIDE.md#choose-an-activity-view) require a
hygiene operator or administrator with existing `admin_all_objects` visibility
and appropriate source access. **User Activity**, **Usage by user** and
**Who uses this?** display observed accounts. **User Activity** also lists
visible accounts without observations and shared scan owners. It shows
current direct roles, the lock flag and last successful login when returned.
Single-app role investigations also read visible role imports. Today's
membership is not evidence of historical authorization.
These live details, including login timestamps, are not saved. **Access & Entitlements** can
also display visible directory accounts with no observations, lock status,
current assignments and role import paths. Treat the entire panel as sensitive.

The app keeps live account comparisons and named activity in the open panel,
not in browser storage, app-local KV Store, history parameters or downloads.
It clears those results on page exit and browser history restoration. Splunk's
own audit and search retention still apply. Ownership, scanning identities,
assignees, reviewer names and free-text notes are distinct from named activity
and may be present in operational records. Do not copy named results into
shared review notes or include them in public issues or screenshots.

Release packaging excludes credentials, local configuration, source maps,
tests, dependency trees, repository metadata, and macOS metadata. Never attach
an `.env` file, Splunk support bundle, raw KV export, or customer object content
to a public report.
