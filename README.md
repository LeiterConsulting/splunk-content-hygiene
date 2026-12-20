# Content Hygiene

![Content Hygiene](docs/images/content-hygiene.svg)

[![Latest release](https://img.shields.io/github/v/release/LeiterConsulting/splunk-content-hygiene)](https://github.com/LeiterConsulting/splunk-content-hygiene/releases/latest)
[![CI](https://github.com/LeiterConsulting/splunk-content-hygiene/actions/workflows/ci.yml/badge.svg)](https://github.com/LeiterConsulting/splunk-content-hygiene/actions/workflows/ci.yml)

Content Hygiene helps Splunk Enterprise admins see **what depends on an object,
who has a read path to it, and which accounts appear in the logs**. It saves
inventory and review decisions in the app. It never deletes, disables,
reassigns, or rewrites customer content.

The [2.0 roadmap](docs/ROADMAP.md) starts with **Evidence Integrity**. A
gap in the logs or an ambiguous match means “unknown,”
not “unused.” A saved review decision never substitutes for a usage check.
An attempted job is not a successful run. A dashboard request is not proof
someone read it. Check the conclusion, the limits and the suggested next step
before planning a change.
See [how to interpret usage evidence](docs/USER_GUIDE.md#collect-usage-evidence).

## Start an investigation

**[1.37.0 (build 160)](https://github.com/LeiterConsulting/splunk-content-hygiene/releases/tag/v1.37.0) · Has anything started depending on an object I marked for cleanup?**

Open **Overview → My Investigations → Saved views & templates** and use
[Decisions at risk](docs/USER_GUIDE.md#decisions-at-risk) for one app.
Check which confirmations have a newly observed caller and which need
better evidence. The saved decision stays yours to change.

**[1.36.0 (build 159)](https://github.com/LeiterConsulting/splunk-content-hygiene/releases/tag/v1.36.0) · Which broken references changed?**

Open **Overview → My Investigations → Saved views & templates**, choose
**Broken references**, select **Use template**, pick one app
and [compare two retained full scans](docs/USER_GUIDE.md#broken-reference-changes).
Follow each missing target into Explorer for that exact scan. The comparison
separates repeated findings from differences that the evidence cannot verify.

**[1.35.0 (build 158)](https://github.com/LeiterConsulting/splunk-content-hygiene/releases/tag/v1.35.0) · Repeat a check without saving its results**

Open **Overview → My Investigations** to choose a template, or save filters
from Environment Health, Content Optimization, Dependency & Impact or
Governance & Progress. [Saved investigations](docs/USER_GUIDE.md#saved-investigations)
reopen on current saved evidence without running a scan or fetching named activity.

**[1.34.0 (build 157)](https://github.com/LeiterConsulting/splunk-content-hygiene/releases/tag/v1.34.0) · Which reviews need attention?**
Open **Overview → [Governance & Progress](docs/USER_GUIDE.md#governance--progress)**
and choose one app. Follow outstanding work to the exact candidate or review.
Compare two saved scans separately to check what changed. A decision in
Content Hygiene is not a change to a Splunk object.

**Also in 1.34.0 · Is dashboard use changing?**
In **Overview → User Activity**, load one app and expand
**[Dashboard use](docs/USER_GUIDE.md#is-dashboard-use-changing)**.
Compare two equal periods or see why the available evidence cannot support
a trend. The comparison uses the same live read and saves no named activity.

**[1.33.0 (build 155)](https://github.com/LeiterConsulting/splunk-content-hygiene/releases/tag/v1.33.0) · Optional agent investigations**
[Connect Content Hygiene to Splunk MCP Server](docs/MCP.md) to check the
saved inventory baseline, find shared objects and follow direct dependencies.
Off by default. Agents only receive results within the approved apps and
the caller's current visibility. No named activity or review notes are returned.
Operators can check local access in **Settings & Scan Status**.

**Also in 1.33.0 · What could change if a role went away?**
In **Overview → User Activity**, load one app, group by **Current role**,
choose a role and select **[Investigate role impact](docs/USER_GUIDE.md#role-change-impact-1320)**.
Start from accounts or objects. See which read paths have alternatives,
which may depend on the role and which cannot be verified. The comparison
changes no permissions and cannot certify that a role is safe to remove.

**Available since [1.31.0 (build 149)](https://github.com/LeiterConsulting/splunk-content-hygiene/releases/tag/v1.31.0): What could stop working if an account is retired?**
In **Overview → User Activity**, load one app, choose an account and select
**[Check retirement impact](docs/USER_GUIDE.md#ownership-continuity-1310)**.
Start with enabled schedules, then inspect dashboards and searches that
depend on the account's shared objects. Observed use is across accounts.
The check never reassigns content or certifies that retirement is safe.

**Available since [1.30.0 (build 148)](https://github.com/LeiterConsulting/splunk-content-hygiene/releases/tag/v1.30.0):** In **Overview → User Activity**, choose
one app, select **Load activity** and group by **Current role**. Inspect
[direct assignments and role imports](docs/USER_GUIDE.md#role-activity-1300),
even when there are no matching observations. Open an account or follow an
object into Explorer. Today's assignments don't prove which role enabled a job.

**Available since [1.29.0 (build 147)](https://github.com/LeiterConsulting/splunk-content-hygiene/releases/tag/v1.29.0):** In **Overview → User Activity**, select
one to three apps and choose **Load activity**. Investigate a visible account,
saved owner or observed name. Compare the last reported login, lock flag and
current roles with owned objects, scheduled work and weekly observations.
The [account investigation](docs/USER_GUIDE.md#account-investigation-1290)
works even when no activity was verified. No named results are saved.

**Available since [1.28.0 (build 145)](https://github.com/LeiterConsulting/splunk-content-hygiene/releases/tag/v1.28.0):**
In **Dependency Explorer → Removal impact → [Access & Entitlements](docs/USER_GUIDE.md#access-and-entitlements)**,
select **Compare access** on a shared dashboard, report, alert or saved search.
Compare current read paths with 30, 90 or 180 days of direct observations.
Follow inherited grants under **Read rules and role paths**. A read path does
not prove login, execution or access to the underlying data.

Choose a [saved-evidence perspective](docs/USER_GUIDE.md#investigation-perspectives)
in **Overview** or inside one app. **Environment Health** flags issues to
investigate, **Content Optimization** shows cleanup candidates, and
**Dependency & Impact** lets you check what a change could affect. All three
use the same saved evidence. Open an object in Explorer and press **Back**
once to return to your filters and results page.

| What do you want to know? | Where to start |
| --- | --- |
| Which decisions still need attention? | Choose one app in **Overview → [Governance & Progress](docs/USER_GUIDE.md#governance--progress)**. Use **Show** to check [new dependents after a review](docs/USER_GUIDE.md#decisions-at-risk), blocked items, changed evidence and policy conflicts. |
| Who has a read path today, and who was observed? | **Removal impact → [Access & Entitlements](docs/USER_GUIDE.md#access-and-entitlements)**. Compare current app and object grants with activity. A missing current path is not evidence of unauthorized use. |
| What might removal affect? | **Overview → Find an object**. Open it in **Dependency Explorer**, then select **Assess removal impact**. Authorized operators can check direct activity in **Who uses this?** and activity on dependents in **Observed downstream usage**. |
| Which unresolved references affect the most objects? | Open an app in **Overview → App inventory → Unresolved references**. Choose a retained full scan. Start **By reason**, or switch to **By target** to see repeated targets, affected sources, and exact references. |
| What does an account own or use? | In **Overview → [User Activity](docs/USER_GUIDE.md#user-activity)**, choose up to three apps. Compare weekly observations by account or current role. One app includes role imports; two or three use direct assignments only. [Account investigation](docs/USER_GUIDE.md#account-investigation-1290) adds directory details and shared ownership, even without observed activity. |
| Which accounts were observed using this app’s content? | Open **App inventory → Usage by user**. Select a 30-, 90-, or 180-day window and filter by current assigned role. Named evidence stays in the open panel. |
| What roles were recorded on a saved-search event? | Open **Removal impact → Who uses this?** and load activity. **Roles recorded at event time** uses matching structured audit records only. If those records can’t be verified, the panel says so. |
| What changed in an app? | Open **Review changes** and compare two retained full scans. Changes in scope or visibility can make evidence incomparable. |
| What content do we need to keep? | Use **In-use Content** for a bounded dependency footprint from activity and Retain evidence, or start from objects you select explicitly. |
| What have we already reviewed? | Use **Cleanup Candidates** to triage and **Review Library** to save or revisit a decision. The decision, its evidence freshness, and app-wide protection are separate. |

Most investigation views export CSV and JSON. In the unresolved-reference queue,
**Export unresolved queue** includes the whole app-and-scan queue; **Export
selected target** includes every reference for that target, even if the target
list is filtered or the source table is paginated. Selecting a source opens the
exact saved reference in Explorer. See the [user guide](docs/USER_GUIDE.md).

## Install

1. Download the archive and `SHA256SUMS` from the [latest GitHub release](https://github.com/LeiterConsulting/splunk-content-hygiene/releases/latest).
2. Verify them together with `shasum -a 256 -c SHA256SUMS`.
3. In Splunk Web, go to **Apps → Manage Apps → Install app from file**. For an
   upgrade, keep the existing app and its KV Store data.
4. As an administrator or operator, go to **Settings & Scan Status → Run quick
   scan**. Check warnings before selecting **Run full inventory scan**. Assign
   [app roles](docs/ADMINISTRATION.md#access-model) only to trusted users:
   shared metadata and review notes are visible to the hygiene audience.

The minimum is **Splunk Enterprise 10.2.5** on a standalone Linux x86-64 search
head with healthy KV Store. See [the validation matrix](docs/COMPATIBILITY.md#representative-runtime-matrix)
for Enterprise **10.2.8 and 10.4.4**, including the limits of live testing.
The minimum was qualified on earlier builds; 10.2.5 and 10.6 were not tested for 1.37.0.
See [installation and upgrades](docs/INSTALLATION.md) and the
[compatibility matrix](docs/COMPATIBILITY.md).

## Screenshots

The example below shows **Unresolved references → By target** in 1.20.0.
The workflow is still available in 1.37.0. The gallery omits screens that
can display named activity.

![By target: source evidence and scoped exports in Dark mode](docs/images/v1.20.0-unresolved-target-dark.jpg)

[See the screenshot gallery](docs/SCREENSHOTS.md) for Light/Dark captures of
the unresolved-reference workflow and earlier examples of the map, review
workflow, and required-content reports.

## Read the results conservatively

- Configured links, potential links, unresolved references, membership, and
  ownership are different. None alone proves that an object ran.
- A target missing from the saved evidence might still exist. Private, dynamic,
  runtime, and external consumers are not fully captured. An empty queue or
  missing activity is not proof of removal eligibility.
- Scans are explicit. The app stores inventory, aggregate usage evidence,
  review decisions and retention policies in its KV Store. It has no demo-data
  fallback. Plan capacity and backups for retained scans and review history.
- [Live activity panels](docs/USER_GUIDE.md#choose-an-activity-view) use the
  operator’s existing permissions and load only on request. Content Hygiene
  does not save or export named activity. Owners, reviewers and notes can
  still appear in reports.
- Review coordination requires a standalone POSIX search head. Splunk Cloud,
  search-head clustering, and Windows coordinated writes are outside the
  supported deployment scope.

## Documentation

- [User guide](docs/USER_GUIDE.md) · [Troubleshooting](docs/TROUBLESHOOTING.md) · [Support](SUPPORT.md)
- [Installation](docs/INSTALLATION.md) · [Administration](docs/ADMINISTRATION.md) · [Compatibility](docs/COMPATIBILITY.md)
- [Dependency coverage](docs/DEPENDENCY_COVERAGE.md) · [Architecture](docs/ARCHITECTURE.md) · [Data model](docs/DATA_MODEL.md)
- [Development](docs/DEVELOPMENT.md) · [Release process](docs/RELEASE.md) · [Branding](docs/BRANDING.md)
- [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [Security policy](SECURITY.md)

## Build from source

To run the [full validation](docs/DEVELOPMENT.md), use Node.js 22 or newer,
Yarn 1.22, Python 3.9 or newer and a supported `tar` command:

```bash
cd app
yarn install --frozen-lockfile
yarn validate
```

The verified archive is written to `app/dist/content_hygiene-<version>.tar.gz`.
For release preparation and checksum handling, see the [release process](docs/RELEASE.md).

## License

[MIT](LICENSE). Copyright © 2026 Leiter Consulting.
