# Troubleshooting

## Why did a previously complete usage check become partial?

Since 1.25.0, coverage requires evidence inside the requested interval. In
**Settings → Logs checked**, look for **Hourly coverage not verified** on an
older check. Its saved record and any decisions remain unchanged. For a new
check, start with 30 days. Compare the full hours with source events against
the expected total and inspect source warnings. A gap can be normal on a quiet
instance. Check retention and visibility before assuming a collection failure.
If an object is still partial, inspect its activity identity and timestamps.
For objects without direct measurement, check dependents and consult the owner;
adding a note cannot supply missing activity.

**Hourly checks passed** describes the logs, not a particular object. For
**Identity not verified**, compare the saved inventory with the live object
and check the operator's existing catalog visibility. For **Conflicting
evidence**, look for private copies, global names used from another app or
conflicting job outcomes. For **No verified success**, check the scheduler,
execution permissions and job history. Do not clear a decision or delete a
scan to address any of these messages.

## Overview has no inventory or cannot load it

**No inventory scan yet** means the app has no published baseline. An
operator or administrator can open scan settings and run a quick scan. A
viewer or reviewer can check status but cannot start collection. Usage checks
need inventory first.

**Inventory unavailable** means the read failed. Check KV Store health,
the signed-in user's hygiene role and the scan warning before starting a new
scan. Do not remove the app, reset the collections or delete saved reviews to
clear a loading error. A successful scan with no visible objects is a third
case: check source permissions and scope in **View scan details**.

## I cannot find an object in Candidates, or the map is not shown

Candidates only lists objects the scan flagged. Use **Overview → Find an
object** to search everything visible in the saved inventory, including
protected objects. An app name opens that app’s full inventory. If neither
search finds the object, check the scan date and **View scan details** before
assuming it was removed.

In Explorer, searching does not change the object you’re viewing until you
choose a result. Large lists and app investigations start in list view; select
**Show dependency map** for the graph. App membership is a namespace fact, not
usage. Refreshing evidence cannot remove built-in protection.

Browser Back restores the original comparison or required-content report in
the same tab. If a retained scan has expired or its evidence is no longer
readable, choose another pair. Opening a new tab starts a new investigation.
On Enterprise 10.2.8 with Content Hygiene 1.17.1, returning from a comparison
link can take two Back presses. Content Hygiene 1.17.2 fixes this: one Back
restores the same scan pair and open finding. Unsaved review edits still prompt
before you leave Explorer.

## Decisions at risk is empty or cannot verify dependents

Check the selected app and the count marked **Confirmed eligible**. Other
stages and archived reviews are outside this check. **Awaiting a later scan**
means the displayed inventory is still the review baseline. A new stage
alone does not supply new evidence.

For **Cannot verify dependents**, open the review and check **Changes since
review**. Look for an older or missing baseline, an inventory more than
seven days old, changed visibility, incomplete incoming coverage or a
truncated relationship list. If the object is absent, check visibility and
identity before assuming it was removed. Do not reaffirm a decision just to
clear a warning. See [Decisions at risk](USER_GUIDE.md#decisions-at-risk).

## Broken reference changes are unavailable or cannot be verified

In **Environment Health**, choose **Broken references**, one app and a
blank object search. Select **Compare broken references**. The comparison
needs two retained full scans with different completion times. If the pair
is unavailable, select **Refresh scan list** and choose both scans again.
Check retention, access, analysis status and the
[saved graph limits](ARCHITECTURE.md#broken-reference-changes-1360).

Equal totals do not mean equal targets. If the scans cannot establish
matching scope and versions, check their individual findings in Explorer.
Limited coverage allows repeated observations, not conclusions about new or
cleared issues. Do not reset KV Store or modify saved reviews to force a match.

## Dependency evidence and the relationship list show different counts

**Dependency evidence** counts all direct links to and from the named object in
the saved scan. Direction and group filters only change the list and map. If
you opened a related object, check the name on **Removal impact**: it can differ
from the graph center. Use **Dependency evidence CSV or JSON** for unfiltered
counts, and **Filtered relationships** for the rows matching your filters.

Zero is not proof that nothing depends on an object. Open **Show dependency
coverage details** to see what the scan checked, any incomplete sources, and
the references it could not resolve. A new scan can address age, but does not
by itself fix permissions, unsupported syntax, or ambiguous references.

If **Inspect the unresolved references** opens an unavailable-scan notice, the
saved graph has expired, is unreadable, or exceeds the investigation limit.
**Open latest inventory** is an explicit choice to use different evidence.

## The unresolved queue is empty, or its export contains more rows than shown

Check the selected app, saved scan, and limited-evidence notice. Choose a
retained full scan and select **Load queue**; quick and usage scans do not
qualify. If the selected scan has expired or cannot be verified, refresh the
saved scan list and choose another explicitly. An empty queue does not prove
that references are absent or content is safe to remove.

**By target** filters the list of targets, not the evidence for the selected
target. **Export selected target** includes every captured reference for it;
**Export unresolved queue** covers the entire app and scan. The same source
can have several references. Use **Show other references** in Explorer to
remove the exact-reference filter while staying on the saved scan.

## Why does role impact show activity withheld or no alternative?

Load one app, switch to **Current role**, choose a role and select
**Investigate role impact**. This check reads current grants again, so the
membership may have changed since **Load activity**. Refresh the activity
if the saved scan changed. Different accounts can have different paths to
the same object, and the same account can appear in multiple result counts.

A unique live listing can have readable permissions but a missing, placeholder
or changed update time. In this case the check withholds historical activity.
Conflicting listings also prevent grant comparisons. Expand **Why this result?**
to check the app and object separately. A missing alternative is not proof
of access loss or inactivity. Visibility limits and missing imports can hide
members, grants or other routes.

## Retirement impact is missing or the schedule counts differ

Select one app in **User Activity**, load activity and choose an account.
The account summary shows ownership **at scan time**. **Check retirement
impact** reads live listings separately. A change of owner, disabled schedule,
missing flag, conflicting name or limited catalog can change the count.
Check any additional live schedules in Splunk: the saved graph cannot supply
ownership paths for newly acquired content.

An active dashboard can reference an object without proving that the
reference ran. Conversely, missing timestamps, changed definitions or a
short log window can leave activity unverified. Review **What this checks**
and follow the object into Explorer. The check excludes private and cross-app
paths and cannot establish that an account is safe to retire.

## Why do the progress and review totals differ?

[Governance & Progress](USER_GUIDE.md#governance--progress) counts one
decision per current candidate. Reviews outside that list still appear in
the evidence checks. Archived records are not active decisions. Select
**Cannot verify** for missing objects, older baselines or insufficient
coverage. If the library did not load, progress is unavailable, not zero.
If a detailed read fails or exceeds 1,000 identities, open the original
review in Review Library to check its evidence.

If **Compare inventory changes** shows findings but no verified count,
the scans lack matching scope or collector versions. Inspect the returned
fields and the limits for that pair. Missing objects, changed links and
saved decisions do not prove removal.

## Why can I see dashboard requests but not a comparison?

In **User Activity**, choose just one app and select **Load activity**.
Expand [Dashboard use](USER_GUIDE.md#is-dashboard-use-changing) for the
specific checks that failed. A request can match a dashboard name today
without proving that the same version existed across both periods.
Check the scan and live dashboard listing for private copies, changed
owners and missing or placeholder modification dates.

**Check coverage** shows how many complete hours in the loaded window
contained web events. A shorter window may help if retention or a row
limit is the problem. Counts can also change between reads as recent web
requests reach the index. Neither missing hours nor withheld matches
establish that usage declined.

## User Activity has no roles or shows different counts from Usage by user

In **Overview → User Activity**, select one to three apps and choose
**Load activity**. For a comparison with **Usage by user**, start with
the same app, saved inventory and window length. Expand **Check coverage**
to see missing catalogs, withheld rows or limited sources. These are live
reads, so their exact time boundaries can differ.

- **Available** includes the visible directory, shared scan owners in scope
  and observed names. **Observed** only counts accounts with verified rows.
  A last login can predate the window or come from another app. An unavailable
  login is not evidence the account never signed in. Lock state at scan time
  may differ from the live directory or be unknown on older scans.
- **Current role** includes visible direct assignments even if no matching
  activity was returned. Choose just one app to see catalog roles and
  additional accounts via imports. Missing role imports or a hidden directory
  can prevent a match. Use **Account** to inspect observations independently.
- **Partial results** can hide a role's entire activity. Each query returns at
  most 4,000 grouped daily rows, newest first. Try a shorter window or check
  the exact object in **Who uses this?**. Do not infer non-use from a blank list.
- **Usage by user** includes named legacy audit attempts. **User Activity**
  separates successful scheduled jobs from other named jobs and counts a
  matching job once. Their totals need not agree.
- For an inherited permission, use **Access & Entitlements** on the object.
  For roles recorded at the time of a search, use **Who uses this?**.
  Neither is the same as grouping by current role.

## Usage by user is unavailable, has no matches, or clears on Back

Open **App inventory** for a single app with a verified inventory snapshot.
Choose **Usage by user → Load usage**. This view requires an authorized
operator with existing visibility across object namespaces and read access to
the relevant audit sources. It does not grant those permissions.

Check each source’s coverage before drawing conclusions. Short retention,
unsupported audit formats, or unverified shared-object matches can reduce
the results. An empty window is not evidence that an object was unused. If
current roles are unavailable, choose **All observed accounts** rather than
assuming those accounts had no roles. Returning from Explorer clears named
results; use **Load usage** again to read them fresh.

## Access & Entitlements shows activity but no verified read path

Open **Read rules and role paths**. Check the object and the app separately:
different assigned roles can supply the two grants. A missing account,
unknown lock status, disabled app or incomplete role catalog can leave a
path unverified. A scheduled job can appear under an account that has since
changed. Use **All accounts returned** to inspect other visible accounts.
Neither unmatched activity nor a missing path establishes an access violation.

If **Read rules and role paths** shows an inherited grant but **Inherited
grants** lists no accounts, check whether anyone visible is assigned the
importing role. A shorter direct path may also be the one displayed. The
role list is not a membership list. See [how to read the counts](USER_GUIDE.md#access-and-entitlements).

If the comparison itself is unavailable, confirm that the caller already
has operator and all-object visibility, and that the saved object still
matches a single shared definition. Use **Activity coverage** to check
retention and gaps. Do not change roles or permissions to produce a match.

Older saved usage checks can include audit records from the act of
investigating a saved search. From 1.28.0, fresh reads exclude ambiguous
legacy rows where the search text itself assigns the saved-search name.
This may also omit some genuine jobs. Compare scheduler evidence and
source coverage before drawing conclusions. Past snapshots are unchanged.

## The Investigation brief disagrees with a saved decision or the graph center

A saved decision is a durable human record, not an automatic freshness verdict.
Use **Inspect evidence & changes** when a review is changed or unverifiable; do
not reset or reaffirm it just to obtain a stronger label. App retention and
built-in protection remain independent. Missing current objects retain historical
decisions but have unknown current counts, usage and presence; absence from the
cache does not prove removal.

Explorer can inspect a neighbor without moving its graph center. The brief and
Changes view name the inspected identity. Its relationship suggestion explicitly
centers that object with unfiltered captured links. Existing relationship-table
and impact exports keep their documented scope; a brief export contains only its
bounded summary and cannot replace those reports.

Open the provenance disclosure for the exact scan and first six concerns. A
shortened summary or environment-wide warning count is not complete object-level
evidence. Full reasons remain in existing evidence views. Suggestions to inspect
usage/coverage/settings do not collect anything automatically. Library starts on
evidence for changed/unverifiable reviews; select **Review decision** explicitly
to edit a note. An explicit tab choice and local draft are preserved during
refreshes. No rescan or shared restart is required solely to use the brief.

## Caller context is withheld or not recorded

Open **Caller context** for the resolved search/dashboard. **Not recorded** means
the snapshot predates diagnostic capture or has no usable diagnostic record,
not that caller coverage is complete. Run an explicit new inventory scan if
authorized; opening the view itself never fetches native source or runs a scan.
Missing historical identities and reusable definitions cannot supply a current
independent caller. Existing decisions and baselines remain intact.

Check the exact query location, first rejection, observed syntax features and
next verification step. A macro, runtime token or unsupported Boolean form can
co-occur with other blockers; resolving the first reason alone is insufficient.
Post-process/chain queries are excluded, not promoted. No exact initial selector
is not proof that no implicit consumer exists. A limit or incomplete extraction
means counts/details may omit context; filters and exports cannot recover it.

Digests refer to captured bytes/configuration, not live source freshness. Source
text is deliberately absent from these facts. Inspect definitions with existing
read access; do not execute customer SPL, widen permissions or clear a removal
blocker to force a stronger label. The dedicated CSV/JSON retain all stored
details and explicit empty/unknown states regardless of display filters.

For Review Library dependency-path investigations, the app must load the verified
cached edges as well as the object catalog. If inventory integrity verification
fails, refresh the page and inspect scan status; do not interpret that failure as
an empty graph or a missing dependency. Version 1.14 includes this graph load in
the Library workflow. No new review or customer-content change is needed.

## An alternative path is missing or differs from the original witness

The original witness is kept separately. **Compare alternative paths** searches
one ordered source/target pair on demand, not every path or every possible root.
The search uses full cached adjacency rather than relationship display filters.
It displays up to three alternatives and discloses depth, edge/state/candidate,
context and identity limits. A longer original witness may remain visible even
when it exceeds the six-hop alternative search. Originals over 32 hops or with
missing/ambiguous edge identities are not reconstructed in this comparison;
the existing report/decision is not rewritten.

App containment is not an outbound requirement, unresolved identities are not
guessed, and cycles are not enumerated. Independent callers, query locations and
branches are never merged into a stronger context. Alternatives' display order
does not upgrade confidence or removal readiness. A failed or empty bounded
comparison never establishes absence, incompatibility or safe removal.

Select a path for ordered hop evidence. In Explorer, **Focus selected path in map**
isolates the exact objects/connectors; wide paths may need horizontal panning.
**Return to map** restores the previous map position and expansion. Dedicated path
CSV/JSON exports contain all displayed paths and limitations, not the full estate.
Existing full relationship, required-content and impact reports remain unchanged.
Review Library's **Dependency paths** tab requires a currently visible identity;
a historical review is not substituted for current inventory.

## Dependency boxes are difficult to associate

In 1.13 and later, hover or keyboard-focus a relationship
box: its exact connector and both endpoint cards are emphasized, and the context
line names the source/relationship/target. Click the box for complete, selectable
evidence. Group names describe displayed aggregates, not a single original
object; use the paginated context to identify individual endpoints.

Crowded/zoomed-out overview cards intentionally omit secondary type text. Open
Details or use the full-window workspace. Dense hop columns use counted
continuation groups with Previous/Next rather than an extremely tall stack.
Browse connections searches the captured map references; Focus both endpoints
brings an exact connection together, and Return to map restores navigation.
Compact labels keep full endpoints in their accessible names/preview/Details.
An undrawn-connection count is a drawing limit, not missing evidence. Expand all is still
bounded to three hops and 60 cards; a work-limit notice means the drawing is
partial, not that remaining dependencies do not exist. Narrow filters or center
on a branch. Full reports/exports and impact assessments keep their existing
scope. These controls do not require a rescan or resetting any review decisions.

The qualified desktop viewport is 1280 × 720. At a 426-pixel embedded-pane
width, the modern Splunk host header itself can overflow and tabs become
cramped. Enlarge the pane or use a wider desktop browser. Full screen graph
expands within the browser's current viewport; it cannot enlarge that browser
window. Very narrow/mobile layouts are not qualified. Do not interpret an
off-screen card or a drawing limit as missing dependency evidence.

## A dependency path has no shared captured context

Open **Inspect path context** on the chosen witness. Different captured apps,
callers, query locations or conjunctions are not combined into one stronger
path. The uncertain-hop examples link to the exact cached source and target.
Inspect those relationships, common caller receipts and other paths. App-only
evidence, old/missing metadata, reusable invocation and unsupported scope checks
remain unverified. A bounded annotation can be investigated with a narrower
starting set or graph branch; it does not reduce dependency/impact membership.

No shared captured context is not proof that a dependency is impossible or an
object is unused. Shared context is not observed execution or cleanup approval.
Existing decisions are unchanged; do not widen source permissions, execute
customer expressions or clear a blocker just to obtain a stronger label.

## A cross-dimension producer link is missing

Run a complete scan with caller-scoped coverage (`props_callers=1.0.0`), then
inspect the producer and consumer scopes and the caller's captured app context.
One supported initial search must independently select both dimensions. Separate
searches/panels, OR/NOT/IN, macros, generated fields, post-pipe selectors and
case-only source/sourcetype matches cannot witness the join. Namespace/private
shadows, unsupported patterns, later phases or budget ceilings can also withhold
it. Check shared props diagnostics and coverage gaps; do not broaden permissions,
run customer expressions, read events/lookups or create test customer objects to
make the indicator green. Absence of a receipt is not absence of a dependency.

The supporting-caller list is filterable and paginated. Clear its filter before
assuming receipts disappeared. A caller link selects that exact cached object;
if a later snapshot no longer contains it, use the exported receipt and original
scan identity rather than treating the stale identity as a current target.

## Producer-domain links are missing or newly visible

Run a new complete scan if the snapshot predates `props_domains: 1.0.0`. Existing
reviews and baselines stay intact; expanded evidence can request explicit
re-review. Relationship context shows both scopes and the static compatibility
basis. Source/sourcetype names differing only by case no longer create false
producer joins; host names remain case-insensitive. Supported overlapping
patterns and captured defaults can add potential paths, not observed events.

A shared field name across host/source/sourcetype dimensions is insufficient.
Unsupported PCRE/encoding, hidden/local overrides, unknown output declarations,
phase restrictions and budget ceilings can withhold a path. Inspect scoped
warnings, namespace/output attribution and Settings diagnostics. Do not widen
customer permissions, execute source expressions or treat a missing path as
proof of safe removal. See the [finite #8 contract](STATIC_COVERAGE_ACCEPTANCE.md).

## Bulk review skips objects or stops partway through

Existing decisions are skipped by default. Archived/unverifiable histories are
never restored in bulk. To change an active review, explicitly choose that option
and inspect the preview; notes append and blank assignees preserve earlier values.
A too-long combined note fails rather than truncating the earlier rationale.

Each item is rechecked against the revision confirmed in the preview. A changed
decision becomes a conflict, not an overwrite. The batch is not atomic: earlier
confirmed saves remain. Cancellation, permission failures, inventory changes and
unconfirmed responses stop further writes. Export the per-object results. Inspect
unconfirmed/conflicting reviews individually before deciding whether to save again;
the app does not automatically replay an uncertain write.

## The required-content report is empty or incomplete

Check the current inventory and usage window. A new inventory can make earlier
usage historical; collect a fresh bounded usage window to obtain current roots.
Zero observed roots is not proof of inactivity. Include active Retain decisions or
explicitly select exact starting objects for a dependency-only investigation.

Display filters narrow the table, not the closure. Choose the full JSON export
for all supported identities, relationships and diagnostics; export coverage CSV
alongside object CSV. From 1.1.1, a type/app selection no longer present in a
settled footprint resets to **All** with a status notice; still-valid filters and
search text remain. Use **Clear display filters** if a valid but narrow
combination hides the rows you need. This never changes the starting set or
underlying dependency traversal.

A source-scan change notice, unresolved/missing definition,
partial outbound manifest or traversal ceiling is an explicit limitation. The
report includes bounded potential automatic lookup links, not full implicit
props closure, every knowledge-object type, private/dynamic content, ad-hoc usage
or external consumers, and is not a
complete migration manifest.

## Automatic lookup links are missing or marked potential

Run a complete scan after upgrading to 1.2, then inspect **Automatic lookup rules
(props)** in the scan report. An older cached scan has no new catalog; a failed,
denied or capped collector does not establish absence. An established complete
baseline stays visible after an incomplete check. Use existing authorized read
access; do not grant customer-content write access or weaken private-object ACLs.

Choose the exact Automatic Lookup identity and namespace in Explorer. Literal
rule-to-definition bindings are distinct from possible callers. Only positive
exact original-event selectors are matched: patterns, negative filters, broad
searches, non-event generators, transformed fields and post-process queries do
not establish an exact scope. Macro/data-model caller namespaces, props
precedence, renames, field availability and other implicit props remain unverified.
Exported rules may have different possible definition targets by invoking app.
See the [investigation workflow](USER_GUIDE.md#automatic-lookups-and-implicit-props).

Potential status is deliberate and propagates through downstream report paths;
it is not a collector error or evidence of actual execution. Missing from the
map is never proof that a rule or lookup can be removed. Review source diagnostics
for the 250-links-per-source/50,000-per-scan matching ceilings. New evidence can
change review validity without altering the saved decision or its baseline.

## Event-type/tag coverage is missing or conditional (1.3)

Check that the installed candidate contains the new collectors, then run a
complete scan. A pre-upgrade snapshot cannot establish absence. Read the native
entry and normalized-record counts as different units: one tag stanza can produce
several distinct assignments. Collector denial, malformed metadata or caps remain
warnings; do not broaden permissions or grant customer-content write access as a
workaround.

An encoded tag value is retained literally, not silently decoded into an event
type. Shared definitions can resolve differently in an invoking app; private or
duplicate definitions can prevent deterministic resolution. Inspect parser gaps,
exact identities, source locations and potential-path flags in the full JSON.
Do not rename source objects, rewrite tags or edit review collections to clear
these warnings. See the [event-type/tag guide](USER_GUIDE.md#event-types-and-tag-bindings-13).

The expanded coverage policy can request re-review without changing a saved
stage or baseline. An older installed candidate may predate field collection;
decoder tests do not qualify its installed coverage.

## Declared field lineage is missing or conditional (1.3)

Verify the installed candidate includes the four field collectors and run a
complete scan. Inspect native-entry versus normalized-object counts. Native props
handlers may not expose enabled state. An unknown state is not silently enabled;
all field paths are potential. A retained identity with unsupported syntax can
still be valid inventory while its dependency analysis remains partial.

Older Enterprise defaults can omit the calculated-field catalog from Splunk
Web's proxy even when its management API exists. Field-enabled candidates include
one exact GET-only exposure for `data/props/calcfields`, retaining native
authentication/ACLs and adding no wildcard or write method. If the updated route
has not activated, the collector stays unavailable and the prior full baseline is
retained. Follow your approved installation/configuration activation process;
this app does not restart Splunk or relax permissions to bypass the failure.

An empty input/output list is not proof of no fields. Unsupported PCRE declarations, dynamic FORMAT,
unsupported calculated functions, routing/index-time transforms and pattern scopes
remain explicit gaps. Literal REPORT lists retain order and repeats, but a missing
shared target does not establish breakage when private/system inheritance or
namespace overrides are unverified. Check full context and CSV/JSON provenance;
do not change source configuration or broaden permissions to remove a warning.

Version 1.4 recognizes a bounded names-only subset. Expand **Output
declaration locations** to inspect the native attribute/offset and capture number.
This does not validate PCRE or field availability. Branch-reset/conditional/
recursive groups, dynamic KEY/VAL names and unsupported control syntax remain
unknown. Literal FORMAT names with missing/out-of-range captures, FIELDS without
unambiguous DELIMS, competing mechanisms or key-cleaning ambiguity can be shown
without producer attribution. This is intentional: a declared name alone must
not fabricate a dependency. An older snapshot needs a new complete scan; do not
reaffirm a review simply to dismiss the upgrade notice.

Same field names in unrelated event scopes are not joined. Local overrides can
suppress exported producers even when the local declaration names different
outputs. EVAL definitions run in parallel; lookup outputs are later and cannot
feed them. Alias chaining and cross-transform input availability are not inferred.
Narrow an investigation if a producer/index/candidate ceiling is reached; omitted
edges remain unverified. See the [field guide](USER_GUIDE.md#declared-field-lineage).

## Shared props context is unverified or shadowed

Run a new complete scan if the snapshot predates `props_precedence` 1.0.0.
Open the context disclosure in object or relationship details and inspect the
specific reason. **Shadowed** retains a possible fallback path and provides a
link to the different returned shared binding; it is not a deletion suggestion.

- **Access denied / read failed:** retain native permissions and check normal
  Splunk REST availability. Do not grant customer-content write privileges or
  broader catalog access to clear the warning.
- **Snapshot changed / handlers disagree:** repeat a complete scan after the
  configuration settles. Rule ownership, namespace, exact attribute text and
  captured value/access evidence must agree; a stanza ACL is not attribute origin.
- **Unsupported scope:** patterns, defaults and encoded scopes are not evaluated.
  Version 1.8 has a separate conditional exact-stanza comparison, not full
  source/host/sourcetype applicability or effective precedence.
- **Budget reached / truncated:** inspect the scan's `props_context_*` counters.
  Fixed-caller checks are prioritized within explicit pair/read/byte/time and
  candidate ceilings. More unverified contexts do not imply fewer dependencies.

Page navigation and context filtering read the existing app-local snapshot only.
Calculated-field checks use the existing filtered native catalog GET endpoint;
older Web proxies do not necessarily expose its individual-entry route. No new
REST exposure, restart or broader permission is needed for this transport.
No shell, `btool`, customer expression, regex or workflow is run. Even a local or
inherited merged match is not per-file origin, runtime activation or proof of use.
See the [scope and status definitions](USER_GUIDE.md#shared-props-precedence-and-inheritance).

## Cross-stanza props ordering is unverified (1.8)

Verify the snapshot contains `props_cross_stanza` 1.0.0, then expand **Inspect
cross-stanza order** in object or relationship details. A missing older snapshot
needs a new complete scan, not a new review decision.

Only identical attributes in one supported initial-search conjunction can be
compared. Independent positive selectors do not establish co-occurrence. OR/NOT,
IN, grouping, macros, escaped/dynamic values, post-process searches, separate
dashboard queries and parser ceilings can leave no retained conjunction. One
captured stanza is not enough to infer an effective winner or absence of others.

Check the exact caller/app, query location and scope spelling. Host comparisons
use supported ASCII case-insensitive matching; source/sourcetype spelling must
agree exactly. A failed or changed native shared binding, incomplete catalog,
known caller-matching ceiling, unsupported priority or truncated evidence keeps
the affected comparison unknown. Priority is relevant within a category only.

Inspect `props_cross_stanza_*` counters and the specific reason. Narrow the
investigation when a work/row/byte ceiling is reached; do not broaden source
permissions, execute customer searches or change source configuration to clear
a warning. Lower paths are retained as possible fallbacks, not recommendations
to remove them. See the [comparison guide](USER_GUIDE.md#conditional-cross-stanza-props-order-18).

## A pattern or default has no caller / remains unverified (1.9)

Check the scan report for `props_patterns: 1.0.0`; an older snapshot needs a new
complete scan, not a changed review decision. Inspect the event-scope label and
`props_scope_*` counters. Only ASCII literal text with `*` / `...` is supported.
PCRE operators/modifiers, escapes/Windows paths, encoded/non-ASCII and oversized
scopes remain unknown. A captured default needs an existing positive exact
original-event selector witness; broad or generated searches do not manufacture
caller paths. No default returned does not establish that no default exists.

Candidate or character-work ceilings, incomplete catalogs, changed/denied native
reads and case ambiguity block ordering. The specific-over-default rule does
not establish file-layer/private/system inheritance or runtime activation. Do not
execute customer searches, sample events/lookup rows, expand permissions or edit
source configuration to clear a warning. Retain lower/default paths for removal
investigation; no result is approval to remove content. See the
[bounded pattern/default contract](USER_GUIDE.md#bounded-props-patterns-and-defaults-19).

## Props drill-through links are hard to read

Version 1.8 uses Splunk UI's themed, underlined Link controls for callers,
comparison members and returned bindings, including relationship dialogs. If an
upgraded page still shows low-contrast legacy anchor colors, first save or
explicitly discard any unsaved draft, then reload that app page. Confirm the
installed version and test both native appearance choices. Do not override
server-wide styles or change source permissions to correct a cached frontend.

## Workflow or navigation targets are missing

Confirm the installed candidate includes the two collectors, then run a complete
scan. Check **Workflow actions** and **Navigation menus** in Settings, including
native-versus-normalized counts and parser warnings. A denied, capped or unstable
catalog cannot establish absence; an incomplete check retains the previous full
baseline. Do not grant customer-content write permission or weaken ACLs.

No shared workflows can be a valid result when all native entries use unsupported
system/private visibility. A literal menu name resolves only in its exact app;
a same-name exported view elsewhere is not a replacement. Built-in views and
private/system inheritance remain unknown rather than falsely broken. Workflow
`search.app` defaults to runtime context, not necessarily its declaration app.

Dynamic menu lists, unknown/custom XML, field-token search templates, POST or
external links, query/fragment bodies and inherited app/view context deliberately
produce gaps. Inspect source locations and full relationship evidence. Do not
click a workflow or external destination just to clear a coverage warning. Budget
warnings are limits, not proof that remaining entries have no dependencies.
Raw definitions/query values are not cached or exported as evidence.

Older v1–v4 review baselines remain readable. The v5 expansion can request
**Needs re-review** without modifying the saved decision; investigate first,
then reaffirm only deliberately. See the [interaction guide](USER_GUIDE.md#workflow-actions-and-navigation-menus).

## A dependency link cannot show its requested object

Version 1.0.2 preserves the requested identity rather than opening an unrelated
fallback object. If the object exists but is outside the center group, select
**Show requested object** to broaden that group explicitly. Relationship
filters remain separate from the center request.

If the identity is unavailable, inspect scan coverage and the scanning user's
visibility, or choose a different center. Missing from the current shared
inventory does not prove that the object was deleted. A source-scan notice
means the originating page and Explorer used different inventory snapshots;
the original identity is retained for investigation.

Reports, Alerts, and Saved Searches use the same canonical `saved_search::`
identity. Do not rename objects or rewrite review KV records to repair a link.
New links encode spaces as `%20` and literal plus signs as `%2B`. An older link
whose spaces already became literal plus signs is ambiguous: reopen the object
from Candidates or select its exact current identity in Explorer. The app does
not guess by replacing plus signs, which could select another real object.
Exact Report targeting and reload, including names containing spaces, have been
validated on the 10.2.5 minimum runtime. If a valid Report still opens incorrectly,
report the app version, object type, scan transition, and sanitized reproduction
steps. Do not publish customer identities. See the
[compatibility policy](COMPATIBILITY.md) for the tested matrix and support boundary.

## Invalid review endpoint max_content_length setting

Version 1.0.2 declares `max_content_length = 4 MiB` in the app's `restmap.conf`.
Earlier packages used a bare byte count, which can produce HTTPRestDispatcher
configuration errors. Upgrade the package and coordinate a Splunk restart if
required to activate REST configuration. Do not change the server-wide body
limit or weaken review permissions. The coordinator also enforces its own
4 MiB UTF-8 payload limit before inserting a journal revision.

## Selected-object workspace and unsaved changes

From 1.0.1 onward, selected objects open in a full-width workspace rather than
a narrow right-side detail tile. Use **Back to review library**, **Back to
candidates**, or **Back to ownership inventory** to return to the retained list
filters and pagination. Dependency inspection has its own **Selected object**
tab and does not move the graph center unless you choose a centering action.

Evidence and history tabs do not reset a review draft. If navigation is blocked
by unsaved changes, choose **Keep editing** and save the note/stage/reviewer, or
explicitly discard the draft. The app does not autosave. A browser reload/close
uses the browser's own warning. Archive and evidence-capture controls require
form edits to be saved first.

Export actions are grouped in labeled menus. Check the menu item's scope:
filtered results, selected object/review/owner, full impact, or loaded history.
The export format does not change that scope.

If you still see the older sidebar after upgrading, refresh that app tab. Do
not refresh a tab containing unsaved work until the draft has been saved or
copied to a safe location.

Use the displayed scan, coverage, and review messages before changing permissions
or data. This app never needs customer-content write access to investigate an
object. Preserve existing decisions and take a supported KV backup before any
administrative repair.

## No inventory or incomplete scans

Run a bounded scan from **Settings & Scan Status**, inspect the collector warning,
and check the initiating user's existing REST capabilities. Then run a complete
scan. Keep its browser tab open. A complete collector is capped at 10,000 visible
records; a cap or failed page is disclosed, not interpreted as object absence.
An established baseline can remain visible after an incomplete check; the banner
identifies retained evidence. An abandoned app-local scan lock expires after
30 minutes. Do not clear a lock while its browser is still collecting.

## A scan finishes but the investigation page times out

A request timeout while loading a snapshot does not by itself mean the scan
failed or its baseline was lost. Reload once, then check **Settings & Scan
Status** for the scan ID, type, completion and collector warnings before starting
another scan. Do not clear the app-local collections or rewrite review history.

Version 1.6 uses 100-object pages for evidence-heavy investigation reads, while
summary pages omit review detail and retain larger pages. The request safety cap
and full snapshot identity/count/relationship checks are unchanged. If a read
continues to fail, retain the error and non-secret request timing for support;
do not broaden permissions or infer that missing displayed objects were deleted.

## Cannot verify or Needs re-review

These are evidence states, not lost decisions. Inspect **Changes since review**
and all four coverage dimensions. An absent object means no longer observed,
not proven deleted. Legacy or differently normalized evidence requires a fresh
complete scan and explicit reaffirmation after review. Save stage/note/assignee
edits first; reaffirmation cannot change them at the same time. Reaffirming partial
coverage does not make it complete. Evidence older than seven days, scan errors,
and missing history cannot establish Current.

If a dynamic reference is shown as a possible source, inspect the actual source
and namespace. It is not an asserted dependency. Private-source details remain
excluded. A Current static review never proves absence of hidden or external use
and does not bypass removal-impact readiness checks.

## A save conflicts

Keep the tab open: the unsaved draft is retained. Select **Compare with latest
saved review**, compare all three editable fields, and choose the saved values
or **Save reconciled draft**. The reconciled save still checks the latest revision.
If the response was uncertain, reload the saved review before retrying. The app
does not automatically replay writes or offer an unconditional overwrite.

## Review storage or permissions fail

Check KV Store health and the installed app version. Reviewers and operators need
the named hygiene role and write permission to `ch_review_revisions`; viewers must
not be granted that write permission. Legacy `ch_reviews` stays read-only to the
app. Inspect `metadata/local.meta` for overrides through normal administrative
change control. Do not restore legacy writes as a workaround.

If the coordinator is unavailable, verify the installed Python handler,
`restmap.conf`/`web.conf`, the `content_hygiene_review` capability, and write
permission for the Splunk service account under
`$SPLUNK_HOME/var/run/splunk/content_hygiene/`. Use a standalone POSIX search head;
clustered and Windows coordinated writes are unsupported. A busy save
returns a retry message after a bounded lock wait. Reload before retrying; do
not bypass the coordinator or delete an active lock file.

If the message reports a missing/inconsistent revision or evidence reference,
stop editing and preserve both collections. Restore a consistent supported KV
backup with your Splunk administrator. Deleting a bad row or rebuilding the scan
cannot repair journal continuity safely.

If an original legacy decision changed outside the journal, export/preserve both
versions and involve the decision owners. The app blocks writes because it cannot
choose which decision is authoritative. There is no automatic reconciliation or
safe blind overwrite. Close older editing tabs and resolve the origin/journal
through a backed-up, reviewed administrative recovery procedure.

## App retention policy is unavailable, conflicted or cannot save

Unknown policy history is not an empty policy set. Check KV Store health, the
installed coordinator version and read permission to `ch_app_policy_revisions`.
Only named operators/admins may manage app-wide policies; do not grant reviewer
or customer-source permissions as a workaround. If readiness reports the upgraded
handler is not active, use an approved administrator maintenance window to
activate it. No policy payload is submitted to an older handler.

An active policy wins as a separate protective reason; a conflicting individual
Confirmed eligible stage is preserved. Resolve the policy explicitly. Missing
app identity, changed app configuration/ACL, or an incomplete preview scan requires
new scope confirmation. Disable/archive remains available for a missing app and
does not erase history. Renamed app IDs do not inherit policies; same-name
reinstallation may not be distinguishable in native metadata.

On a save conflict or uncertain response, keep the draft, reload history, compare
and explicitly choose the new base before reconfirming. Invalid/duplicate/gapped
history or the 10,000-revision capacity must be handled through preserved backups
and administrator-led recovery. Do not delete rows or use raw KV writes to force
a policy through. Export reports are not a substitute for a full KV backup.

## An archived review seems missing

Select **Archived** or **All** in Review Library. Restore the retained decision
from its editor. **Show saved revisions** exposes accepted changes; history exports
include only pages already loaded. A Library report is not a backup. Back up
`ch_reviews` and `ch_review_revisions` together and do not prune individual revisions.

## Usage does not establish inactivity

Verify existing search access to `_audit` and `_internal`, retention, requested
window, row caps, and the source warnings. Zero observations from partial,
unavailable, historical, or expired telemetry never mean unused. Usage evidence
cannot authorize cleanup.

## Theme or native icon issues

Use Splunk's native appearance preference and reload the app. The workspace
follows the signed-in user's light/dark preference. See [Branding](BRANDING.md)
for native launcher placements and asset-cache diagnosis. Do not change global
template, security, or cache settings merely to repair a workspace issue.

When reporting an issue, include app/Splunk versions, browser, view, theme,
sanitized steps, and the relevant warning. Do not publish tokens, hosts, raw
customer definitions, review notes, or unredacted screenshots. See
[Support](../SUPPORT.md) and [Security](../SECURITY.md).
