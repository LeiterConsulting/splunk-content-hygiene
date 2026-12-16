/* eslint-disable no-restricted-syntax, no-continue -- Explicit graph visit and path limits. */
import type { ContentObject, DependencyEdge, InventorySnapshot, UsageWindowDays } from '../types';
import { isPotentialRelation } from '../utils/dependencySemantics';
import { createPathContextTracker } from './pathContext';
import { DOWNSTREAM_LIMIT, downstreamIdentity, type DownstreamResult, type VerifiedDependent } from './downstreamUsage';
import { inventoryOwner, usageIdentities, type UsageCatalog } from './userUsage';
import { objectUsageType } from './objectUsage';

export interface ContinuityScope { app: string; scanId: string; account: string; days: UsageWindowDays; end: number }
export const continuityLimits = { roots: 50, hops: 3, visits: 20000, paths: 500 } as const;
type Item = Pick<ContentObject, 'objectId' | 'name' | 'objectType'>;
type Current = 'confirmed' | 'changed_owner' | 'unverified' | 'scan_only';
type Schedule = 'enabled' | 'disabled' | 'off' | 'unknown' | 'na';
export interface ContinuityPath {
    source: Item; via: string[]; potential: boolean; activity?: DownstreamResult;
}
export interface ContinuityRow {
    item: Item; current: Current; schedule: Schedule; savedSchedule: boolean; changed: boolean;
    paths: ContinuityPath[]; scheduleActivity?: DownstreamResult;
}
export interface ContinuityReport extends ContinuityScope {
    checked: number; rows: ContinuityRow[]; owned: number; additional: number; skippedEdges: number;
    graphLimited: boolean; scanLimited: boolean; missingCatalogs: number; activityLimited: boolean;
    unchecked: number; unverified: number; activeDependents: number;
    additionalSchedules: string[];
}

const item = ({ objectId, name, objectType }: ContentObject): Item => ({ objectId, name, objectType });
const shared = (sharing: string | null) => sharing === 'app' || sharing === 'global';
const search = (o: ContentObject) => ['Saved Search', 'Report', 'Alert'].includes(o.objectType);
type Catalogs = { dashboards: UsageCatalog | null; searches: UsageCatalog | null };

function liveEvidence(scope: ContinuityScope, snapshot: InventorySnapshot, catalog: UsageCatalog | null) {
    const keyed = new Map<string, UsageCatalog>();
    const { app, end, days } = scope;
    const verify = usageIdentities(app, catalog ?? [], end - days * 86400, snapshot.scan.completedAt);
    for (const entry of catalog ?? []) {
        if (entry.app !== app && !['global', 'system'].includes(entry.sharing)) { continue; }
        const key = entry.name.toLowerCase();
        const matches = keyed.get(key) ?? [];
        matches.push(entry); keyed.set(key, matches);
    }
    return (object: ContentObject) => {
        const matches = keyed.get(object.canonicalName.toLowerCase());
        const native = matches?.length === 1 ? matches[0] : null;
        if (!native || native.app !== app || native.name !== object.canonicalName ||
            native.sharing !== object.sharing || !shared(native.sharing) || !native.owner) { return null; }
        let since: number | null = null;
        try {
            const start = Math.ceil(verify(object));
            if (start < end && native.updated && Date.parse(native.updated) > 0) { since = start; }
        } catch { /* A changed owner or definition cannot inherit old observations. */ }
        return { native, since };
    };
}

function scheduleState(entry?: UsageCatalog[number]): Schedule {
    if (entry?.scheduled === false) { return 'off'; }
    if (entry?.scheduled !== true || typeof entry.disabled !== 'boolean') { return 'unknown'; }
    return entry.disabled ? 'disabled' : 'enabled';
}

export function planContinuity(scope: ContinuityScope, snapshot: InventorySnapshot, catalogs: Catalogs) {
    const { scanId, app, account, days, end } = scope;
    const { scan, edges } = snapshot;
    if (scan.scanId !== scanId || scan.objectCount !== snapshot.objects.length || scan.edgeCount !== edges.length ||
        snapshot.objects.some(o => o.inventoryScanId !== scanId) || new Set(snapshot.objects.map(o => o.objectId)).size !== snapshot.objects.length) {
        throw new Error('Unverified continuity inventory.');
    }
    const objects = new Map(snapshot.objects.filter(o => o.app === app && shared(o.sharing)).map(o => [o.objectId, o]));
    const liveDash = liveEvidence(scope, snapshot, catalogs.dashboards);
    const liveSearch = liveEvidence(scope, snapshot, catalogs.searches);
    const live = (o: ContentObject) => search(o) ? liveSearch(o) : liveDash(o);
    const identities = new Map<string, number>();
    const owned: ContinuityRow[] = [];
    const savedNames = new Set<string>();
    const liveKey = (dash: boolean, name: string) => JSON.stringify([dash, name]);
    for (const o of objects.values()) {
        if (objectUsageType(o)) {
            const key = downstreamIdentity(o);
            identities.set(key, (identities.get(key) ?? 0) + 1);
        }
    }
    for (const o of objects.values()) {
        if (inventoryOwner(o.owner) !== account) { continue; }
        const supported = search(o) || o.objectType === 'Dashboard';
        if (supported) { savedNames.add(liveKey(!search(o), o.canonicalName)); }
        const match = supported && identities.get(downstreamIdentity(o)) === 1 ? live(o) : null;
        let current: Current = supported ? 'unverified' : 'scan_only';
        if (match) { current = match.native.owner === account ? 'confirmed' : 'changed_owner'; }
        const schedule = search(o) ? scheduleState(match?.native) : 'na';
        owned.push({ item: item(o), current, schedule, savedSchedule: o.scheduled === true && o.enabled === true,
            changed: Boolean(current === 'confirmed' && match && match.since === null), paths: [] });
    }
    let additional = 0;
    const additionalSchedules: string[] = [];
    for (const [kind, list] of [catalogs.dashboards, catalogs.searches].entries()) {
        for (const entry of list ?? []) {
            if (entry.app !== app || !shared(entry.sharing) || entry.owner !== account ||
                savedNames.has(liveKey(kind === 0, entry.name))) { continue; }
            additional += 1;
            if (kind === 1 && scheduleState(entry) === 'enabled') { additionalSchedules.push(entry.name); }
        }
    }
    const inbound = new Map<string, DependencyEdge[]>();
    const seenEdges = new Set<string>();
    const ambiguous = new Set<string>();
    for (const edge of edges) {
        if (seenEdges.has(edge.edgeId)) { ambiguous.add(edge.edgeId); }
        seenEdges.add(edge.edgeId);
        if (['owned_by', 'belongs_to'].includes(edge.relation) || !objects.has(edge.targetId)) { continue; }
        const incoming = inbound.get(edge.targetId) ?? [];
        incoming.push(edge); inbound.set(edge.targetId, incoming);
    }
    const priority = (row: ContinuityRow) => {
        if (row.current === 'confirmed' && row.schedule === 'enabled') { return 0; }
        if (row.savedSchedule || row.schedule === 'unknown') { return 1; }
        return inbound.has(row.item.objectId) ? 2 : 3;
    };
    owned.sort((a, b) => priority(a) - priority(b) || a.item.objectId.localeCompare(b.item.objectId));
    const rows = owned.slice(0, continuityLimits.roots);
    const context = createPathContextTracker(objects);
    const queue = rows.map(row => ({ row, target: row.item.objectId, chain: [] as DependencyEdge[],
        seen: new Set([row.item.objectId]) }));
    let skippedEdges = 0; let visits = 0; let paths = 0; let graphLimited = rows.length < owned.length;
    // Breadth first across roots. Follow only resolved, unambiguous, in-scope paths.
    for (let i = 0; i < queue.length; i += 1) {
        const { row, target, chain, seen } = queue[i];
        const incoming = inbound.get(target);
        if (!incoming) { continue; }
        if (chain.length >= continuityLimits.hops) { graphLimited = true; continue; }
        for (const edge of incoming) {
            visits += 1;
            if (visits > continuityLimits.visits || paths >= continuityLimits.paths) { graphLimited = true; break; }
            const source = objects.get(edge.sourceId);
            if (!source || !edge.resolved || !edge.edgeId || ambiguous.has(edge.edgeId)) { skippedEdges += 1; continue; }
            if (seen.has(source.objectId)) { continue; }
            seen.add(source.objectId);
            const next = [edge, ...chain];
            queue.push({ row, target: source.objectId, chain: next, seen });
            if (!objectUsageType(source)) { continue; }
            const potential = next.some(e => isPotentialRelation(e.relation) || ['low', 'unknown'].includes(e.confidence)) ||
                !['static_only', 'shared_caller'].includes(context.path(source.objectId, next).status);
            row.paths.push({ source: item(source), via: chain.map(e => objects.get(e.sourceId)!.name), potential });
            paths += 1;
        }
        if (visits > continuityLimits.visits || paths >= continuityLimits.paths) { graphLimited = true; break; }
    }
    const scheduled = rows.filter(row => row.current === 'confirmed' && row.schedule === 'enabled');
    const links = rows.flatMap(row => row.paths).sort((a, b) => Number(a.potential) - Number(b.potential) || a.via.length - b.via.length);
    const ids = new Set([...scheduled.map(row => row.item.objectId), ...links.map(path => path.source.objectId)]);
    const verified: VerifiedDependent[] = [];
    let unverified = 0;
    let unchecked = 0;
    for (const id of ids) {
        const object = objects.get(id)!;
        const notBefore = live(object)?.since;
        if (!notBefore || !objectUsageType(object) || identities.get(downstreamIdentity(object)) !== 1) {
            unverified += 1; continue;
        }
        if (verified.length >= DOWNSTREAM_LIMIT) { unchecked += 1; continue; }
        verified.push({ scope: { object, scanId, scanCompletedAt: scan.completedAt }, slot: verified.length, notBefore });
    }
    const finish = (activity: DownstreamResult[], limited: boolean): ContinuityReport => {
        const results = new Map(activity.map(r => [r.objectId, r]));
        const active = new Set<string>();
        for (const row of scheduled) { row.scheduleActivity = results.get(row.item.objectId); }
        for (const path of links) {
            path.activity = results.get(path.source.objectId);
            if (observed(path)) { active.add(path.source.objectId); }
        }
        const rank = (row: ContinuityRow) => {
            if (row.current === 'confirmed' && row.schedule === 'enabled') { return 0; }
            if (row.paths.some(observed)) { return 1; }
            return priority(row) + 2;
        };
        for (const row of rows) { row.paths.sort((a, b) => Number(observed(b)) - Number(observed(a))); }
        rows.sort((a, b) => rank(a) - rank(b));
        return { app, scanId, account, days, end, checked: verified.length, owned: owned.length, rows, skippedEdges, additional,
            graphLimited, missingCatalogs: Number(!catalogs.searches) + Number(!catalogs.dashboards),
            scanLimited: scan.analysisStatus !== 'complete' || scan.scanType === 'bounded' || scan.warningCount > 0,
            additionalSchedules, unchecked, unverified, activeDependents: active.size, activityLimited: limited || activity.length !== verified.length };
    };
    return { verified, finish };
}

// Other named jobs may be attempts. They cannot qualify an active dependent.
export const observed = (path: ContinuityPath) => Boolean(path.activity?.weeks.some(w =>
    w.count > 0 && (w.kind === 'dashboard_requests' || w.kind === 'scheduled_jobs')));
