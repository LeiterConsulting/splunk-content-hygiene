/* eslint-disable no-restricted-syntax -- Terminate the bounded comparison before processing another object. */
import type { ContentObject, InventorySnapshot, ObjectUsageKind } from '../types';
import { activityLimited, type ActivityReport } from './activity';
import { grantResolver, roleImportGraph, roleNames, type AccessUser, type AccessRole, type Grant } from './entitlements';
import { objectUsageType } from './objectUsage';
import { inventoryOwner, usageIdentities, type UsageCatalog } from './userUsage';

export type Finding = 'potential' | 'unknown' | 'alternative' | 'independent';
export const impactLimits = { members: 200, objects: 250, pairs: 10000, edges: 50000, work: 2000000 };
export interface ImpactInputs {
    directory: AccessUser[] | null; roles: AccessRole[] | null; appRead: string[] | null; disabled: boolean | null;
    dashboards: UsageCatalog | null; searches: UsageCatalog | null;
}
type Item = Pick<ContentObject, 'objectId' | 'name' | 'objectType'>;
interface Proof { app: Grant | null; object: Grant | null }
interface Observation { requests: number; jobs: number; other: number; last: number | null }
export interface ImpactPair extends Observation {
    account: string; item: Item; status: Finding; reason: string; membership: string[]; current: Proof; remaining: Proof;
    through: Proof; versionVerified: boolean;
}
export interface RoleImpact {
    app: string; scanId: string; role: string; end: number; checkedAt: number; pairs: ImpactPair[];
    members: number; direct: number; objects: number; checkedMembers: number; checkedObjects: number;
    grants: { item: Item; path: Grant }[]; appGrant: Grant | null;
    limited: string[]; activityLimited: boolean;
}
const key = (a: string, b: string) => JSON.stringify([a, b]);
const activityField: Record<ObjectUsageKind, 'requests' | 'jobs' | 'other'> = {
    dashboard_requests: 'requests', scheduled_jobs: 'jobs', unverified_jobs: 'other',
};
export const activePair = (p: Observation) => p.requests > 0 || p.jobs > 0;

function observations(report: ActivityReport, app: string) {
    const rows = new Map<string, Observation & { first: number }>();
    report.rows.forEach(row => {
        if (row.app !== app) { return; }
        const id = key(row.account, row.objectId);
        const evidence = rows.get(id) ?? { requests: 0, jobs: 0, other: 0, last: null, first: row.first };
        evidence.first = Math.min(evidence.first, row.first);
        evidence[activityField[row.kind]] += row.hits;
        evidence.last = Math.max(evidence.last ?? 0, row.last);
        rows.set(id, evidence);
    });
    return rows;
}

// Pins the live ACL to the same object whose activity was measured. Include
// private shadows and exported definitions when checking for collisions.
function catalogIndex(app: string, report: ActivityReport, catalog: UsageCatalog | null) {
    const verify = usageIdentities(app, catalog ?? [], report.start, report.scanCompleted);
    const names = new Map<string, UsageCatalog[number] | null>();
    (catalog ?? []).forEach(c => {
        if (c.app !== app && !['system', 'global'].includes(c.sharing)) { return; }
        const id = c.name.toLowerCase();
        names.set(id, names.has(id) ? null : c);
    });
    return (o: ContentObject) => {
        const entry = names.get(o.canonicalName.toLowerCase());
        if (!entry || !entry.owner || entry.app !== app || entry.name !== o.canonicalName ||
            entry.sharing !== o.sharing || inventoryOwner(entry.owner) !== o.owner) { return null; }
        const read = roleNames(entry.readRoles, true);
        // Epoch placeholders cannot date a definition. Current permissions
        // still describe the unique live listing, not its historical activity.
        let since: number | null = null;
        try {
            const start = Math.ceil(verify(o));
            if (Date.parse(entry.updated ?? '') > 0 && start < report.end) { since = start; }
        } catch { /* Keep the live grant separate from withheld activity. */ }
        return { read, since };
    };
}

function classify(current: Proof, remaining: Proof, through: Proof, complete: boolean,
    blocked: string): Pick<ImpactPair, 'status' | 'reason'> {
    if (blocked) { return { status: 'unknown', reason: blocked }; }
    if (!current.app || !current.object) {
        return { status: 'unknown', reason: 'No verified current pair of grants. This is not a denial.' };
    }
    if (remaining.app && remaining.object) {
        if (through.app || through.object) {
            return { status: 'alternative', reason: 'Both grants also exist without this role.' };
        }
        return complete ? { status: 'independent', reason: 'No read rule traced through this role.' } :
            { status: 'unknown', reason: 'Another path is visible, but the selected role’s grants are incomplete.' };
    }
    if (!complete || (!through.app && !through.object)) {
        return { status: 'unknown', reason: 'Cannot rule out other paths or verify the effect on an Everyone grant.' };
    }
    const missing = [!remaining.app && 'app', !remaining.object && 'object'].filter(Boolean).join(' and ');
    return { status: 'potential', reason: `No alternative ${missing} grant verified. Review before changing the role.` };
}

function viaRole(path: string[], grant: Grant | null): Grant | null {
    if (!grant || grant.kind === 'everyone') { return null; }
    const full = [...path.slice(0, -1), ...grant.path];
    if (new Set(full).size !== full.length || full.length > 32) { return null; }
    return grant.kind === 'direct' && full.length > 1 ?
        { kind: 'inherited', path: full } : { kind: grant.kind, path: full };
}

export function compareRoleImpact(report: ActivityReport, selected: string, snapshot: InventorySnapshot, input: ImpactInputs): RoleImpact {
    const { scan, objects } = snapshot;
    const { scanId, end } = report;
    const [app] = report.apps;
    if (report.apps.length !== 1 || scan.scanId !== scanId || scan.completedAt !== report.scanCompleted ||
        scan.objectCount !== objects.length || objects.some(o => o.inventoryScanId !== scanId) ||
        new Set(objects.map(o => o.objectId)).size !== objects.length) { throw new Error('Inventory changed.'); }
    const warnings = new Set<string>();
    const roles = input.roles ?? [];
    const visible = new Set(roles.map(r => r.name));
    const edges = roles.reduce((n, r) => n + (r.imports?.length ?? 0), 0);
    if (edges > impactLimits.edges || visible.size !== roles.length) { throw new Error('Role graph unavailable.'); }
    const graph = roleImportGraph(roles);
    const paths = graph.paths([selected]);
    const absent = !visible.has(selected);
    if (absent) { warnings.add('Selected role not verified in the live catalog.'); }
    const directory = input.directory ?? [];
    const unknownAssignments = !input.directory || directory.some(u => !u.assigned || u.assigned.some(r => !visible.has(r)));
    if (unknownAssignments) { warnings.add('Directory or role assignments incomplete. Some members may be missing.'); }
    const members = directory.flatMap(user => {
        const assigned = user.assigned ?? [];
        const path = assigned.map(r => paths.get(r)).filter((p): p is string[] => Boolean(p)).sort((a, b) => a.length - b.length)[0];
        if (!path && !assigned.includes(selected)) { return []; }
        return [{ user, assigned, membership: path ?? [selected], other: assigned.filter(r => r !== selected) }];
    });

    const candidate = objects.filter(o => o.app === app && objectUsageType(o));
    const names = new Map<string, number>();
    const identity = (o: ContentObject) => key(objectUsageType(o)!, o.canonicalName.toLowerCase());
    candidate.forEach(o => { names.set(identity(o), 1 + (names.get(identity(o)) ?? 0)); });
    const byPair = observations(report, app);
    const memberNames = new Set(members.map(m => m.user.name));
    const active = report.rows.filter(row => row.app === app && memberNames.has(row.account) && row.kind !== 'unverified_jobs');
    const activeObjects = new Set(active.map(row => row.objectId));
    const activeMembers = new Set(active.map(row => row.account));
    members.sort((a, b) => Number(activeMembers.has(b.user.name)) - Number(activeMembers.has(a.user.name)) ||
        a.user.name.localeCompare(b.user.name));
    candidate.sort((a, b) => Number(activeObjects.has(b.objectId)) - Number(activeObjects.has(a.objectId)) ||
        a.objectId.localeCompare(b.objectId));
    const people = members.slice(0, impactLimits.members);
    const bound = Math.min(impactLimits.objects, Math.floor(impactLimits.pairs / Math.max(1, people.length)));
    if (members.length > people.length || candidate.length > bound) { warnings.add('Comparison capped. Members and objects with observed use come first.'); }
    if (report.scanLimited) { warnings.add('Saved scan has limits or warnings.'); }
    if (!input.dashboards || !input.searches) { warnings.add('A live object catalog was unavailable.'); }
    if (!input.appRead || input.disabled !== false) { warnings.add('App read rules or enabled state not verified.'); }
    const dashboard = catalogIndex(app, report, input.dashboards);
    const searches = catalogIndex(app, report, input.searches);

    const without = (list: string[] | null) => list?.filter(r => r !== selected) ?? null;
    const reduced = roles.filter(r => r.name !== selected).map(r => ({ ...r, imports: without(r.imports) }));
    const currentApp = grantResolver(roles);
    const remainingApp = grantResolver(reduced);
    const appNow = currentApp.rule(input.appRead);
    const appAfter = remainingApp.rule(without(input.appRead));
    const selectedApp = appNow([selected]);
    const grants: RoleImpact['grants'] = [];
    const pairs: ImpactPair[] = [];
    const checked = new Set<string>();
    const graphGap = absent || graph.incomplete() || currentApp.incomplete() || remainingApp.incomplete();
    if (graphGap) { warnings.add('Some role imports or administrative grants are not verified.'); }
    const work = roles.length + edges + people.reduce((n, m) => n + m.assigned.length, 0);
    let budget = impactLimits.work;
    // Each distinct object is evaluated against the exact same cohort. Never
    // count a half-processed object or infer a missing path from a budget stop.
    for (const o of candidate.slice(0, bound)) {
        const live = objectUsageType(o) === 'dashboard_view' ? dashboard(o) : searches(o);
        const exact = live && names.get(identity(o)) === 1;
        const since = exact ? live.since : null;
        const rule = exact ? live.read : null;
        budget -= work + (rule?.length ?? 0);
        if (budget < 0) { warnings.add('Role traversal budget reached.'); break; }
        // Bound flags belong to this rule, not the next object or account.
        const current = grantResolver(roles);
        const remaining = grantResolver(reduced);
        const objectNow = current.rule(rule);
        const objectAfter = remaining.rule(without(rule));
        const ruleGap = current.incomplete() || remaining.incomplete();
        if (ruleGap) { warnings.add('Role graph contains missing or bounded paths.'); }
        const item = { objectId: o.objectId, name: o.name, objectType: o.objectType };
        if (!since) { warnings.add('Activity withheld where the saved version could not be verified.'); }
        if (!rule) { warnings.add('Some object read rules could not be checked.'); }
        checked.add(o.objectId);
        const selectedObject = objectNow([selected]);
        if (selectedObject && selectedObject.kind !== 'everyone') { grants.push({ item, path: selectedObject }); }
        people.forEach(({ user, assigned, membership, other }) => {
            const before = { app: appNow(assigned), object: objectNow(assigned) };
            const after = { app: appAfter(other), object: objectAfter(other) };
            const through = { app: viaRole(membership, selectedApp), object: viaRole(membership, selectedObject) };
            const unresolved = assigned.some(r => !visible.has(r));
            const complete = !graphGap && !unresolved && !ruleGap;
            let blocked = '';
            if (absent) { blocked = 'Selected role not verified.'; }
            else if (user.locked !== false) { blocked = user.locked ? 'Account locked.' : 'Lock status not verified.'; }
            else if (input.disabled !== false || !input.appRead) { blocked = 'App disabled or rules not verified.'; }
            else if (!exact) { blocked = 'Current definition not verified.'; }
            else if (!rule) { blocked = 'Object rule not verified.'; }
            const record = byPair.get(key(user.name, o.objectId));
            const versionVerified = Boolean(since && (!record || (record.first >= since && record.last && record.last < end)));
            const evidence = versionVerified ? record : null;
            pairs.push({ account: user.name, membership, item, current: before, remaining: after, through, versionVerified,
                ...classify(before, after, through, complete, blocked),
                ...(evidence ?? { requests: 0, jobs: 0, other: 0, last: null }) });
        });
    }
    return { app, scanId, role: selected, end, checkedAt: Date.now(), pairs, grants, appGrant: selectedApp, members: members.length,
        direct: members.filter(m => m.assigned.includes(selected)).length, objects: candidate.length,
        checkedObjects: checked.size, checkedMembers: people.length, limited: [...warnings], activityLimited: activityLimited(report) };
}
