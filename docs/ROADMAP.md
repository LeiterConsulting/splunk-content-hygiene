# Content Hygiene 2.0 roadmap

The goal is to answer an administrator's question from several starting points
without changing what the evidence means. **Milestones 1–4 shipped in 1.25.0
through [1.28.0](../CHANGELOG.md)**. The checks below describe their scope.
[Milestone 5](#subsequent-slices-in-order) shipped in 1.34.0.

**Change Intelligence — [1.37.0](../CHANGELOG.md), milestone 7 continued.**
[Decisions at risk](USER_GUIDE.md#decisions-at-risk) checks active cleanup
confirmations against their own saved baselines. Separate new callers,
stronger evidence, possible callers and comparisons that cannot be verified.
Keep these signals independent of the review stage and removal readiness.

**Change Intelligence — [1.36.0](../CHANGELOG.md), milestone 7.** Start with
[broken reference changes](USER_GUIDE.md#broken-reference-changes) in one app
and two retained scans. This is an on-demand comparison, not a new historical
store, scheduled monitor or analysis of named activity.

**Saved Investigations — [1.35.0](../CHANGELOG.md), milestone 6.** [Reuse an investigation](USER_GUIDE.md#saved-investigations)
by saving the approved app scope, filter and ordering for one of four
existing views. Start from six templates or your own settings. This first
slice uses each view's responsive layout. It does not implement a layout
editor, historical result tracking, shared definitions or scheduled queries.

**Application Adoption & Governance — 1.34.0.** Compare
[dashboard use in one app](USER_GUIDE.md#is-dashboard-use-changing) using
the existing live read. [Governance & Progress](USER_GUIDE.md#governance--progress)
uses saved evidence only. It separates outstanding work and reassessment
from observed inventory changes. Neither workflow stores account history.

**MCP Foundation — 1.33.0.** [Optional read-only tools](MCP.md)
expose published full-scan status, object discovery and direct relationships.
Higher-level impact conclusions and identity investigations are outside this
interface. Keep live client qualification separate from registration checks.

## 1. Evidence Integrity — 1.25.0

A reviewer should be able to explain **what we saw, what we could not check,
and what to do next**. Apply the same rules in the object detail, investigation
brief, filters, removal impact, review comparison and exports.

| Finding | Acceptance check |
| --- | --- |
| Source boundaries hide gaps | Keep both endpoints but remove an interior hour. The source becomes partial. A complete zero is possible only with every full hour represented, both boundaries observed and no search limits or errors. |
| An ambiguous row gives several objects a clean zero | Give two objects colliding identities. Neither gains an inactivity finding or higher score. An unrelated object remains independently assessable. |
| Positive activity with an invalid time can look dormant | Keep the reported count, mark the time unverified, and exclude it from dated activity and inactivity conclusions. |
| A note substitutes for unsupported telemetry | A confirmed macro with a note stays confirmed. Removal impact still asks for caller and owner checks and cannot say it measured zero activity. |

Upgrade gate: read pre-hourly windows without changing stored evidence, notes,
stages or journals. Retain positive observations. Test complete, incomplete,
unavailable and ambiguous cases, and verify both themes against real installations.
No automatic scanning, reassessment writes or new named-activity store.

## 1b. Evidence Integrity II — 1.25.0

| Question | Acceptance check |
| --- | --- |
| Is this the right object? | A possible cross-app invocation of a global object, a private shadow or an incomplete catalog cannot turn a saved confirmation into clearance. |
| Did it actually run? | Show failures, skips and unknown outcomes separately. An attempt alone cannot mark content active or dormant. A later failure cannot advance the last successful run. |
| How much can I trust? | Show source hours separately from object attribution. Contradictory counts or identities block conclusions. Do not promote older records without these checks. |
| What should I do next? | Use the same answer, limitation and recommended check in the investigation workflow and exports. |

Validate the exact packaged upgrade in native Splunk Web, in both themes.
Compare saved decisions, journals, policies and scans before and after.
Run live aggregate checks without storing account activity.

## 2. Investigation perspectives — 1.26.0

Start from the same inventory and ask one of three questions: what needs
attention (**Environment Health**), what deserves cleanup review (**Content
Optimization**), or what a change could affect (**Dependency & Impact**).
Use [the same Explorer](USER_GUIDE.md#investigation-perspectives), not three
new navigation tabs. Keep access, candidate membership and usage rules the same.

Release checks: compare the same object, scan and window across views. Test
one Back from Explorer, including a changed window, restricted access, keyboard
navigation, narrow screens and both native themes. Confirm saved scans and
decisions are unchanged and switching views does not request named activity.

## 3. User Activity — 1.27.0

Start from an observed account or currently assigned role in one to three
apps. Compare active days and weekly counts against a single inventory
and a common window. Keep requests, successful automation and other named
jobs separate. Open the exact object in Explorer for possible indirect
dependencies and separate evidence about roles at event time. Never
attribute an entire dependency path to an account based on its starting point.
See [User Activity](USER_GUIDE.md#user-activity) for scope and privacy.

## 4. Access & Entitlements — 1.28.0

For one shared object in Explorer, compare its current object and app read
rules with direct observations. Follow a direct or inherited role path for
each grant. Unknown effective access stays unknown. Groups still require
verified directory evidence; do not infer them from role names.
See [Access & Entitlements](USER_GUIDE.md#access-and-entitlements).

## Account investigation — 1.29.0

Extend User Activity to include visible accounts and saved shared owners
even without verified observations. Keep present directory evidence, the
last reported login, ownership at scan time and job activity distinct.
See [Account investigation](USER_GUIDE.md#account-investigation-1290).
This is a starting point for ownership handoffs, not an offboarding verdict.

## Role activity and evidence accuracy — 1.30.0

Choose one app and a current role. Include accounts with direct assignments
or visible import paths, deduplicating members and observations. Select roles
independently of the activity limit. A partial result is not an inactivity
finding. [Role activity](USER_GUIDE.md#role-activity-1300) compares observed
account names, not historical membership or a simulation of permission changes.

## Ownership continuity — 1.31.0

Start [a retirement check](USER_GUIDE.md#ownership-continuity-1310) from
one account in one app. Compare shared scan ownership with current schedules,
then check saved dependents for observed use across accounts. Distinguish
configuration, execution and paths. No account changes or automatic verdicts.

## Role dependency and change impact — 1.32.0

First released in 1.33.0. From a single app and current role, [compare read paths](USER_GUIDE.md#role-change-impact-1320)
with and without that role. Keep current grants distinct from past observations.
Show independent routes, uncertain cases and possible disruption without
changing assignments, modifying role imports or predicting effective access.

## Subsequent slices, in order

| Milestone | First question and bounded scope | Done when |
| --- | --- | --- |
| 5. Application Adoption & Governance | “Is use changing, and what did our reviews resolve?” Compare one app across comparable periods. | Gaps, scope changes and retention differences interrupt trends. Review progress is distinct from removals. Only non-identifying aggregates are candidates for history. |
| 6. Custom perspectives | “Can I reuse this investigation?” Start with approved dimensions, filters and layout only. | Save definitions, never named results or identity-bearing filters. Recheck access on every open. No arbitrary SPL or customer-content writes. |
| 7. Change Intelligence | “Which broken references changed? Which cleanup decisions need another look?” | Compare retained scans for broken references and review baselines for new callers. Withhold conclusions if scope or coverage prevents comparison. |

## Navigation direction

Offer a few question-led entry points at a time. Group **Environment Health**,
**Content Optimization** and **Governance & Progress** around reviews;
**Dependency Analysis**, **Change Planning** and **Operational Efficiency**
around impact; and **User Activity**, **Access & Entitlements**, **Application
Adoption** and **Ownership & Offboarding** around people and applications.
These groupings are a proposal, not ten navigation tabs. The three Explorer
perspectives, **Governance & Progress** and **User Activity** start in
Overview or an app inventory. **Access & Entitlements** is part of Explorer’s **Removal
impact** tab. Keep one Explorer and one Review Library.

## Guardrails for every slice

- Customer content is read-only. Preserve saved scans, decisions and historical baselines.
- Use the caller's existing access. A hidden source is not an empty source.
- Keep named activity out of app caches, shared exports, URLs and diagnostics.
  Distinguish account activity from ownership and entitlement.
- Bound query cost and show omissions. Test light and dark, keyboard use, narrow
  widths, empty data and restricted access. No demo rows in the application.
- Promote a slice only after regression checks and live validation. Document
  supported evidence and limitations without publishing lab details.
