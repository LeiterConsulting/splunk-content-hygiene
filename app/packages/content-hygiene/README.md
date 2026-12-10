# Splunk Content Hygiene

Production package host for the seven Splunk Content Hygiene views and
Splunk application resources. The compiled app is written to `stage/`.

Customer content remains read-only. Current review and policy writes use
the coordinator and app-local `ch_review_revisions` and
`ch_app_policy_revisions`; legacy `ch_reviews` decisions are preserved.
See the [root changelog](../../../CHANGELOG.md) for current versions.

Licensed under the MIT License. The release package includes the license text.
