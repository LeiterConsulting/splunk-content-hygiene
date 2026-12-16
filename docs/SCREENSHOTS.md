# Screenshot gallery

**Current release: [1.31.0 build 149](https://github.com/LeiterConsulting/splunk-content-hygiene/releases/tag/v1.31.0).**
The captures below are versioned examples, not screenshots of build 149.
Use the [activity view guide](USER_GUIDE.md#choose-an-activity-view) for
current navigation and the [compatibility matrix](COMPATIBILITY.md#1310-ownership-continuity)
for the Light and Dark checks on this build.

## Unresolved-reference walkthrough (1.20.0 build 131)

The [Ownership continuity](USER_GUIDE.md#ownership-continuity-1310),
[Access & Entitlements](USER_GUIDE.md#access-and-entitlements),
[User Activity](USER_GUIDE.md#user-activity), [Usage by user](USER_GUIDE.md#usage-by-user)
and [Who uses this?](USER_GUIDE.md#who-uses-this)
views are not pictured because they can show named activity. The
unresolved-reference workflow below is also available in 1.31.0. For the
Overview choices, see [Investigation perspectives](USER_GUIDE.md#investigation-perspectives).

**App inventory → Unresolved references → By target**, captured in Splunk
Enterprise 10.2.8. The example shows a real reference in Content Hygiene’s own
navigation menu. The saved scan could not verify the `search` view binding.
The target row, source location, next check, and selected-target export are
visible. The captures exclude Splunk chrome, account details, scan identifiers,
and unrelated inventory.

![Unresolved targets in Light mode: the search target, source location, and scoped export](images/v1.20.0-unresolved-target-light.jpg)

![The same unresolved target investigation in Dark mode](images/v1.20.0-unresolved-target-dark.jpg)

Selecting the source opens its exact saved reference in Dependency Explorer.
The row explains why the binding is unverified, without treating it as missing.

![Dependency Explorer showing one unresolved app-owned navigation reference and its evidence](images/v1.20.0-unresolved-explorer-light.jpg)

See the [queue walkthrough](USER_GUIDE.md#unresolved-reference-queue) and the
[release-specific compatibility evidence](COMPATIBILITY.md#1200-unresolved-references-grouped-by-target).

## Historical examples

These captures document the releases that introduced the workflows. Labels,
layout, and navigation may differ from the current version. Use the
[user guide](USER_GUIDE.md) for current instructions.

| Introduced in | Workflow | Captures |
| --- | --- | --- |
| 1.14.0 | Compare captured alternative paths and their context | [Light](images/alternative-path-light.jpg) · [Dark](images/alternative-path-dark.jpg) |
| 1.13.0 | Bounded full-window dependency map | [Light](images/dependency-workspace-light.jpg) · [Dark](images/dependency-workspace-dark.jpg) |
| 1.11.0 | Captured caller diagnostics | [Light](images/props-caller-diagnostics-light.jpg) · [Dark](images/props-caller-diagnostics-dark.jpg) |
| 1.10.0 | Props producer-domain diagnostics | [Light](images/props-producer-diagnostics-light.jpg) · [Dark](images/props-producer-diagnostics-dark.jpg) |
| 1.9.0 | Bounded props patterns and default fallbacks | [Light](images/props-pattern-context-light.jpg) · [Dark](images/props-pattern-context-dark.jpg) |
| 1.8.0 | Conditional cross-stanza props ordering | [Light](images/cross-stanza-context-light.jpg) · [Dark](images/cross-stanza-context-dark.jpg) |
| 1.7.0 | Shared props relationship context | [Light](images/props-context-light.jpg) · [Dark](images/props-context-dark.jpg) |
| 1.6.0 | Declared navigation relationships | [Light](images/navigation-context-light.jpg) · [Dark](images/navigation-context-dark.jpg) |
| 1.5.0 | Exact-app retention preview | [Light](images/app-policy-scope-light.jpg) |
| 1.1.0 | Required-content report | [Light](images/required-content-light.jpg) · [Dark](images/required-content-dark.jpg) |
| 1.0.2 | Recovery when the selected object is filtered out | [Dark](images/dependency-targeting-dark.jpg) |
| 1.0.1 | Full-width Review Library | [Light](images/review-workspace-light.jpg) · [Dark](images/review-workspace-dark.jpg) |
| 1.0.0 | Review evidence coverage | [Light](images/review-coverage-light.jpg) · [Dark](images/review-coverage-dark.jpg) |
| 1.0.0 | Grouped dependency neighborhood | [Dark](images/dependency-neighborhood-dark.jpg) |

## Publication checklist

- Capture the exact released build using approved app-owned or approved
  built-in metadata. Do not add demo data to Splunk for the screenshot.
- Crop out hostnames, account names, lab chrome, scan IDs, and unrelated
  inventory. Inspect both the image and its metadata before committing.
- Label the release, runtime, and theme. Keep earlier captures historical;
  replace the current examples when their workflow changes.
- Keep validation receipts, exports, and uncropped screenshots private.
