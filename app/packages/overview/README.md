# Content Hygiene UI

Shared React implementation for Overview, Cleanup Candidates, Dependency
Explorer, In-use Content, Review Library, Ownership, and Settings & Scan Status.
Investigation views read verified Splunk KV Store snapshots; comparison and the
unresolved-reference queue can open retained scans. Inventory and usage collection
store app-local evidence, and review and policy changes use the app-local
coordinator. Customer knowledge objects remain read-only.

Overview hosts **User Activity** and the one-app **Usage by user** panel.
Explorer’s **Removal impact** tab hosts **Access & Entitlements**, **Who
uses this?** and **Observed downstream usage**. These on-demand reads do
not save named activity. See the [activity view guide](../../../docs/USER_GUIDE.md#choose-an-activity-view).
See the [root changelog](../../../CHANGELOG.md) for current versions.

Licensed under the MIT License.
