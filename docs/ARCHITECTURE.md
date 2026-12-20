# Architecture

Content Hygiene is a client-driven Splunk UI Toolkit application. It
uses the current Splunk Web session to call supported Splunk REST endpoints,
normalizes visible content, analyzes explicit and bounded potential dependencies, and persists the
result in app-local KV Store collections.

```text
Splunk REST resources                     Native Splunk telemetry
        |                                          |
        v                                          v
bounded/paginated inventory collectors    aggregate usage scans
        |                                          |
        v                                          v
normalization + dependency analysis       coverage + attribution
        |                                          |
        +--------------------+---------------------+
                             |
                             v
                  app-local KV Store evidence
                             |
                             v
  Overview / Candidates / Explorer / In-use / Review Library / Ownership / Settings

Live account, role and activity reads → open panel only (no KV Store write)
```

## Runtime boundaries

- Scans are explicit and run in the initiating browser session.
- Inventory and usage remain browser-driven. The authenticated app-local Python
  coordinator handles review and app-policy revision inserts. Separate GET handlers
  expose the [optional MCP Foundation](MCP.md) and a local status check. Only
  the status check is exposed through Splunk Web. No external service is required.
  Each tool reuses saved identities and direct edge facts, validates current
  native visibility with the caller's session, and returns a bounded projection.
  It does not rerun analysis or apply a second removal-readiness algorithm.
- Default views read the latest verified inventory baseline. The unresolved
  queue, comparison, and pinned Explorer investigations can read exact retained
  snapshots without substituting newer evidence for an unavailable scan.
- Overview and the In-use report preserve navigation settings in their own
  browser history entry. Saved-scan comparison restores by reading the original
  app and scan pair again. No inventory payload, comparison result, or review
  draft is serialized into navigation state.
- The unresolved queue classifies recorded outgoing links for one app and scan.
  The target view groups exact recorded identities and leaves unknown or
  conflicting identities separate. An Explorer link pins the saved scan and,
  where applicable, the individual reference. Grouping is not a new binding.
- End-user writes are limited to app-local inventory, usage-evidence, lifecycle,
  and separate `ch_review_revisions` / `ch_app_policy_revisions` workflow state. Legacy `ch_reviews` records are read
  and preserved, not rewritten.
- Customer knowledge objects are never deleted, disabled, reassigned, or
  rewritten.
- The packaged Simple XML hosts reference a build-qualified entry script;
  deferred chunks are content-hashed. This keeps app upgrades independent of
  server-wide static-cache refreshes and avoids mixing old shells with new chunks.
- **Collect usage evidence** persists derived object-level evidence.
  [Live activity panels](USER_GUIDE.md#choose-an-activity-view) do not.
  Both use bounded, on-demand telemetry searches; neither dispatches the
  inventoried saved search or dashboard itself.

## Inventory

Collectors query apps, saved searches, dashboards, macros, lookups, data
models, indexes, sourcetypes and users. They also cover shared event types,
tag bindings, field definitions, transforms, workflow actions and navigation
menus. See [collected resources](ADMINISTRATION.md#collected-resources).
Bounded mode limits
each content collector to 100 records. Complete mode requests 200 records per
page and stops at 10,000 records per collector, marking the result incomplete
when the visible total exceeds that cap.

Logical object identities incorporate resource family, app namespace, and name.
Saved Search, Report, and Alert share one saved-search identity so schedule
changes do not detach reviews. Snapshot storage keys additionally include the
scan ID. Private user-namespace objects are excluded from the shared cache.

### Investigation perspectives (1.26.0)

Overview projects the current saved snapshot into three question-specific
lists. It uses the candidate index shared with Cleanup Candidates and Explorer,
the existing activity assessment and saved link counts. The summary read
keeps configuration and access digests for app policy checks, excluding
per-field hashes, source, review detail and caller context. It does not
download graph edges or request account activity to switch perspectives.

Browser history holds only the view, scope, filters, order, page and evidence
identifiers. Explorer opens the specified scan and warns on a changed usage
run. Returning to an updated snapshot requires explicit confirmation before
showing replacement results. No new collection, migration or write is needed.

### Saved Investigations (1.35.0)

My Investigations is opt-in on Overview. A fresh current-context check
binds the account to the page's signed-in principal and an existing hygiene
role. Only personal KV records with the expected owner and versioned field
set are accepted. A save projects four allowlisted controls, with no free text.
The client rereads a definition before editing, removing or opening it, and
verifies writes by readback. Opening remounts the workspace to read current
saved inventory, reviews and policies. Normal Back still restores the
temporary investigation scope. These are different operations; a saved
investigation never pins or preserves an evidence snapshot.

### Decisions at risk (1.37.0)

Governance, Review Library and Explorer use the same assessment over existing
review evidence. Only active Confirmed eligible records get a dependent check.
Index the displayed inventory across apps, then scope the decisions by the
reviewed app, not by the caller. No stage transition, history rewrite, new
collection or activity query is part of this check.

The comparison requires a matched subject, version 2 baselines with compatible
scope and policy, complete inbound coverage and intact relationship lists
on both sides. A fresh full scan must postdate evidence capture, not just the
original scan. The same fresh baseline is waiting, not a later observation.
Missing or stale evidence, truncated lists, inconsistent counts or digests,
unmatched sources and unverified history cannot establish a new dependent.

Count inbound sources by object ID. Ignore self, membership and ownership
links. A stronger reference from a previously possible caller is distinct
from a new caller. Keep potential and low-confidence references separate.
Summarize each review once, with direct additions first. The drill-down
keeps the displayed scan and can show several callers per decision.

### Broken reference changes (1.36.0)

The Broken references view loads the comparison only on request. The
picker lists at most 20 retained full scans. Each exact queue read checks
the manifest, row counts, scan IDs and endpoints, with limits of 60,000
objects, 150,000 edges and 150,000 findings per scan. The projection includes
object health and finding type, not review details, ownership or activity.
Both scans must still appear with the same metadata after the reads.

Group by exact source app and object ID. Compare the distinct relationship
and scoped target ID pairs supported by explicit missing-catalog receipts.
Edge IDs link to Explorer but do not establish identity across scans.
Unknown receipts, potential links, ambiguous resolution and dynamic selectors
cannot prove a missing target. Comparable scans require matching recorded
scope and collector versions, including supported dependency analysis.
Limited scans can corroborate positive observations, not one-sided changes.
Browser history holds navigation settings only. There is no new KV schema,
automatic collector, review mutation or named activity history.

### Access & Entitlements (1.28.0)

Explorer checks caller privileges, saved scope and exact live definition
before requesting account evidence. It reads paged catalogs (200 per
page, 10,000 maximum per source) and a fixed one-shot search. The latter
shares the object activity job deduplication and 4,000 account/week/kind
row limit, with hourly source coverage for the requested window.

For each read ACL a reverse breadth-first walk through visible role
imports yields one shortest proof per role, with a 32-role path bound.
Cycles cannot extend a path indefinitely. Prefer a named role grant, then
everyone, then a separately labeled `admin_all_objects` path. Missing rules
are never filled from ownership or role names. Accounts can satisfy the
object and app rules through different assigned roles. A lock, unknown
account status or disabled app prevents a verified match. These are
visible paths, not a simulation of the authorization engine.

Compare exact account names, keeping observations even if the account is
no longer visible. Avoid joins to historical roles or directory groups.
Results and filters live only in the open panel; abort pending reads on
exit and discard late replies. No named result goes into navigation,
exports, shared state, caches or review records.

Legacy audit extraction can populate `savedsearch_name` from the SPL
inside a search event. The shared legacy guard rejects multi-valued names
and audit rows with a `savedsearch_name=` assignment in the extracted
search text before counting jobs. This deliberately withholds ambiguous
rows, including real searches that analyze those fields. Scheduler records
and structured event-role reads do not depend on that extraction.

### User Activity (1.27.0; accounts in 1.29.0, role activity in 1.30.0)

The operator-only fourth perspective requests no named evidence until Load.
It rechecks the caller, saved scan, app scope and current catalogs, then
issues at most two fixed, one-shot telemetry searches for up to three apps.
Both use the same time boundaries. Each returns at most 4,000 daily
account/object/kind observations plus a truncation sentinel and source-hour
checks. Job identifiers are used inside Splunk for deduplication, not returned.
The shared attribution check also applies to one-app account reports,
Explorer and downstream usage. A changed definition or an observation before
the verified version cannot be credited to the current shared object.

The panel derives UTC weeks and distinct account counts in memory. Visible
direct assignments populate the picker independently of activity truncation.
For a single app, a paged read of role names and imports also includes
unassigned roles. The panel walks the visible reverse import graph once per
selection using the same 32-role bound as Access & Entitlements. Membership
is keyed by exact account name; overlapping import paths never multiply jobs.
Missing imports limit the evidence, not the available direct assignments.
Multiple apps keep direct grouping only. No identity is sent to a telemetry
query and there is no separate query for each role, member or object.
The account selector unions exact names from observations, saved shared owners
in scope and the current visible directory. Only the live directory request
adds `last_successful_login`; the panel accepts positive integer epoch seconds
no later than the read. The lock flag and current roles are independent. Neither
a missing directory nor unavailable telemetry removes the saved ownership list.
App selection, scan and duration can survive Back, but not the pivot identity,
results or named filters. No new storage, review actions, exports or permissions.

### Ownership continuity (1.31.0)

Only the one-app account action requests the exact saved dependency graph.
It intersects app/global ownership with current listings by type, app,
canonical name, owner and sharing. Changes or gaps in the definition check
withhold observations. Live-only schedules are flagged without inventing
saved paths. Other content types retain scan-time ownership.

A breadth-first walk covers 50 prioritized roots, three hops, 20,000 incoming
edge visits and 500 supported paths. It excludes unresolved, duplicate-ID,
ownership, containment and out-of-scope edges. One path per root and supported
dependent is annotated with saved caller context. Activity uses the existing
downstream queries for up to 24 unique verified objects, schedules first.
At most two aggregate searches reuse the parent window end; no account filter
is applied. Neither paths nor aggregate results enter review or scan storage.
The check is cancelled on exit. Changing the account discards its results.

### Role dependency and change impact (1.32.0)

One explicit action rechecks operator access, the current baseline ID and
completion time. The client refreshes the visible role, directory, app
and object catalogs, using the same access reader as Explorer. It reuses
the activity window in memory without issuing another telemetry query.
An exact current listing may expose its read rules even if a missing or
changed definition date prevents historical attribution.

The original graph supplies membership and grants. A second graph drops
the role from assignments, import edges and read lists before recomputing
app and object grants separately. It never subtracts one displayed path
from a list of proofs. The check is bounded to 32 roles per path, 50,000
import edges, 200 members, 250 objects, 10,000 pairs and a traversal work
budget. Only whole object comparisons enter the table. Unsupported or
private content is outside scope. Neither graph is persisted.

## Dependency analysis

The parser recognizes explicit saved-search references in dashboards and
static references in SPL to macros, lookups, saved searches, data models,
indexes, and sourcetypes. It preserves direction, relation, confidence,
evidence, source location, resolution state, and scan provenance.

Dynamic or wildcard names are not declared broken. Command-like text inside SPL
string literals is ignored. An absent sourcetype is not treated as proof of a
broken reference because the visible catalog may not be authoritative.

The lexer preserves quoted strings, comments, command context, subsearches, and
macro argument counts. Dashboard JSON is parsed before extracting queries;
Simple XML uses structured elements. Unsupported and malformed sources retain
per-object diagnostics. Exact-name indexes apply same-app and global-export
visibility rules rather than guessing at foreign app-scoped targets. Explicit
lookup-filename and app-membership relationships use `uses_file` and `belongs_to`.

### Automatic lookups and implicit props

The paginated native `data/props/lookups` GET catalog supplies `LOOKUP-*` rule
identities, ACL namespace, stanza and canonical transform name. Returned rule
fields are fingerprinted before the raw declaration is discarded. No customer
SPL is dispatched and no arbitrary props file or filesystem is read. The
canonical transform is checked against the returned declaration; malformed or
dynamic values remain gaps rather than guessed broken dependencies.

Rules bind to lookup definitions (`uses_lookup`), which retain their existing
configured file edges. A namespace/scope index matches positive exact
`sourcetype`, `host` or `source` event selectors in saved searches and dashboard
base searches. Ordinary SPL field-value filters compare case-insensitively;
matching includes possible case variants while retaining each original props
identity. CASE/TERM directives remain unverified. Selectors after a transform or unexpanded
macro, negative/wildcard filters, non-event generators and dashboard post-process
queries are not treated as original event scope. Macro/data-model invocation
contexts are disclosed rather than assigned their definition app.

`may_apply_automatic_lookup` and exported-rule `may_use_lookup` bindings are
potential configuration possibilities, not execution telemetry. Same-app and
global visibility resolution retains ambiguity/private-shadow protections.
Exported rules can bind differently in another invoking app; alternative visible
definition contexts remain potential and no missing originating-app definition
alone proves the exported rule broken.

Matching is capped at 250 inferred edges per source and 50,000 per scan. Inspected
candidates also consume a shared 100,000-visit scan budget and a 5,000-visit
per-source budget, including duplicate or withheld contexts. Exhaustion is an
explicit coverage gap, never evidence that omitted relationships do not exist.
Customer regex is not executed. Supported literal, bounded pattern, and
captured default relationships are described in the
[coverage matrix](DEPENDENCY_COVERAGE.md#supported-sources). Full effective
precedence and private/system inheritance, sourcetype rewrites, and runtime
input-field availability remain unverified. Collection, parsing, and resolution
stay distinct.

Potential status and weakest path confidence propagate through multi-hop
required-content and removal-impact witnesses, UI details and CSV/JSON exports.
New catalog/configuration/adjacency evidence can change review validity, never
the stored stage, note, assignee or evidence baseline. Existing snapshots remain
readable; run a complete scan after upgrading to collect the new catalog.

The source contracts are documented in Splunk's
[knowledge REST endpoint reference](https://help.splunk.com/en/splunk-enterprise/rest-api-reference/9.4/knowledge-endpoints/knowledge-endpoint-descriptions)
(`data/props/lookups`) and
[props.conf specification](https://help.splunk.com/en/splunk-enterprise/administer/admin-manual/10.4/configuration-file-reference/10.4.0-configuration-file-reference/props.conf).
SPL case behavior is documented in
[Use fields to search](https://help.splunk.com/en/splunk-enterprise/search/search-tutorial/9.0/part-4-searching-the-tutorial-data/use-fields-to-search).

### Event-type/tag and field coverage

Native `saved/eventtypes` and `configs/conf-tags` GET catalogs provide
authoritative per-entry ACL/namespace and paging totals. `search/tags` summaries
are not the shared-inventory authority because their response lacks those
contracts. Each tag assignment has its own canonical identity; stanza paging
counts are distinct from expanded assignment counts.

Bounded literal equality/IN parsing preserves include/exclude polarity.
Name/field/namespace indexes and exact-ID resolution avoid an estate-wide target
scan for each reference. Private shadows, duplicate exports, case collisions,
unknown enabled states and URI-like values remain qualified rather than guessed.
System inheritance and implicit classification are not complete. No inventoried
SPL, regex or expression is executed to prove a relationship.

Explorer, review freshness, required-content, impact and CSV/JSON share the same
edge identities and potential-path semantics. Coverage policies v2 (event/tag)
and v3 (field lineage) never rewrite earlier decisions or captured evidence.
The extension uses the existing app-local cache and permissions; it adds no
server endpoint or restart requirement.

The separately bounded field-lineage increment uses four native GET catalogs:
`data/props/extractions`, `data/props/fieldaliases`, `data/props/calcfields` and
`data/transforms/extractions`. Strict pagination, shared ACL identity, duplicate
omission and 10,000-entry family caps reuse existing app-local snapshot handling.
Decoders retain compact facts rather than raw PCRE or expression bodies.
An exact GET-only Web exposure supplies the native calculated-field collection
route omitted by older Enterprise defaults. Native authentication/ACL checks are
unchanged; no child wildcard, new handler/capability or source-write method is
added. This is not a general-purpose proxy.

An indexed matcher binds literal ordered REPORT targets and compatible field
producers/consumers by exact event scope, literal field name, namespace and phase.
REPORT output provenance is checked again in the consumer's possible app context;
same-name local overrides with different outputs do not leave ghost exported
producers. Calculated fields are parallel; aliases do not chain. Literal automatic
lookup event-input mappings can depend on earlier declared field phases. Positive
exact original-event selectors witness possible props callers without proving
field consumption. Reusable sources do not inherit their owning app as a caller.
Per-source/scan edges, producer-index entries and candidate visits are bounded;
every reached ceiling adds a coverage gap. PCRE compilation/matching, expression execution,
cross-transform availability, full props precedence and effective values remain
outside the supported contract. Installed/native qualification is build-specific;
see the compatibility policy rather than treating decoder tests as runtime proof.

Source-context hardening also checks the declaration being invoked,
not only its dependency target. Exact same-identity local overrides or excluded/
unmapped private source configuration withhold that namespace's guessed REPORT
or field-input binding and add an uncertainty diagnostic. Unshadowed alternatives
remain potential. This is not complete effective-props evaluation. Build-specific
native qualification is separate. Splunk's [app/user configuration precedence](https://help.splunk.com/en/splunk-enterprise/administer/admin-manual/10.4/administer-splunk-enterprise-with-configuration-files/configuration-file-precedence)
distinguishes the invoking app and current user from other exported definitions;
the shared cache cannot prove every user's resulting configuration.

Compact optional configuration contexts retain the source/dependency declaring
apps, possible invoking namespace, local/exported candidate status and original
literal selector witness. They do not assert an effective winner. Bounded merged
contexts retain partial diagnostics at their 250-context ceiling. Ordinary
multivalue calculated inputs (`mvappend`, `mvcount`, `mvindex`, `mvjoin`, `mvdedup`,
`split`) extend the lexical subset; binding/dynamic functions remain unsupported.

Automatic lookup facts include literal input/output column-to-event AS mappings
and explicit OUTPUT/OUTPUTNEW mode. No output list means unknown output columns,
not lookup-row sampling. No lookup producer joins or same-phase chaining is
introduced. These fixed-key facts and context evidence share strict cache/schema
projection, review-evidence hashing, Explorer/Library disclosures, required-content,
impact and CSV/JSON. The [native props specification](https://help.splunk.com/en/splunk-enterprise/administer/admin-manual/10.2/configuration-file-reference/10.2.7-configuration-file-reference/props.conf)
defines overwrite/preserve semantics; configured mappings do not establish values.

The 1.4 development increment adds a bounded lexical capture-declaration reader,
not a regex engine. It recognizes supported named groups and numbering while
skipping literals/classes/comments; unsupported control/numbering constructs
discard incomplete output guesses. Inline source clauses retain inputs without
asserting same-phase availability. Search-time transforms require unambiguous
REGEX/FORMAT or DELIMS/FIELDS attribution and safe native key-cleaning semantics;
index-time/routing and dynamic output mechanisms remain outside the producer set.
Compact names/positions project through the existing cache and potential matcher.
Shared/private overrides are rechecked without exporting private identities.
Policy v4 preserves v1/v2/v3 baselines, and older snapshots request recollection.

The native shapes and search-time ordering are documented in the
[10.2 knowledge REST reference](https://help.splunk.com/en/splunk-enterprise/rest-api-reference/10.2/knowledge-endpoints/knowledge-endpoint-descriptions)
and [10.2 props.conf specification](https://help.splunk.com/en/splunk-enterprise/administer/admin-manual/10.2/configuration-file-reference/10.2.7-configuration-file-reference/props.conf).

## Usage evidence

Usage runs are separate from inventory snapshots and reference the inventory
scan used for attribution. The saved-search source aggregates distinct search
IDs from `_audit` / `audittrail`; the dashboard source aggregates successful
GET requests to application views from `splunk_web_access`. The aggregate scan
pipeline groups by app and object, never by account. Case folding finds
possible collisions, not proof of identity. A row without a unique match
cannot justify a clean zero for any implicated object.

The aggregate check uses one fixed, half-open interval per run. An appended
[tstats](https://help.splunk.com/en/splunk-enterprise/spl-search-reference/10.2/search-commands/tstats)
search on the same index and sourcetype counts distinct full clock hours with
events. Both the aggregate scan and Usage by user require all full hours and
an event within one hour of each boundary. Only counts and endpoints are
returned for this check. The gate does not prove visibility of all events.
Empty, inaccessible, capped, warning-bearing or incomplete results cannot
establish non-use. An unreliable activity timestamp preserves the count but
cannot establish dated use or dormancy.

The saved check separately verifies the object's name, app, sharing, owner
and modification time against an in-memory, bounded catalog. Private copies,
ambiguous global names and cross-app matches can block attribution even
when source hours pass. Catalog rows and activity accounts are not saved.
The aggregate search groups by job ID when available, checks for conflicting
outcomes and keeps the last successful time separate from the last observation.

The overlay can lower abandonment confidence for a current attributed
successful execution or dashboard request, not a failed or skipped attempt.
It can increase confidence or produce a dormant review finding only for a
complete window associated with the current inventory and an object that was
not modified after the observation window. Evidence is current for at most
seven days after its window ends; one validity function drives classification,
filters, details, readiness, and exports. Zero observations are always described as
review evidence rather than proof of non-use.

### Removal-impact derivation

Dependency Explorer performs a cycle-safe breadth-first traversal against the
persisted, unfiltered edge set. Starting from the selected object, it follows
inbound edges to direct consumers and then continues through their consumers up
to the selected one-to-five-hop depth. Each affected object retains its
shortest known path, relation, weakest path confidence, potential-path status,
source evidence, and likely outcome.
Traversal is capped at 500 affected objects and reports truncation rather than
silently presenting a complete result.

The analysis combines the persisted removal-impact indicator with captured
blast-radius evidence, cross-app scope, protected objects, unresolved targets,
scan completeness, and Review Library state. It derives recommendations at
render/export time and does not persist a new decision or change customer
content.

## Persistence

Scan lifecycle state and a recoverable lock are written before collection.
Objects, edges, findings, and owners are prepared under a new scan identifier;
counts, uniqueness, and endpoints are verified before a manifest is published.
The complete baseline is retained across bounded or incomplete checks. Usage
evidence is persisted under its own run identifier and overlaid
conservatively at read time. Review records remain independent from snapshot
replacement, snapshot current usage provenance when created, and survive when an
object is no longer visible.

### Change-aware review evidence

The Overview comparison is separate from per-review baselines. It reads two
retained full-mode scan records, verifies the cached object/link projections
against recorded counts and endpoints, and loads configuration fingerprints only
for the selected app. No new source read, usage search, or persistence happens
when comparing. New explicit full scans include a digest of the already
available scanning identity, roles and collector coverage. Older scans remain
readable without a digest, and matching digests do not prove effective
visibility is unchanged.

Comparison is bounded to 60,000 objects and 150,000 links per snapshot, pages
results, and retains at most 25 direct consumer witnesses and 25 witnesses for
each direction of link change per object. Parser/collector version mismatches
suppress fingerprint and link-delta claims. Relations inferred from held
metadata are not evidence a consumer ran, failed, or stopped being required.

Collectors fingerprint non-operational returned configuration before discarding
raw definitions. Field names are values in compact arrays, not dotted/dollar
document keys that KV `batch_save` rejects. Analysis builds one object/adjacency
index and attaches full neighborhood digests plus bounded manifests in yielding
chunks. Library loading can compare these per-object records without downloading
the entire edge collection; Explorer retains its full graph for impact analysis.
Snapshot publication verifies projected identities/endpoints rather than
re-downloading complete evidence. Overview, Ownership, and Settings omit review
manifests; review-capable views omit duplicate top-level configuration hashes.

Saved decisions and explicit evidence baselines are independent. Comparison maps
are memoized per snapshot/review set and refresh their time gates once a minute
or on window focus, not on each filter keystroke. Known changes remain actionable
even with partial coverage, but partial/old evidence cannot establish Current.
Normal note/stage edits retain the baseline and original at-review facts.

Coverage is indexed by possible target type, namespace, and optional exact name,
so an unrelated dynamic index expression does not invalidate every macro. Missing
source catalogs still propagate uncertainty, private-source identities never enter
the shared cache, and unmodeled external/dashboard navigation remains partial.
The supported static scope is explicit rather than a claim of universal visibility.

Review saves use the authenticated `content_hygiene/review_revisions` coordinator,
which holds a POSIX interprocess file lock, rechecks the parent/legacy origin,
and inserts into the application journal. KV duplicate-key rejection alone is
not assumed atomic. The endpoint uses the caller's session, checks the named
hygiene role and capability, and never accepts a write destination from the
request. It rejects search-head-cluster and non-POSIX use. New reviewer/time
metadata comes from authenticated server context and the server clock.
Compact headers validate sequence continuity; heads and referenced
captures load in bounded batches. A legacy origin digest detects old-client
divergence. The UI freezes an editor's base revision while dirty and offers
explicit comparison/reconciliation after a conflict. Archive/restore appends
history rather than deleting accepted decisions. Collection-level permissions
do not protect against direct journal modification outside the coordinator.
Only standalone POSIX search heads are supported for coordinated review writes.

JSON Schemas in [`schemas/`](../schemas/) document the normalized records.

## Frontend

Seven standard Simple XML dashboards provide only a mount point and native
Splunk chrome, not searches or custom Mako templates. The entry waits for
Simple XML readiness and mounts one React root. Chunk URLs use Splunk's
locale/proxy/build-aware static URL helper rather than inferred script locations.
The native theme API is loaded through AMD under Simple XML (or the standard
helper outside AMD), preserving the signed-in user's preference. Host CSS is
scoped to this workspace's canvas and heading inheritance; native navigation
remains owned by Splunk.

The source is a Yarn 1 workspace:

- `app/packages/overview`: reusable React application, pages, services, exports,
  and tests
- `app/packages/content-hygiene`: Splunk page entries, configuration resources,
  metadata, and production packaging

Webpack emits one shared, cacheable shell and deferred view chunks, avoiding a
full duplicate application entry per view. Summary pages do not download graph
edges or owner records they do not use. REST reads have bounded timeouts and a
single retry for transient status codes; writes are never automatically replayed.
Production source maps are disabled and staging output is not committed.

The relationship workspace uses indexed adjacency and a deterministic
directional layout, rather than a full-estate force simulation. Hubs group by
app/type, expand incrementally, and disclose the 60-card render budget. Graph
inspection and center selection are separate. Related and affected-object
tables paginate; impact traversal retains its independent 500-object safety cap.
