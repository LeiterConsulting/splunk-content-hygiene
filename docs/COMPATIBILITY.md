# Compatibility policy

## Minimum runtime

The project support baseline is **Splunk Enterprise 10.2.5 or later** on a
standalone Linux x86-64 search head, with healthy KV Store and the bundled
Splunk Python runtime. The coordinator declares Python 3.9 and 3.13 support;
installing a separate system Python is not required.

This minimum is a deliberately bounded support policy, not a claim that a
required feature first appeared in maintenance release 10.2.5 or that every
earlier version is incapable of running the app. An earlier beta smoke test on
10.0.1 does not qualify the current review protocol on that release.

The workspace uses native Simple XML hosts, supported REST APIs, KV Store,
ordinary SPL, and Splunk UI Toolkit controls. Modern navigation and its semantic
icons are used where Splunk provides them; 10.4 navigation is not a prerequisite
for the classic-navigation workflow. There is no SPL2 requirement.

Search-head clustering, Windows coordinated review writes, and Splunk Cloud
remain outside the supported deployment scope. Minimum app compatibility also
does not supersede Splunk's operating-system, CPU, licensing, or product-support
requirements. Use a vendor-supported, security-patched maintenance release;
the minimum is not a recommendation to downgrade or remain on an old patch.

## Representative runtime matrix

| Runtime | Purpose | Current evidence |
| --- | --- | --- |
| 10.2.5 | Exact supported minimum; classic navigation | Historical qualification, including [1.16.0 build 113](#1160-investigation-brief-qualification) on an isolated Linux VM. Not retested for 1.37.0. |
| 10.2.8 | Representative 10.2 maintenance release; classic navigation | 1.37.0 build 160: Decisions at risk navigation, filters and empty state. Both themes. |
| 10.4.4 | Representative modern navigation and theme host | 1.37.0 build 160: Decisions at risk navigation, filters and empty state. Both themes. |
| 10.6 | Newer runtime | Not qualified for 1.37.0. |

### 1.37.0 Decisions at risk (build 160)

The same archive ran on Enterprise 10.2.8 and 10.4.4 in Light and Dark.
Checks covered keyboard selection of the template, single-app scope,
switching the Governance filter and clearing filters in Review Library
and Explorer. The Governance summary was checked at 390, 720 and 1440
pixels, and the Library and Explorer messages at 390 and 1440 pixels.
Both original theme settings were restored.

Neither installation had an active Confirmed eligible review. The live
checks verified the empty queue against existing reviews. Populated
results, cross-app callers, changes in evidence strength, incomplete
evidence and navigation to the exact scan were tested locally with
fixtures. No review was created or changed to produce a live warning.
Neither upgrade required a restart. Content hashes for all 12 checked
collections matched before and after on each installation, including
saved scans and review history.

### 1.36.0 Broken reference changes (build 159)

The same archive ran on Enterprise 10.2.8 and 10.4.4 in Light and Dark.
Checks covered the Broken references template, same-scan selection
prevention, per-scan counts, pagination, exact saved-reference links and one
Back to the selected page. The populated comparison was checked at 390,
720 and 1440 pixels. One pair supported matching observations and the
status filter. The other pair did not confirm matching scope and versions,
so its individual observations could not establish change.

Neither live pair established a new or cleared finding. Complete-scan
transitions, different targets, incomplete receipts, expired scans and
denied reads were checked with local fixtures. No new scan was needed.
Both browsers also simulated a failed findings read in each theme. The old
rows disappeared, an error replaced the report and a retry recovered the
selected scope. This was not a change to server permissions.
The upgrade required no restart. Content hashes for the 12 checked app
collections matched before and after, including scan rows and review history.

### 1.35.0 Saved Investigations (build 158)

On Enterprise 10.2.8 and 10.4.4 in Light and Dark, the same package passed
the weekly cleanup template, all four save points, fresh navigation, edit,
duplicate, reopen, keyboard drill-through, one Back from Explorer and explicit
removal. The template editor and populated list were checked at 390, 720
and 1440 pixels. The account namespace contained only settings and native
record metadata; the test keys were absent from the shared namespace.
Switched accounts, role loss and invalid records were covered by local
tests, not a live multi-account permission matrix.

The browser test interrupted the policy read without changing server
permissions. Governance displayed unknown conflicts, then a verified empty
result after access was restored. No policies or decisions were created to
force these cases. Both installations retained identical digests for all
11 pre-existing collections. The personal test views were removed and
the original themes restored. Neither server required a restart.

### 1.34.0 Governance & Progress (build 157)

The release archive ran on Enterprise 10.2.8 and 10.4.4 in Light and Dark.
Live checks covered active reviews inside and outside the candidate list,
an absent object, a legacy decision, re-review and unverifiable evidence.
The inventory comparison agreed with a separate check of recorded changes
on a matched pair and withheld the count for unmatched scope. These are
observations across the two environments, not complete histories of edits.

Keyboard links opened the selected review or candidate and one Back
restored Governance. The worklist and comparison summary were checked at
390, 720 and 1440 pixels. Archived, blocked and decided records and
retention conflicts were checked with local fixtures, not created in Splunk.
All 11 saved collections matched before and after validation on both
runtimes. No user activity searches were needed. The dashboard checks below describe
the preceding development build, not a repeat of the live adoption matrix.

### 1.34.0 dashboard use (development build 156)

The same archive ran on Enterprise 10.2.8 and 10.4.4 in Light and Dark.
In each theme, the observed account, dashboard and request counts and
hourly coverage agreed with independent aggregate searches for 30, 90 and
180 days. Web gaps and unverified dashboard history correctly prevented
a trend. The live checks covered keyboard operation, clearing results
and layouts at 390, 720 and 1440 pixels. On each runtime, the contents of
all 11 app collections matched before and after installation and testing.

The populated two-period table was checked **locally with test fixtures**,
not qualified against complete live logs. Both themes covered all three
windows and widths of 390, 720, 820 and 1440 pixels.

### 1.33.0 MCP Foundation

The release archive (build 155) adds simple reload declarations for
`content_hygiene_mcp.conf` and `tools.conf`. Both runtimes loaded both
declarations, returned 403 on all three direct routes without the capability,
and displayed the disabled state in Light and Dark. The keyboard, contrast
and 720/1440-pixel layout checks passed. The packaged Python handlers are
byte-for-byte identical to build 154; enabled calls were not repeated on 155.

On Enterprise 10.2.8 and 10.4.4, build 154 passed end-to-end checks with
Splunk MCP Server 2.2.0 and restricted tokens. The scope was Content Hygiene's
own shared objects on a saved full baseline. On each runtime, the viewer
found all seven dashboards across two pages and the 24 direct relationships
matched the saved endpoints, direction, relation and confidence. Checks
included a real viewer with read permission but no Web Manager listing flag.

Each runtime passed nine successful calls (including an empty out-of-scope
listing) and 17 rejection checks covering role policy, capability, scope,
invalid parameters, stale scans and shutdown. The tools were disabled again,
the local gate closed and temporary credentials and grants removed.
All eleven collection digests matched. No restart was needed. Native Settings
showed access off in both themes, with keyboard, contrast and fit checks at
720 and 1440 pixels.

This tests existing registrations, not automatic discovery, every object
family or every role hierarchy. Earlier checks with MCP Server 2.0.0 and
1.2.1 covered manual registration only.
See [MCP Foundation](MCP.md) for permissions, scope and verification.

### 1.32.0 role dependency and change impact

Build 150 was installed over 1.31.0 on standalone Splunk Enterprise 10.2.8
and 10.4.4. Both native themes passed a one-app, 30-day role investigation:
account and object views, filtering, keyboard activation, read-path detail,
the 720-pixel layout and same-scan Explorer navigation. Back cleared
named results. The checks covered potential disruption, independent paths
and unverified evidence across the two installations. Neither 10.2.5 nor
10.6 was retested for this build.

### 1.31.0 ownership continuity

Build 149 was installed over 1.30.0 on standalone Splunk Enterprise 10.2.8
and 10.4.4. Both native themes passed the one-app, 30-day retirement check,
including keyboard activation, the 720-pixel layout, saved paths, same-scan
Explorer navigation and Back without restoring named results. Across these
checks the evidence included an enabled schedule with successful jobs,
dependents with observed activity and links with unverified activity.
The same archive ran on both versions. Existing app collections matched
before and after; neither instance required a restart.

### 1.30.0 role activity

Build 148 was installed over 1.29.0 on standalone Splunk Enterprise
10.2.8 and 10.4.4. Both native themes passed a one-app, 30-day workflow:
direct, import-only and empty membership, member drill-down and return,
weekly detail, keyboard controls, narrow layout and same-scan Explorer Back.
Neither Back nor selecting a member repeated the searches. Original themes
were restored; counts and digests for all 11 app collections matched.
Separate service checks compared visible membership and totals for 30, 90
and 180 days. Source coverage was partial. Truncation, cycles and successful
scheduled-job attribution were exercised with synthetic regression cases.

### 1.29.0 account investigation

Build 147 was checked on Splunk Enterprise 10.2.8 and 10.4.4 in native
Light and Dark. The 30-day, three-app walkthrough checked directory fields,
accounts without observations, scheduled and observed activity, current roles,
keyboard navigation, narrow layout, saved ownership and Explorer links.
One Back returned without named results or a new activity search.
The original themes were restored. Counts and digests for all 11 app-local
collections matched the pre-upgrade baselines. Separate live service checks exercised
30, 90 and 180 days; telemetry was partial. This does not qualify the
release on 10.2.5 or 10.6 or establish complete login or usage histories.

### 1.28.0 Access and Entitlements

Build 145 was checked in native Light and Dark on both representative
versions. The 30-day workflow used retained objects and live permissions:
a shared dashboard with observations and a restricted saved search with
an inherited role path. Repeated reads did not turn the investigation
itself into a named job. Checks covered keyboard opening, account filters,
coverage labels, clearing and closing. The inherited path was visible in
the live role catalog; account matching through multi-level imports and
cycles was also tested with synthetic unit fixtures. No group membership,
effective login or end-to-end data access is inferred.

### 1.27.0 User Activity

Build 142 was tested in native Light and Dark on both representative
runtimes. A two-app, 30-day investigation exercised account and current-role
grouping, source coverage, keyboard trend selection and exact saved-object
navigation. One Back restored the selected apps without restoring identities
or loading new activity. The original themes were restored. Counts and
digests of all 11 app-local collections matched the pre-upgrade baseline
on each installation.

Separate read-only service checks compared weekly counts to object totals
over 30, 90 and 180 days. Both installations showed partial telemetry.
These checks do not establish a complete history, human readership,
historical role membership or effective permissions. This release was
not tested on 10.2.5 or 10.6.

### 1.26.0 investigation perspectives

The same build 140 archive was installed over build 139 on Enterprise 10.2.8 and
10.4.4. The three Overview perspectives were checked in native Light and
Dark at 390, 540, 768, 964 and 1280 CSS pixels. Selected values wrapped,
and narrow results showed the evidence beneath each object. Keyboard tests
covered changing perspectives, filtering, sorting, paging, opening removal
impact and returning to the same results with one Back. Switching questions
and resetting a search inside an app preserved the app scope.

The tests used existing saved data. All app collections matched their
pre-upgrade counts and digests. No named activity was loaded. The original
themes and navigation settings were restored. At phone widths, Splunk's own
header can still make the document wider than the viewport. Content Hygiene
does not override that navigation. These checks do not qualify the entire
Splunk interface for mobile use or cover 10.2.5 or 10.6.

### 1.25.0 Evidence Integrity

The same build 138 archive upgraded 1.24.0 build 135 on Enterprise 10.2.8
and 10.4.4 without a restart. Native Splunk Web checks in Light and Dark
covered Settings, the Candidates usage filters, dashboard and macro removal
impact, and the default In-use Content selection. Older checks did not produce
verified zeroes. Historical and unverified records stayed distinguishable.
Review state, app policies, scan records, saved usage evidence and settings
matched their pre-upgrade checks. Original theme preferences were restored.

Separately, the aggregate collector and classifier ran against live logs,
catalogs and saved inventories for 30, 90 and 180 days. Results were checked
in memory, not published as new scans. Incomplete logs still supported
verified positive observations but not inactivity. Private-shadow, cross-app,
skip-only and conflicting-job cases were covered by regression tests.
This release was not exercised on 10.2.5 or 10.6.

### 1.24.0 Roles recorded at event time

The same build 135 archive was exercised on Enterprise 10.4.4 and 10.2.8
in Light and Dark against retained inventory. Structured roles appeared for
a matched shared search on 10.4.4. On 10.2.8, the role section showed
**Not verified** while ordinary activity was still visible, without using
legacy audit or current roles as substitutes. Closing or leaving the panel
cleared the results. Original appearance preferences were restored.

Saved decisions, policies, scans, and settings were unchanged. No customer
content, authentication settings, or audit settings were edited. All 1,443
automated tests passed locally with a 20-second default timeout for the
frontend suite and no changes to assertions or CI settings. Lint, build, and
archive verification passed. AppInspect reported no errors, failures, or
future failures (three advisories and one skip). Directory groups were not
added or qualified.

### 1.23.0 Observed downstream usage

The same build 134 archive was exercised in Splunk Web on Enterprise 10.2.8
and 10.4.4 in Light and Dark against retained inventory. The checks covered
weekly scheduler evidence on both runtimes, dashboard activity on 10.2.8,
the 30-, 90-, and 180-day windows, per-dependent trends, opening an exact saved
dependent, and clearing results on close or when leaving Removal impact.
Read-only telemetry checks confirmed aggregate-only fields. Saved decisions,
policies, scans, settings, and original theme preferences were preserved.
There were no customer content edits, new inventory scans, or restarts.
All 1,440 automated tests passed locally with a 20-second default timeout for
the frontend suite and no changes to assertions or CI settings. Lint, build,
and archive verification passed. AppInspect reported no errors, failures, or
future failures (three advisories and one skip).

### 1.22.0 Who uses this?

The same build 133 archive ran on Enterprise 10.2.8 and 10.4.4. In Splunk Web,
the 30-day dashboard view was checked in Light on both runtimes. The scheduled
job view was checked in Dark at 90 days on 10.4.4 and 180 days on 10.2.8. Checks
covered observed accounts, current roles, weekly rows and partial-week labels,
separate scheduled and unverified activity, and clearing named data when the
panel closed or the tab changed. The original themes were restored.

Saved decisions, policies, scans, and settings were unchanged. There were no
customer content edits, new inventory scans, or restarts. All 1,435 automated
tests passed locally, with a 20-second default timeout for the frontend suite
and no changes to assertions or CI settings. Lint, build, and portable
archive verification passed. AppInspect reported no errors, failures, or
future failures (three advisories and one skip). This does not qualify login
telemetry, group membership, or structured audit formats.

### 1.21.0 Usage by user

The same build 132 archive was verified on Enterprise 10.2.8 and 10.4.4 in
Light and Dark against retained inventory. Splunk Web checks covered the
30-, 90-, and 180-day windows, the current-role filter, and the exact saved
object and scan in Explorer. Back from Explorer clears named results rather
than reloading them. Read-only telemetry checks also confirmed successful
dashboard requests and named-search job matches on both runtimes. These
checks do not qualify unsupported audit formats, historical role attribution,
or login reporting.

Saved decisions, policies, scans, and app settings were unchanged. Original
theme preferences were restored. No customer content edits, new scans, or
restarts were used. All 1,428 automated tests passed in the local full run
with a 20-second default deadline for the frontend suite; no tests were
skipped. Lint, build, and archive verification passed. AppInspect reported no
errors, failures, or future failures (three advisories and one skip). Neither
10.2.5 nor 10.6 was tested for this release.

### 1.20.0 Unresolved references grouped by target

The exact build 131 archive was validated on Enterprise 10.2.8 and 10.4.4 in
Light and Dark against retained full scans. Target search, reason filtering,
source locations, and exact-reference Explorer links were checked on both
runtimes. Browser Back restored the selected target and filters on 10.2.8 in
both themes and on 10.4.4 in Light. On 10.2.8, one target's CSV and JSON matched
all 11 captured source objects; a separate 10.4.4 example matched its saved
navigation reference. Focused tests also cover pagination, namespace and type
collisions, and conflicting records.

Saved decisions, policies, scans, and app settings were unchanged. Both theme
preferences were restored. No customer-content edits, new scans, or restarts
were used. [GitHub CI](https://github.com/LeiterConsulting/splunk-content-hygiene/actions/runs/48660109361)
passed 1,421 automated tests, lint, build, and archive policy. AppInspect pre-cert
reported no errors, failures, or future failures (three advisories and one skip).

## Earlier release qualification

### 1.17.0 Review changes candidate qualification

Build 115 passes 1,326 automated frontend, native-host, server and archive-policy
checks. Pre-cert AppInspect reports zero errors, failures, or future failures,
with three advisories and one skip. The same archive was installed on standalone
Enterprise 10.2.8 and 10.4.4 without restarting either instance.

Targeted Light/Dark checks on both versions covered comparison of retained
snapshots, keyboard access to finding details, exact-object handoff to removal
impact, and visible readiness without relationship filters. A same-policy pair
showed observed differences on 10.4.4; a mismatched-policy pair on 10.2.8 showed
incomparable rows separately, without reporting them as changes. Native CSV
and JSON downloads agreed for one comparison on each runtime. Existing review
and policy records, inventory manifest, retained scan records, and appearance
preferences were preserved; no new scans or customer-content writes were used.

This candidate was not run on 10.2.5 or qualified on 10.6. The 10.2.5 row above
records prior-release evidence, not a fresh qualification of 1.17.0.
Build 116 updates the interface wording and how scan details are shown. It
passes the same 1,326 automated checks and archive validation, with zero
AppInspect errors or failures. Both 10.2.8 and 10.4.4 serve the package's seven
updated views after an in-place upgrade without restart. A Splunk Web smoke
check verified the new scan and comparison wording on both runtimes, and the
dependency directions and removal checklist on 10.4.4. Review and policy
records and retained scan metadata remained unchanged. The full Light/Dark
comparison results above are for build 115.

### 1.17.1 first-run investigation qualification

Build 117 updates navigation and how cached evidence is presented. It does not
change the minimum supported version, collector contracts, or stored decisions.
Automated light/dark workflow checks cover object search, app inventory,
membership labels, and restoring a comparison and a required-content report.
The full automated suite and the final impact regression checks pass. The
portable archive passes pre-cert AppInspect with no errors or failures (three
advisories and one skip).
The exact release archive was smoke-tested in Splunk Web on Enterprise 10.2.8
and 10.4.4 at 1280 × 720, in both light and dark modes. The walkthrough used
existing inventory to verify object search, app scope, protected-object impact,
the large-app map, comparison evidence, and required-content drill-through and
return. An incompatible scan pair reported incomparable rows, not changes.
In build 117 on 10.2.8, the first browser Back after a comparison link can stay on Explorer;
the next Back restores the original scan pair and expanded finding. Review
decisions, app retention policies, retained scans, and app settings were
unchanged. Neither instance was restarted. No customer content was changed.
This build was not retested on 10.2.5 or qualified on 10.6.

### 1.19.0 App inventory unresolved-reference queue

Build 130 was checked on Enterprise 10.2.8 and 10.4.4 in Light and Dark with
one app and one retained scan per runtime. Both runtimes showed the ranked
reasons and opened Explorer on the same scan, source object, and reason.
On 10.2.8, one Back restored the queue, and the group affecting more objects
ranked higher even though another group had more references. Native CSV and
JSON downloads on both runtimes matched the saved evidence and included all
groups and objects, not just the visible page. The 10.4.4 scan's limited
evidence was labeled in the queue.

Review decisions, retained scans, app policies, and settings were unchanged;
original appearance preferences were restored. There were no customer-content
writes, new scans, or restarts. Neither 10.2.5 nor 10.6 was retested. Fifteen
focused tests passed, along with lint, build, and archive verification.
AppInspect pre-cert reported no errors, failures, or future failures (three
advisories and one skip).

### 1.18.6 Unresolved reason drill-down

The exact build 129 archive was checked on Enterprise 10.2.8 and 10.4.4 in
Light and Dark against retained scans. Counts opened the same object's direct
relationships in the same scan and direction, and focus moved to the list
heading. Filtered relationship CSV/JSON preserved the raw edge and reason;
Dependency evidence CSV/JSON preserved the unfiltered counts. One Back
restored Removal impact on 10.2.8. Retained scans, review decisions, and app
policies were unchanged. No customer content edit, new scan, or restart was
needed. Neither 10.2.5 nor 10.6 was retested. All 1,413 automated tests passed
in one full run. AppInspect pre-cert reported no errors, failures, or future
failures (three advisories and one skip).

### 1.18.5 Sourcetype selector evidence

The exact build 128 archive was checked on Enterprise 10.2.8 and 10.4.4 in
Light and Dark using retained scans. The filter preserved the saved scan on
reload and kept complete-catalog index misses separate from unverified
sourcetype selectors. The native CSV/JSON exports on both runtimes agreed with
the retained selector values, source locations and unresolved status. The
original relationships, saved scans, and review decisions were unchanged.
No customer search, new scan, or restart was needed.
Neither 10.2.5 nor 10.6 was retested. AppInspect pre-cert reported no errors,
failures, or future failures (three advisories and one skip).
Three existing UI tests timed out during the full frontend run; all three
passed when their suites were rerun separately. A subsequent clean serial
release run passed all 1,410 frontend, native-host, server, and archive-policy
tests without retries.

### 1.18.4 Literal lookup read evidence

The exact build 127 archive was checked on Enterprise 10.2.8 and 10.4.4 in
Light and Dark at a 1280 px viewport. Both runtimes had real saved examples
with a matching file and definition and examples with matches local to another
app. Keyboard inspection kept the selected object, retained scan, and filter
in scope. Eight CSV/JSON pairs matched the retained evidence and left the
original references unresolved. No lookup rows were read, no customer search
was run, and no customer content, retained scans, saved decisions, or app
policies changed. Both theme preferences were restored. No restart or new scan
was needed. Neither 10.2.5 nor 10.6 was retested. All 1,392 automated tests
passed on the serial rerun, along with lint, branding, and archive verification.
AppInspect pre-cert reported no errors, failures, or future failures (three
advisories and one skip).

### 1.18.3 Navigation target evidence

The exact build 126 archive was checked on Enterprise 10.2.8 and 10.4.4 in
Light and Dark at a 1280 px viewport. Keyboard activation revealed captured
matches and moved focus to object details without opening the route or changing
the saved scan, selected object, or unresolved filter. Four pairs of CSV and
JSON downloads agreed on the captured matches and preserved the unresolved
bindings. Retained scans, review decisions, app policies, and app settings
were unchanged, and the original themes were restored. No new inventory scan,
restart, or customer-content edit was needed. Neither 10.2.5 nor 10.6 was
retested. All 1,371 automated tests passed, along with lint, branding and archive
verification. AppInspect pre-cert reported no errors, failures, or future
failures, with three advisories and one skip.

### 1.18.2 Dashboard index selectors

The exact build 125 archive passed 1,362 automated tests, lint, and portable
package verification. AppInspect pre-cert reported no errors, failures, or
future failures, with three advisories and one skip.

Build 125 was checked on Enterprise 10.2.8 and 10.4.4 in Light and Dark.
Explorer distinguished variable-driven index selectors from verified literal
catalog misses in retained scans. Read-only replay of native dashboard
definitions confirmed the four selector locations on each runtime, without
creating literal index targets or losing a separately observed literal target.
Saved decisions and retained evidence were unchanged. No new inventory scan,
restart, or customer-content edit was needed.
The documented minimum remains 10.2.5; neither 10.2.5 nor 10.6 was retested.


### 1.18.1 Saved unresolved-reference investigations

Build 123 was checked on Enterprise 10.2.8 and 10.4.4 in Light and Dark.
Keyboard activation opened the matching rows for the exact object and saved
scan. One Back restored the original scope and Removal impact. The older-scan
links reopened their own evidence, and an unavailable scan did not fall back to
the latest inventory. Twelve downloaded CSV and JSON files matched saved edge
identities or source locations and the reported scan. Existing review, policy,
scan and app settings records were unchanged. Original themes were restored.
Neither instance restarted, and no new scan or customer-content edit was needed.
No new runtime qualification was performed on 10.2.5 or 10.6.

### 1.18.0 Dependency evidence

The exact build 121 archive passed 1,346 automated checks and the portable
archive checks. AppInspect pre-cert reported no errors, failures, or future
failures, with three advisories and one skip.

Light and Dark checks on Enterprise 10.2.8 and 10.4.4 used existing full scans.
Incoming and outgoing counts agreed with the saved graph, including separate
membership, configured, potential, and unresolved examples. An empty filtered
relationship list did not change the evidence shown or exported. Keyboard
access to coverage details, consistency with Removal impact, and the new
In-use object finder were checked. Actual CSV and JSON downloads matched each
other and the saved records; JSON passed schema validation.

Saved decisions, review journals, retention policies, app settings, and the
retained object and edge records were unchanged. Original themes were restored.
Neither instance was restarted. No new scans or customer-content writes were
used. The minimum remains 10.2.5; this release was not retested on 10.2.5 or
qualified on 10.6.

### 1.17.2 comparison navigation

The exact build 120 archive was tested on Enterprise 10.2.8 and 10.4.4 using
existing scan evidence. In light and dark modes, one browser Back returned
from Explorer to the same scan pair and open finding. Dependency and removal
impact links and keyboard activation were checked, as was the unsaved-review
guard on 10.2.8. Saved decisions, retention policies, scan records, and app
settings were unchanged; neither instance was restarted and no customer
content was modified. AppInspect reported no errors or failures, with three
advisories and one skip. This patch was not retested on 10.2.5 or 10.6.

### 1.16.0 Investigation brief qualification

The exact build 113 archive passes 1,318 automated checks (1,271 frontend,
16 native-host contracts, 22 server and nine archive-policy checks), lint/style,
types, build and portable-package gates. Pre-cert AppInspect 4.3.1 reports zero
errors, failures and future failures, with the same three reviewed advisories
and one manifest skip. The trusted-library cache is reused; existing webpack
size advisories remain.

All three runtimes run the same checksum-identified archive without shared
restarts. All 21 app-owned page hosts match it. Before/after hashes preserve
legacy reviews, review revisions, app-policy revisions and the inventory manifest.
Original native themes are restored; no review/policy save, new scan, account,
source fixture or customer-content write was needed. The task-owned VM retains
its disk and authentication; qualification does not depend on reseeding it.

Offline checks over the current real caches verify 6,892 selected-object briefs,
Candidate/Explorer projection parity, unchanged inputs and saved stages. Existing
parser, analysis, scoring, review and policy modules remain byte-for-byte unchanged
from 1.15. All 14 schemas pass; 28 actual JSON and 28 single-row CSV downloads
agree across all 35 brief columns, including unknown states and provenance.
The brief is derived presentation, not a persisted record or removal decision.

Targeted desktop Light/Dark workflows cover Candidates, Explorer and Library,
native keyboard disclosures/next checks, exact identity, a different inspected
neighbor, grouped/off-map relationships through the existing table, and matching
cross-view summaries. The existing changed Dashboard review retains its stage,
note and baseline; a local unsaved draft survives the evidence suggestion and
guarded navigation, then is restored without saving. An already-missing identity
keeps its historical decision with unknown current counts. The other two Libraries
remain empty; positive Library cases there are automated-only.

The 38 accepted captures have no measured document/fact overflow or graph-label
overlap. Sampled brief text/control contrast is at least 4.512:1 in Light and
4.654:1 in Dark. Native automation was corrected to select an off-map identity
through the relationship table and wait for modal detachment; interrupted captures
are excluded. No production source or qualified archive changed for that recovery.

This is targeted desktop qualification, not a new every-page/control, narrow/mobile,
screen-reader, Cloud, clustered/Windows-write or production-latency certification.
Object-scoped uncertainty remains separate from global partial-scan warnings.
Unsupported activity, old snapshots, private/runtime consumers and missing
dependencies remain unknown; no brief label or suggestion grants removal approval.

### 1.15.0 caller-context diagnostic qualification

The exact build 112 archive passes 1,267 automated checks, lint/style/types,
build and portable-package gates. Pre-cert AppInspect 4.3.1 reports zero errors,
failures and future failures, with three existing reviewed advisories and one
manifest skip. Trusted-library checks use the existing cache. The main bundle
retains its approximately 1.53 MiB size advisory.

The same archive was installed on all three runtimes without shared restarts;
all 21 app-owned page hosts match it. Fresh explicit scans capture diagnostics
without changing customer content. Review/revision and policy journals retain
their original hashes; native appearance preferences are restored. No accounts,
source fixtures, reviews or policies were created for this qualification.

On identical captured inputs, strict-parser results, analytical outputs and
review evidence match 1.14.0 for all 2,209 shared caller sources. This proves
additive diagnostic parity, not broader dependency coverage or native performance.
All 13 schemas validate, including 2,209 offline reports and 2,209 fresh native
caller summaries. Actual 25 JSON / 25 CSV downloads match retained facts and
configuration provenance; display filters do not narrow the exported evidence.

Targeted desktop Light/Dark workflows cover Explorer and Review Library,
single/multi-query sources, exact query provenance, pagination, filtering,
post-process exclusions, explicit empty results and real exports. The existing
Library review is investigated without saving. Empty Libraries remain empty;
positive Library cases on those runtimes remain automated-only. Real unavailable
source, old-snapshot and detail-budget cases retain uncertainty. No measured
document/fact overflow or overlap occurs in accepted captures. Sampled diagnostic
text contrast is 9.877:1 in Light and 15.709:1 in Dark.

This is targeted desktop qualification, not a new all-page, every-control,
narrow/mobile, Cloud, clustered/Windows-write or production-latency certification.
Two VM captures taken during a theme transition retained the prior Dark rendering
and are excluded from Light evidence; a fresh navigation verified the replacement.
An initial cold-loading test wait under concurrent replay load was followed by
the unchanged isolated test and a clean full serial pipeline. Browser-driver and
owned-VM readiness/deadline recoveries did not relax assertions, change product
logic, reset authentication or require a shared restart.

A fresh CI run reproduced an existing cold lazy-module readiness wait. The
functional test setup now compiles the real route modules before timed
assertions, separating Jest/Babel compilation from page behavior. No production
lazy loading, mocks, readiness assertions or timeouts change. The qualified
production archive stays byte-for-byte unchanged; the test-only correction is
validated separately before publication.

Caller diagnostics deliberately retain the existing initial-conjunction grammar.
Counts refer to extracted occurrences, not every consumer; source extraction,
64-row / 64-KiB object and 8-MiB scan-detail limits remain explicit. No macro
expansion, Boolean grammar widening, new dependency, stronger confidence or
removal approval is inferred. A fresh scan is needed to capture diagnostics in
older snapshots; no decision or baseline migration is required.

### 1.14.0 alternative-path qualification

The exact build 111 archive passes 1,230 automated checks, lint/style/types,
build and portable-package gates. Pre-cert AppInspect 4.3.1 reports zero errors,
failures and future failures, with three existing reviewed advisories and one
manifest skip. Trusted-library updates use the existing cache. The main bundle
retains its size advisory (approximately 1.52 MiB).

The same archive was installed on all three runtimes without shared restarts.
All 21 app-owned page definitions match it. Original real catalogs, manifests,
review/revision and policy journals retain their published-baseline hashes.
All 12 public schemas pass over 21,104 object/edge/scan records and the original
exported review baseline. The additional investigation export is client-derived,
not a KV migration or a new coverage claim. Review Library now loads and
integrity-checks the full cached graph rather than a summary-only snapshot.

All seven pages pass desktop Light/Dark checks with 84 accepted native captures.
Real built-in direct and two-hop alternatives retain exact ordered identities,
source facts, provenance and independent static context. Original witness and
alternative choices are wrapping native pressed-state buttons. Exact-path map
focus emphasizes every selected connector and object, supports full-window mode
and returns to the original map, filters, pages and camera. No measured page,
fact or control overflow, or card/label overlap, occurs in qualified captures;
sampled active text/link/path-choice contrast is at least 4.5:1.

Actual 32 JSON / 32 CSV downloads match cached facts, provenance, per-path context,
search diagnostics and limits. Full direct relationship reports stay complete
while the map shows only the selected two-hop path. The existing Library review
tests an exact-endpoint zero-path result, including unresolved-identity uncertainty;
its decision, note, assignee and baseline remain unchanged. Empty Libraries on
the other runtimes remain empty. Positive Library path selection and positive
shared-caller alternatives are automated contracts, not manufactured native data.

Alternative search is explicitly bounded to six hops, 20,000 edge preparation/
visits, 2,048 queued states, 64 completed candidates and three displayed alternatives.
An original witness can retain up to 32 hops. Display preference is not a global
best-path, confidence or execution ranking. Paths never union independent callers,
queries or branches; an unavailable identity or no result does not establish
absence or removal eligibility. Wider paths can require horizontal panning.
Qualification is representative 1280 × 720 desktop testing, not mobile/narrow-pane,
Cloud, clustered/Windows-write, production-latency or runtime-closure certification.

Pre-publication comparison rejected an earlier candidate's Library export because
the page loader omitted cached edges. The corrected loader and incomplete-graph
rejection have regression tests; all final gates use the corrected archive.
Earlier type-fixture, emulated guest startup/load, native menu/readiness and
test-environment timeout recoveries are retained privately. No application test
deadline or evidence assertion was relaxed. An earlier guest host-bootstrap error
originated in Splunk chrome before the app started and recovered in a fresh tab;
its underlying cause is not established. Final candidate app console errors are
zero. These are not zero-timeout or production-performance claims.

Native appearance preferences are restored and read back. No customer object,
source permission, review, policy or account is created/changed; no new scan or
customer SPL/PCRE/EVAL execution, event sampling or lookup-content sampling is
performed. The owned minimum-version guest retains its original disk,
authentication and read-only seed, and is gracefully stopped after qualification.

### 1.13.0 navigable-map qualification

The exact build 107 archive passes 1,194 automated checks, lint/style/types,
build and portable-package gates. Pre-cert AppInspect 4.3.1 reports zero errors,
failures and future failures, with three existing reviewed advisories and one
manifest skip. Trusted-library updates use the existing cache. The main bundle
retains its size advisory (approximately 1.52 MiB).

The same archive was installed on all three runtimes without shared restarts.
All 21 app-owned page definitions match the archive. Original real catalogs,
manifests, review/revision and policy journals retain their published-baseline
hashes. All 11 schemas pass over 21,104 object/edge/scan records and the original
exported review baseline. Thirty cached presentation replays preserve membership
and exact references across viewport/zoom choices. No collection, coverage
version, underlying dependency evidence or review protocol is changed.

All seven pages pass desktop Light/Dark checks with 120 accepted native
captures. High-degree maps retain counted continuation groups, bounded vertical
layout, card paging, exact highlighted connectors/endpoints, searchable evidence,
off-page endpoint focus, map restoration and full-window/keyboard behavior.
No measured page overflow, card/label overlap or control overflow occurs in the
qualified captures; sampled active graph text/link contrast is at least 4.5:1.
Actual 12 JSON / 10 CSV downloads match cached edge facts, provenance and directed
context. Full direct reports stay complete while the map shows a focused pair;
the original Library decision, note, assignee and baseline remain unchanged.

Qualification uses 1280 × 720 desktop viewports. A separately observed 426-pixel
embedded pane overflows the modern Splunk host header and cramps tabs; it is not
a qualified mobile/narrow-pane layout. Enlarge the browser/pane. Full-window
mode remains inside that browser viewport. Wide multi-hop maps can still require
horizontal panning; exact-endpoint focus is provided. Three-hop / 60-source-card
/ 20,000-expansion-visit limits are display bounds, not coverage or absence
conclusions. Group loops can connect distinct members, not a single object.

Recovery evidence remains private. The owned guest's cold-start wrapper expired
after daemon startup; fresh health checks established readiness without a reset,
reseed or repeated startup. Its initial post-login host dashboard/feature-settings
failure occurred before the app started and recovered on a fresh page load; its
underlying host cause is not established. One Library readiness check needed a
fresh settled-state observation. A grouped automation batch expired; completed
evidence was retained and remaining pages checked in smaller calls. Native menu
state and reference-page ordering assumptions were corrected in the harness,
without weakening application deadlines, evidence assertions or the archive.
These are not zero-timeout, production-latency or runtime-execution claims.

Appearance preferences are restored and read back. Customer SPL/PCRE/EVAL,
events and lookup contents were not executed or sampled; no customer content,
source permissions, accounts, policies or review decisions were created/changed.
The owned minimum-version guest retains its original disk/authentication/seed
and is gracefully stopped after qualification.

### 1.12.0 context-aware witness qualification

The exact build 100 archive passes 1,153 automated checks, lint/style/types,
build and portable-package gates. Pre-cert AppInspect 4.3.1 reports zero errors,
failures and future failures, with three existing reviewed advisories and one
manifest skip. Trusted-library updates use the existing cache. The main bundle
retains its size advisory (approximately 1.52 MiB).

The same archive was installed on all three runtimes without shared restarts.
All 21 app-owned page definitions match the archive. This increment derives
annotations from the preserved real 1.11.0 catalogs; it does not require or claim
a fresh collection, broader coverage or an atomic effective-configuration view.
All 11 schemas pass validation over 21,104 current object/edge/scan records and
the preserved exported review baseline. Comparisons across 104 representative
roots retain exact dependency membership, chosen parent/edge/confidence,
conditional status, impact scores/readiness/plan and graph geometry.

All seven pages pass in Light/Dark with 72 accepted native captures. Keyboard
selection, modal dismissal/focus restoration, full-width impact details and
visible close/result-pagination controls pass on every runtime/theme. Existing
Library evidence drills through without saving or reaffirming a decision. Exact
uncertain-hop links retain their origin, scan and cached object identity. No
measured horizontal overflow, graph-label overlap or card-control overflow
occurs in these captures; minimum sampled active fact/link contrast is 5.78:1.
Actual 28 JSON / 32 CSV downloads match frozen source facts, provenance, direct
context, ordered impact witnesses, full/filtered required-content and review
baselines. Counts describe the captured checks, not all possible layouts.

The native catalogs contain app-only, static-only and unverified paths, including
a reusable cross-app invocation that correctly remains unknown rather than a
proven app mismatch. They contain no positive shared-caller path. Positive
shared/mixed/bounded semantics, alternative receipt compatibility and supporting
caller presentation remain adversarial automated contracts, not manufactured
native customer objects. A shared receipt is not execution evidence; lack of
one never removes a dependency or permits cleanup.

Original cached manifests, stages, notes, assignees, captured baselines,
review/revision and policy journals retain their original hashes. Original
native appearance settings are restored and read back. No new scan, review,
policy, account, source permission or customer object was created/changed; no
customer SPL, regex, EVAL, event or lookup contents were executed or sampled.
The owned minimum-version guest retains its disk/authentication/read-only seed
and is gracefully stopped after qualification.

Recovery evidence is retained. The emulated guest's initial cold-start wrapper
expired after daemon startup while waiting for Web; later KV-ready health and
native sign-in established readiness without reset/reseed or repeated startup.
Its loopback SSH forward was recreated after a task-owned suspension. Three
native page-readiness deadlines required fresh settled-state checks; all final
captures and downloads completed without changing frozen source, application
timeouts or assertions. One guest startup error originated in Splunk's
`enterprise/common.js` feature-settings code. It did not recur on a fresh Home
page or app load; its underlying host cause is not established. No Content
Hygiene bundle error was captured. These checks are not zero-timeout,
production-latency or full runtime-dependency certification.

### 1.11.0 caller-supported qualification

The exact build 96 archive passes 1,107 automated checks, lint/style/types/build
and portable-package gates. Pre-cert AppInspect 4.3.1 reports zero errors,
failures and future failures, with three existing reviewed advisories and one
manifest skip. Trusted-library updates use the existing cache. The main bundle
retains its size advisory (approximately 1.51 MiB).

The same archive was installed on all three runtimes without shared restarts.
Fresh native catalogs, merged props reads, source-hashed offline replay, cached
facts/provenance/counters and all 21 app-owned page definitions agree. All 11
schemas pass validation over 21,104 current object/edge/scan records and the
preserved exported review baseline. Additional synthetic schema contracts check
one positive and seven malformed/oversized receipt cases; these are not native
content. Sequential reads are not atomic snapshots or runtime field evidence.

The captured catalogs contain 16 strict multi-dimension queries across the
representative runtimes, but no qualifying cross-dimension producer/consumer
pair. The new index withholds field-name-only joins and reports zero such links.
Positive cross-dimension semantics, filtering/pagination/drill-through of
supporting callers and props-specific Library cases are automated-only contracts.
No native source fixtures or new review/policy records were created to manufacture
positive evidence. Existing 46 literal producer paths and 24 bounded pattern
declarations remain inspectable; pattern/default/runtime closure is not inferred.

All seven pages pass in Light/Dark with 108 accepted native captures. Native
controls/underlined links, context filtering/pagination, keyboard caller selection,
rapid Escape dismissal/focus restoration and real producer details retain their
qualification. No measured horizontal overflow, graph-label overlap or modal
scope clipping occurs in these captures; minimum sampled active text/link contrast
is 5.78:1. Actual 34 JSON / 32 paired CSV downloads match cached facts, provenance,
required-content witnesses, impact blockers, scan diagnostics and review baselines.
The corrected attribution banner and new caller diagnostics match current cache
versions/counts in both themes on all three runtimes.

Original stages, notes, assignees, captured baselines, review/revision and policy
journals retain their hashes. Original native appearance settings are restored
and read back; captured app browser errors are zero. No customer objects,
source permissions, new accounts, reviews or policies were changed. The owned
minimum-version guest retains its disk, authentication and original read-only
seed and is shut down after qualification.

Qualification retains recovery evidence. The owned emulated guest's 180-second
startup wrapper expired after starting the daemon while waiting for Web; fresh
KV-ready health and native sign-in verified readiness without reset/reseed or
repeating startup. Two multi-action browser-control batches reached their
45/30-second limits during VM navigation. Complete captures/downloads were kept,
the same tab was reconnected, and interrupted/transient steps were freshly
verified with navigation separated from readiness checks. No frozen production
source, application timeout, assertion or source permission was changed. These
representative checks are not zero-timeout, production-latency or full runtime
dependency certification.

### 1.10.0 producer-domain qualification

The exact build 95 archive passes 1,065 automated checks, lint/style/type/build
and portable-package gates. Pre-cert AppInspect 4.3.1 reports zero errors,
failures or future failures; three existing advisories and one manifest skip
retain their documented dispositions. Trusted-library updates use the existing
cache. The main bundle retains its size advisory (approximately 1.50 MiB).

The same archive was installed on all three runtimes without shared restarts.
Fresh native collection, merged props reads, source-hashed offline caller and
producer replay, cached facts/provenance/counters and all 21 app-owned page
definitions agree with the qualified candidate. All 11 public schemas are valid;
21,118 current object/edge/scan records validate against their applicable schemas,
and the preserved exported review baseline remains valid. Sequential observations
are not an atomic configuration snapshot or proof of runtime field availability.

All seven pages pass in Light/Dark with 106 accepted native captures, native
themed links/controls, context filtering/pagination, keyboard caller and modal
focus flows. No measured horizontal overflow, graph-label overlap or modal
scope clipping occurs in those captures. Minimum sampled active text/link
contrast is 5.78:1. Actual 34 JSON reports and 32 paired CSV downloads match the
captured facts, relationships, witnesses, partial coverage and review baselines.
Native Library checks use existing non-props decisions and empty states;
props-specific reviewed-object cases are automated contracts only.

The available native catalogs contain 46 literal-scope producer links and 24
bounded pattern declarations, but no compatible captured pattern/default
producer or caller positives, captured shared defaults, exact source/host
ordering or positive priority/ASCII-collision witnesses. Positive extension,
shadow/namespace/phase/budget and preserved v1–v8 baseline cases are adversarial
automated contracts, not fabricated native objects. No customer expressions,
regex, lookup rows or event samples were executed/read to create witnesses.

One native Indexes collection exceeded its existing 20-second request ceiling;
the app correctly retained the prior complete baseline. A later complete scan
succeeded. An unstable native pagination total was also rejected before a stable
capture passed the comparisons. The emulated guest's cold startup wrapper expired
after daemon start while waiting for Web; fresh KV/browser readiness confirmed
recovery without reset/reseeding. One initial emulated Settings navigation and
one shared bounded-control wait needed fresh settled-state checks. No production
source or timeout changed for recovery. These are disclosed qualification limits,
not a zero-timeout or production-latency certification.

Existing decisions, captured baselines, review revisions and app-policy journals
retain their original hashes. No new native reviews, policies, accounts, source
permissions or customer content were created/changed. Original native appearance
choices were restored and read back; app browser errors are zero on all three
runtimes. The owned guest was gracefully stopped with its disk/authentication
preserved, and its task-owned listeners/tunnel removed.

The [#8 acceptance ledger](STATIC_COVERAGE_ACCEPTANCE.md) defines completion of
the bounded shared-static source-family contract. Full effective/private/system/
file configuration, arbitrary PCRE/encodings, cross-dimension joins without
independent witnesses, rewrites and runtime/external/ad-hoc closure remain
explicit limits. Missing evidence never establishes safe removal.

### 1.9.0 bounded pattern/default qualification

The exact build 94 archive was installed on all three runtimes without shared
restarts. Bounded scans retain the previous full baseline. Fresh complete scans,
GET-only native rule/merged reads, source-hashed offline caller-edge replay and
cache comparisons agree on supported identities, field facts, actual selector
locations, context/conditional-order evidence and counters. Real object, edge
and scan records pass all 11 published schemas; no customer searches or PCRE are
executed to manufacture a matching witness.

There are 103 accepted native captures across all seven pages in Light/Dark,
including object/relationship details, filters, pagination, real pattern labels,
status menus, keyboard caller navigation, focus restoration and rapid Escape
during opening animation. At the viewports above, measured surfaces have no
document/detail horizontal overflow, graph-label overlap or dialog-control
overflow. Sampled active text/links have contrast of at least 5.78:1. Props links
remain native, underlined Splunk UI controls. The new scope labels and budget
qualifications wrap, remain selectable and do not require a new native read on
navigation. These are bounded desktop checks, not comprehensive accessibility
or production-scale certification.

All 29 JSON and 27 paired CSV downloads were independently compared against the
fresh cache, including original review stages, notes, assignees and captured
baselines, compact facts/provenance, partial scope and removal blockers. Original
review/revision and policy-journal hashes are unchanged. Native appearance
choices are restored. No customer content was changed; no new reviews/policies/
accounts or shared restarts were used for qualification. Existing coordinator readiness is
confirmed; earlier permission/concurrency qualification remains separate below.

The catalogs include 24 supported pattern declarations on the representative
maintenance runtime, with zero compatible captured callers and budget-limited
native contexts shown explicitly unverified. None of the three shared catalogs
exposes a default declaration. Positive pattern/default caller ordering,
priority/ASCII collisions, shadowing and props-specific Library cases have
adversarial automated contracts, not synthetic native content. No captured
pattern caller or default is not proof that runtime consumers/defaults are absent.

The emulated minimum-runtime startup wrapper expired while waiting for Web after
the daemon started; a fresh native readiness check then passed on the same
disk/authentication without restarting/resetting the guest. Three Dark initial-
navigation readiness waits also expired. Fresh exact page/root checks and the
complete assertions subsequently passed; navigation and verification were
separated, with no production timeout, code or assertion changed. No app browser
errors were recorded. Those retained recoveries are not a claim of production
timing performance or a zero-timeout emulated run.

The frozen archive passes 1,024 checks: 977 overview, 16 native-host, 22 backend
and nine archive-policy checks, with no failing/skipped cases. Lint, style,
types, branding, build and the metadata-free portable 70-entry package pass.
Pre-cert AppInspect 4.3.1 has zero errors/failures/future failures, three reviewed
advisories and one missing-manifest skip. Trusted-library checking uses the
existing cache; existing bundle-size advisories remain. This is not Cloud
certification. Public screenshots contain only reviewed built-in metadata, with
private host chrome excluded; raw validation reports remain private.

This is a bounded shared static scope extension, not full effective props.
Arbitrary PCRE/modifiers, Windows/encoded/non-ASCII scopes, private/system/file
layers, cross-pattern producer joins, sourcetype rewrites, runtime field
availability/activation/execution and dynamic/external/ad-hoc consumers remain
unverified. Every lower/default/shadowed possible path stays in the graph.
`shared-static-v8` preserves v1–v7 baselines and requires explicit re-review,
never a silent reaffirmation or removal approval. Follow-up #8 remains open.

### 1.8.0 conditional cross-stanza qualification

The same checksum-identified build 93 archive was installed on all three runtimes
without restarting the shared installations. Fresh bounded scans preserve the
previous full baseline. Complete scans, independent GET-only native replay and
cache comparisons agree on supported field identities, native shared bindings,
numeric priority projections, strict caller scopes, cross-stanza observations
and diagnostic counters. Real objects, relationships and scan records pass the
published schemas. No extra native requests are added by cross-stanza comparison.

There are 101 accepted native captures, covering all seven pages in both themes
plus object/context filtering, pagination, open status menus, graph relationships,
keyboard caller drill-through and impact. Both ordinary dialog close and rapid
Escape during the opening animation remove the modal and restore focus. At the
viewports above, measured surfaces have no document/detail horizontal overflow,
graph-label overlap or dialog-control overflow. Sampled active text, including
the new caller links in object details and portals, has contrast of at least
5.78:1. Props drill-through uses native themed, underlined Link controls rather
than inheriting classic host anchor colors. These bounded desktop checks are not
comprehensive accessibility or production-scale certification.

Actual downloads include 29 JSON reports and 27 paired CSV files. Independent
comparisons retain the captured facts/provenance, partial scope and blocked
removal readiness through investigation, impact, required-content, scan and
Library reports. Original decisions, captured baselines, review journals and
app-policy history are unchanged. All native appearance choices are restored.
No new reviews, policies, accounts or customer objects were saved for this slice.

The native catalogs have no exact host/source props rules and no positive
cross-category or same-category priority/ASCII collision witness. They verify real
caller scopes and explicit unknowns, not a fabricated highest-binding example.
Positive collision ordering, shadowing and props-specific Library cases have
adversarial automated coverage. The existing native Library contains a non-props
decision on one runtime and is empty on the other two. Full-catalog limitations
and work ceilings remain unverified and never become absence assertions.

The emulated minimum-runtime host needed a readiness reload after its initial
cold native-dashboard load. Two combined Light caller-navigation waits later
expired although the correct object subsequently rendered without a browser
error. Recorded keyboard activation/focus/contrast and a separate fresh ready-
state, exact-selection and capture check passed; no assertion was removed and
no production timeout was increased. Emulated cold-load timing is not a
production performance claim. Earlier candidates and their findings are retained
privately and are not substituted for final-candidate qualification.

The exact candidate passes 968 automated checks: 921 overview, 16 native-host,
22 backend and nine archive-policy checks, with no skipped/failing cases. Lint,
style, types, branding, production build and metadata-free portable packaging
pass. Pre-cert AppInspect 4.3.1 has zero errors, failures or future failures, with
the same three reviewed advisories and one manifest-related skip. Existing bundle-
size advisories remain; this is not Cloud certification. Earlier native backend
permission/concurrency and policy-lifecycle qualification remains separate below.

This is conditional ordering among compared captured shared exact stanzas for
one declared initial-search conjunction, not full effective props or proof of
event matching. Patterns/defaults, private/system/file layers, sourcetype rewrites,
field availability, runtime activation/execution and dynamic/external/ad-hoc
closure remain unverified. Lower and shadowed possible paths remain in the
graph as removal fallbacks. Coverage policy v7 preserves v1–v6 baselines and
requires explicit re-review, never a silent reaffirmation. Follow-up #8 stays open.

### 1.7.0 shared props qualification

The same checksum-identified build 89 archive was installed on all three runtimes
without restarting the shared installations. Fresh bounded scans preserve the
prior complete baseline. Complete scans and fresh GET-only native replay agree
with cached rule identities, local/inherited observations, source locations and
compact context evidence. Real objects, relationships and scan records pass the
local published schemas. Budget-limited and unsupported-scope contexts remain
explicitly unverified; they are not counted as absent or effective matches.

Calculated fields use the existing native collection route with an escaped exact
stanza/attribute result filter and strict single-result identity checks. This
works through classic Splunk Web without adding an entry-route exposure or
running an event search. The merged props attribute is independently cross-checked.

There are 63 accepted native captures: all seven pages in both themes on each
runtime plus focused object, filtered context, relationship and removal-impact
checks. Measured surfaces have no document/detail horizontal overflow, graph
label/card overlap or dialog-control overflow at the viewports above. Sampled
active text contrast exceeds 4.5:1. Native appearance preferences are restored.
These are bounded desktop checks, not comprehensive accessibility certification.

Actual downloads include 29 JSON reports and 27 paired CSV files. They retain
captured props provenance, partial scope and blocked removal readiness; six
positive required-content investigations use real caller-to-props witnesses.
Existing decisions, captured baselines, review journals and policy history are
unchanged. The native Library contains a non-props decision on one runtime and
is empty on the other two; props-specific Library positives and shadowing
collisions have automated adversarial coverage, not a manufactured native witness.
No reviews, policies, temporary accounts or customer objects were saved for this slice.

The exact release candidate passes 907 automated checks: 860 overview, 16 native
host, 22 backend and nine archive-policy checks, with no skipped/failing cases.
Lint, style, types, branding, production build and portable packaging pass.
Pre-cert AppInspect 4.3.1 reports zero errors, failures or future failures, with
the same three reviewed advisories and one manifest-based skip as 1.6.0. The
existing bundle-size advisories remain; this is not Cloud certification.
Earlier candidates are not substituted for final-candidate evidence. Native test
locator/reload adjustments are separate from production fixes.

This qualifies a bounded shared exact-stanza observation, not full effective props
or byte-for-byte source-file provenance. Private/system inheritance, per-file
layers, cross-stanza priority, runtime activation/field availability and dynamic,
external or ad-hoc consumer closure remain unverified. No dependency confidence
is upgraded to execution, and shadowed paths remain possible removal fallbacks.
Follow-up #8 remains open. Earlier backend permission/concurrency and native
policy lifecycle qualification remains separately documented below.

### 1.6.0 interaction qualification

The same checksum-identified build 85 archive was installed on all three runtimes
without restarting the shared installations. Bounded scans preserve the prior
full baseline. Complete scans, fresh GET-only native catalogs, source-hashed
offline replay and cache comparisons verify the supported interaction identities,
exact namespaces, configured relationships and source locations. Real cached
objects, edges and scan records pass local-only Draft 2020-12 schema checks.
Original review rows, revision journals, captured baselines and app-policy history
remain unchanged. No customer workflow, link or search body was executed.

All three runtimes have targeted Light/Dark checks for navigation graphs,
keyboard-opened relationship context, required-content reporting, removal impact,
Settings and the existing/empty Review Library. The real-content runtime also
exercises grouped report links, group expansion, preserved selected-review
evidence and runtime-inherited/tokenized workflows. A view-removal simulation
identifies its real menu dependent and retains blocked readiness. At the tested
1434×940 desktop viewport, accepted captures have no horizontal document/detail
overflow, label/card overlap or out-of-card graph controls; sampled graph/context
text exceeds 4.5:1 contrast. Native appearance preferences are restored. The owned
minimum-runtime VM is shut down with its disk/authentication preserved.

Actual downloaded JSON payload comparisons, with paired CSV checks where
available, verify native/cache relationship provenance, complete supported
explicit-root footprints, menu-removal consequences, scan count units and
unchanged existing decisions. Configured interactions do not manufacture activity
roots. Historical telemetry stays distinct from current usage evidence.

Shared workflow examples are absent on two runtimes because their native entries
are system-scoped; this is not a failed catalog. Captured search workflows use
tokens or runtime-inherited namespaces. Positive literal static-search namespace
bindings and adversarial syntax/visibility/budget cases have synthetic contracts,
not fabricated native witnesses. One thousand same-name view namespaces are an
indexed unit contract, not an estate-scale benchmark.

The full automated pipeline passes 862 checks (815 overview, 16 host, 22 server,
9 archive), lint/stylelint, types, branding, production build and portable package
checks. AppInspect 4.3.1 pre-cert reports zero errors/failures/future failures,
three existing advisories and one manifest skip; trusted-library updates were
explicitly skipped. Bundle-size advisories remain. Browser ready-state and
native-host loading failures are retained separately from accepted captures.
A pre-publication candidate exposed oversized evidence-heavy snapshot reads
under emulation. Build 85 uses 100-object detail pages while keeping 1,000-record
summary/edge pages and complete identity/relationship checks. No application
timeout was increased; earlier candidates do not qualify this build.

These are targeted interaction checks, not a repeat of backend permission/
concurrency, full accessibility, smaller-viewport or seven-page qualification.
Earlier evidence is described separately below. This does not establish Cloud,
cluster, every workflow syntax or production-scale support.

The supported subset and intentional limits are documented in the
[interaction guide](USER_GUIDE.md#workflow-actions-and-navigation-menus). Neither
literal links nor static workflow bodies prove applicability or execution.
Full effective props, private/system inheritance and dynamic/external runtime
closure remain unverified; #8 stays open. The support minimum is unchanged.
No customer-content write capability or external-network access is introduced.

### 1.5.0 context and policy qualification

The exact release build 82 was installed on the three representative runtimes
above without requiring a restart. Fresh bounded scans preserve the prior full
baseline; complete scans and GET-only native comparisons verify shared identities,
declared automatic-lookup field mappings and possible configuration contexts.
Real cached rows pass local-only Draft 2020-12 schema validation. Original review
rows, journals, stages, notes, assignees and captured baselines remain unchanged.

All seven pages have native Light/Dark smoke checks on Enterprise 10.2.5, 10.2.8
and 10.4.4. Targeted checks cover wrapped lookup mapping disclosures, keyboard-
expanded declaring/invoking-app context, grouped relationship details and exact-
app policy previews at 1280×720 and 1434×940. Sampled new field/dialog text exceeds
4.5:1 contrast; captured graph labels do not overlap cards or one another. Actual
relationship CSV/JSON, removal-impact JSON, an exact-app scope preview and an
existing review-library export agree with the current native/cache evidence.
These are bounded checks, not full accessibility or production-scale certification.

Source-shadow exclusions and ordinary multivalue-expression cases also have
adversarial synthetic contracts. The native captures do not supply every shadow,
expression, future-object or conflicting-decision scenario; no removal of false
native dependency paths is claimed merely from passing those contracts. No new
individual review is saved or reaffirmed solely for this increment.

The full automated pipeline passes 775 checks (728 overview, 16 host, 22 server,
9 archive), lint/stylelint, types, branding, production build and package checks.
Pre-cert AppInspect 4.3.1 reports zero errors/failures/future failures, three known
advisories and one manifest skip. Bundle-size advisories remain. Emulated-VM UI
readiness/download waits needed fresh ready-state checks and a verified download
retry; those failed harness attempts are distinct from accepted captures, without
increasing application timeout limits.

Native own-app policy validation also passes on all three runtimes. Viewer and
reviewer writes are denied; operator writes use server attribution. Changed
fingerprints, stale previews and spoofed attribution are rejected without saved
rows. Six competing edits accept one revision and reject five stale parents;
exact replay creates no duplicate, and changed-content replay is rejected.
Installed Light/Dark dialogs exercise scope confirmation, save, disable and
reactivation. Native history and required-content CSV/JSON, impact JSON and final
recoverable archive readback pass. These checks add 42 parsed downloads and 40
accepted captures; an initial capture that raced document readiness is excluded.

The policy contributes 17 own-app roots while active and zero while disabled.
Removal-impact protection clears after archival without changing the dependency
score or affected-object set. Candidate policy-filter checks supply no positive
cleanup candidates in this own-app scope, so no live conflicting individual
decision is invented. New/deleted/renamed-object and
individual-stage conflict behavior is covered by synthetic contracts, not
claimed as a native witness. All original individual review data remains
unchanged, temporary role accounts are removed, test policy history is archived
and native appearance preferences are restored. The isolated VM is shut down
with its disk and authentication preserved.

Workflow actions, navigation menus, full effective props precedence,
private/system inheritance, dynamic expressions and observed lookup execution
remain outside this bounded #8 slice. Same-name app reinstallation cannot always
be distinguished using native metadata and requires explicit scope review.

### 1.4.0 extraction-output qualification

The exact release build 79 archive was installed without a restart on all three
representative runtimes. Fresh bounded checks retained the prior full baseline;
complete scans, native catalog/cache attribution, declaration positions, potential
edge provenance and local JSON Schema comparisons passed. Original review rows,
revision journals and captured baselines remained unchanged through installation,
scanning and UI/export checks. Native appearance preferences were restored.

| Runtime | Attributed shared inline definitions | Attributed shared transforms | Observed complete-scan duration |
| --- | ---: | ---: | ---: |
| 10.2.5 | 22 | 0 eligible examples | 33.691 seconds |
| 10.2.8 | 39 | 77 | 14.499 seconds |
| 10.4.4 | 21 | 0 eligible examples | 4.572 seconds |

These are single lab observations, not load-time promises or production-scale
benchmarks. The 10.2.8 transform set includes 22 named-REGEX, 54 literal-FORMAT
and one DELIMS/FIELDS attribution. On the other two estates, existing shared
transforms remain excluded by their index-time/routing configuration rather than
fabricating search-time outputs. Non-default inline source clauses were absent
from these native captures and are covered by adversarial synthetic contracts.

Targeted native light/dark checks cover inline details, persistent graph context,
wrapped output locations, field-name disclosure and existing/empty Review Library
states on all three runtimes. The larger estate additionally exercises transform
attribution, matched producer context and a 16-position declaration list in both
themes. Tested desktop viewports were 1280×720 and 1434×940; captured field facts
had no horizontal overflow, graph labels did not overlap cards/other labels, and
sampled field/label text contrast exceeded 4.5:1. New field-specific Library
review/baseline rendering uses both-theme synthetic contracts; no live review was
created or reaffirmed solely to test it.

Two cold page loads in the emulated minimum-version VM reached the existing
20-second inventory-read timeout. Warm retries passed without increasing request
limits or replaying a scan; the failed attempts are retained separately from
accepted captures. This is not evidence of production load-time performance.

Actual CSV/JSON downloads are compared with the native cached identities/facts,
potential edge provenance, required-content witnesses, removal impact and retained
review stages. Impact remains blocked where coverage is incomplete. All 680
automated checks pass (643 overview, 16 host, 12 server, 9 archive), along with
lint/stylelint, types, branding, production build and portable-package checks.
AppInspect 4.3.1 pre-cert reports zero errors/failures/future failures, three
reviewed warnings and one manifest skip, with the existing trusted-library cache
explicitly used without updating it. These checks are not Cloud, full
accessibility, backend-concurrency or production-scale certification.

The native-qualified release SHA-256 is
`63946c830f18d0734c4277c1c8dfbffaa75e43e430458c2c947b884c3777432d`.
The published 1.3.0 archive is preserved unchanged. Release 1.4.0 does not make
broader #8 coverage complete. PCRE compilation,
matching, field values, full effective props precedence and dynamic outputs remain
unverified; customer content stays read-only.

### 1.2.0 coverage increment

The same checksum-identified build 69 candidate was installed without a restart
on all three representative runtimes. Native `data/props/lookups` GET catalogs,
rule/definition relationships, potential callers, resolved endpoints and original
review records were independently checked against real installed content.
Dependency Explorer, removal impact, required-content reporting and Review
Library were exercised in light and dark modes; layouts and controls were checked
at the observed desktop viewports. A real three-hop rule/definition/CSV chain
retained potential status in details and downloaded CSV/JSON, with exact identity
parity. A representative downloaded removal-impact JSON retained conditional
paths and execution caveats. These are targeted feature checks, not a repeat of
all seven-page, accessibility or backend permission/concurrency qualification.

The emulated minimum-version VM hit a bounded persistence timeout during warm-up
and one bounded inventory-read timeout. It retained its previous baseline and
showed the failure rather than substituting data. A fresh complete scan and
subsequent view checks passed without relaxing request limits. This VM is
functional compatibility evidence, not production performance qualification.
Shared real-estate scans and source catalogs completed without these failures.
No review decisions or customer knowledge objects were changed for this increment;
native user theme preferences were restored after testing.

### 1.2.0 graph-readability qualification

The graph-readability increment has targeted native-browser checks on Enterprise
10.2.8 and 10.4.4 in both themes: wrapped long names, opaque relationship labels,
keyboard previews, full object/relationship context, focus return, dense-group/member
pagination, captured evidence/source locations and contained graph zoom. Final
build 72 repeated both-theme context checks on both runtimes after correcting
background-preview layering; dense-group pagination and graph zoom also retain
their earlier increment checks and automated regressions. These UI-only checks
reuse the existing cached inventory; they do not repeat minimum-version VM,
backend, permission, export or accessibility qualification. The build 69 minimum
runtime evidence above remains distinct. Test-harness timing improvements do not
change the final build 72 production payload or its review-persistence protocol.

The 1.2.0 automated release gate passes 348 checks: 312 overview tests, 15 native
host tests, 12 backend tests and 9 archive-policy tests, with no skipped test cases or
increased UI timeouts. Lint, type checks, branding, production build and package
verification pass. Pre-cert AppInspect reports zero errors, failures or future
failures, with three reviewed advisories (native SplunkJS telemetry, the legacy
Python-migration notice and KV Store configuration); one `app.manifest`-based
check is skipped. The build retains webpack's
bundle-size advisories. These are release checks, not Splunk Cloud certification
or a production-scale performance benchmark.

### 1.3.0 dependency-accuracy qualification

Release build 77 is the final qualified artifact. Builds 73/74 below are earlier
event/tag milestones, not separate released versions or installed field coverage.

Checksum-identified candidate **build 73** was installed without a restart on
Enterprise 10.2.5, 10.2.8 and 10.4.4. All native collectors completed; shared
event-type/tag identities, disabled assignments, native-versus-normalized counts
and edge provenance were independently compared with GET-only native catalogs.
The analysis correctly remains partial for unsupported system inheritance,
encoded tag values, implicit classification and invoking-app ambiguity. Complete
collection is not complete dependency coverage.

Targeted native-browser checks cover Explorer drill-down, full context, grouped
expansion, keyboard graph pan, pagination, required-content reporting and Review
Library in light/dark modes. Actual downloaded relationship, impact, required-
content, coverage, scan and review CSV/JSON files were parsed and compared.
Existing decisions, revisions and saved evidence remained unchanged; new policy
coverage can require re-review. Empty libraries stayed empty. These are bounded
feature checks, not a new full accessibility, backend-concurrency or production-
scale qualification.

The exact build 73 release-preparation pipeline passed 450 automated checks,
lint, types, branding, production build and package verification. Pre-cert
AppInspect reported zero errors, failures or future failures, three known
advisories and one skipped manifest check, using the existing trusted-library
cache without updating it. Bundle-size advisories remain.

Candidate **build 74** verifies the follow-up status/impact wording and public
schema contracts. Its full release-preparation pipeline passes 525 checks with
the same AppInspect advisory scope. Fresh full scans, native/cache identity and
state parity, original-review preservation and targeted light/dark Explorer,
required-content and Library checks pass on all three representative runtimes.
Rendered modes were checked explicitly rather than assuming a default preference
meant light. Actual CSV/JSON verifies scan-count units, complete filtered export
scope, potential-path propagation and the broadening consequence of a potential
exclusion. Bounded graph expansion/pagination and full context retain their
layout/contrast checks; native user appearance preferences were restored.

Draft 2020-12 validation of real cached rows and the preserved exported baseline
also passes against local-only schema references. These are data-contract checks,
not a change to the server review protocol. Builds 73/74 do not contain installed
field coverage.

Field-lineage release **build 77** passes the full 588-check pipeline, including
decoder/matcher, persistence, cross-view, both-theme synthetic and dense-budget
regressions. Its exact archive passes package verification and pre-cert
AppInspect with zero errors, failures or future failures and the same three
known warnings and one manifest skip. Fresh bounded/full scans complete all 18
collectors on Enterprise **10.2.5, 10.2.8 and 10.4.4**. Independent GET-only native
comparisons verify shared identities, ACL/state, normalized versus native counts,
compact field facts, ordered REPORT bindings and phase-qualified potential paths.
Real cached rows and preserved historical evidence pass local-only schema checks.

Targeted native light/dark checks cover field details, wrapped graph labels,
expanded relationship provenance, long-name disclosure and the existing Review
Library. Actual relationship, required-content, impact, scan and review downloads
retain identity, field provenance and conditional/partial qualifications. Original
review stages, notes, revisions and evidence baselines remain unchanged. Native
field-specific Library saves were not added solely for validation; that rendering
and export contract is covered by synthetic tests and the reused native detail
component. Existing libraries were inspected without saving or reaffirming them.

Classic runtimes receive one exact GET-only Web exposure for the calculated-field
catalog. It activates through normal app installation without a restart; source
ACL enforcement and the review backend are unchanged. No source-write methods,
roles or capabilities are added. A cached-read timeout during an emulated
minimum-version theme reload recovered after a healthy-state check and fresh
reload; its failed attempt is retained separately, not counted as a passing run.
These remain bounded compatibility checks, not full accessibility, Splunk Cloud,
new backend-concurrency or production-scale certification. Unsupported expressions,
regex outputs, effective precedence and implicit invocation remain explicit gaps.
The 1.3.0 release uses the exact checksum-identified build 77 archive.

### Earlier 1.1.1 qualification

The same checksum-identified 1.1.1 archive was installed on all three runtimes
without a restart. Inventory identities, published object/relationship counts,
resolved endpoints and original review rows were independently checked. No new
review records were saved for this UI/packaging patch. The coordinator,
permission boundaries, request-size enforcement and concurrent-write protocol
are unchanged; their exact-minimum runtime qualification was performed with
1.1.0 build 64, not repeated as new backend testing for 1.1.1. Native launcher
icons and classic/modern navigation also retain that earlier qualification.

An isolated VM exercises actual installed Splunk content and telemetry, not a
packaged demonstration dataset. Its small inventory and short event history do
not qualify large-estate performance or establish inactivity. An emulated VM
provides functional compatibility evidence, not a production benchmark or
vendor certification of the host architecture.

The 1.1.1 minimum-version browser pass confirmed required-content CSV and JSON
downloads end-to-end. Parsed object identities matched across formats; JSON
matched the live published scan identity and retained coverage gaps and traversed
relationships. The earlier 1.1.0 pass also qualified environment-summary CSV/JSON.
This is representative export evidence, not a claim that every browser, export
context, or dataset size was exercised.

## Bounded accessibility checks

The 1.1.1 pass covered all seven pages in both themes on each representative
runtime, with targeted 1024px layouts and an actual native Chrome 200% zoom pass
in light/dark mode. The zoom check found and verified a fix for compressed page
headings. Native keyboard checks exercised dropdown selection, an export menu,
review text entry, confirmation-button focus, keeping a draft and discarding
only that unsaved draft. An operator confirmed VoiceOver announced the report
heading and the Starting set control's name/value on the minimum runtime.

The app uses native Splunk UI Toolkit controls and theme tokens. Button colors
change without intermediate foreground/background interpolation. These targeted
checks are not a formal WCAG audit, full assistive-technology/browser matrix, or
certification of Splunk's own navigation chrome. At increased zoom the classic
Splunk toolbar can wrap independently of the app; the app does not override the
host toolbar's layout or colors.

## Maintenance releases are not individual release gates

- Within a qualified minor-version family, maintenance releases at or above
  the minimum are expected to be compatible unless a specific regression or
  documented breaking change is identified. They do not each require their own
  VM before the app can ship.
- Keep the exact tested versions visible. Do not label an untested patch as
  individually runtime-verified, or mistake that evidence gap for a known app
  incompatibility.
- Test the minimum and a representative modern-navigation runtime for changes
  affecting shared platform contracts. The existing 10.2 maintenance lab remains
  useful for real-data regression work; it is not a requirement to duplicate
  every test on every patch.
- Add one representative runtime when a new minor/major family changes a
  relevant contract: native navigation, theme/JavaScript hosting, bundled Python,
  REST configuration, KV Store, or permissions. A new major version is not
  automatically qualified merely because its version number exceeds the floor.
- A reproducible compatibility defect must be fixed or explicitly excluded.
  Reporter confirmation is useful, but an untested maintenance revision alone
  does not block a release or negate a fix validated against the same contract.

## Baseline qualification checklist

Use the exact release archive and record its checksum. Verify:

1. Fresh installation, effective REST configuration, and healthy KV Store.
2. Honest empty state, bounded/full scans, unique identities, valid relationship
   endpoints, and permission/partial-coverage disclosures.
3. Real usage collection with short retention remaining partial/unavailable,
   rather than being interpreted as unused content.
4. Viewer/reviewer/operator boundaries, coordinator request-size limits,
   concurrent saves, stale-write rejection, archive/restore and revision history.
5. Exact dependency targeting and reload, including names with spaces; no
   substitution when the requested target is unavailable or filtered out.
6. All seven native pages, light/dark workspaces, review dialogs, dependency
   investigation, required-content reporting, and representative CSV/JSON exports.
7. Preserved existing decisions and no customer-object writes; remove only
   explicitly temporary app-local test state after retaining private recovery
   evidence.

Keep credentials, host details, VM images, raw inventories and validation reports
out of the public repository. Publish only sanitized outcomes and limitations.

See [Installation](INSTALLATION.md), [Release process](RELEASE.md), and the
official [Splunk 10.2 REST handler configuration reference](https://help.splunk.com/en/splunk-enterprise/administer/admin-manual/10.2/configuration-file-reference/10.2.0-configuration-file-reference/restmap.conf).
