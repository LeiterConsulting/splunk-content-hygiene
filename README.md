# Content Hygiene

![Content Hygiene](docs/images/content-hygiene.svg)

[![Latest release](https://img.shields.io/github/v/release/LeiterConsulting/splunk-content-hygiene)](https://github.com/LeiterConsulting/splunk-content-hygiene/releases/latest)
[![CI](https://github.com/LeiterConsulting/splunk-content-hygiene/actions/workflows/ci.yml/badge.svg)](https://github.com/LeiterConsulting/splunk-content-hygiene/actions/workflows/ci.yml)

Content Hygiene helps Splunk Enterprise admins answer: **What depends on
this object, what might break if it changes, and what do we still need to check?**
It inventories real Splunk metadata, keeps investigation and review decisions in
the app, and never deletes, disables, reassigns, or rewrites customer content.

The [2.0 roadmap](docs/ROADMAP.md) starts with **Evidence Integrity**. A
gap in the logs or an ambiguous match means “unknown,”
not “unused.” A saved review decision never substitutes for a usage check.
An attempted job is not a successful run. A dashboard request is not proof
someone read it. Check the conclusion, the limits and the suggested next step
before planning a change.
See [how to interpret usage evidence](docs/USER_GUIDE.md#collect-usage-evidence).

## Start an investigation

**New in 1.28.0:** In **Explorer → Removal impact → [Access & Entitlements](docs/USER_GUIDE.md#access-and-entitlements)**,
compare current read paths with recent activity for one shared dashboard,
report, alert or saved search. Follow inherited grants, see which accounts
appear in both sets and investigate gaps. This is not a test of login,
search execution or access to the underlying data.

In **Overview → [User Activity](docs/USER_GUIDE.md#user-activity)**,
authorized operators can investigate an account or current role across up to
three apps, compare weekly observations and open the exact object in Explorer.
Activity loads only on request. Back restores the apps and time window, not names.

Choose a [saved-evidence perspective](docs/USER_GUIDE.md#investigation-perspectives)
in **Overview** or inside one app. **Environment Health** flags issues to
investigate, **Content Optimization** shows cleanup candidates, and
**Dependency & Impact** lets you check what a change could affect. All three
use the same saved evidence. Open an object in Explorer and press **Back**
once to return to your filters and results page.

| What do you want to know? | Where to start |
| --- | --- |
| What might removal affect? | **Overview → Find an object**. Open it in **Dependency Explorer**, then select **Assess removal impact**. Authorized operators can check direct activity in **Who uses this?** and activity on dependents in **Observed downstream usage**. |
| Which unresolved references affect the most objects? | Open an app in **Overview → App inventory → Unresolved references**. Choose a retained full scan. Start **By reason**, or switch to **By target** to see repeated targets, affected sources, and exact references. |
| Which objects have activity for an account or current role? | In [User Activity](docs/USER_GUIDE.md#user-activity), choose up to three apps and a time window. Compare weekly observations and open the exact object in Explorer. |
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
head with healthy KV Store. **1.28.0 build 145** was tested on Enterprise
**10.2.8 and 10.4.4** in Light and Dark, including [Access & Entitlements](docs/COMPATIBILITY.md#1280-access-and-entitlements).
The minimum was qualified on earlier builds; 10.2.5 and 10.6 were not tested for 1.28.0.
See [installation and upgrades](docs/INSTALLATION.md) and the
[compatibility matrix](docs/COMPATIBILITY.md).

## Screenshots

![By target: source evidence and scoped exports in Dark mode](docs/images/v1.20.0-unresolved-target-dark.jpg)

[See the screenshot gallery](docs/SCREENSHOTS.md) for Light/Dark captures of
the unresolved-reference workflow and earlier examples of the map, review
workflow, and required-content reports. No named activity is pictured.

## Read the results conservatively

- Configured links, potential links, unresolved references, membership, and
  ownership are different. None alone proves that an object ran.
- A target missing from the saved evidence might still exist. Private, dynamic,
  runtime, and external consumers are not fully captured. An empty queue or
  missing activity is not proof of removal eligibility.
- Scans are explicit. Inventory, aggregate usage evidence, review decisions,
  and retention policies are stored in app-local KV Store. **User Activity**,
  **Usage by user** and **Who uses this?** do not save or export named activity. No production
  demo-data fallback is used. Plan KV capacity and backups for retained scans
  and review history.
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

Use Node.js 22 or newer and Yarn 1.22:

```bash
cd app
yarn install --frozen-lockfile
yarn validate
```

The verified archive is written to `app/dist/content_hygiene-<version>.tar.gz`.
For release preparation and checksum handling, see the [release process](docs/RELEASE.md).

## License

[MIT](LICENSE). Copyright © 2026 Leiter Consulting.
