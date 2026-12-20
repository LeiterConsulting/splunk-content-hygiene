# User guide

## Find the right page

- To investigate a known object, start at **Overview → Find an object**.
  This searches all inventory, not just cleanup candidates. Select an app to
  browse its inventoried objects and find its candidate or comparison views.
- To repeat a check, open **Overview → My Investigations → Saved views & templates**.
  [Save your settings](#saved-investigations) once, then reopen them on the current inventory.
- To see what changed, open **Overview → Review changes** and compare two scans.
- To check an account’s directory details, ownership and activity, open
  **Overview → [User Activity](#account-investigation-1290)** and select up to three apps.
- To compare current read access with actual observations, use
  **Dependency Explorer → Removal impact → [Access & Entitlements](#access-and-entitlements)**.
  Starting with a person or role instead? [Choose an activity view](#choose-an-activity-view).
- To find repeated unknown targets, open an app’s **Unresolved references**
  queue and switch to **By target**. See the [Light and Dark examples](SCREENSHOTS.md#unresolved-reference-walkthrough-1200-build-131).
- To check an object before cleanup, open **Cleanup Candidates** and choose it.
  **Explore dependencies** shows captured links to and from the object.
  **Assess removal impact** explains what could break and which checks remain.
- To return to a decision or note, open **Review Library**. A saved decision,
  the latest evidence, and app-wide protection are separate.
- To check whether a scan could see your content, open **View scan details**.
  No links or activity found does not prove an object is unused.

## Start with a scan

On a fresh install, an operator or administrator can select **Open scan
settings** on Overview. Viewers and reviewers can check **View scan status**
and ask an operator to collect inventory. If inventory could not be loaded,
check access and KV Store health before starting another scan.

Open **Settings & Scan Status**. **Run quick scan** checks access and reads up
to 100 items per source. **Run full inventory scan** checks objects and their
dependencies, up to 10,000 items per source. Both show what the scan could
check and leave Splunk objects unchanged.

Keep the browser tab open while a scan runs. If any collector is incomplete,
the scan and every page retain a visible warning. The app does not substitute
sample data for missing results.

If a quick or incomplete check follows a full scan, pages keep showing the
earlier results and say so. Cancel stops collection without replacing those
results. Shared inventory excludes private objects. Your Content Hygiene role
determines whether you can run scans or save reviews.

The **Environment summary JSON** export includes a review count, not the
reviews or their notes. A missing or unverified count is shown as a dash
and exported as `null`, not zero. For decisions and notes, use the explicit
Review Library exports and protect those files accordingly.

## Investigation perspectives

Once you have a saved inventory, start in **Overview** for all visible apps
or open one app inventory. Operators can also choose [User Activity](#user-activity)
to load live observations by account or current role across selected apps.
The three Explorer perspectives below use saved evidence only.
[Governance & Progress](#governance--progress) also uses saved evidence,
but opens the exact review or candidate instead of Explorer.

| Choose | Start here | Select an object to see |
| --- | --- | --- |
| **Environment Health** | Check broken references, missing owners, job problems and conflicting activity. Use **Show → Analysis limits** to see what the scan could not check. A limit alone is not a defect. | Relationships for references and analysis limits, or object details for ownership and activity. |
| **Content Optimization** | Start with the same objects as Cleanup Candidates. Filter by activity evidence. An abandonment score sets review order, not permission to remove. | Removal impact, including dependencies and remaining checks. |
| **Dependency & Impact** | Search the entire visible inventory, including protected objects. Incoming and outgoing counts describe captured links, not confirmed breakage. | Removal impact for the selected object. |

Switching questions keeps the app and object search. **Reset filters** clears
the search but stays in the app if you started from an app inventory. The
counts in **Show** reflect your app and search; an object can have several
health issues. Usage, saved decisions and protection are separate.

When the app has less room, selected filters wrap and each object's evidence
stacks beneath its name. Widening the workspace restores the table without
clearing your search or changing the page. Splunk controls the surrounding
navigation. On a phone-sized display, use **Menu shrink** if available to
make more room. You can also tab through the questions and filters, use the
arrow keys to change a selection and press Enter to open an object.

Use browser **Back** once from Explorer to return to the same results page.
If the saved scan or usage check changed, check the warning before choosing
**Use updated evidence**. An older scan may no longer have the same usage
window available in Explorer. These views do not start scans, change decisions
or load named account activity.

## Saved investigations

**My Investigations** on Overview saves how to ask a question, not the
answer. Open **Saved views & templates**. Choose one of seven starting points
and select **Use template**. For example, choose **Decisions to revisit**,
pick an app and select **Open investigation**. This shows reviews that need
another look, not all unfinished work. **Weekly cleanup review** finds
candidates that have not been started. **Decisions at risk** checks for new
dependents after a review. The other templates cover broken
references, ownership gaps, retention conflicts and job problems.

- **Save investigation** keeps the app scope, view, Show filter and sort order.
  You can save directly from Environment Health, Content Optimization,
  Dependency & Impact or Governance & Progress. Governance needs one app and
  uses review priority. Clear any free-text object search before saving.
- **Open** checks your access and reloads saved evidence. The results can
  change. No scan or activity search runs. The inventory date and coverage
  notices matter: a retained scan can be older than the last collection attempt.
  An unavailable app does not silently become All apps.
- **Edit** changes your settings. **Duplicate** starts a copy; change at least
  one setting before saving. **Remove** asks before removing only that view.
  It does not archive a review, delete a scan or change a Splunk object.

Up to 30 personal views are available per account on this installation.
Their labels come from the filters. No results, typed searches, scan pairs,
accounts, roles, notes or activity histories are part of a definition.
If a save cannot be verified, reload Overview and check the list before
trying again. A failed read does not mean your list is empty.

### Decisions at risk

**Does anything new depend on an object I marked for cleanup?** Open
**Overview → My Investigations → Saved views & templates → Decisions at risk**.
Select **Use template**, choose the app that owns the reviewed objects and
select **Open investigation**. You can also use **Governance & Progress →
Show → Decisions at risk**.

The check covers active **Confirmed eligible** reviews, even if the object
has left the candidate list. It compares the last evidence captured or
reaffirmed for each review with the displayed inventory. That baseline
may differ from the date you set the stage. Each decision counts once,
under its strongest finding:

- **New dependent** — a different object now directly references it.
  Check that object's removal impact, including callers from other apps.
- **Stronger evidence** — a possible caller now has a direct reference.
- **Possible dependent** — inspect the source before assuming the new
  reference is a dependency.
- **Cannot verify dependents** — check the stated evidence gap. This is
  not a confirmed change.

Select the name to open the review in **Review Library**. When the object
is present, **Inspect changes** opens **Changes since review** in Explorer
on that scan. Check the dates and follow **Inspect** to see a caller.
You can also filter by **Decisions at risk** in Library's **Review evidence
status** or Explorer's **Center group**. Explorer can only show objects
present in its inventory.

**Awaiting a later scan** and **No new dependent observed** are counted
separately, outside the queue. Neither means removal is safe. A reference
does not prove use, and opening the view does not run a search, update a
baseline or change a decision.

### Broken reference changes

1. Open **Overview → My Investigations → Saved views & templates**.
   Open a saved Broken references investigation, or select **Broken references →
   Use template**, choose one app and select **Open investigation**.
2. Select **Compare broken references**. You can also start from **Environment
   Health → Show → Broken references**. Choose one app and clear any object
   search first. The comparison covers all affected objects in that app.
3. Check the earlier and later dates, then select **Compare findings**. The
   default pair is the two most recent full scans with distinct completion
   times. Quick scans and usage checks do not count.
4. Use **Finding status** when available. Select a target in either column
   to inspect that exact reference in Explorer. **Back** returns to the
   pair, filter and page. **Close comparison** restores the usual view.

Each scan counts a flagged source object once, even if it references several
missing targets. **New finding** and **No longer flagged** describe what the
scans reported, not a confirmed outage or repair. **Different missing targets**
includes changes to the relationship or target namespace. **Recorded in both**
means the same missing references were recorded twice. A location change alone
does not make a new finding. Each side previews up to five references.

**Cannot verify** means there is not enough evidence to classify the change.
If coverage is limited, check repeated observations but do not infer a change
from a missing result. If visibility, app scope or collector versions do not
match, read each column independently. Check the source definition and the
target in its intended app before deciding what to do.

If a scan expires or cannot be read, use **Refresh scan list** and explicitly
choose another pair. The saved investigation does not store the pair or results.

## Choose an activity view

| Start with | Open | What the results mean |
| --- | --- | --- |
| An account or role | Overview → [User Activity](#user-activity) | Compare directory details, saved ownership and weekly activity. Choose one app for direct and imported roles; two or three for direct assignments only. |
| A role change | User Activity → one app → Current role → [Investigate role impact](#role-change-impact-1320) | Compare today's app and object grants with paths that exclude the selected role. |
| An account being retired | User Activity → one app → Account → [Check retirement impact](#ownership-continuity-1310) | Prioritize enabled schedules and saved dependencies with observed use. |
| One app | App inventory → [Usage by user](#usage-by-user) | Observed accounts and objects, with a current-role filter. Named jobs can include attempts. |
| One object’s permissions | Removal impact → [Access & Entitlements](#access-and-entitlements) | Current object and app read paths, including inherited grants, compared with observed accounts. |
| One object’s history | Removal impact → [Who uses this?](#who-uses-this) | Weekly direct observations. For saved searches, reports and alerts, a separate table shows roles recorded at event time when verified. |
| An object’s dependents | Removal impact → [Observed downstream usage](#observed-downstream-usage) | Aggregate activity on supported dependents and their paths, not the identities of indirect users. |
| An inventory-wide assessment | Settings & Scan Status → [Collect usage evidence](#collect-usage-evidence) | Saved, object-level evidence used by review and scoring. No list of accounts. |

**Removal impact** is a tab in Dependency Explorer. The first five views
read live sources only when you ask. They require an operator or administrator
with existing all-object visibility and appropriate source access. They do
not require a prior usage scan or change its results. The app does not cache
or export named activity. See the [access model](ADMINISTRATION.md#access-model).

**Why counts can differ:** A legacy audit job can be an attempt. A successful
scheduler record identifies automation. User Activity, Access & Entitlements
and Who uses this? count a matching job once, preferring scheduler evidence;
Usage by user uses legacy audit for searches. From 1.28.0, fresh legacy
reads exclude ambiguous rows where the query text itself assigns
`savedsearch_name`. This keeps a search about a job from counting as that
job, but can also exclude genuine searches that analyze this field. Earlier
snapshots are unchanged.

## Collect usage evidence

After an inventory scan, choose a 30, 90, or 180-day window in **Settings &
Scan Status** and select **Collect usage evidence**. The app runs bounded,
on-demand searches against the saved-search audit trail and Splunk Web access
log visible to the signed-in user.

Usage collection records derived counts, outcomes, observation and success
timestamps, attribution, source coverage and provenance in `ch_usage_evidence`.
Raw user SPL and actor lists
are not persisted. The customer object is never executed, changed, disabled, or
deleted by this workflow.

Each telemetry source is capped at 10,000 attributable rows and a 140-second
interactive request budget. Reaching either guardrail produces incomplete
coverage rather than a silent conclusion.

**How to read the hourly check.** The check looks for at
least one source event in each full clock hour, plus evidence within an hour
of each end. For example, a rolling 30-day check starting at 09:20 contains
719 full hours and two partial hours. A quiet hour can mean an idle system or
missing logs. This is a check on the source, not a requirement for each object
to be used hourly. Passing it does not establish uninterrupted logging.

Saved results without hourly counts or verified identity keep their original
observations but cannot establish inactivity. Nothing is rewritten. Collect a fresh
usage window if needed. A decision based on older evidence stays saved; check
**Changes since review** before relying on it.

How to interpret the evidence states:

- **Successful execution** — at least one attributable saved search completed
  successfully. Compare the last success with the latest event: a more recent
  failure does not move the success date forward.
- **Dashboard requested** — a request succeeded. This does not establish that
  someone read the dashboard.
- **No verified success** — attempts were failed, skipped or had unknown
  outcomes. Check job history, permissions and scheduling before deciding.
- **Conflicting evidence** — check for private copies, global reports run
  from another app, or contradictory job outcomes. **Identity not verified**
  means the check did not confirm the saved object in the live catalog.
  Neither result establishes activity or inactivity.
- **No activity observed** — identity was verified, the source passed the hourly and boundary checks
  and no attributable activity was found. This supports investigation but is
  not proof that the object is unused.
- **Insufficient evidence** — an interval, result or match could not be verified.
  Ambiguous matches limit the possible objects. A reported count with no
  valid time remains visible but is not dated activity or evidence of inactivity.
- **Source unavailable** — the source was empty, inaccessible, or the search failed.
- **Not measured** — no applicable usage run exists for the object.
- **Not current** — the inventory differs, the object changed after the window,
  or the window ended more than seven days ago. Counts remain context, not
  current decision evidence.
- **Direct measurement unavailable** — this resource type has no directly attributable telemetry
  source; it is not reported as unused.

Only a complete current window with zero observations can increase abandonment
confidence. An attributable successful execution or dashboard request
can lower it; an attempt alone cannot. Partial,
unavailable, stale, or post-modification evidence never produces an inactivity
classification.

## User Activity

In **Overview → User Activity**, select up to three apps, choose 30, 90 or
180 days and select **Load activity**. From an app inventory, that app is
selected first. The panel reads live activity against one saved scan. Just
opening it does not load names.

1. Choose **Account** to investigate a name returned by the visible directory,
   recorded as a shared owner in the selected apps, or found in verified
   activity. You can select accounts with no observations. For more than
   100 choices, use **Filter names** to narrow the list before selecting.
   Alternatively, set **Group by** to **Current role**. With one app, you
   can [investigate members](#role-activity-1300) including those whose
   assigned roles import the selected role. Two or three apps compare
   visible direct assignments only. Membership can overlap across roles.
2. Check **coverage** for source hours, missing catalogs, row limits and
   withheld observations. An exact shared dashboard, saved search, report or
   alert must match the live catalog. A changed definition, private shadow or
   ambiguous name cannot establish activity on the saved object.
3. Review active days and first and last observations in UTC. Requests are
   not proof of readership. Successful scheduled jobs are counted once, apart
   from other named jobs whose origin or completion is not confirmed.
   **Weekly trend** narrows the weekly table to one object. In the role view
   it also lists up to 50 observed accounts for that object. Weeks start
   Monday UTC. Missing observations are not evidence of inactivity.
4. Open the object name in Explorer to investigate dependencies, including
   possible indirect impact. Activity does not prove that a dependency ran.
   Use **Who uses this?** for separate structured event-time role evidence.

**Clear results**, changing apps or days, or leaving the panel clears names
and activity. Back restores the non-identifying scope for the same scan;
load again to see results. No export, saved review or score includes the
named results. The existing operator and all-object access checks apply.

### Is dashboard use changing?

Load **one app** and expand **Dashboard use**. This compares the app as a
whole, before any account or role filter. The 30, 90 and 180-day windows
compare the last 14, 42 and 84 complete UTC days respectively with the
preceding period of the same length. Today and spare days at the start
are excluded so the periods contain the same number of each weekday.

Compare distinct account names, shared dashboards requested and requests.
The same account can appear in both periods. A request is not proof of
readership, an account is not necessarily a person, and scheduled jobs are
not counted. These are observed events, not a measure of licensed seats.

**Comparison unavailable** explains why a trend would be misleading:

- Check **coverage** for web source hours, the start and end of the loaded
  window, search limits and withheld rows. A quiet hour can look like a gap.
- The saved full scan must account for every native dashboard entry, including
  excluded private views. A warning about a different collector does not by
  itself rule out a comparison. Older scans may lack the counts to verify this.
- All shared dashboards must match the live catalog, including dashboards
  without requests. A private copy with the same name, a changed dashboard
  or a missing modification date can prevent a fair comparison.

Where available, the panel still shows matched accounts, dashboards and
requests for the **entire loaded window**, not two partial periods. These
are incomplete observations, not an estimate or proof of inactivity.
Opening the section runs no extra search and saves no history.

### Role activity (1.30.0)

**Which shared objects appeared in activity for accounts associated with a role today?**

1. Choose **one app**, a window and **Load activity**. Set **Group by** to
   **Current role**. The list includes visible roles with no observed activity
   or no direct assignments. It is not a list of roles with access to the app.
2. Open **Visible members**. **Direct** means the account has that assignment.
   **Via import** means an assigned role imports the selected role, possibly
   through other roles. Each account counts once even if several routes match.
   Direct matches take priority. The extra count excludes direct matches.
3. Select an account to compare its current directory entry, shared objects
   owned at scan time and observed jobs. **Back to role** returns to the same
   role without another search. Select an object to open Explorer on the same scan.
4. Check **Limited evidence** before interpreting the counts. Each query keeps
   the newest 4,000 grouped daily rows before grouping by role. Busy accounts
   can crowd out all observations for another account. Try a shorter window
   or use **Who uses this?** on a specific object. A dash is not evidence of
   inactivity. Missing role imports limit the matches we can verify.

Role membership is current across Splunk, while observations and ownership
are scoped to the chosen app. The weekly trend follows those account names,
not historical membership: accounts may have joined or left the role.
Successful schedules count as automation, not human use. Neither an import nor
an observation identifies the permission used, a directory group or a role
that can be safely removed.

### Role change impact (1.32.0)

**What would we need to check before retiring this role?** Load one app
in **User Activity**, group by **Current role**, choose a role and select
**Investigate role impact**. The check refreshes current permissions and
assignments, then compares them in memory with a graph that excludes the
role everywhere, including imports. It does not change the instance or
model removing a single assignment from one account.

1. Check the number of visible members and shared objects compared.
   **Read rules for this role** lists object grants, including roles with
   no visible members. The app grant is separate. Everyone is not a
   role-specific object grant.
2. Start from **Accounts** or **Objects**. Inspect a row, then expand
   **Why this result?** to compare current paths, paths through this role,
   and independent alternatives. Arrows show imports. The app and object
   can have different granting roles. Object names open the saved scan.
3. Filter by **Impact result** or search for an account or object. Filters
   narrow the list, not the summary. An account can have different results
   across objects, so the summary counts may overlap.

| Result | How to read it |
| --- | --- |
| Potentially affected | Both current grants were verified, but no alternative was found for at least one. Prioritize active pairs and check replacement permissions. |
| Alternative verified | The selected role provides a path and both grants can also be traced without it. Confirm any additional permissions needed to run the content. |
| No demonstrated reliance | Both grants remain and no role-specific grant was traced through this role. This is not clearance to remove it. |
| Not verified | Evidence is insufficient, for example a locked account, missing role, ambiguous listing or incomplete rule. A missing path is not a denial. |

Activity comes from the same 30-, 90- or 180-day window. Requests and
successful scheduled jobs count as observed use; jobs of unverified
origin do not. When the definition date cannot be verified, a unique
current listing can still show its grants but historical activity is withheld.
The check covers up to 200 visible members, 250 shared dashboards and
searches (including reports and alerts), and 10,000 pairs. Limits can
reduce coverage further. Check private content and other apps separately.
Current read paths cannot establish historical authorization, index
access or whether a job will run. Results are not saved or exported.

### Account investigation (1.29.0)

Read the three sources separately:

- **Directory listing** shows whether the current read returned this exact name,
  its lock flag and direct roles. A lock can be temporary. An absent record
  does not establish account deletion. **Last successful login** is Splunk's
  reported timestamp in UTC across the instance, not a history of logins or
  evidence of use in these apps. Missing or invalid values stay **Not verified**.
- **Owned at scan** counts shared app/global objects and enabled schedules
  in the selected apps. Expand **Owned objects at scan** and open an object
  in Explorer using the same scan. Ownership may have changed since that
  scan. A schedule is configuration, not evidence that a job ran.
- **Activity** reflects only the selected window and apps. Requests,
  successful scheduled jobs and jobs of unverified origin stay separate.
  An account need not own the objects it appears against. A dash means no
  verified observation, not inactivity. Check source coverage and withheld
  rows. The same account name may have belonged to different people over time.

### Ownership continuity (1.31.0)

In **Overview → User Activity**, select **one app**, choose 30, 90 or 180
days and **Load activity**. Choose an **Account**, even one with no observed
use, then select **Check retirement impact**. This second, read-only check
uses the same saved scan and time window. No account is disabled or changed.

1. **Review enabled schedules first.** Compare the saved owner with the live
   listing. A schedule can be enabled without a recorded success.
   [Splunk documents why orphaned reports may stop running](https://help.splunk.com/en/splunk-enterprise/manage-knowledge-objects/knowledge-management-manual/10.2/get-started-with-knowledge-objects/manage-orphaned-knowledge-objects).
   Identify a replacement with the right search and data access. Plan to
   verify the next run and any alert delivery. Review additional live
   schedules outside the saved set separately in Splunk.
2. **Expand Saved paths and activity.** Read each path from the dependent
   to the owned object. For example, a dashboard might use a macro owned
   by the retiring account. Requests for that dashboard count even when
   other accounts made them. Only dashboard requests and successful
   scheduled jobs qualify as observed use. Jobs of unverified origin do
   not. The total counts each dependent once across paths.
3. **Open either object in Explorer** to investigate the saved link.
   A request does not prove that a specific panel ran. A possible path
   needs additional context. Even a confirmed owner and an active dependent
   do not prove a future outage. Back restores the scope, not named results.

The check follows one shortest saved path per dependent per root, within
one app and up to three links. It prioritizes 50 shared objects and checks
activity for up to 24 unique dashboards and searches, schedules first.
Only dashboards and saved searches (including reports and alerts) have
live ownership checks. Other object types show scan-time ownership only.
Check private objects, other apps, dynamic references and any reported
omissions separately. A blank list is not clearance to retire an account.

## Usage by user

In **Overview → App inventory**, choose **Usage by user**. The default is 30
days; you can choose 90 or 180 days. Select **Load usage** to read the visible
telemetry for this app. Select an observed account, optionally filtering by
**Current role**, and open an object in Explorer. Roles are direct assignments
read now, not effective or historical roles. Unknown role memberships stay unknown.

Counts separate successful dashboard page requests from distinct named search
jobs observed in the legacy `audittrail` stream. A request does not prove
someone read a dashboard. A named search job can be automated; the view does not
infer a human session, measure logins, or treat zero results as inactivity.
Missing, limited, and unverified source coverage are shown separately. The
current catalog must corroborate the saved shared object; private or ambiguous
matches are withheld. The feature does not update cleanup scoring.

Only authorized operators with existing all-namespace object visibility can
load the report. It runs under the signed-in user's existing permissions.
Named results are held in the open panel, not saved to KV Store, used in reviews,
or exported. Leaving the panel clears its results; Back from Explorer requires
loading usage again. Links contain the object and scan, not the account.

## Access and Entitlements

**Who has a read path today, and who appeared in the logs?**

1. Open a shared dashboard, report, alert or saved search from a saved
   inventory in **Dependency Explorer → Removal impact**. Open
   **Access & Entitlements**. Private items and unsupported object types
   do not offer this comparison.
2. Choose 30, 90 or 180 days and select **Compare access**. The three counts
   describe visible accounts with a current read path, accounts observed
   during that window, and accounts with both kinds of evidence.
3. Expand **Read rules and role paths**. For example, “team → reader”
   means team imports reader. The object and its app can use different
   grants. Everyone (`*`) and administrative access are labeled separately.
4. Use **Show accounts** or search **Account or role**. Filters narrow the
   list, not the three summary counts. Check **Activity coverage** before
   interpreting a quiet account.
5. **Clear comparison**, close the panel, change the window or leave the
   object to discard names and filters. The app does not export them.

**Reading the counts.** **Current read path** uses today’s visible accounts.
**Activity observed** includes recorded accounts even if they are no longer
visible in the directory, so it can exceed that total. **Both** counts
accounts in both sets, not the number of requests or jobs.

- **Read path, no observation** means no matching observation was returned.
  If the source is unavailable, the account’s activity is unknown.
- **Activity, access not verified** can reflect a role change, a locked or
  hidden account, or missing app or object rules. It is not a finding of misuse.
- **Inherited grants** shows accounts with an inherited path in the displayed
  evidence. The rules list can include a role with no visible members. Only
  one path per rule is shown, so a shorter direct grant can hide an alternative
  inherited route. **All accounts returned** also includes directory accounts
  with neither a verified read path nor an observation.

Read paths require visible grants for both the object and the enabled app,
and a visible account not marked locked. They do **not** establish a login,
index permissions, ability to run a search, access through other apps or
historical authorization. A missing path is not a denial. Dashboard requests
do not establish readership; successful scheduled jobs are automation.
For weekly detail or historical role evidence, use **Who uses this?**.

## Who uses this?

In Explorer, open **Removal impact → Who uses this?** for a shared dashboard,
saved search, report, or alert. Choose 30, 90, or 180 days and select **Load
activity**. The live query requires the signed-in user's existing app operator
and all-object visibility and matches the exact object in the saved scan to
the current catalog. Private, ambiguous, and changed identities are withheld.

Weekly rows use Monday UTC boundaries, label partial weeks, and show only
verified observations. A dash is not proof of zero usage. Source spans do not
prove continuous coverage. For searches, successful scheduler jobs are counted
once by job ID; when also recorded in the legacy audit log, they are not
counted again. Other matched named jobs have unverified origin. Dashboard
requests do not prove human readership. Assigned roles are read now; an
unmatched role remains unknown. This view is not a login or downstream-usage
report and does not change removal scores or saved decisions.

Named results clear when you close the section, change scope, or leave the
view. The app does not store or export them.

For shared saved searches, reports, and alerts, **Roles recorded at event
time** compares the role sets recorded on matching structured search audit
events with current assigned roles. Different role sets are listed separately.
The same actor, object, and consistent role set must be recorded for the
matched job. Missing or conflicting evidence stays **Not verified**; current
roles and legacy audit records are never substituted. The structured records
do not establish job completion or human activity and are not added to the
weekly usage counts. Directory groups and historical dashboard roles are not
included.

## Observed downstream usage

In **Explorer → Removal impact**, open **Observed downstream usage**, choose
30, 90, or 180 days, and select **Load downstream activity**. For each eligible
shared dashboard, saved search, report, or alert, the table shows one path
from the saved scan. Select a dependent to see its weekly activity or open
it in Explorer. Potential paths are labeled separately; membership,
ownership, and unresolved or ambiguous paths are not treated as dependencies.

The panel checks at most 24 objects within the chosen impact depth, prioritizing
better-supported and then shorter paths. It verifies each dependent against
the live catalog. Dashboard requests, successful scheduled jobs, and named
jobs of unverified origin are shown separately. Missing weeks are not zeroes.
An active dependent is a reason to investigate its path, not proof that the
selected object was executed. Counts do not change review or removal status.
The panel requests aggregate counts only, not identities or role memberships.

## Investigation brief (1.16)

Select an object in **Cleanup Candidates**, **Review Library** or **Dependency
Explorer**. Its shared brief explains the current investigation in four parts:

1. **Why review?** — why the scan flagged the object, if it did.
2. **What did the scan find?** — links to and from other objects and activity
   found in logs. Old or missing data is not zero.
3. **What is still unknown?** — what the scan, logs, or review could not establish.
4. **What should I check next?** — one action to open the right evidence. It
   never runs a scan, executes a customer search, saves a review or changes a
   retention policy.

The brief uses the existing seven-day freshness rule and saved-review comparison.
**Current** means unchanged within captured coverage, not complete runtime
dependency verification or removal approval. A saved **Confirmed eligible** stage
can coexist with **Needs re-review**, **Cannot verify** or app-retention conflict;
those facts are intentionally separate and neither overwrites the other.
While the review library is loading or unverifiable, the brief labels saved
review status as unverified rather than inferring that no decision exists.

The suggestion prioritizes a missing identity or changed/unverifiable review,
then unverified/conflicting protection, snapshot freshness/coverage, missing or
historical usage, object-scoped dependency limits, and finally captured links.
Unsupported direct usage is not inactivity: inspect calling content separately.
Settings suggestions open scan status only; collection requires another explicit
authorized action.

In Explorer the brief follows the **inspected object**, which may differ from
the graph center. **Show all links for this object** centers that
object and clears display filters. **View evidence and changes** compares the
inspected identity’s saved review against its full captured direct neighborhood,
independently of relationship display filters. In Library, changed/unverifiable
reviews initially open **Evidence & changes**; manually selected tabs and unsaved
notes stay in place during refreshes. Cross-object/view navigation still asks
before discarding a draft.

**Inspect brief evidence and provenance** reveals exact identity, scan, usage
window and up to six concern summaries. Long reasons are shortened at 320
characters and explicitly marked; detailed views/reports retain their full
evidence. These are display bounds, not new collection/parser limits.
**Export brief** downloads the same bounded summary as JSON or a single-row CSV,
including uncertainty and the next action. It is not a full dependency manifest,
review-history export or new evidence baseline. Existing full reports are
unchanged. Review exports before sharing: names and reasons can be sensitive.

The banner’s **Collected from Splunk** and **Snapshot captured** labels describe
where and when cached evidence was collected. They do not assert a live object
read on page open. Existing decisions, notes, assignees, baselines, journals,
dependency membership, scoring and removal-readiness rules are unchanged.

## Understand the status groups

- **Active**: current evidence does not identify a hygiene concern.
- **Dormant**: available evidence suggests review, but usage telemetry is not
  yet sufficient for an automated removal conclusion.
- **Orphaned**: dependency or ownership evidence suggests an object is no longer
  connected as expected.
- **Broken**: a supported explicit reference could not be resolved in the
  visible, complete catalog.
- **Unowned**: ownership evidence requires review.
- **Protected**: the object should not be treated as a routine cleanup
  candidate.
- **Unknown**: permissions, catalog completeness, or missing evidence prevent a
  defensible classification.

These are investigation aids, not deletion instructions.

## Environment Overview

### Unresolved reference queue

In **App inventory**, **Unresolved references** opens a queue for this app.
Choose a retained full scan and select **Load queue**. The queue uses saved
relationships, not usage or review decisions. Full object details load when
you open a reference in Explorer. Reasons are ranked by
the number of distinct source objects in this app, then by reference count.
An object can appear under multiple reasons; the overall affected-object
count includes it once. References to targets outside the app still belong to
their source objects. Select a reason and then a source object to open the
exact outgoing reason filter in Explorer; Back returns to the queue.
CSV and JSON include all reasons and sources, not just the visible page.
Choose **By target** to see the recorded names that affect the most objects.
Search by name, type, or namespace and filter the target list by reason. Select
a target to see its next check, source objects, and recorded source locations.
Each source link opens the exact saved reference in Explorer; Back restores the
target and filters. **Show other references** removes the exact-reference filter
while keeping the saved scan. **Export selected target** includes every reference for that
target, regardless of reason filter or page. Identical display names in different
namespaces are separate. If the saved record has no namespace or conflicts with
another record, it stays separate rather than implying a verified match.
Limited or unavailable evidence is not a clean result. No other scan is
substituted, and loading the queue does not run a scan or save a decision.

### Governance & Progress

Choose **Governance & Progress** in Overview, then select one app. From
app inventory the app is already selected. This view reads the displayed
inventory and active Review Library records. It does not run a scan or
search for user activity. To check past cleanup confirmations for new
dependents, see [Decisions at risk](#decisions-at-risk).

1. **Check candidate progress.** Each object flagged by Cleanup Candidates
   counts once. **Retain** and **Confirmed eligible** are recorded decisions.
   The rest are **Not started** (no active review), **In progress** (Triage,
   Investigating or Awaiting owner), **Blocked** or **Check record** (the
   decision history needs attention). Archived reviews do not count.
2. **Choose what to check next.** Use **Show** to find work by stage group,
   reviews needing re-review, unverifiable reviews, retention conflicts or
   reviews outside the candidate list. These evidence checks can overlap
   the stage counts. They cover every active review for the app, even if
   the object is not in this inventory. Select a name to open its review
   or, for a new item, its candidate evidence.
3. **Check actual inventory observations separately.** Choose **Compare
   inventory changes**, check the two saved full scans and select **Compare
   scans**. The summary counts settings, access or state differences once
   per shared object seen on both sides with matching scan scope and
   collector versions. It also shows how many of those objects have an
   active review **now**, not which decisions existed on either scan date.
   Link-only differences, newly observed and no-longer-observed objects are
   not counted as edits. Check the individual findings and scan limits.

A change is not evidence that a review caused it. A missing object may
reflect visibility or a rename. Neither a decision nor an absence establishes
removal. No stage or evidence baseline is updated here.

If retention policies are loading or unavailable, **Retention conflicts**
is unknown. Check the policy status in Review Library before interpreting
this filter. Unknown does not mean zero conflicts.

### Review changes

Open **Review changes** to load saved scans. Choose an app, an earlier scan,
and a later scan, then select **Compare scans**. From an app’s inventory,
**Compare saved scans** starts with that app selected. Quick scans and
usage checks do not count. The app compares shared objects in the selected
app from the two scans.

Select a finding to see returned configuration field names, recorded owner and
sharing, state, and direct link witnesses. Consumers in other apps are shown
first. Open **Current dependencies** or **Current removal impact** to investigate
an identity in the inventory shown in Overview, not in the historical pair.
Browser Back restores the selected scans and finding if they are still retained.
If a scan expired, choose a new pair. The comparison itself cannot establish
runtime behavior or removal eligibility, and it never changes a saved review.

**Newly observed** and **No longer observed** describe what is visible in the
pair, not a create, delete, or rename. Historical scans can lack a scanning-scope
receipt; changing scope, incomplete analysis, and changed collector versions
remain explicit limitations. If a snapshot expired, refresh the list. An
empty comparison means no differences found within the returned evidence, not
proof nothing changed. Exports include the pair, completion times, all reported
rows, limitations, and bounded witnesses; they do not contain raw definitions.

The **Inventory by app** tile includes every app in the displayed scan results.
Search by app name, sort by app name, object count, or any displayed
health percentage, reverse the sort direction, and choose 5, 10, or 25 rows per
page.

Select a health-composition bar to see exact counts and percentages for that
app. Select the app name to browse its inventory, or **Review app candidates**
to go directly to the filtered cleanup list. Pagination and sorting change only the Overview
presentation; exports continue to include the complete live app summary.

## Cleanup Candidates

Filter by health group, usage-evidence state, app, object type, free text, or
Review Library stage.
Open an object to inspect identity, ownership, reference counts, reasons, and
suggested next steps. Exports include the full filtered result set, not just the
current page.

Selecting a row opens a full-width workspace. **Explore dependencies** is in the
object header, above its evidence. Use **Back to candidates** to return to the
same filters and results page, or Previous/Next to move through the filtered
results. A link to a known inventory object opens that exact object even when it
is outside the cleanup-candidate filters; the workspace labels that context.

Use the **Review decision** tab to store a stage, investigation note, and optional
assignee. Evidence, decision editing, and revision history have their own tabs.
The underlying Splunk object is not changed.

### Bulk candidate review

Select rows, **Select all on this page**, or **Select all N filtered results**.
Paging and sorting preserve selection; changing a filter or scan clears it.
Choose **Review N selected**, enter a stage, optional shared note and assignee,
then preview the exact identities, type counts and proposed saves/skips before
confirming. Selection alone never saves a decision.

Existing reviews are skipped by default, including archived decisions. Explicit
active-review updates append the shared note, preserve an assignee left blank,
and never silently reaffirm an earlier evidence baseline. Archived or unverifiable
histories must be handled individually. Each new review captures available current
evidence using the same policy as an individual save; missing evidence stays
unverifiable. A shared decision is not removal approval.

Saves are sequential, conflict checked, and not atomic. **Stop after current item**
leaves completed saves intact and reports the remainder as not saved. Conflicts,
unconfirmed saves, failures and skips remain distinct in the CSV/JSON receipt.
Authentication failures or unconfirmed writes stop further saves. Retry only
explicit failed items after recheck; inspect conflicts and unconfirmed outcomes
individually. The result receipt includes each saved revision, actor and time.
An earlier bulk batch does not retain newly discovered objects automatically.
Use a separate, explicitly confirmed [app-wide retention policy](#app-wide-retention-policies)
when that is your intent; a bulk decision never creates one implicitly.

## In-use and required content

Open **In-use Content** from navigation or Overview. The default starting set is
current attributable dashboard requests and successful saved searches, active **Retain** review
decisions and verified active app-policy roots. Each has a separate reason.
Choose activity kinds. Clear **Require successful saved-search executions**
to include attempts without verified success. Scheduled and manual saved-search runs cannot be separated
by the available telemetry. Failed/skipped attempts are disclosed, not called
successful runs. Historical, modified or expired observations are not silently
reused as current activity.

Retain remains a human decision, not proof of usage. The report records the
reviewer, review date and evidence status, and still includes a retained identity
whose current definition is no longer visible with an explicit missing-definition
warning. Archived or unverifiable persisted decisions are not accepted as roots.
**Retained content report** in Review Library starts with individual Retain and
verified app-policy roots, not activity roots. Missing/unverifiable policy scope
remains a blocker to cleanup but does not fabricate verified required objects.

Use **Explicitly selected objects**, then type into **Add a starting object**.
Choosing a search result adds that exact identity without claiming usage.
**Required content report** on an Explorer center opens that identity directly.
Refine the search if there are more than 40 matches. Missing identities are
disclosed, not replaced with a default.

The report follows all supported outbound dependency hops, including macro,
lookup and lookup-file chains, deduplicates identities, and handles cycles. App
containment/ownership links are metadata, not required-content closure. Retaining
an App object individually does not imply retaining every object in that app.
An explicit app-wide policy instead selects the currently visible shared
identities in its exact namespace as independently labeled starting objects.
Groups and display
filters help browse the result; filtering a type/app does not alter the underlying
closure. Each required row has one shortest witness path, with conservative path
confidence. Inspect it or drill into Explorer to investigate further.

When a starting-set, activity or inventory change removes a selected type/app
from the footprint, that display filter resets to **All** with a status notice.
Valid selections and search text are preserved. A loading inventory is not
treated as a missing option. The reset does not change starting objects,
dependency traversal or the full JSON export, and an obsolete selection does
not silently return when earlier options reappear.

Tables show 50 rows at a time. Only path presentation is bounded to 100 identities;
the complete supported closure is still calculated. A 50,000-object or
250,000-relationship traversal ceiling produces an explicit **Truncated** warning.
Full JSON preserves parameters, root reasons, witness parents, all traversed
relationships, the usage run/window and source summaries, and coverage diagnostics.
Mapping and source warnings remain visible even when telemetry covers the complete
requested window; complete time coverage does not mean every activity row maps to
an object. Object CSV is grouped by type and uses
compact parent/root IDs; export coverage CSV alongside it. A filtered CSV is
explicitly labeled and is not the full dependency footprint.

This is always a **partial shared static footprint**, not a complete migration
manifest. Shared event-type/tag, declared field-lineage and 1.6
workflow/navigation coverage are bounded as described below. Complete
effective props behavior remains unverified. Automatic
lookups and declared field paths have bounded potential coverage, not runtime closure. Private,
dynamic, external and ad-hoc consumers may require more content. Missing activity
or absence from this list never establishes inactivity or removal eligibility.

## Dependency Explorer

### Dependency evidence

The **Dependency evidence** section uses the full set of direct links in the
saved scan, even when the relationship list or graph is filtered. It separates
configured references, potential matches, unresolved references, app membership,
and ownership. These are relationship records, not unique consumers or observed
executions. The Relationships tab reports on the graph center; Removal impact
reports on the object being assessed, which can be a different object.

Compare the incoming and outgoing coverage labels. **Checked within supported
scope** describes a recorded check, not full runtime coverage. **Partial**,
**Unavailable**, or **Not recorded** means a zero count is not a verified
absence. Expand **Show dependency coverage details** for the saved source
status, parser examples, or unresolved target and namespace evidence. Older
scans cannot supply evidence they did not capture. A new scan may help with
stale results; it does not fix denied access, unsupported syntax, or ambiguous
references by itself.

When the next check is **Inspect the unresolved references**, select it to open
the full list for that object and saved scan. The list starts with only
unresolved links, in both directions. Each row shows the captured source
location and the reason when recorded. You can refine the **Evidence kind**
filter or reset it. Browser Back restores the previous investigation. If a
saved evidence link has expired, Explorer says so rather than loading a
different scan. Use the latest inventory to edit a saved decision.

Under **Why references are unresolved**, select an incoming or outgoing reason
count to open matching rows for that object and saved scan. A checked-catalog
miss is different from a catalog that could not verify the target, and neither
is approval to remove content. **Clear reason filter** keeps the direction and
shows all unresolved reasons in that direction. **Filtered relationships CSV**
and **Filtered relationships JSON** include every matching row and its reason
code, not just the current page. **Dependency evidence CSV/JSON** retain the
full incoming and outgoing reason counts regardless of display filters.

**Index selection isn’t statically known** means the query uses a variable or
contains an incomplete variable marker where an index name would go. The scan
cannot establish the selected index or conclude that it is missing. The query
location remains available. An older scan may have stored a literal miss for
this selector; Explorer explains the limitation without changing that record.

For an unresolved **Navigation Menu** link, Explorer shows the exact app and
view requested. **Show captured view matches** lists up to five shared views
from the same saved scan. Exact-case matches in the requested app appear first;
matches in other apps are shown only if they were exported. Choose a match to
inspect its saved details without moving the graph center or opening the
original route. Even one match does not verify the binding, and a zero count
does not prove the view is missing. Relationship exports include these details
alongside the unchanged unresolved record.

For an unresolved literal **lookup read**, **Show captured lookup matches**
appears when the scan contains matches and separates files from definitions.
It shows which matches were captured in the
requested app, which were exported from another app, and which are local to
another app. Open a listed object to see its saved details without opening
the table or running the source search. Up to five examples of each type appear;
counts include omitted matches. A match is not a confirmed binding, and no
captured match does not prove the lookup is missing. Lookup writes and
automatic lookup bindings do not use this explanation.

Under **Filter relationships → Evidence kind**, select **Unverified
sourcetypes** to see literal sourcetype selectors the saved catalog could not
verify. Each row shows the recorded selector field, exact value, and source
location. That does not prove the sourcetype is missing or that the search ran.
Use **Filtered relationships CSV** or **Filtered relationships JSON** to export
all matching rows. The original evidence and unresolved status are preserved;
other unresolved references remain available under **Unresolved**.

Use **Export investigation → Dependency evidence CSV or JSON** to export this
same summary, even with zero results. See the [JSON format](../schemas/object-dependency-evidence.schema.json).
Relationship and impact JSON also include it. The filtered relationship export
still contains only matching rows. These
checks do not run a scan, change a score or removal blocker, or write a decision.

### Find and follow related objects

Use **Find an object** to switch the center of the investigation. Typing only
changes search results; the current object remains selected until you choose
another. The object header shows the main removal blocker, including protection
that a fresh scan cannot remove.

Choose a center object to see incoming and outgoing relationships. App members
are objects assigned to the app namespace, not proof of configuration use or
observed execution. App and high-link objects start with the relationship list.
Use **Show dependency map** for a map with separate counts for drawn, grouped,
and off-page objects. Each edge
shows direction, relation, confidence, resolution state, source location, and
evidence.

Filters can restrict the center objects and related results by cleanup group or
Review Library stage. Select a resolved related object to continue the
investigation as a multi-step drill-through. Cross-view links preserve the
selected object context.

### Caller-context diagnostics (1.15)

Select a search/dashboard in Dependency Explorer, then open **Caller context**.
The object-details action **Inspect caller context** inspects the selected object
without moving the graph center. Review Library provides the same tab for a
currently visible reviewed object. Merely investigating never saves a review.

An explicit inventory scan captures these diagnostics. Older snapshots say
**Not recorded**; unavailable sources and safety limits remain unknown. Existing
decisions and baselines are not rewritten. The view reads cached data only.

The summary counts extracted query occurrences: retained strict conjunctions,
withheld context, and excluded post-process/chain queries. These are not overall
coverage percentages. Many searches legitimately have no literal initial host,
source or sourcetype selector. Excluded post-process queries never establish
independent original-event caller evidence.

Filter by outcome or find a query location/reason/digest, then page through the
retained details. Each withheld query shows its first rejection and a safe next
verification step. **Inspect query provenance** distinguishes that rejection
from overlapping syntax features and preserves the query's digest, location and
zero-based UTF-16 offset. Features are observations, not an exhaustive list of
independently tested blockers. Removing one does not establish a valid context.

**Inspect diagnostic provenance** shows the source scan, captured configuration
fingerprint and policy. A digest identifies captured metadata, not current live
freshness. Raw SPL, selector values and macro definitions are not retained in
these diagnostic facts. Review source definitions separately with appropriate
access; do not run customer expressions or widen permissions to obtain a label.

Dedicated **Export caller context CSV/JSON** files contain all retained rows,
counts, provenance and limitations regardless of the current display filters.
Zero-row/older/unavailable results still export their uncertainty. Limits are
64 rows / 64 KiB UTF-8 per object and 8 MiB of retained diagnostic detail per
scan; small count/limit markers remain on objects after the scan detail cap.
The parser's existing source, token and source-location limits still apply.

This does not widen OR/NOT/IN/grouping or macro support, add edges, change
confidence/removal readiness, or establish runtime use. Reusable definitions
must be investigated through their independent calling searches/dashboards;
historical reviews are never substituted for missing current caller evidence.

### Alternative-path investigations (1.14)

Use **Compare alternative paths** on an object's chosen graph witness, a captured
relationship, an In-use Content witness, or an affected-object witness in Removal
Impact. Select **Find alternative paths** to compare the same ordered endpoints
using the full cached adjacency, independently of relationship display filters.
The original witness is retained separately; it is never silently replaced.

Review Library adds a **Dependency paths** tab. Choose the direction and an exact
other endpoint from the paginated, searchable visible catalog. This is a new
investigation, not a change to the saved stage, note, assignee or evidence baseline.
Historical/missing identities cannot establish a current path.

The comparison displays the original witness (if reconstructible within 32 hops)
and up to three alternatives. Each path preserves exact directed edge IDs, the
weakest captured relationship confidence, potential applicability, source
locations and its own caller/app/query/conjunction context. Alternatives prefer
shared captured callers, then static/app-only context, then uncertain categories;
within a category they use hop count and exact edge-ID order. This is a display
preference, not a universal strength ranking or proof of runtime execution.

The **Path to inspect** buttons keep the original and up to three alternatives
visible together. The selected button has a pressed state for keyboard and
screen-reader use. Inspect readable ordered hops and endpoint drill-through;
raw edge-sequence identity is available under **Inspect exact path identity**.
In Explorer, **Focus selected path in map** isolates its exact objects and
connectors without changing the center or filters. **Return to map** restores
the preceding pages, expansion and camera. Wider paths may require horizontal
panning; the ordered hop list remains available before focusing.

Search is bounded to six hops, 20,000 edge preparation/visits, 2,048 queued states
and 64 completed candidate paths. Within-path cycles and outbound app containment
are not searched. Parallel references remain separate by exact identity. Missing,
unresolved or ambiguous identities and depth/work/state/candidate/context limits
are explicit uncertainty. These are not every possible path or a globally best
path. No returned alternative does not prove absence or safe removal.

**Export path investigation JSON/CSV** exports every displayed path, exact hop
evidence and all search ceilings/diagnostics, regardless of which path is selected.
Zero-path exports retain scope and limitations. These dedicated files are bounded
investigations, not the full dependency report. Existing full relationship,
required-content and impact exports keep their original membership and semantics.
No new scan, customer expression execution or source permissions are required.
Decisions, baselines, coverage policy, scores and removal blockers are unchanged.

### Context-aware witness paths (1.12)

Individual relationships may be supported by different apps, searches or
dashboard panels. The new **Inspect path context** details check whether one
chosen directed witness shares their captured context; they do not treat the
union of independent receipts as one query.

| Label | Meaning |
| --- | --- |
| Shared captured caller across scoped hops | At least one identical caller/app/query/conjunction receipt survives all supported scoped-hop constraints in this witness. It does not prove execution or full query semantics. |
| App context only | Scoped hops share a captured invoking app, but one consistent query is not established. |
| No shared captured context | The captured app/query evidence does not share one context along this witness. A context switch or other unverified path may still exist; the dependency is not declared impossible. |
| Path context unverified | Old, missing, unresolved, reusable-invocation or unsupported scope evidence prevents a stronger annotation. |
| Path context check bounded | An explicit annotation ceiling was reached. Dependencies and blockers remain included. |
| Static path — no scoped caller check | This witness contains no scoped field/props evidence to reconcile. Ordinary lexical links are not runtime traces. |

In **Dependency Explorer**, expand a branch, then open an object's **Full
context** to inspect its one ordered inbound/outbound witness relative to the
graph center. Relationship details and filtered relationship exports annotate
one directed edge at a time; grouped arrows never combine callers. In **In-use
Content**, select an included object and inspect its shortest chosen witness.
**Removal impact** annotates each chosen affected-object path in source-to-target
order, independently of relationship-view filters. Choose **Inspect witness
context** on an affected row for full-width details; closing returns keyboard
focus to the affected-object list. CSV and JSON retain the same
context, uncertain-hop endpoint links/IDs and common caller receipts.

Only explicitly fixed-app evidence constrains the app intersection. Owning-app
metadata on an unverified reusable invocation is not a fixed runtime app and
cannot establish an app mismatch. App-only evidence is not promoted to one query. Reusable/unknown invocation,
unsupported pattern/default interpretation and unresolved identities remain
unverified. Scope checks use existing receipts and supported literal metadata;
they never re-parse or execute customer searches, regexes or expressions on page
load. Exact selector locations keep separate searches/panels independent.

Checks cap 32 scoped hops, 32 apps and the existing 32 receipts per relationship,
with 32 KiB of detailed evidence per annotation, 1,000,000 bounded work units and
8 MiB of detailed annotation evidence per investigation. Up to eight uncertain
hop examples are presented. Reaching a limit bounds only the annotation, not
dependency membership. Full adjacency and other possible paths remain available;
a weaker first witness does not establish that every alternative is weak.

These annotations are derived from the cached graph. No new scan is required,
and no facts, coverage policy, review stage, note, assignee, baseline, retention
policy or journal is rewritten. Existing collection/freshness warnings still
apply. Neither shared context nor missing context establishes cleanup eligibility.

### Caller-supported cross-dimension paths (1.11)

A consumer scoped to a sourcetype can potentially use an earlier producer scoped
to a host or source. That relationship is now recorded only if one captured
Saved Search, Report, Alert or Dashboard query has a supported strict initial
conjunction selecting both scopes. Separate panels, OR/NOT/IN, grouping, macros,
subsearches, generated/rewritten fields and post-pipe filters cannot supply this
evidence. Source/sourcetype matches are case-sensitive; host matches are not.

In a producer relationship's details, **Scope compatibility** names the captured
conjunction basis and both declarations. Expand **Inspect supporting callers**
to filter or page through independent receipts. Each underlined caller link
opens that exact cached object in Dependency Explorer. The receipt includes its
app, original query location, declared selectors and selector locations—not the
full query, event data or a claim that the caller executed.

Existing extraction → alias → parallel calculated field → lookup restrictions
still apply. The caller app must see both declarations and the exact REPORT
transform binding; private or local shadows withhold guessed shared paths.
All links remain potential; precedence, field availability, activation, runtime
execution and hidden/external consumers remain unverified. No supporting caller
is not evidence that an object is unused.

CSV/JSON investigations and required-content/impact witnesses carry the same
compact receipts. Review Library keeps the original decision and captured
baseline; explore current relationships separately and re-review explicitly if
evidence changed. A new complete scan records `shared-static-v10` and
`props_callers=1.0.0`; older caches and v1–v9 reviews stay readable unchanged.
Settings explains work/visit/size ceilings and captured counts. Capped evidence
remains partial; zero counts are not a completeness claim.

The phase restriction follows Splunk's
[search-time operation sequence](https://help.splunk.com/en/splunk-enterprise/manage-knowledge-objects/knowledge-management-manual/10.2/get-started-with-knowledge-objects/the-sequence-of-search-time-operations).
The application records a conservative static possibility, not the outcome of
those operations on real events.

### Declared producer-domain compatibility (1.10)

A declared alias, calculated field or automatic lookup input may have an
earlier-phase producer in a compatible props domain. Open the relationship's
context to inspect **Scope compatibility**, its **Consumer** and **Producer**
scopes, exact namespace and output attribution. The basis is one of:

- Same literal event scope.
- Overlapping bounded declaration patterns (ASCII literal text, `*`, `...`).
- Captured shared default fallback.

These are static declaration possibilities, not observed events or proof a
particular field exists, a regex matches, a default wins or a declaration runs.
Source/sourcetype domains compare case-sensitively; host domains compare
ASCII-insensitively. Unlike ordinary case-insensitive SPL selector possibilities,
case-only source/sourcetype producer domains are disjoint. Field names themselves
remain case-sensitive.

No field-name join is made between unrelated host/source/sourcetype dimensions.
Private/local shadows and phase restrictions remain: no alias-to-alias,
calculated-to-calculated or lookup-output chain is inferred. Unknown inputs,
unsupported scopes and hidden configuration remain coverage gaps, not proof of
no dependency. Possible lower/default paths are never pruned as safe fallbacks.

The matcher keeps direct exact-scope indexes and limits candidate visits to
5,000/source and 100,000/scan, with 250 edges/source and 50,000/scan. Bounded
intersection processes at most 65,536 states/pair, two million work units/source
and 20 million/scan. Rejected candidates consume visits. Exhaustion stays partial;
no customer PCRE, SPL, EVAL, event samples or lookup rows are executed/read.
Cached page loads do not run the matcher or collect native configuration.

Settings shows the `props_domains: 1.0.0` scan marker and compatibility counts.
Old caches request a new complete scan; existing decisions and baselines do not
change. Export relationship JSON/CSV for the full compact scope receipt, and use
the required-content report for multi-hop witnesses. Library decisions can open
Explorer at the exact identity; no new review save is needed to investigate.
See the [#8 acceptance boundaries](STATIC_COVERAGE_ACCEPTANCE.md).

### Event types and tag bindings (1.3)

Run a **complete scan** after upgrading to 1.3.
An older snapshot requests that scan instead of inventing missing coverage.
Event Type identities include their app namespace. A Tag Binding is one specific
tag assignment to a native field/value stanza; it is not a single object shared
by every use of the tag's name. Scan reports distinguish native stanzas from the
assignment records produced from them.

Explorer retains literal equality/IN filters and their inclusion or exclusion
meaning, including field-qualified tag filters. **May** links are conditional:
disabled/unknown-state targets, encoded values, exported reusable definitions and
invoking-app context cannot establish a single proven runtime binding. Literal
tag-to-event-type declarations can be followed through the existing drill-down,
impact and required-content actions. Inspect full relationship context for source
locations and qualifications; exports retain the same identity and semantics.

Private definitions are excluded. Ambiguous namespaces, system inheritance,
wildcards, dynamic names, transformed-event contexts and encoded field values
remain explicit gaps. The app neither evaluates event classification nor silently
decodes a different target identity. No graph match is proof of execution; no
missing edge is proof of non-use. Inclusion and exclusion both matter when
assessing removal: a lost exclusion can broaden results if that binding applies.

Saved Library stages, notes, assignments, revisions and evidence baselines are
unchanged by scans. Moving from the earlier coverage policy to the expanded
policy can require **Needs re-review**; inspect the changes and explicitly reaffirm
only after investigation. Do not edit review KV rows to force a Current badge.

### Workflow actions and navigation menus

Version 1.6 adds two shared catalogs. Run a **complete scan** after upgrading;
older cached scans remain readable but do not contain this coverage. Settings
reports native entries separately from retained shared objects. Private/system
definitions and uncertain identities are not silently treated as shared content.

Select a **Navigation Menu** in Explorer. Literal `<view name>` and `<saved name>`
references identify configured views/reports in the exact app namespace. Explicit
`search_view` and saved-report rendering views are retained. Root-relative
`/app/<app>/<view>` links, optionally locale-prefixed, identify literal app/view
destinations; app-only links do not invent a landing view. Same-name views in
other apps are not substituted. Built-in/system inheritance or a missing shared
target stays unverified rather than being called a proven broken link.

Select a **Workflow Action** to inspect declared search/view/app targets.
Static search bodies use the existing lexical parser. A literal `search.app`
provides a search namespace; when absent or dynamic, the runtime invoking app is
unknown and owning-app references are not guessed. A field-token search template
is not partially interpreted as runnable SPL. Workflow field availability,
event-menu applicability and actual execution remain unverified.

Use **Relationships**, **Removal impact**, **Required content** and CSV/JSON to
follow the supported paths. Relationship evidence and source locations identify
the exact declaring attribute/menu position. These are configured interactions,
not observed clicks or executions, and do not manufacture activity roots.
External URLs, POST actions, query/fragment bodies, dynamic menu lists (`source`,
`match`), unknown/custom XML and runtime field tokens are not evaluated or fetched.
Raw XML, URLs/query values and workflow search bodies are not stored in the
inventory cache; only compact identities, fingerprints and relationship evidence
are retained.

Parsing is bounded to 1,048,576 source characters, 250 references per source, 1,000 menu
nodes and two nested collection levels. The whole scan permits 8,388,608 UTF-16 source
characters and 50,000 inspected interaction references; duplicates/unresolved
references still spend that budget. A ceiling produces an explicit gap, never
a claim of no dependencies. See [troubleshooting](TROUBLESHOOTING.md#workflow-or-navigation-targets-are-missing).

Version 1.6 introduced `shared-static-v5`. Existing decisions, notes, assignees, history
and v1–v4 baselines remain unchanged. Inspect expanded evidence before explicitly
reaffirming a review. Missing links or activity never establish removal eligibility.

The supported syntax follows Splunk's [navigation XML reference](https://dev.splunk.com/enterprise/reference/dashboardnav/)
and [workflow configuration reference](https://help.splunk.com/en/splunk-enterprise/administer/admin-manual/10.2/configuration-file-reference/10.2.0-configuration-file-reference/workflow_actions.conf),
with the deliberately narrower uncertainty and privacy limits above.

### Shared props precedence and inheritance

Run a new complete scan, select a props-backed object in **Dependency Explorer**
or **Review Library**, and open **Inspect shared props contexts** near the top of
its declared field details. Relationship-context dialogs show the same evidence
for participating props objects. Find an app/object, filter by binding status,
or page through contexts without issuing more native reads.

| Status | Interpretation |
| --- | --- |
| Local merged match | Native rule ownership and the merged exact-stanza value agree with the captured definition in this app. |
| Inherited merged match | Both native reads agree with a captured globally shared definition returned from another app. |
| Shadowed in this context | Both reads agree on a different captured shared binding. Follow **Returned binding** to investigate it. The original potential path remains as a possible fallback. |
| Unverified | A scope, access, snapshot, handler or budget limitation prevents this cross-check. Read the specific reason; do not interpret it as absence. |

The cross-check uses `nobody` plus the qualified app namespace. Rule-level ACL
and captured value/access digests must agree; a whole-stanza ACL, equal values in
two apps or an app-name ordering alone cannot establish attribute origin. Native
reads are observations, not an atomic configuration transaction or proof that
settings have activated in memory. No raw props value is cached or exported.
Captured fingerprints retain the app's existing configuration-normalization
policy; they do not assert byte-for-byte source-file equality or file-layer origin.

This resolves a bounded shared exact-stanza question, not every effective-props
question. Search-time app/user precedence differs from global indexing
precedence. Matching source, host and sourcetype stanzas can interact; the app
does not evaluate pattern/default scopes or turn unrelated positive selectors
into a proven event domain. Per-file local/default provenance, user/private and
system inheritance, field availability and execution remain unverified. See
Splunk's [configuration context rules](https://help.splunk.com/en/splunk-enterprise/administer/admin-manual/10.2/administer-splunk-enterprise-with-configuration-files/configuration-file-precedence)
and [within-props priority rules](https://help.splunk.com/en/splunk-enterprise/administer/admin-manual/10.2/administer-splunk-enterprise-with-configuration-files/attribute-precedence-within-a-single-props.conf-file).

Context checks are scan-time, deduplicated and bounded: complete scans inspect
at most 256 native attribute/app pairs (two GETs each, four workers, 90 seconds);
bounded scans use 32 pairs and 15 seconds. Each response is capped at 128 KiB,
each read at eight seconds, without hidden retries.
Calculated-field requests use a narrowly filtered native REST catalog, not an
event search job or an additional Web exposure. Candidate visits, stored
tasks and per-object/edge context rows also have explicit ceilings. Fixed caller
contexts are prioritized before reusable and own-app inspection. Budget-limited
contexts and truncated evidence remain unknown; there is no page-load crawl.

CSV/JSON retain compact observations in declared field facts and relationship
provenance, including required-content and removal-impact reports. They do not
remove shadowed dependencies or grant removal readiness. Version 1.7 introduced
`shared-static-v6`; v1–v5 decisions, notes, assignees, baselines and journals remain
unchanged. Changed context evidence can require explicit re-review.

### Bounded props patterns and defaults (1.9)

Run a new complete scan, then use the existing **Declared field lineage**,
**Inspect shared props contexts** and **Inspect cross-stanza order** disclosures
in Dependency Explorer, relationship dialogs or Review Library. The event-scope
label distinguishes literal scopes, bounded patterns, captured default fallbacks
and unsupported scopes. Viewing/filtering/exporting never saves a review or runs
another metadata scan.

Supported stanza patterns contain literal ASCII text, `*` (zero or more
non-separator characters) and `...` (zero or more arbitrary characters), and must
match the entire name. Dots outside `...` are literal. Matching uses a small
bounded algorithm, never a customer-supplied regular expression. Host matching
is ASCII-insensitive; source/sourcetype case-only possibilities remain unverified
for conditional ordering because ordinary SPL selectors are case-insensitive.
PCRE operators/classes/groups/modifiers, backslashes/Windows escapes, encoded or
non-ASCII scopes and patterns longer than 256 characters are unsupported, not
evidence of no dependency. Pattern selector values over 1,024 characters remain
budget-limited. See the [native props specification](https://help.splunk.com/en/splunk-enterprise/administer/admin-manual/10.2/configuration-file-reference/10.2.0-configuration-file-reference/props.conf).

A **may apply** path needs a positive exact original-event selector. Broad,
generated or runtime-expanded searches remain gaps; app containment is not a
caller witness. Only an actually captured shared `[default]` declaration adds a
potential default path. It is not proof that a default is effective, that an
uncaptured default is absent or that system/private defaults were inventoried.
Field-name producer joins are still exact-scope only; matching two pattern names
does not establish that their event domains overlap.

Existing native rule/merged-attribute checks now admit the bounded stanza subset,
with the same GET-only read/time/byte ceilings. Within a category, absent native
priority defaults to 100 for literals and 0 for patterns. A captured default is
below any specific matching stanza regardless of numeric priority. Same-attribute
comparisons still require one supported conjunction, verified native observations
and complete declared catalogs; every lower/default/shadowed path is retained.
This is conditional subset ordering, not full effective props or runtime proof.

Prefix/namespace indexes avoid inspecting every rule for every caller. Pattern
comparison has separate ceilings of 2,000,000 character cells per source and
20,000,000 per matcher per scan (field and automatic-lookup callers); conditional
cross-stanza comparison has its own 20,000,000-cell ceiling and five-second
deadline, alongside the existing candidate/edge ceilings. Failed
matches consume work. Exhaustion produces a coverage gap and blocks a highest
claim; `props_scope_*` counters expose supported/unsupported rule counts. The
scan marker `props_patterns: 1.0.0` distinguishes new evidence from old caches.
Impact, required-content, scan, Library and investigation CSV/JSON retain the
same compact scope/context evidence and limitations.

Version 1.9 introduced `shared-static-v8`; v1–v7 decisions, captured baselines and journals
are not rewritten. Expanded evidence can request **Needs re-review**. No pattern,
priority, default fallback or missing edge establishes safe removal.

### Conditional cross-stanza props order (1.8)

The original literal-only behavior below is extended in 1.9 by the bounded
pattern/default contract above; unsupported/runtime scopes remain unverified.

Run a new complete scan, then expand **Inspect cross-stanza order** in a
props-backed object's details or an original-event relationship. The same
disclosure is available in Review Library without saving or changing a decision.
Search by caller, app, attribute or selector; filter status, page through four
contexts at a time, and follow the caller or a higher captured binding.

The comparison is deliberately narrow: the same exact native attribute, a
qualified shared app context, and one supported initial-search conjunction of
literal original-event selectors. It never joins independent OR branches,
subsearches, dashboard queries, post-process searches or runtime macro expansions.
Patterns, escaped literals, grouping, IN/NOT, conflicting selectors and
non-ASCII/case-ambiguous matches remain unverified. Separate source queries retain
separate locations. The broader **may apply** graph is not reduced to this subset.

| Status | Interpretation |
| --- | --- |
| Highest captured precedence (conditional) | Highest in this compared literal subset, if the recorded scopes match the same event. Not a full effective-props winner. |
| Lower captured precedence (possible fallback) | Another compared binding takes precedence under the same condition. The original path remains because removing an override can expose it. |
| Unverified | No supported comparison, only one distinct stanza, incomplete/changed/denied metadata, case ambiguity or a safety ceiling prevents ordering. Never proof of absence. |

For a shared attribute, source-category settings precede host, then sourcetype.
Within a category, numeric stanza priority is considered before ASCII name
ordering; priority cannot reverse different categories. The app uses native merged
priority metadata, or the documented literal default of 100 when that setting is
absent. Unsupported priority values remain unknown. Numeric evidence is shown
when a within-category comparison uses it. See the
[props specification](https://help.splunk.com/en/splunk-enterprise/administer/admin-manual/10.2/configuration-file-reference/10.2.0-configuration-file-reference/props.conf)
and [precedence rules](https://help.splunk.com/en/splunk-enterprise/administer/admin-manual/10.2/administer-splunk-enterprise-with-configuration-files/attribute-precedence-within-a-single-props.conf-file).

Different attribute names—even ones declaring the same output field—are not
treated as competing settings. Same-stanza app shadowing remains a separate
observation. No relationship, confidence, removal blocker or usage root is removed
or upgraded by an ordering result. This is not event matching, field availability,
runtime activation, source-file origin, private/system inheritance, pattern/default
precedence, sourcetype rewriting or execution evidence.

Checks reuse the existing native reads and remain scan-only. The comparison
ceiling is 100,000 indexed work items, 10,000 groups, 16 members per group and
five seconds. Compact projections are capped at 32 rows/32 KiB per object or
relationship and 50,000 stored projections overall. Strict parsing considers at
most 512 initial-clause tokens, 250 dashboard query contexts and 50,000 retained
scan scopes. Unsupported or omitted contexts remain unknown; navigation and
filtering do not launch new native reads. Check `props_cross_stanza_*` diagnostics
in the scan report. CSV/JSON retain the same identities, selectors, priorities,
source locations, compared members and qualifications.

Version 1.8 introduced `shared-static-v7`. Earlier v1–v6 baselines, stages, notes,
assignees and journals stay unchanged. New evidence can request explicit re-review;
no scan reaffirms a decision or approves removal.

### Declared field lineage

Run a complete scan after upgrading to 1.4 to collect output
attribution; earlier field inventories remain readable. Explorer can select **Field
Extraction**, **Field Alias**, **Calculated Field** and **Field Transform** objects
using their exact native name and app namespace. Use **Selected object** for the
declared scope, inputs/outputs, processing phase, AS/ASNEW assignments, ordered
REPORT targets and native source location. Long field lists expand through a
keyboard-accessible Splunk disclosure. Review Library shows the same facts under
**Object & usage details**, without changing a saved decision.

REPORT references retain every one-based list position, including repeated
targets. Potential input paths connect compatible exact event scopes and visible
namespaces: extraction → alias → calculated → lookup. Calculated EVAL definitions
run in parallel; the app does not invent calculated-to-calculated or alias-to-
alias chains. Attributable transform outputs can identify a possible REPORT producer.
Supported inline named captures also identify possible extraction producers;
customer regex is never compiled or executed. Constants have a known
output but no invented input field. Unsupported expressions retain the output
identity and an explicit input-lineage gap.

**May apply** links from positive exact original-event selectors identify possible
scope callers, not proven output-field consumption. Negative/wildcard selectors,
transformed or post-process event streams, and reusable owning-app assumptions do
not create these links. Exported definitions can have multiple possible invoking
app contexts; private shadows, missing metadata, duplicate targets and omitted
system inheritance remain unverified rather than proven broken references.

Open graph **Details** for the matched field names, phases, transform provenance,
REPORT positions and namespace qualification. Required-content and removal-impact
paths retain their weakest confidence and remain conditional through subsequent
hops. CSV/JSON include compact declared facts and field provenance. No expression
body, regex, lookup row or customer field value is included as lineage evidence.
An empty output list means the supported decoder did not establish names—not that
the definition produces nothing. No path or missing path approves removal.

Version 1.4 introduced `shared-static-v4`; earlier v1/v2/v3 reviews remain readable
and unchanged. Investigate the expanded coverage before explicitly reaffirming a
decision. Full props precedence, cross-scope interactions, regex matching, effective
values, dynamic expressions and runtime execution are not established.

In 1.4, **Output attribution** identifies supported
inline/transform named captures, literal FORMAT capture mappings or DELIMS/FIELDS
declarations. Expand **Output declaration locations** to see each field,
one-based capture number and zero-based UTF-16 position in the native attribute.
Graph relationship details offer the matching producer declaration and identity.
These positions help an operator verify the source configuration separately;
the app neither retains the pattern nor claims that it compiles or matches.

Inline `in <field>` clauses retain the declared input but do not create guessed
same-phase extraction chains. Transform capture mappings require recognized group
numbering and key-cleaning-safe names (or explicit CLEAN_KEYS opt-out). Literal
FORMAT/FIELDS names without unambiguous attribution stay visible as facts but
do not create producer links. Dynamic output names, unsupported regex constructs,
index-time/routing attributes and competing mechanisms remain qualified gaps.
Run a new complete scan after upgrading; old cached facts are not silently
reinterpreted and existing decisions/history are not rewritten.

### Automatic lookups and implicit props

After upgrading to 1.2, run a **complete scan**. In Explorer, use **Find center
object** to search for a props rule and choose its **Automatic Lookup** entry
under **Selected object**. Its name identifies the stanza and
`LOOKUP-*` class; the app namespace is part of its identity. Follow its configured
lookup definition and backing file, or inspect inbound possible callers. You can
also start at a search/dashboard or lookup and follow the chain in either
direction. Use **Assess removal impact**, **Required content report**, or the
existing review actions at the top of the selected object.

“May apply” means a positive exact sourcetype, host or source event selector
matches a visible rule. It does **not** mean Splunk executed the rule: confirm
input fields, props precedence, sourcetype renames and the invoking app. An
exported rule can have several potential lookup-definition bindings in different
apps. Pattern stanzas, broad searches, macro/data-model caller context, other
props families and private/hidden configuration remain gaps. No match is not
proof of non-use. The app never runs the inventoried search to establish a match.

The new catalog uses existing read permissions. A denied or truncated collector
is not an empty catalog and cannot replace an established complete baseline.
Matching is also bounded to 250 inferred links per source and 50,000 per scan;
omitted possibilities are disclosed in diagnostics. The map retains its normal
grouping, render budget and evidence-table pagination.

Potential status follows every hop of a chosen report/impact path, including
the final lookup file. Details say **Potential implicit dependency** or
**Potential implicit path**; CSV includes an explicit potential-path column and
JSON retains relations, confidence and coverage. This does not turn a potential
caller into observed usage or a removal recommendation.

Existing review decisions are not changed. New rules, configuration or neighbors
can make their evidence need re-review; inspect **Changes since review** and
reaffirm explicitly only after investigation. Do not delete or edit review KV
records to force a Current badge. Automatic rules and lookup inbound coverage
remain partial where implicit applicability is not established.

### Visual navigation (1.13)

These visualization controls are available in 1.13.0 build 107. They change
presentation and navigation, not dependency evidence or review decisions.

Regular relationship boxes name their displayed **source → target**. Hover one or move
keyboard focus to it to emphasize the exact arrow and both endpoint cards. The
context line also names the connection; selecting full context keeps that
association until the dialog closes. Object hover/focus highlights its displayed
connections instead. Names that exceed the box still have their complete text
in the quick preview and selectable Details dialog. Grouped arrows refer to the
displayed group, with individual original endpoints retained in full context.
A loop on a grouped card can represent references between different members,
not a self-reference by one object. Open context and focus the exact endpoints
before interpreting it as a cycle.

**Expand all** reveals groups and follows matching branches within the displayed
three-hop / 60-card limits; it is not an unbounded traversal of the environment.
Unrevealed group members remain grouped. **Collapse all** restores the direct
neighborhood and grouped view. **Expand branch / Collapse branch** applies at the
selected card. A shared object can remain through another expanded branch;
cycles reuse one card. Group cards retain **Show up to 12 more** and, while a
partially revealed group remains, **Collapse group**. Full relationship reports
and exports remain the route to objects outside these display limits. If the
20,000-visit expansion budget is reached, narrow filters or center on a branch;
this display limit is not a coverage or absence conclusion.

The map adapts to available height and width, not just the number of neighbors.
Crowded hop columns show a bounded page of cards plus a counted continuation
group. **Previous / Next** on that group browse object cards without changing the
center. Continuation Details lists every off-page member; a page is a display
choice, not a dependency-coverage boundary. At very small sizes, use Details,
zoom out or enlarge the workspace. Larger windows can show more cards per hop.

**Browse connections** searches the exact captured references in the expanded
map scope by endpoint, relationship or evidence, in pages of 25. Choose
**Focus both endpoints** to put an exact source and target together in a readable
view, even if they are in a large group or another page. **Return to map** restores
its pages, expansion, zoom and pan. The original center, filters, reports and
review decisions do not change. This browser covers the bounded map scope;
the relationship table/exports remain the complete filtered direct report.

Smaller overview cards are used below 100% zoom or when the viewport is crowded;
otherwise the map uses detailed cards. Connected parents guide stable ordering.
Dense connection lanes use shorter boxes with complete endpoints in their
accessible names, preview and Details. If more lanes would overfill the viewport,
the map explicitly counts undrawn connections; Browse connections still exposes
every captured reference in its scope. Zoom never changes evidence. **Fit graph**
respects the 60% minimum; wide multi-hop maps can still require horizontal panning.
**Fit selection** returns to a visible selected object, or focuses a captured
connection when that object is off-page.

Use a desktop-sized browser for investigations. A very narrow embedded pane
can be smaller than Splunk's own navigation and cannot fit both endpoint cards
at the minimum zoom. Enlarge the pane or open a wider browser; the graph's
full-window control uses the current browser viewport, not a new browser window.

**Full screen graph** expands the graph to a focused full-window workspace, not
the operating system's exclusive browser-fullscreen mode. Grouping, branches,
zoom and pan survive entry/exit; visible pages adapt to the larger viewport.
**Exit full screen**, the close control or Escape
returns to the normal page and restores focus. If Details is open, the first
Escape closes only Details; a second exits the full-window workspace. All controls
use native Splunk themes and make no scan, review save or customer-content write.

The **Relationships** map puts incoming links on the left and outgoing links on
the right. A link is not proof of usage. Inspect a card to update its details
without changing the center. Use
**Center on this object** or table **Drill in** to continue the path. High-degree
relationships group by app or type; expand groups in batches of twelve or
choose individual objects. Zoom, fit the center, and scroll/keyboard-pan inside
the contained map. The map discloses represented and omitted counts; the
paginated evidence table and full filtered exports remain available. The object
finder shows up to 40 matches at a time; refine its search to find other objects.
Filters and the reset action remain available even when a group is empty.

Detailed graph cards wrap names across three lines and reserve a separate area for status
and actions. Hover or keyboard-focus a name for its full name, type and app.
**Details** opens the complete object context without moving the graph center;
group Details lists individual members in pages of 25. **Inspect object** opens
the existing full-width investigation workspace.

Relationship labels wrap in reserved lanes between cards, above the connector
graphics. Hover or focus a label for its endpoints and full relationship names,
or click/press Enter for **Relationship context**: complete endpoint identities,
weakest confidence, potential/configured explanation, evidence and source
locations. An arrow representing multiple relation types shows **+N more**;
grouped arrows retain every underlying reference, paginated 25 at a time in the
dialog. Escape or **Close context** returns keyboard focus to the invoking
control. Only one quick preview is shown at a time; graph previews close while
full context is open so they cannot cover the dialog. Opening or closing context changes no filters, graph center, saved
decisions or customer objects.

A supplied object link never falls back to another graph center. While inventory
loads its exact identity is retained. If the object is outside the center group,
**Show requested object** broadens that group explicitly. If it is unavailable,
the page keeps the identity visible and disables center-specific investigation
actions until a valid center is chosen. Missing inventory is not proof of deletion.
Links from Candidates, Library, and Ownership carry their originating scan ID;
a notice identifies when Explorer is using a different inventory snapshot.
Related-object filters never silently change a requested center.

The map and evidence tables use the full workspace width. Inspecting a graph
card name or an object in the relationship table opens **Selected object**, with its identity and actions at
the top. **Review decision** applies to that inspected object; its title names
the object explicitly. **Review center object** instead selects the graph center
for review. Switching tabs preserves an in-progress review draft.

**Export investigation** separates filtered relationship CSV/JSON from the full,
unfiltered removal-impact CSV/JSON. View filters never reduce impact calculations.

### Impact of removal

Use **Assess removal impact** from a selected Candidate or Library review to
go directly to readiness. In Explorer, the **Removal impact** tab assesses the
object being inspected, even if the relationship map remains centered on a
different object. Check the named target, readiness verdict, and suggested
check before opening the wider evidence. **Filter relationships** changes the
map and relationship report only; it never narrows removal impact. Use
**Show additional views** for supplemental evidence tabs.

In the **Removal impact** tab, **Impact of removal** analyzes the complete
unfiltered relationship snapshot even when the visible graph is filtered. Its
depth control follows known dependents for one, two, three, or five hops.

The simulation reports:

- direct consumers whose captured reference would be broken;
- indirect consumers reachable through a cascading dependency path;
- affected app namespaces and protected or unresolved blockers;
- the exact path, relation, confidence, evidence, and likely outcome for every
  affected object;
- dependencies that may have no other known consumer after the selected object
  is retired; and
- an ordered validation, owner-confirmation, remediation, rollback, controlled
  change, and post-change verification plan.

Impact readiness is intentionally conservative. Protected content,
retain/blocked review decisions, partial scans, collector warnings, unresolved
targets, traversal limits, known direct dependents, observed recent activity,
and absent or incomplete current usage windows prevent an eligible result. Even
an eligible result means only that captured graph and observation prerequisites
are satisfied; it is not authorization or proof of safety.
For types without direct activity evidence, such as macros, check callers,
downstream usage and the owner. A **Confirmed eligible** decision and note
record human judgment. They cannot satisfy the measured-usage prerequisite.

Use the impact CSV for an affected-object register and the JSON report for the
complete analysis, consequences, caveats, follow-ups, and recommended sequence.
The application never performs the removal.

The **Changes since review** tab compares the selected object's full captured
direct neighborhood with its explicitly saved evidence baseline. Definition,
owner/sharing/ACL, relationship confidence, and adjacent-object configuration
changes are explained independently of graph filters. Filter center or related
groups by review-evidence status to focus an investigation. Drill from changed
relationships into the current object; unavailable targets cannot be centered.
Impact calculations continue to use the full current graph, not the change list.

## Review Library

The Review Library is durable app-local workflow state:

- **Triage** — saved for initial review and prioritization.
- **Investigating** — dependency, usage, or ownership evidence is under review.
- **Awaiting owner** — an owner or subject-matter expert must confirm intent.
- **Confirmed eligible** — evidence supports eligibility for a separate future
  cleanup process.
- **Retain** — the object was reviewed and should remain.
- **Blocked** — missing evidence, policy, or a dependency prevents a decision.

Select a record to open its full-width workspace. **Explore dependencies** and
**View candidate evidence** sit beside the object title. **Review decision** is
the default tab; **Evidence & changes**, **Object & usage details**, and
**Revision history** keep supporting material readable without a narrow sidebar
or an independent scrolling pane. Back/Previous/Next retain the list's filters.
Exports clearly distinguish the filtered Library from the selected review.

Review records retain an object identity snapshot and scan provenance even if
the object is not visible in the latest scan. Creating a review snapshots the
current usage coverage, observation count, last-observed time, and usage-run
identifier. Later note/stage edits retain those original at-review facts.
**Archive library record** asks for confirmation and archives only the active app-local entry. Select
**Archived** or **All** in the Library state filter to inspect it and restore the
preserved decision. Customer content is never archived or removed by this action.

### App-wide retention policies

Expand **App-wide retention policies** in the Library list. Only a Content Hygiene
operator or administrator can manage them; viewers and reviewers can inspect and
export the same app-local policy history. Policies do not edit individual stages,
notes, assignees, original at-review facts, evidence baselines or revision history.

1. Choose an exact app namespace and select **Preview app policy**.
2. Inspect its app identity, current visible shared-object count, preview scan,
   conflicts and full-scope preview export. The App object itself is included.
3. Choose Active, record the reason and explicitly confirm that this includes
   **current and future shared objects** in that exact namespace.
4. Select **Confirm policy revision**. This appends an attributable policy
   revision; it does not bulk-create individual Retain reviews.

An active policy is an additional protective reason. **Confirmed eligible** remains
visible as the individual's decision, but cannot override policy retention.
Candidates can filter by policy state or policy/individual-decision conflict.
Explorer impact blocks planning for policy-protected or unverifiable scope, without
inflating the dependency-impact score or calling it observed activity. Required
content and CSV/JSON preserve the separate policy reason and revision identity.

Scope binds the exact logical app identity and its returned configuration/ACL
fingerprint from a complete preview scan. Newly discovered shared objects in that
unchanged app acquire policy protection, not fabricated review decisions. Changed
app metadata/ACL or missing app identity requires explicit scope reconfirmation;
it remains a cleanup blocker, not proof of verified policy roots. Private content
and unseen objects are not enumerated. Renamed/different app IDs never inherit a
policy. Native metadata may not distinguish a same-name reinstall, so review that
case explicitly. Retention does not prove activity or complete dependency coverage.

**Review or change policy** can append Disabled or Archived without erasing earlier
revisions, even if the app is missing. Neither state applies policy retention.
Reactivation requires a current complete preview and renewed confirmation. Policy
lists and history are paginated; history exports include all accepted loaded
journal revisions, not only the visible page. The journal has a 10,000-revision
safety capacity; preserve/export/back it up and involve the administrator before
that limit. Do not prune individual revisions.

If another operator saves first, the policy draft remains visible. Reload saved
history, compare the accepted revision, explicitly use it as the new draft base,
and confirm again. Saves are never silently merged or automatically retried.
Unavailable or invalid policy history means **unknown**, not “unprotected.”

### Concurrent edits and history

Switching evidence/history tabs keeps your draft in place. Changing objects,
following an investigation link, or leaving the app asks you to keep editing or
explicitly discard unsaved changes. Nothing is automatically saved or merged.
Browser reload/close uses the browser's own unsaved-change prompt. Save form
edits before capturing/reaffirming evidence or archiving the record.

Each editor starts from the revision it loaded. If someone saves first, your
draft is retained and Save is blocked. Select **Compare with latest saved review**,
read the saved stage/note/assignee alongside your draft, then either use the saved
values or select **Save reconciled draft**. A later collision repeats this check;
there is no blind overwrite option. An uncertain network response must be
reloaded before retrying.

**Show saved revisions** loads revision history on demand. **Load older
revisions** fetches another page. History exports contain only loaded revisions,
not an implied full archive. New revision names and timestamps are recorded by
the authenticated server coordinator; this is application history, not a
tamper-proof audit. Legacy records are retained
separately and their first new edit starts journal history.

### What changed since I reviewed this?

The saved stage is your decision; **Review evidence** is a separate derived status:

- **Current** — a recent comparable scan has complete supported shared static coverage and its
  returned configuration, access, and parsed direct relationships match the
  evidence baseline. This is not live verification or permission to remove.
- **Needs re-review** — a known configuration, access, coverage, relationship,
  adjacent-object, or attributable-usage change warrants investigation. Any
  remaining coverage limits are also shown.
- **Cannot verify** — the object is no longer observed, no supported baseline
  exists, fingerprints are unavailable, or coverage/freshness cannot establish
  validity. No longer observed does not mean deleted.

Use the Library evidence-status filter or its summary buttons to work through
these groups. CSV/JSON exports include status, reasons, limits, and scan provenance.
The change panel offers its own filtered CSV and full evidence JSON exports.
Tables are paginated; exports include all matching rows, not just the visible page.

The coverage panel separates returned configuration, returned ACL, outbound
references, and potential inbound references. Read the reason and possible-source
examples for each partial or unavailable dimension. Open a possible source to
investigate it; it is not automatically a confirmed dependency. Dynamic names,
default index scope, unknown runtime commands, private sources, or unmodeled
external callers can leave a dimension partial. Library/Explorer exports retain
the policy and coverage details. A supported object can be Current even when an
unrelated part of the full scan is partial; removal-impact planning still retains
all of its broader blockers.

New records capture a recent fingerprint when available. Existing reviews are
never silently migrated to Current. After reviewing the evidence, save any form
edits, then choose **Capture review evidence** or **Reaffirm review evidence**.
This explicit action retains the saved stage, note, assignee, original at-review
facts, and first-capture history. Reaffirming partial evidence does not make its
coverage complete. A changed/unverifiable confirmation cannot satisfy removal
planning prerequisites. Retain/blocked decisions remain blockers regardless of
evidence status.

Configuration fingerprints are hashes, not raw definitions. Runtime counters,
collection times, scan IDs, JSON property ordering, and ACL role ordering do not
invalidate a review. The complete direct adjacency is fingerprinted; durable
manifests retain at most 200 relationship rows per object. If a neighborhood is
larger, the app can detect a changed full fingerprint but explicitly limits exact
row comparisons rather than inventing added/lost relationships. First and recent
prior baselines survive rolling inventory retention.

These checks cover only returned configuration and supported parsed references.
Lookup contents, external callers, filesystem scripts, and unsupported dynamic
references need separate investigation. Run a complete scan after upgrading to
establish fingerprints; old scans remain readable but cannot verify new reviews.

## Ownership

Use the saved inventory to find owners listed or marked locked at scan time,
unmatched owner names and unknown metadata. **Owner checks** includes objects
whose named owner the scan did not return. Check directory visibility and
scan coverage before concluding an owner is missing. A lock is not a disabled
account. For a fresh check, open [User Activity](#account-investigation-1290).
Global or app sharing is not automatically an ownership
defect.

## Reporting

Overview, candidates, dependency relationships, review records, ownership, and
scan status expose CSV and/or JSON export controls. Exports are generated in
the browser from the selected evidence. Scope varies by export: for example,
the unresolved queue can export an entire app and scan or one selected target.
Live account comparisons and named activity are not included. Candidate,
dependency, review, environment, and scan exports include applicable usage
coverage and observations. Review exported files before sharing because object
names, apps, owners, notes, and evidence may be sensitive.
Object evidence exports include validity and observation-window provenance.
CSV strings that could execute as spreadsheet formulas are neutralized; JSON
retains original strings.
