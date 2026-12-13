# Release process

## Prepare the source tree

1. Update the version in `VERSION`, package manifests, Splunk `app.conf`, and
   `CHANGELOG.md`.
2. Confirm that public documentation describes the current behavior and
   limitations.
3. Confirm that no `.env`, customer data, local Splunk state, generated output,
   or internal planning material is tracked.
4. Install the locked dependency tree with `yarn install --frozen-lockfile`.

## Build and verify

From `app/`:

```bash
yarn release:prepare
```

This runs the full test, lint, type-check, build, package, and package-policy
sequence, then updates the repository `SHA256SUMS`.

The archive is produced as
`app/dist/content_hygiene-<version>.tar.gz`. Packaging starts from a clean stage,
sets `COPYFILE_DISABLE=1`, removes `.DS_Store`, AppleDouble `._*`, and
`__MACOSX` entries recursively, and verifies their absence after compression.
From 1.1.1, both GNU tar and bsdtar produce portable USTAR with normalized root
ownership, without extended attributes, ACLs or file flags. The verifier walks
raw tar headers and rejects PAX, GNU/vendor extension records, links, hidden
or duplicate paths, directory traversal, invalid checksums and truncated
payloads. A clean filename listing alone is insufficient:
PAX headers can carry build-machine metadata without appearing as ordinary files.
Packaging does not strip attributes from the original source tree.

Preserve the checksum-identified archive used for native qualification. The
Splunk webpack base configuration generates a random styled-components isolation
identifier, so rebuilding unchanged source can change archive bytes. Investigate
any difference; do not silently replace accepted checksums or published assets.
If promoting a preserved qualified archive after a rebuild, verify the exact
payload difference, re-run package policy and AppInspect on the selected archive,
and regenerate its checksum before committing.

From the **repository root**, inspect the selected archive before signing off:

```bash
archive="app/dist/content_hygiene-$(tr -d '\n' < VERSION).tar.gz"
tar -tzf "$archive"
shasum -a 256 "$archive"
```

It must have exactly one top-level `content_hygiene/` directory and must not
contain `local/`, credentials, tests, dependencies, source maps, repository
metadata, or development files.

## Certification and smoke test

Run the current Splunk AppInspect CLI in pre-cert mode against the archive.
Record failures and warnings outside the public repository; release only with
zero errors and zero failures, and review every warning.

Install the exact inspected archive on a non-production target Splunk version.
Follow the [compatibility policy](COMPATIBILITY.md): qualify the minimum and a
representative modern-navigation runtime for shared-platform changes, retain
the exact tested-version matrix, and investigate specific upstream regressions.
Untested maintenance patches are not separate release blockers by themselves.
On an isolated test installation, check bounded and complete scans,
cross-view drill-through, filters, supported exports and the review
save/reload/archive/restore workflow. Archiving preserves revision history;
it is not deletion. Use disposable data for write tests. On a shared
installation, use retained evidence for read-only checks and verify saved
scans, decisions and policies remain unchanged.
For review-protocol changes, exercise concurrent creates/edits, lost responses,
archive/restore, role permissions, and preservation of legacy decisions.
For live account features, verify repeated reads, role and coverage limits,
clearing and navigation. Keep named results out of reports and screenshots.
Validate the exact final archive in both workspace themes. Public screenshots must contain
only approved app-owned content; keep lab chrome, reports, hosts, credentials, and
customer names out of the repository and release assets. Follow the
[screenshot publication checklist](SCREENSHOTS.md#publication-checklist).

## Splunkbase submission

Content Hygiene is distributed through GitHub Releases. This optional
checklist is not part of GitHub publication and does not claim Splunkbase
approval. Any submission requires separate authorization.

1. With the publisher account, check the availability of **Content Hygiene**
   and `content_hygiene`. The listing must match the launcher label. Confirm
   the public Splunk.com username for `[launcher] author` before the final
   build. Do not change the app ID on an upgrade.
2. Check the [file standards](https://dev.splunk.com/enterprise/docs/releaseapps/splunkbase/approvalcriteria/)
   against the exact package. Check the packaged README, MIT license, notices
   for the shipped libraries, light/dark launcher icons and support links.
   Repeat verification if the package changes, even for metadata.
3. For a first submission, the publisher must review the developer agreement,
   hosting model, distribution visibility, support commitment and license.
   Verify the [listing details](https://dev.splunk.com/enterprise/docs/releaseapps/splunkbase/submit-splunkbase-apps/configure-app-metadata)
   and check public links without a signed-in account. Use approved app-only
   media; do not upload validation reports, raw exports or lab screenshots.
4. State the standalone Linux and KV Store requirements and minimum patch in
   the listing. Select only qualified Enterprise versions. Do not infer
   Splunk Cloud support from a local AppInspect result.
5. Submit only the checksum-verified, natively tested archive after approval.
   Review the online validation results and any manual review requests.
   [Splunkbase submission](https://dev.splunk.com/enterprise/docs/releaseapps/splunkbase/submit-splunkbase-apps)
   is not complete until Splunkbase approves it.

## Stage the GitHub release

1. Commit and push the validated source and checksum.
2. Create a draft release tagged `v<version>` from the validated commit.
3. Attach the `.tar.gz` and `SHA256SUMS`.
4. Include compatibility, validation results, known limitations, and the exact
   SHA-256 in the release notes.
5. Confirm CI passed for the exact commit. Download the draft assets together,
   run `shasum -a 256 -c SHA256SUMS` in their directory and compare the hash
   with the tested archive and committed manifest. Review the public text.
6. After publishing, check the tag resolves to the validated commit and the
   release has the intended Latest or prerelease status and asset digests.

For a beta explicitly requested as GitHub's **Latest** release, retain `beta`
in the version, title, and notes, following this repository's existing release
convention. GitHub's formal prerelease flag cannot be combined with its Latest
badge. If a formal GitHub prerelease is requested instead, set that flag and
do not mark it Latest. See the
[GitHub release API rules](https://docs.github.com/en/rest/releases/releases#create-a-release).

Release archives and local validation reports remain untracked; GitHub release
assets are the distribution channel.
