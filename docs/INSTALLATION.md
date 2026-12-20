# Installation

## Compatibility

The support baseline is Splunk Enterprise **10.2.5 or later** on a standalone
Linux x86-64 search head with healthy KV Store. The minimum is a project support
boundary, not a claim that earlier patches lack a required feature. See the
[compatibility policy](COMPATIBILITY.md) for representative testing and how
maintenance releases are treated. The [runtime matrix](COMPATIBILITY.md#representative-runtime-matrix)
distinguishes each release's checks from historical minimum-version evidence.
Do not assume an unlisted release, topology or platform has been qualified.

Review coordination requires a standalone POSIX search head with
Splunk's Python 3 runtime. Search-head clusters and Windows coordinated writes
are unsupported; the endpoint fails closed rather than claiming cross-host
serialization. Keep all review editors on the matching app version.

This is not certification of every 10.x release, Splunk Cloud, or search-head
clustering. The workspace now mounts in a standard Simple XML host and keeps
Splunk's native chrome. It no longer packages a custom Mako template or needs
a server-wide template exception. The empty dashboard header is collapsed only
inside the app host; native Splunk navigation and account controls remain intact.
Modern navigation uses visually verified 10.4-compatible semantic icons. See
[Branding](BRANDING.md) for image placements and native asset-cache
troubleshooting after installation or upgrades.

Use a desktop viewport of at least 1024 pixels for full native Splunk navigation.
The app workspace reflows at narrower widths, but classic Splunk's own navigation
retains a wider minimum canvas. Narrow viewport checks do not substitute for
manual browser/text-zoom accessibility acceptance.

Install on a non-production search head first. KV Store must be
available.

## Before you install

The app ID is `content_hygiene`. The launcher label **Content Hygiene** replaces
**Splunk Content Hygiene** in 1.25.0; this is the same installation, not a second
app. There is no setup wizard, external account or scheduled scan. Review the
[access model](ADMINISTRATION.md#access-model) before granting roles: viewers
can see and export the shared inventory and review notes. An operator's scan
can include metadata the viewer could not read directly in another app.

## Verify a GitHub download

Download the archive and `SHA256SUMS` from the
[latest GitHub release](https://github.com/LeiterConsulting/splunk-content-hygiene/releases/latest)
into the same directory:

```bash
shasum -a 256 -c SHA256SUMS
```

The check must report `OK` before installation.

## Install with Splunk Web

1. Sign in as a Splunk administrator.
2. Open **Apps > Manage Apps > Install app from file**.
3. Upload the versioned `content_hygiene-*.tar.gz` package.
4. Restart Splunk only if the installation workflow requests it.
5. Open **Content Hygiene → Overview**. On a fresh install, an administrator
   or operator can select **Open scan settings**. You can also open
   **Settings & Scan Status** directly.
6. Select **Run quick scan**. Check warnings and source visibility.
7. Select **Run full inventory scan**. Keep the tab open while it runs.
8. Return to **Overview → Find an object** to investigate the saved results.
9. Optional: in Settings, select a 30/90/180-day window and run **Collect usage evidence**. Access to
   `_audit` and `_internal` determines which telemetry sources can establish
   coverage; unavailable sources remain visible and do not produce inactivity
   conclusions.

## Upgrade

Install the newer archive through Splunk's app-management workflow and allow the
existing app to be upgraded. Do not delete the installed app directory first:
the app-owned KV Store contains scan and review state that should survive an
upgrade.

Back up the Splunk deployment according to your normal change-control process
before upgrading. Afterward, confirm the displayed app version and that the
existing Review Library and retained scans are readable. Run a new complete
scan when you need fresher evidence or when upgrading from a version that
did not collect the evidence you need.

### Upgrading to 1.37.0

Keep all KV Store records and local settings. [Decisions at risk](USER_GUIDE.md#decisions-at-risk)
uses the existing review baselines and saved inventory. No new scan, migration,
permission or collection is required to open the view. Older or incomplete
records may not support a comparison.

### Upgrading to 1.36.0

Keep your existing KV Store and local settings. No migration, new permission
or inventory refresh is required. To check [broken reference changes](USER_GUIDE.md#broken-reference-changes),
open a single app's Broken references view. If the two scans do not have
comparable coverage, inspect their recorded findings separately.

### Upgrading to 1.35.0

Keep existing KV Store data and local settings. No new scan or migration
is needed. Check **Overview → My Investigations → Saved views & templates**.
The upgrade adds one app-local collection for personal view definitions.
If unavailable, check `ch_investigations` and its app permissions; do not
grant inventory, review or source permissions to work around a settings error.

### Upgrading to 1.34.0

Keep the current KV Store. No migration, new grant or fresh scan is required.
Open **Overview → [Governance & Progress](USER_GUIDE.md#governance--progress)**
and choose one app to check the saved worklist. Inventory comparisons
require two retained full scans. Older scans can lack matching scope or
collector evidence. **[Dashboard use](USER_GUIDE.md#is-dashboard-use-changing)**
uses the existing one-app User Activity permissions and live read.

### Upgrading to 1.33.0

No scan, review or KV migration is required. [MCP Foundation](MCP.md) is
optional and off by default. Check local status in Settings, verify existing
reviews and follow your deployment's normal restart guidance. If using MCP,
check actual registration before creating definitions manually.

### Role change impact (first released in 1.33.0)

Keep the existing KV Store. No migration, scan or additional permission
grant is required. In **Overview → User Activity**, load one app, choose
**Current role** and [investigate role impact](USER_GUIDE.md#role-change-impact-1320).

### Upgrading to 1.31.0

Preserve the existing KV Store. No migration, permission changes or fresh
scan are required. Use **Overview → User Activity** with one app and an
account to [check retirement impact](USER_GUIDE.md#ownership-continuity-1310).
Older saved links do not establish current ownership or current activity.

### Upgrading to 1.30.0

Keep the existing KV Store. No new role, collection, scan or migration is
required. Open **Overview → User Activity** and load one app to check
[role activity](USER_GUIDE.md#role-activity-1300). Without visibility of
the role catalog, only verified direct assignments are available.

### Upgrading to 1.29.0

No migration, new role, login history collection or fresh scan is required.
Legacy **active** owners display as **Listed · lock unknown** because those
records did not distinguish an absent lock flag from an explicit false value.
See [Account investigation](USER_GUIDE.md#account-investigation-1290) for
live directory evidence. Existing review decisions are unchanged.

### Upgrading to 1.28.0 (build 145)

**Access & Entitlements** needs no new KV Store collection, migration or
saved usage run. Use an existing inventory and a shared dashboard, report,
alert or saved search that still matches its live definition. As an authorized
operator or administrator, open **Dependency Explorer → Removal impact →
Access & Entitlements → Compare access**. Start with 30 days. Check the
read rules, activity coverage and any visibility warnings, then clear the
comparison. See [required access](ADMINISTRATION.md#access-model).

Fresh legacy audit reads now exclude ambiguous query-text matches. Earlier
saved counts and decisions do not change on upgrade. To refresh the saved
aggregate evidence, use **Settings & Scan Status → Collect usage evidence**.
Loading a live comparison does not replace that evidence.

### Older upgrade paths

Version 0.4 does not trust legacy mutable snapshots as a baseline.
It rebuilds the derived cache without changing existing reviews. After a
verified snapshot publishes, legacy derived evidence is retired. Export any
old reports required for your retention policy before upgrading.

Version 0.5 adds review-evidence fingerprints to new scans. Old reviews remain
unchanged and show Cannot verify until a reviewer explicitly captures a supported
baseline. Reaffirmation does not make partial evidence complete. The native entry
script has a build-specific filename, so upgrades do not require refreshing the
server-wide static cache merely to obtain the matching app JavaScript.

Version 1.0 keeps `ch_reviews` unchanged as the legacy decision source. New edits,
captures, archives, and restores are inserted into `ch_review_revisions`. There
is no destructive migration. Both collections are required for recovery. Back
them up together using your supported Splunk KV Store backup process; a CSV or
filtered Library export is a report, not a complete journal backup.

Version 1.5 adds the separate `ch_app_policy_revisions` journal. Include it in
app-local backups; no individual decisions are migrated or rewritten. The existing
coordinator route adds operator-only policy handling without broadening customer
source permissions. Before managing policies, verify the upgraded coordinator is
active. An older in-memory handler causes a clear no-write readiness error; use
your approved app activation/maintenance process rather than bypassing it. A
shared-server restart is an administrator-scheduled maintenance action, not a
requirement to clear ordinary frontend assets. Run a complete scan for new
lookup-output/context evidence and policy scope previews.

After upgrading from 0.5, run a fresh complete scan. Evidence and fingerprint
policies are versioned; old decisions remain visible, but old unscoped evidence
cannot silently become Current. Review the four coverage dimensions, save any
form edits, then explicitly reaffirm. A normalization-policy upgrade is not
reported as definite proof of a configuration edit.

Close old editing tabs before upgrading. Non-administrator reviewer/operator
roles can no longer write `ch_reviews`; their new writes use the journal. An old
administrator client can still change a legacy origin directly. The new app
detects that divergence and blocks subsequent edits until the records are
reconciled. Do not downgrade and edit reviews with an older client: it cannot
understand journal-only decisions. See [Troubleshooting](TROUBLESHOOTING.md).

## Uninstall

Removing a Splunk app can remove its app-owned KV Store data. Back up the
collections first; exported reports cannot restore decision history. Remove
the hygiene roles from assigned users and follow your deployment's supported
app-removal and restart procedure. The app does not modify the customer
knowledge objects it inventories.

## Initial verification

- All seven navigation pages load without browser-console errors.
- **Settings & Scan Status** shows **Saved results from Splunk** after a scan.
- A bounded scan completes or reports actionable permission warnings.
- A complete scan persists objects, relationships, findings, owners, and scan
  metadata.
- A usage scan persists only derived activity counts, timestamps, source
  coverage, and provenance in app-local KV Store. It does not persist raw SPL
  or actor lists.
- A disposable app-owned review can be saved, reloaded, exported, archived,
  restored, and inspected in revision history.
- A second editor receives a conflict instead of replacing a newer decision.
- Archiving the review does not change the referenced Splunk object.
