# Changelog

## 1.37.0 — 2026-12-20 (build 160)

- Open **Decisions at risk** in My Investigations or Governance & Progress.
  Check active **Confirmed eligible** reviews, including those no longer
  listed as candidates, against their own captured evidence.
- Separate newly observed direct callers, stronger evidence for existing
  callers, possible dependencies and comparisons that cannot be verified.
  Follow the saved object and scan into Explorer, or open the review in Library.
- Keep the existing stages, history and scans intact. No new store, live
  activity query or automatic review update.

## 1.36.0 — 2026-12-20 (build 159)

- Compare broken references for one app across two retained full scans
  from a saved investigation, template or Environment Health.
- Count affected objects once per scan. Compare missing targets and relationships,
  filter findings and open the exact saved reference in Explorer.
- Keep uncertain differences separate. A missing flag is not a verified repair.
  No new scan, named activity query, stored result or review change is required.

## 1.35.0 — 2026-12-20 (build 158)

- Open **My Investigations** on Overview to reuse a private view or start
  from six built-in templates. Save, edit, duplicate and remove view settings
  without changing the underlying evidence or decisions.
- Recheck access and read current saved evidence when opening a view.
  Exclude typed searches, account and role filters, review notes and results. Do not start
  scans or named activity searches.
- Show unavailable retention evidence in the Governance conflict filter
  instead of suggesting there were no matches.

## 1.34.0 — 2026-12-20 (build 157)

- **Governance & Progress:** see which candidates still need a decision,
  which saved reviews need another look and which conflict with retention.
  Open the exact review or candidate. Archived records and decisions on
  other objects do not inflate progress.
- Compare two retained full inventories separately. Count observed settings,
  access and state changes only with matching scan scope and collectors.
  A missing object or recorded decision never counts as a removal.
- **Dashboard use:** load one app in User Activity to compare distinct
  accounts, dashboards requested and request counts over two equal periods
  of complete UTC days. See how many accounts appeared in both.
- If dashboard identity, modification dates or web coverage cannot support a
  comparison, explain why and show only matched observations for the loaded
  window. Missing activity is not evidence of inactivity.
- Uses the existing permission-checked live read. No extra searches on
  expansion, named history, saved scan changes or review writes.

## 1.33.0 — 2026-12-20 (build 155)

- **[MCP Foundation](docs/MCP.md):** three optional read-only tools for
  baseline status, scoped object discovery and direct resolved dependencies.
  Disabled by default. Includes app declarations and individual registration
  payloads for servers without automatic tool discovery.
- Local, explicit app scope and per-caller checks on both ends of every link.
  No new grants, inventory writes, named activity or review access through MCP.
- Verify current app and object read grants independently of Splunk Web
  Manager listing flags. Restricted viewers can find authorized objects
  without broader permissions.
- Operators can verify local access in Settings without an MCP client.
- Declare simple reload handling for the local MCP settings and tool
  definitions. Changing the local gate does not require a restart.

### Included in 1.33.0 from the 1.32.0 development build (150)

- **Role Dependency & Change Impact:** investigate one current role in one
  app. Compare current app and object read paths with paths that exclude
  that role. Inspect direct, inherited, wildcard and administrative grants.
- Start with accounts or objects, filter by result and open the same saved
  object in Explorer. Observed use helps prioritize checks but does not
  identify the role that authorized a request.
- The comparison is in memory only. No role, permission, scan or review
  changes and no named activity stored or exported.

## 1.31.0 — 2026-12-16 (build 149)

- **Ownership continuity:** choose one app and account in User Activity
  and select **Check retirement impact**. Compare shared ownership at scan
  time with current dashboard and search listings. Review enabled schedules,
  successful scheduled jobs and links to dependents with observed use.
- Follow a saved path into Explorer without carrying an account selection.
  No identity-bearing results are cached or exported. No changes to saved
  scans, review decisions, permissions or customer content.

## 1.30.0 — 2026-12-16 (build 148)

- Investigate a current role in one app, including direct assignments and
  additional accounts reached via role imports. Open a member and return to
  the role without repeating the searches. Multi-app grouping stays direct.
- Select roles independently of observations. Warn when truncated results
  could hide activity, and distinguish scheduled automation from requests
  and jobs of unverified origin.
- No new persisted records, customer-content changes or permission grants.

## 1.29.0 — 2026-12-16 (build 147)

- Investigate a visible account, a shared owner or an observed name in
  **Overview → User Activity**, even when no matching activity was returned.
  Compare current directory evidence and the last reported successful login
  with saved ownership, enabled schedules and observations in the selected apps.
- Open owned objects in Explorer against the same scan. Account evidence
  is loaded on demand and cleared on exit, never added to reviews or exports.
- Ownership distinguishes temporary locks, unknown flags and unmatched
  directory records. Old scans and decisions are read without migration.

## 1.28.0 — 2026-12-13 (build 145)

- In Explorer → Removal impact, **Access & Entitlements** compares one
  shared object's current read paths with 30, 90 or 180 days of direct
  observations. Trace object and app grants through role imports and
  distinguish scheduled jobs from other activity.
- Filter by account, role or evidence. Missing proof is not denial or
  inactivity. Comparisons are on demand only and do not change permissions,
  saved evidence, removal scores or decisions.
- Exclude ambiguous legacy audit names extracted from the text of a
  search about a saved search. Repeating an investigation should not
  generate apparent usage. Existing saved results are not rewritten.

## 1.27.0 — 2026-12-13 (build 142)

- **User Activity** compares shared objects across up to three selected apps
  by observed account or current direct role. Inspect UTC weeks, active days,
  source gaps and withheld rows. Dashboard requests, successful scheduled
  jobs and jobs of unverified origin stay separate.
- Open the exact object and saved scan in Explorer. Back restores the app
  scope and window, not named results. Nothing is loaded until requested.
- Usage by user and Explorer now share live definition checks. A changed
  timestamp cannot silently attach activity to the wrong saved version.

## 1.26.0 — 2026-12-13 (build 140)

- Start an investigation in Overview or an app inventory with **Environment
  Health**, **Content Optimization** or **Dependency & Impact**. Each uses the
  same saved evidence. Switching views does not run a scan or change a review.
- Open a specific object and scan in Explorer. Back restores the selected
  question, app, search, filters, sort and page. A changed scan or usage
  check requires confirmation before the perspective displays new results.
- Selected filters wrap instead of hiding counts. Narrow investigations
  stack the evidence for each object without changing Splunk navigation.

## 1.25.0 — 2026-12-13 (build 138)

- **Evidence Integrity II** checks the current catalog for private copies,
  global names and cross-app ambiguity. Unverified identity blocks a clean
  zero, even if the logs pass the hourly checks.
- Distinguish successful executions, dashboard requests and attempts. A
  skipped or failed job cannot make an object active or reset its last
  successful run. The investigation brief, details, removal impact and
  exports explain the result and next check.
- **Evidence Integrity** begins the [2.0 roadmap](docs/ROADMAP.md). Usage
  checks require visible source events throughout the requested period, not
  just near its endpoints. Older windows without hourly evidence stay readable
  but cannot support an inactivity conclusion.
- Ambiguous activity limits each possible match. A missing or invalid timestamp
  no longer turns a positive count into an inactivity finding.
- A saved decision and note cannot substitute for unsupported direct activity.
  Removal impact directs reviewers to dependent objects and the owner instead.
  No migration or automatic change to decisions, baselines or scans is required.
- The launcher now says **Content Hygiene**. The app ID, saved scans, roles,
  review decisions and retention policies remain unchanged.
- Overview guides first-time users to a quick scan and distinguishes access
  errors from a missing inventory. Settings defers usage controls until an
  inventory exists.
- The unresolved-reference queue loads object identities and saved relationships
  without fetching Explorer's detailed object evidence or the usage overlay.
  Opening a reference still loads full evidence for that exact saved scan.
- **Environment summary JSON** no longer includes the `reviews` array. Use
  Review Library exports for decisions. An unverified review count is now
  `null` in summary and scan JSON instead of an apparent zero.
- Usage panels clear results and cancel pending reads on page exit or
  back/forward-cache restoration. Packaging includes setup and support
  instructions, bundled dependency notices and stricter archive checks.

## 1.24.0 — 2026-12-11 (build 135)

- **Who uses this?** distinguishes roles recorded on exact matching structured
  search audit events from current assigned roles. Missing, conflicting, or
  incomplete evidence is not verified; no legacy role fields are substituted.

## 1.23.0 — 2026-12-11 (build 134)

- Removal impact can check weekly activity on downstream dashboards and
  searches. Inspect each dependent’s saved path, including potential links,
  without collecting account names or changing saved decisions.

## 1.22.0 — 2026-12-11 (build 133)

- Removal impact can show observed accounts, current role assignments and
  weekly activity for one verified shared object. Successful scheduled jobs
  are separate from named jobs of unverified origin. Named evidence is not
  saved or exported and does not change the removal assessment.

## 1.21.0 — 2026-12-11 (build 132)

- App inventory can read usage by user for one app and a 30-, 90-, or 180-day
  window. Filter observed accounts by current assigned role and open the exact
  shared object in Explorer. Named activity is not cached or exported.

## 1.20.0 — 2026-12-10 (build 131)

- Group unresolved references by the exact recorded target in App inventory.
  Search targets, filter by reason, see every affected source and its recorded
  location, open the matching reference in Explorer, and export just that
  target as CSV or JSON. The existing reason view and full exports are unchanged.

## 1.19.0 — 2026-12-10 (build 130)

- App inventory can open a read-only unresolved-reference queue for one
  retained full scan. Reasons are ranked by the number of source objects
  affected, with exact saved-scan drill-down and complete CSV/JSON exports.

## 1.18.6 — 2026-12-10 (build 129)

- Dependency evidence groups unresolved references by reason and direction.
  Select a count to open matching links in the same saved scan. Relationship
  CSV and JSON retain the original evidence and its reason code; the evidence
  summary exports include the unfiltered reason counts.

## 1.18.5 — 2026-12-10 (build 128)

- Explorer identifies recorded literal sourcetype selectors that the saved
  catalog could not verify. The relationship filter and CSV/JSON exports
  retain the exact recorded value and source location, without treating the
  selector as missing or changing the saved reference.

## 1.18.4 — 2026-12-10 (build 127)

- Unresolved literal lookup reads in Explorer show the recorded name and
  app, with separate captured file and definition matches. Inspect entries from
  the requested app, exports, or other apps without reading lookup rows,
  executing SPL, or changing the saved binding, scan, or decisions. CSV and
  JSON preserve both the original unresolved edge and the explanation.

## 1.18.3 — 2026-12-10 (build 126)

- Unresolved navigation links in Explorer show the requested app and view and
  distinguish captured matches there from exact-name exports elsewhere.
  Captured views can be inspected without opening the route, resolving the
  binding, or changing the removal assessment. Exports retain both the saved
  edge and the new catalog explanation.

## 1.18.2 — 2026-12-10 (build 125)

- Treat dashboard index variables and incomplete variable markers as unknown
  index selection, not missing literal indexes. Preserve the query location and
  partial coverage. Existing saved scans retain their original records; Explorer
  explains the old false positives without rewriting them.

## 1.18.1 — 2026-12-10 (build 123)

- Follow **Inspect the unresolved references** to the exact saved scan and a list
  filtered to unresolved links. The list and exports show the captured source
  location and the reason when recorded. Back returns to the previous view.
- Use the same evidence classification in Explorer summaries and exports;
  unresolved references are not counted as configured or potential links.

## 1.18.0 — 2026-12-10 (build 121)

- Explain dependency counts and object-scoped scan limits in Explorer and
  Removal impact. Separate configured, potential, unresolved, membership and
  ownership records; export the same evidence in CSV and JSON without changing
  removal blockers, saved decisions, or collector behavior.
- Use the same ranked object finder to add a starting object to In-use Content
  without a separate picker or confirmation button.

## 1.17.2 — 2026-12-10 (build 120)

- Make comparison drill-through use a single navigation to Explorer so Back
  returns to the same saved scans and open finding on classic and modern
  Splunk Web.

## 1.17.1 — 2026-12-10 (build 117)

- Find any visible inventory object from Overview. App names now open a
  paginated inventory including protected and unflagged objects, with explicit
  links to app candidates and retained-scan comparisons.
- Restore Overview search, the selected comparison and finding, and the
  in-use starting set and inspected result when returning from a drill-through.
  Comparison results are loaded again from the original saved scans.
- Separate app membership from configured and potential links. Prioritize
  protection in removal impact and show it next to the selected identity.
  Large relationship lists open without drawing the map; the map distinguishes
  individual cards, groups, and off-page objects.
- Distinguish an empty library, no search matches, and missing usage evidence.
  Scan details identify the scan shown in the inventory, and warnings explain
  what a refresh can and cannot help verify.

## 1.17.0 — lab candidate (build 116)

- Rewrite instructions, labels, and warnings across all seven pages. Lead
  with what to check next, distinguish saved scan results from live checks,
  and show technical coverage details on demand.

- Compare one app across two retained scans from Overview. Review returned
  definition, access, state, and captured-link changes with bounded cross-app
  consumer witnesses, next checks, and CSV/JSON evidence.
- Make dependencies and removal impact direct actions on Candidates and
  Library. In Explorer, the assessment, its bookmark, and its exports follow
  the inspected object. Relationship filters and auxiliary tabs are disclosed
  on demand; review forms keep their drafts.
- Preserve review decisions, baseline retention, analysis rules and source
  permissions. No automatic scans or customer-content writes.

## 1.16.0 — 2026-10-29 (build 113)

- Add a shared selected-object Investigation brief to Candidates, Library and
  Explorer: review rationale, captured facts, qualified uncertainty and one
  explicit next evidence check. Keep saved stages, evidence validity and
  protection independent; never interpret unknown/historical evidence as zero.
- Export the same bounded brief as JSON and single-row CSV, including provenance,
  uncertainty and display limits. Existing full reports remain unchanged.
- Open changed/unverifiable Library reviews on evidence, preserving explicit tab
  choices and unsaved notes through refresh. Keep guarded cross-object navigation.
- Align Explorer’s brief and Changes view with the inspected identity, not its
  graph center; relationship suggestions explicitly open unfiltered captured links.
- Clarify cached collection timestamps in the scan banner. Preserve source data,
  review/policy journals and baselines, dependency/scoring/coverage policies and
  removal-readiness rules. No new collection, backend protocol or permissions.
- Qualify the exact archive with 1,318 automated checks, zero AppInspect
  errors/failures, 6,892 real cached-object summaries, 14 schemas, 38 accepted
  desktop Light/Dark captures and 28 JSON / 28 CSV download comparisons across
  Enterprise 10.2.5, 10.2.8 and 10.4.4. Restore original appearance preferences;
  preserve review/policy journals and inventory manifests without new scans,
  saved test decisions, source fixtures or shared restarts.

## 1.15.0 — 2026-10-29 (build 112)

- Explain retained/withheld initial caller conjunctions at exact query locations,
  with first-rejection codes, separate overlapping syntax features, query digests
  and concrete next verification steps. No grammar expansion or new dependencies.
- Add cache-only Caller context tabs in Dependency Explorer and Review Library,
  bounded pagination/filtering and dedicated CSV/JSON exports. Keep older,
  unavailable, post-process and budget-limited evidence explicitly uncertain.
- Persist compact diagnostic facts only on shared search/dashboard records during
  explicit scans. Exclude raw SPL, selector values and macro definitions; summary
  pages omit diagnostic downloads. Preserve decisions, baselines and scoring.
- Qualify the exact archive with 1,267 automated checks, zero AppInspect
  errors/failures, and targeted native Explorer/Library Light/Dark workflows on
  Enterprise 10.2.5, 10.2.8 and 10.4.4. Validate 13 schemas, 2,209 offline caller
  reports, 2,209 fresh native caller summaries and 25 JSON / 25 CSV downloads.
- Preserve original review/revision/policy journals and appearance preferences.
  No customer writes, new reviews/accounts/policies or shared restarts. Keep
  extraction, detail-budget, private/runtime and targeted desktop limits explicit.
- Compile real lazy route modules before timed functional tests, separating
  Jest/Babel cold-start work from page readiness. No production lazy-loading,
  mocks, assertions or timeouts change; the qualified archive is unchanged.

## 1.14.0 — 2026-10-28 (build 111)

- Compare bounded alternatives for exact directed endpoint pairs on demand,
  preserving the existing witness and every conservative dependency/blocker.
  Check each path's app/caller/query/conjunction evidence independently.
- Keep six-hop, edge/state/candidate/context ceilings explicit. Preserve
  uncertain original witnesses; never infer a stronger relationship from
  independent callers, app containment or missing results.
- Share readable comparison, selection, exact hop/provenance details and
  dedicated full-displayed-path CSV/JSON exports across Explorer, In-use Content,
  Removal Impact and a new exact-endpoint picker in Review Library.
- Keep the small path choice set visible as native pressed-state buttons;
  disclose raw path IDs separately so useful hop explanations stay primary.
- Load and integrity-check the full cached graph in Review Library, preventing
  a page-specific summary load from producing a false empty investigation.
- Focus the selected path's exact objects/connectors in Explorer; return to the
  same center, filters, expansion, pages and camera. Customer content, cached
  source evidence, saved review/policy decisions and coverage versions are unchanged.
- Qualify the exact archive with 1,230 checks, zero AppInspect errors/failures,
  all seven pages in desktop Light/Dark on Enterprise 10.2.5, 10.2.8 and 10.4.4,
  84 accepted native captures and 32 JSON / 32 CSV download comparisons.
  Keep full direct reports complete while focusing only the selected path.
- Preserve caches, decisions, baselines, journals and native preferences without
  source writes, new scans/reviews/policies/accounts or shared restarts. Document
  search/identity limits, automated-only positive shared-caller cases, the
  corrected Library loader and recovered test-environment readiness checks.

## 1.13.0 — 2026-10-28 (build 107)

- Associate relationship boxes with their exact rendered connection and both
  endpoint cards on pointer hover or keyboard focus. Keep association visible
  while full context is open. Regular boxes name source → target; compact boxes
  retain complete endpoints in their accessible name, preview and full context.
- Order deeper nodes near their connected parents in a deterministic layered
  layout. Adapt density and per-hop object pages to the viewport and zoom;
  preserve off-page members/references in explicit counted continuation groups.
  Bound relationship-label lanes too, disclosing any undrawn map connections.
- Add searchable, paginated captured connections and exact-endpoint focus,
  including references inside large groups. Returning restores map pages,
  expansion, zoom and pan. No filtering of reports or inference of new edges.
- Add Expand all / Collapse all and contextual branch/group controls. Keep the
  three-hop / 60-card limits explicit, bound expansion work to 20,000 candidate
  visits, and retain unrevealed group members instead of losing them at the cap.
- Add a full-window graph workspace, preserving grouping, expansion, zoom and
  pan. Nested context dismisses before the workspace; exit restores focus.
- Use documented native Tooltip anchors so hidden screen-reader descriptions
  cannot enlarge the map or introduce false scroll bounds.
- Qualify the exact archive with 1,194 checks, zero AppInspect errors/failures,
  all seven pages in desktop Light/Dark on Enterprise 10.2.5, 10.2.8 and 10.4.4,
  120 accepted native captures and 12 JSON / 10 CSV download comparisons.
  Full direct reports remain complete while the map shows a focused pair.
- Preserve original caches, decisions, journals, baselines and native appearance
  settings. No collectors, coverage policies or customer-content operations
  change; no rescan or shared restart is required. Document narrow-pane and
  bounded-map limits plus recovered test-environment readiness interruptions.

## 1.12.0 — 2026-10-28 (build 100)

- Check the captured app and exact caller/query/conjunction context across one
  chosen witness instead of treating independent edge receipts as a single
  coherent query. Keep roots, branches, panels and alternative paths separate.
- Distinguish shared-caller, app-only, mixed, unverified, bounded and static-only
  witnesses in Explorer graph context, required-content and removal impact.
  Link uncertain hops to their exact cached endpoints; retain full adjacency.
- Preserve the same context meaning and compact evidence in actual CSV/JSON
  exports, with explicit work, scoped-hop, app/receipt and evidence-size limits.
- Keep dependency membership, confidence, impact scores, readiness blockers,
  existing review/policy journals, baselines and collection coverage unchanged.
  No new scan, permission or customer-content execution/write is required.
- Treat unverified reusable invocation as unknown, never as a fixed constraint
  derived from the definition's owning app or as a proven app mismatch.
- Keep impact-detail close controls and result pagination visible when keyboard
  focus moves between the full-width witness section and affected-object list.
- Qualify the exact candidate with 1,153 automated checks, zero AppInspect
  errors/failures, all seven pages in Light/Dark on Enterprise 10.2.5, 10.2.8
  and 10.4.4, 72 accepted captures and 28 JSON / 32 CSV comparisons. Compare
  104 real cached roots with the prior release without changing membership,
  witness selection, confidence, scores, readiness or graph geometry.
- Preserve all cached manifests, decisions, baselines, policy journals and
  native appearance preferences. No rescans, new reviews/accounts/policies,
  customer writes or shared restarts. Positive shared-caller path semantics
  remain automated-only; native catalogs contain no qualifying examples.
- Disclose owned-VM readiness/control recoveries and one startup error sourced
  to Splunk host chrome, absent on fresh Home/app checks. Qualification is not
  a zero-timeout, production-latency or runtime-dependency certification.

## 1.11.0 — 2026-10-28 (build 96)

- Connect potential cross-dimension props field producers only through one
  captured strict original-event caller conjunction and its fixed app context.
  Never combine unrelated searches/panels or join on field names alone.
- Retain strict scope case, earlier phases, namespace/private/local shadows and
  exact REPORT output attribution. Unsupported, capped and unwitnessed paths
  remain unverified, not unused or safe to remove.
- Cache bounded caller identities, app, query/selector locations and both scopes.
  Expose wrapping/filterable/paginated caller drill-through and carry receipts
  through required-content, removal-impact and actual CSV/JSON exports.
- Bound indexed candidates, rejected visits, pattern work, projections and
  evidence bytes. Record diagnostics and explicit cache-refresh guidance.
- Add `shared-static-v10` with unchanged v1–v9 readers and decision journals.
  No customer-content writes, execution, event/lookup sampling or new privileges.
- Correct the stale attribution notice for newer supported field-lineage
  snapshots; expanded coverage still requires explicit scan-version evidence.
- Qualify the exact archive with 1,107 automated checks, zero AppInspect
  errors/failures, all seven pages in Light/Dark on Enterprise 10.2.5, 10.2.8
  and 10.4.4, 108 accepted captures and 34 JSON / 32 paired CSV comparisons.
- Preserve all decisions/policy journals and original native preferences. No
  customer writes, source execution/sampling, new reviews/accounts/policies or
  shared restarts. Native cross-dimension positives were absent; positive
  semantics and supporting-caller presentation remain automated-only contracts.
- Disclose owned-VM cold-start and browser-control batch recoveries. No frozen
  production source, assertion or application timeout changed during validation.

## 1.10.0 — 2026-10-27 (build 95)

- Add bounded same-dimension literal/pattern domain intersection and explicitly
  captured shared default producer paths. Preserve phase order, exact namespace,
  private/local shadows, REPORT provenance and all possible fallback paths.
- Correct case-only false producer joins for source and sourcetype scopes;
  host scopes remain ASCII-insensitive. Common names across unrelated dimensions
  do not establish co-applicability.
- Record both consumer/producer scopes and the static compatibility basis in
  relationship details, required-content/impact paths, freshness and CSV/JSON.
  This is not sampled event evidence or proof of field availability/execution.
- Retain direct exact-scope indexes; bound pattern/default candidates, product
  states, per-source and scan work. Exhaustion and unsupported syntax stay gaps.
- Add scan diagnostics/refresh guidance and `shared-static-v9`, preserving
  v1–v8 baselines and all decisions/journals. No source permissions broadened.
- Document #8's supported source-family acceptance and explicit advanced limits.
- Qualify the exact archive with 1,065 checks, zero AppInspect errors/failures,
  all seven pages in Light/Dark on Enterprise 10.2.5, 10.2.8 and 10.4.4,
  106 accepted captures, 34 JSON / 32 paired CSV content checks, and preserved
  decisions/journals/preferences. No customer writes or shared restarts.
- Document native literal-only producer witnesses, automated-only positive
  pattern/default/props-Library cases and recovered collector/pagination/cold
  readiness checks; no production timeout or source was changed for recovery.

## 1.9.0 — 2026-10-27 (build 94)

- Add bounded whole-name props caller matching for literal ASCII, `*` and `...`,
  plus explicitly captured shared default fallbacks. Never execute customer PCRE,
  SPL, EVAL, lookup rows or event sampling; unsupported scopes remain unknown.
- Index literal prefixes and namespaces, and bound candidate visits, pattern
  length, selector length and dynamic-programming character work. Failed matches
  consume work; exhaustion creates a gap rather than an absence assertion.
- Extend existing native stanza cross-checks and conditional same-attribute
  ordering without increasing REST budgets or adding privileges/exposures.
  Literal/pattern priority defaults are 100/0; specific stanzas precede defaults.
  Retain all lower, default and shadowed potential removal-fallback paths.
- Explain supported patterns, default fallbacks and unsupported scopes in
  Explorer, relationship details and Review Library, with unchanged Splunk UI
  controls, themes, keyboard access, wrapping, filtering and pagination.
- Carry compact evidence through impact, required-content reports, freshness and
  CSV/JSON. New `shared-static-v8` scans preserve decisions, history and v1–v7
  baselines byte-for-byte. Pattern/default field-producer joins are not inferred.
- Pass 1,024 automated checks, lint/style/types/build/portable package gates and
  pre-cert AppInspect with zero errors/failures (three reviewed advisories, one
  manifest skip). Fresh native/cache/schema replay, all seven pages in Light/Dark,
  103 accepted captures and 29 JSON / 27 paired CSV downloads cover Enterprise
  10.2.5, 10.2.8 and 10.4.4. Preserve original decisions/journals/preferences.
- Document 24 real pattern declarations without a positive caller/default witness,
  automated-only positive/props-Library cases and emulated readiness recoveries.
  No customer objects were changed; no new reviews/policies/accounts or shared
  restarts were used.


## 1.8.0 — 2026-10-27 (build 93)

- Add bounded, conditional cross-stanza props ordering for identical attributes
  in one supported original-event selector conjunction. Compare captured shared
  exact stanzas by source/host/sourcetype category, then same-category native
  numeric priority and ASCII ties. Never merge independent query scopes.
- Reuse existing scan-time native reads, projecting numeric priority without
  additional calls. Keep missing, inaccessible, ambiguous, case-sensitive,
  incomplete and budget-limited contexts explicitly unverified.
- Retain lower and shadowed paths as potential removal fallbacks. No edge is
  pruned, confidence upgraded or removal blocker cleared by ordering evidence.
- Add accessible, wrapping, searchable, filtered and paginated context details
  in Explorer, Library and relationship dialogs. Carry compact facts/provenance
  through freshness, impact, required-content and CSV/JSON.
- Use native themed, underlined Link controls for props drill-through, including
  dialog portals, rather than inheriting Splunk Web's light-theme anchor color.
- Introduce `shared-static-v7`, preserving existing decisions, history and v1–v6
  baselines. Customer content remains read-only; patterns, full effective props,
  private/system/file inheritance and runtime execution are not claimed.
- Pass 968 automated checks and lint/style/types/build/portable-package gates;
  pre-cert AppInspect has zero errors/failures, three reviewed advisories and one
  manifest skip. Fresh native/cache/schema parity, all seven pages in Light/Dark,
  keyboard caller drill-through, 101 captures and 29 JSON / 27 paired CSV downloads
  cover Enterprise 10.2.5, 10.2.8 and 10.4.4.
- Preserve original decisions, captured baselines, review/policy journals and
  native appearance choices. Document automated-only collision/props-Library
  positives and remaining #8 limits; public screenshots use built-in metadata.

## 1.7.0 — 2026-10-27 (build 89)

- Add bounded scan-time shared props observations: cross-check native rule-level
  ownership/export against the merged value of the same exact stanza/attribute.
  Distinguish local, inherited, shadowed and unverified with explicit reasons.
- Keep shadowed paths as possible removal fallbacks. Do not infer execution,
  full effective configuration, private/system inheritance or file-layer origin.
- Add accessible, wrapping, searchable and paginated context details in Explorer,
  Library and relationship dialogs. Carry the same evidence through freshness,
  removal impact, required-content reports and CSV/JSON.
- Introduce `shared-static-v6` while preserving v1–v5 decisions, captured evidence
  and journals. Changed context evidence requires explicit review, never a silent
  reaffirmation or rewrite of an existing decision.
- Bound native reads, bytes, candidates, fan-out and time; propagate cancellation
  and retain unknown/truncated outcomes. Use the existing filtered calculated-field
  catalog route on classic Web hosts, without new exposures or an event search.
- Pass 907 automated checks, lint/style/types/build/package gates and pre-cert
  AppInspect with zero errors/failures (three reviewed warnings, one manifest skip).
  Fresh native/catalog/cache/schema parity, all seven pages in Light/Dark, 29 JSON
  and 27 paired CSV downloads cover Enterprise 10.2.5, 10.2.8 and 10.4.4.
- Preserve original decisions, baselines, policy history and appearance settings.
  Customer content stays read-only. Add public native built-in-metadata screenshots
  and document automated-only shadowing/props-Library positives and remaining #8
  coverage; full effective-props/runtime closure is not claimed.

## 1.6.0 — 2026-10-27 (build 85)

- Add GET-only shared workflow-action and navigation-menu inventory with strict
  native pagination, exact shared identities and compact configuration fingerprints.
- Map literal named views/reports, exact internal app/view routes and supported
  static workflow searches. Preserve exact namespace/case and source locations;
  no owning-app fallback for runtime-inherited workflow contexts.
- Carry configured-interaction qualifications through Explorer, removal impact,
  required-content reports, review freshness and CSV/JSON. Dynamic lists, field
  tokens, built-in/private inheritance, query bodies and external/POST destinations
  remain explicit unknowns, not broken-reference or execution claims.
- Introduce `shared-static-v5` while retaining v1–v4 review baselines unchanged.
  Add per-source/whole-scan parser budgets and indexed exact-app resolution.
- Keep unparsed query/fragment uncertainty cross-app; a literal route path does
  not establish the namespace of an unknown redirect or parameter consumer.
- Bound evidence-heavy snapshot reads to 100 objects per page; retain efficient
  summary/edge paging, complete integrity verification and the request safety cap.
- Pass 862 automated checks, lint/style/types/build/package gates and pre-cert
  AppInspect with zero errors/failures (three reviewed warnings, one manifest skip).
  Fresh native catalog/cache/schema parity, targeted Light/Dark checks and actual
  report downloads cover Enterprise 10.2.5, 10.2.8 and 10.4.4. Existing decisions,
  policy journals and user appearance preferences remain unchanged.
- Document supported versus unverified coverage and add native, own-app Light/Dark
  context screenshots. Full effective-props/runtime closure, broad accessibility,
  production-scale and repeated backend-concurrency qualification are not claimed.

## 1.5.0 — 2026-10-27 (build 82)

- Withhold REPORT and declared field-input bindings when local/private source
  rules contradict a proposed invoking-app context. Keep valid alternatives,
  exact identities and uncertainty diagnostics without changing review records.
- Record possible declaring/invoking/dependency namespaces and exact selector
  witnesses in shared field/automatic-lookup provenance. Expose accessible,
  wrapping disclosures and preserve context through reports and CSV/JSON.
- Retain literal automatic-lookup input/output column mappings, AS destinations,
  and OUTPUT/OUTPUTNEW semantics without reading lookup rows or inventing
  lookup-to-lookup execution chains. Add bounded ordinary multivalue EVAL inputs;
  dynamic/binding functions remain unsupported.
- Add independent, reversible exact-app retention policies for current and
  future shared objects. Preview scope explicitly, preserve individual decisions,
  disclose conflicts, and separate policy protection from activity/impact scores.
- Coordinate app-policy revisions through the existing role-checked server
  endpoint and a separate append-only journal. Recheck expected parents, app
  configuration/ACL scope and complete preview scans; attribute actor/time on the
  server. Disable/archive/restore retain history and work with missing apps.
- Carry separate policy reasons through Library, candidates, required-content,
  impact blockers and CSV/JSON. Add paginated policy/history browsing, exports,
  strict journal validation, consistent keyset reads and lost-response readback.
- Normalize native disabled-flag casing for automatic lookups. Bound inspected
  candidates, not only emitted edges, including duplicate/withheld contexts;
  retain explicit gaps when the work budget is exhausted.
- Qualify the exact build with 775 automated checks, pre-cert AppInspect and
  fresh three-runtime read-only catalog/schema, seven-page Light/Dark and
  representative export validation. Native own-app policy saves, viewer/reviewer
  denials, serialized concurrent edits, replay protection, disable/archive/restore
  and history CSV/JSON pass on all three runtimes. Original individual decisions
  and appearance preferences are preserved; temporary accounts are removed and
  test policies are recoverably archived. Workflow/navigation
  coverage and broader dependency follow-up #8 remain open.

## 1.4.0 — 2026-10-26 (build 79)

- Attribute supported inline named captures and declared source fields without
  compiling/evaluating customer PCRE or inferring same-phase extraction chains.
- Attribute unambiguous named transform outputs and literal FORMAT capture
  mappings, validating numbering and key-cleaning safety. Keep literal FIELDS
  facts while requiring DELIMS and an unambiguous mechanism for producer links.
- Decode native boolean option casing, exclude index-time/routing transforms,
  and retain explicit gaps for dynamic names, unsupported constructs, competing
  mechanisms, field availability, precedence and invocation context.
- Preserve compact declaration positions through cached facts, potential field
  paths, accessible Explorer/Library disclosures, impact, required-content and
  CSV/JSON. Never cache raw patterns, expressions or event values.
- Introduce shared-static-v4 coverage with read support for all earlier policies;
  preserve decisions/history and request a new complete scan for older snapshots.
- Enforce output-name bounds before emitting FORMAT/FIELDS facts so native scan
  results and strict cached/schema projections agree at the size boundary.
- Qualify the exact candidate with 680 automated checks, pre-cert AppInspect,
  native catalog/cache and schema comparisons on Enterprise 10.2.5, 10.2.8 and
  10.4.4, targeted light/dark investigations and real CSV/JSON downloads.
  Customer content and original review decisions remain unchanged;
  qualification limits remain explicit. Broader coverage follow-up #8 is open.

## 1.3.0 — 2026-10-26 (build 77)

- Inventory shared Event Types and distinct Tag Bindings with exact native
  identities, namespace-aware literal filters, inclusion/exclusion semantics,
  disabled-state preservation and explicit private/system/encoding gaps.
- Integrate four native shared field catalogs into existing app-local snapshots:
  extractions, aliases, calculated fields and transforms. Retain ordered REPORT
  positions, literal names, processing phases and compact provenance, not raw
  expressions, regex, field values or fabricated effective outputs.
- Add bounded potential REPORT/field-input/event-scope paths without alias or
  EVAL chaining. Recheck producer namespace overrides, including local declarations
  whose different outputs would otherwise leave ghost exported producers.
- Share field facts across existing Explorer/Library details and propagate
  provenance, conditional status and weakest confidence through impact,
  required-content and CSV/JSON. Preserve all saved decisions and v1/v2 baselines;
  expanded shared-static-v3 coverage requires explicit investigation/re-review.
- Treat leading command-like words in event-type base searches as search terms,
  not implicit savedsearch/lookup/datamodel execution. Keep unsupported pipelines
  and dynamic/implicit knowledge behavior explicitly unverified.
- Separate native entries from normalized assignments in scan reports, preserve
  full baselines after incomplete collection, and align public schemas with every
  supported historical/current policy and emitted relation.
- Supply the exact calculated-field catalog through a GET-only Splunk Web
  exposure for classic runtimes; no wildcard, child routes, source-write methods,
  roles or capabilities are added. Stop field matching before exhausted scan
  budgets and iterate candidates lazily instead of copying dense candidate lists.
- Qualify release build 77 with 588 automated checks, pre-cert AppInspect,
  fresh native catalog/cache and schema comparisons on Enterprise 10.2.5,
  10.2.8 and 10.4.4, targeted light/dark checks and actual report downloads.
  Earlier event/tag evidence is documented separately. Customer content remains
  read-only; existing review decisions and historical evidence are preserved.

## 1.2.0 — 2026-10-25

- Reserve collision-free space for wrapped graph relationship labels, separate
  node names from status/actions, and add hover/focus previews plus persistent,
  keyboard-accessible object/group/relationship context with full identities,
  evidence and source locations. Context browsing does not change review state.
- Keep one graph preview active at a time and suppress background previews while
  full context is open, including mixed mouse-hover and keyboard activation.
- Keep UI persistence tests focused on real save/reopen behavior, with scoped
  accessible queries and real paste input. Test graph/table inspection contracts
  independently in both themes and wait for native modal visibility without
  increasing timeouts or dropping assertions.
- Inventory native automatic `LOOKUP-*` rules through the paginated read-only
  props REST catalog, preserving app/ACL identity, canonical transform binding,
  configuration fingerprints and explicit collection/parse/resolution gaps.
- Add potential exact-event-selector caller links and exported-rule app-context
  alternatives without treating regex patterns, transformed fields, reusable
  invocation contexts or other implicit props as resolved runtime dependencies.
- Propagate potential status and weakest confidence through multi-hop footprint
  and removal-impact witnesses, explanations and CSV/JSON exports.
- Bound inferred links, retain indexed namespace/scope resolution and conservative
  private/collision handling, and preserve all saved decisions and baselines.
- Separate configured and potential consumer counts in impact follow-ups; a
  potential-only caller cannot establish that a dependency will become orphaned.
- Keep other knowledge-object families and implicit applicability explicitly
  unverified; this is a bounded first increment of coverage follow-up #8.
- Validate build 69 against real native catalogs on Enterprise 10.2.5, 10.2.8 and
  10.4.4, including the affected workflows in both themes, unchanged original
  review rows and representative native CSV/JSON downloads. Preserve timeout,
  partial-coverage and compatibility qualifications rather than claiming runtime
  execution or universal implicit coverage.

## 1.1.1 — 2026-10-25

- Recover In-use Content type/app filters when a starting-set, activity or
  inventory change removes their options. Preserve valid filters and search text,
  reset only invalid selections, and announce the recovery without changing the
  dependency closure or export scope.
- Apply native Splunk button-state colors without foreground/background
  interpolation that can briefly reduce text contrast. Keep styling scoped to
  the app and its portals; native Splunk navigation remains unchanged.
- Wrap header action groups before they compress page titles and descriptions
  into narrow columns, including at increased browser zoom.
- Produce portable USTAR archives with normalized ownership and no extended
  attributes, ACLs, file flags, PAX or vendor metadata records. Verify raw tar
  headers, including corruption/truncation checks, instead of relying only on
  archive filenames. Published earlier release assets remain unchanged.
- Add light/dark filter-recovery regressions and cross-platform archive-policy
  tests. No customer-content write operations or review-protocol changes.
- Validate the same build on Enterprise 10.2.5, 10.2.8 and 10.4.4, including
  seven pages in both themes, real-data filter recovery, unchanged review rows,
  representative file exports and bounded native accessibility checks. Document
  those checks separately from earlier backend qualification and certification.

## 1.1.0 — 2026-10-25

- Added page/all-filtered candidate selection, explicit bulk-decision preview,
  sequential ordinary review saves, cancellation, per-object results and exports
- Preserved existing decisions by default, prohibited bulk restoration of archived
  histories, and made active-review updates opt-in with appended notes, preserved
  blank assignees, original revision checks and unchanged evidence baselines
- Added a supported in-use/required-content report from current observed activity,
  explicit Retain decisions, or deliberately selected starting objects; each reason
  remains distinct and attributable
- Added iterative all-hop outbound closure, deduplication, cycle handling,
  conservative witness-path confidence, per-type grouping, bounded detail paths,
  scoped filters, drill-through, compact CSV and full adjacency/coverage JSON
- Disclosed implicit/uninventoried types, automatic lookups, private/dynamic/ad-hoc
  consumers, stale usage, unresolved targets and traversal limits; the report is
  not a complete migration manifest or an unused-content conclusion
- Preserved usage-window/source summaries and unmapped-activity warnings in the
  report and exports, including complete telemetry windows
- Corrected dashboard CSS leaking into app-local modal paragraphs and inputs,
  preserving native light/dark colors without restyling Splunk's own dialogs
- Kept the existing coordinator, per-object history, read-only customer-content
  boundary, native Splunk controls and classic/modern theme-inheriting hosts

## 1.0.2 — 2026-10-25

- Fixed native-host navigation encoding: spaces in object identities use `%20`
  while literal plus signs remain `%2B`, preventing Reports with spaced names
  from becoming unmatched identities during drill-through or reload
- Prevented Dependency Explorer from silently substituting another center when
  a requested object is unavailable or excluded by the center group; the exact
  requested identity remains in the URL while loading and on failure
- Added explicit unavailable/filtered-out recovery states, guarded history
  navigation, and source-scan provenance on investigation links; a changed
  inventory is disclosed rather than hidden by a rewritten object link
- Kept graph impact, exports, and review actions unavailable until the requested
  center resolves, including Reports, Alerts, and Saved Searches that share a
  canonical saved-search identity
- Corrected the review coordinator's REST request limit to `4 MiB`, with
  package-policy and UTF-8 payload-boundary regression checks; the Python-side
  defensive limit and conflict-safe review protocol are unchanged
- Added focused navigation coverage for duplicate names, special characters,
  large pickers, objects without relationships, replaced snapshots, and draft
  protection during history navigation

## 1.0.1 — 2026-10-23

- Replaced narrow, internally scrolling detail sidebars with full-width
  investigation workspaces in Review Library, Cleanup Candidates, Dependency
  Explorer, and Ownership
- Moved dependency exploration and related investigation actions to selected
  object headers; added explicit list/detail navigation with retained filters,
  previous/next records, stable object links, and keyboard focus management
- Separated review decisions, evidence/changes, object details, and revision
  history into native Splunk tabs without resetting drafts when switching tabs
- Added unsaved-draft protection for object changes, drill-through, app links,
  and browser navigation, plus explicit recoverable archive confirmation
- Grouped exports into context-labeled native menus with explicit data scope and
  format; corrected ownership export labels to match their actual scope
- Removed floating-overlay shadows from static cards, kept themed controls and
  responsive layouts, and made partial/failed scan status visually distinct with
  a direct path to scan details
- Restored native primary-action styling through the shared button adapter,
  clarified current shared ownership versus saved owner metadata, and kept
  list navigation actions distinct from toggle/checkbox controls
- Kept an always-visible historical-context warning for retained reviews whose
  objects are no longer observed; saved health and ownership never masquerade
  as current inventory evidence
- Preserved existing decisions, coverage semantics, review coordination, and
  the read-only customer-content boundary; no data migration is required

## 1.0.0 — 2026-10-23

- Split review coverage into returned configuration, returned ACL, declared
  outbound references, and potential inbound references, with scoped reasons
  and drill-through to visible possible sources
- Scoped static uncertainty by app, target type, and known name; retained
  conservative missing-catalog/private-source gaps without publishing private
  source identities
- Expanded data-model parsing to base searches, constraints, inherited query
  scope, lookup calculations, and eval lookups; verified boolean/subsearch index
  scope rather than treating every positive index token as a complete guard
- Versioned locale-independent fingerprints and retained legacy evidence without
  labeling a normalization upgrade as a definite configuration edit
- Added a standalone POSIX server coordinator for app-local review inserts,
  with authenticated role/capability checks, interprocess serialization,
  server-assigned reviewer/time metadata, and stale-parent rejection
- Preserved legacy decisions unchanged and added an insert-only revision journal,
  capture references, explicit draft reconciliation, recoverable archive/restore,
  paged history, and revision/coverage exports
- Added fail-closed handling for missing/inconsistent history, changed legacy
  origins, scan errors, and missing captures; no scan or reaffirmation silently
  changes a saved decision
- Updated upgrade, backup, security, troubleshooting, and deployment guidance;
  customer knowledge objects remain read-only

## 0.5.0-beta — 2026-10-23

- Added independent Current / Needs re-review / Cannot verify evidence states
  without rewriting saved stages, notes, or original at-review facts
- Added versioned SHA-256 configuration/access and full direct-neighborhood
  fingerprints, with bounded durable review manifests independent of scan retention
- Added Library evidence-status filters, Explorer Changes since review,
  relationship change drill-downs, explicit capture/reaffirmation, and CSV/JSON exports
- Made changed, legacy, or unverifiable confirmations insufficient for removal
  planning; retained full unfiltered impact calculations and conservative coverage gates
- Added known concurrent-edit rejection and retained first/recent capture history
- Qualified the native entry script by app build so upgrades load the matching
  shell without a server-wide static-cache refresh
- Used the supported macro configuration endpoint and normalized equivalent
  macro booleans and read-generated data-model editor IDs to avoid false drift

## 0.4.0-beta — 2026-10-23

- Added original vector-derived launcher/wordmark graphics, documented classic
  icon placements, and semantic Splunk 10.4-compatible navigation icons
- Verified native launcher delivery and light/dark browser behavior on 10.2.8
  and 10.4.4; documented stale native asset-cache troubleshooting
- Migrated custom Mako pages to native Simple XML hosts, with explicit
  cache-busted chunk paths and AMD-aware native theme loading
- Removed the empty dashboard-header band without hiding native navigation
- Preserved readable identifier columns with native in-card table scrolling
- Corrected candidate searches for pasted underscore/hyphen object names
- Scoped host input-style corrections to the app's portal-rendered dropdown
  filters, including readable empty placeholders in dark mode
- Corrected implicit/parenthesized SPL filters, static `IN` lists, and exclusions
  to prevent missed dependencies and punctuation-suffixed phantom targets
- Added verified immutable snapshots, retained complete baselines, cancellation,
  bounded REST timeouts, indexed KV queries, and derived-evidence retention
- Corrected SPL/Studio parsing, macro arity, namespace resolution, stable
  saved-search review identity, and lookup-file/app-containment relationships
- Unified current versus historical/modified/expired usage evidence and exports
- Replaced custom controls with Splunk React UI controls and readable semantic
  theme colors; corrected shrinking layouts and empty-filter recovery
- Rebuilt dependency exploration around grouped directional neighborhoods,
  keyboard-operable inspection/expansion, bounded tables, and an impact tab
- Restricted shared metadata to explicit hygiene roles and excluded private
  objects; existing reviews remain durable and customer content stays read-only
- Added deferred page chunks, page-specific downloads, formula-safe CSV,
  regression and scale tests, and upgrade/operator documentation

## 0.3.0-beta — 2026-07-28

- Added bounded, on-demand 30/90/180-day usage-evidence windows for directly
  attributable saved-search executions and dashboard access
- Added complete/partial/unavailable source coverage so missing telemetry is
  never represented as inactivity
- Integrated usage evidence into candidate classification, confidence, filters,
  dependency exploration, removal readiness, review snapshots, reporting, and
  exports
- Added private-namespace attribution safeguards, stale-evidence protections,
  outcome counts, provenance, and app-local `ch_usage_evidence` persistence
- Kept all customer content read-only and excluded raw user SPL and actor lists
  from persisted evidence

## 0.2.1-beta — 2026-07-28

- Made the Overview live-inventory tile searchable and sortable by app name,
  object count, or health percentage
- Added 5/10/25-row pagination across every live app plus expandable exact
  health counts while preserving app-filtered candidate drill-through

## 0.2.0-beta — 2026-07-28

- Added a read-only removal-impact simulation with configurable transitive
  depth, direct and cascading blast-radius paths, protected/unresolved blockers,
  cross-app consequences, orphan follow-ups, and type-specific removal guidance
- Added CSV/JSON impact reports and drill-through actions for affected objects
- Required the packaged app license and hardened build wrappers to propagate
  failed production builds
- Verified build 17 against a complete live Splunk snapshot with no collector
  warnings or browser-console errors

## 0.1.0-beta — 2026-07-24

- Added the installable `content_hygiene` Splunk application
- Added Overview, Cleanup Candidates, Dependency Explorer, Ownership, and Settings views
- Added evidence-first candidate filtering, detail inspection, and CSV exports
- Added directional dependency visualization and ownership reporting
- Added application-owned KV Store collection and lookup definitions
- Added a bounded live inventory for apps, saved searches, dashboards, macros, lookup definitions, and owners
- Added KV-backed scan lifecycle, per-collector checkpoints, recoverable scan locking, and partial-result warnings
- Added persisted live-scan status and cached-versus-visible collector counts to Settings
- Removed the packaged demonstration snapshot and connected every view to the latest live KV Store snapshot
- Added explicit pending and empty states so missing analysis is never represented as a clean bill of health
- Added a package guard that rejects production demo-snapshot markers
- Added tests, linting, TypeScript checks, packaging, and package verification
- Completed AppInspect pre-cert with no failures
- Installed and browser smoke-tested the package on Splunk Enterprise 10.0.1
- Added a paginated complete live scan with a 10,000-record per-collector safety cap
- Added lookup-file, data-model, index, and sourcetype collectors
- Added real SPL and dashboard dependency extraction with namespace-aware resolution
- Added conservative classification and persisted repair, ownership, and review findings
- Added candidate sorting, cached pagination, and JSON export
- Distinguished app/global sharing from genuine user-scoped ownership gaps
- Prevented wildcard and non-authoritative sourcetype absence from producing broken findings
- Ignored command-like text inside SPL string literals during dependency extraction
- Added user namespaces to private-object identities so same-name copies cannot overwrite one another
- Kept scheduled background execution and usage-history correlation for a later milestone
- Added a persistent app-local Review Library with six confirmation stages,
  investigation notes, assignees, updater attribution, and scan provenance
- Added candidate and dependency filtering by cleanup group or review stage
- Added multi-step dependency drill-through, relationship evidence tables, and
  exact cross-view object links
- Added CSV/JSON exports for review library, dependency relationships,
  environment summaries, ownership reports, and scan reports
- Preserved review records when an object is no longer visible in the latest
  inventory and explicitly separated workflow writes from customer content
- Added public installation, administration, user, architecture, data-model,
  development, security, support, and release documentation
- Added GitHub Actions validation for the locked Node.js 22 toolchain
- Changed the release artifact to `.tar.gz` and hardened packaging against
  `.DS_Store`, AppleDouble, and `__MACOSX` metadata
- Licensed the source and release package under the MIT License
## 0.1.0-beta-planning — 2026-07-24

- Initial product brief and beta requirements
- Architecture and normalized schemas
- Dependency and scoring specifications
- AppInspect/security guardrails
- UX mockups and view specifications
- Codex implementation prompts and acceptance criteria
- Conservative Splunk app directory skeleton
