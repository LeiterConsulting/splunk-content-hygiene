# Content Hygiene

This directory contains the production Splunk UI Toolkit workspace and package
resources for the `content_hygiene` Splunk app.

## Requirements

- Node.js 22 or newer
- Yarn 1.22
- Python 3.9 or newer for coordinator tests
- A supported `tar` command for packaging and archive tests

## Commands

- `yarn install --frozen-lockfile` — install the locked development toolchain.
- `yarn start` — rebuild the Splunk app pages in watch mode.
- `yarn test` — run frontend, host, Python coordinator, and archive-policy tests.
- `yarn lint` — run TypeScript/React and styled-component linting.
- `yarn build` — compile the React pages into the app staging directory.
- `yarn package` — build `dist/content_hygiene-<version>.tar.gz`.
- `yarn package:verify` — verify the release archive layout and exclusions.
- `yarn validate` — verify branding, run tests and lint, build, package, and verify the archive.
- `yarn release:prepare` — validate and update the repository SHA-256 manifest.

Settings can run a bounded scan of 100 records per collector or a complete
paginated scan capped at 10,000 records per collector. Complete scans extract
supported SPL and dashboard dependencies, classify conservative health states,
and persist findings in app-local KV Store. Default views read the latest
verified baseline. Comparison, the unresolved-reference queue, and pinned
Explorer investigations can read retained scans. On-demand usage collection
adds separately scoped observations; unavailable telemetry remains unknown.
There is no production sample-data fallback.

Dependency Explorer derives a read-only removal-impact simulation from the
complete, unfiltered relationship graph. It shows direct and transitive
dependents, likely failure modes, cross-app scope, evidence blockers,
post-removal orphan follow-ups, and an ordered change-control plan. It does not
perform removal or modify customer content.

**Access & Entitlements** compares the current read paths for a shared
object with direct activity. **User Activity** starts with an account or
current direct role across up to three apps. These are live, on-demand
reads, not additional KV Store collections. See the [activity views](../docs/USER_GUIDE.md#choose-an-activity-view)
and [development checks](../docs/DEVELOPMENT.md).

This project is licensed under the MIT License.
