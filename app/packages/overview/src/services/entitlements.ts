import type { ObjectUsageKind, ObjectUsageReport, UsageCoverage, UsageWindowDays } from '../types';
import type { UsageTelemetry } from './userUsage';
import { readHours, sourceCoverageForWindow } from './usageCoverage';

export interface RoleImports { name: string; imports: string[] | null }
export interface AccessRole extends RoleImports { bypass: boolean | null }
export interface AccessUser { name: string; assigned: string[] | null; locked: boolean | null }
export interface AccessRules {
    object: string[] | null; app: string[] | null; disabled: boolean | null;
}
export interface Grant {
    kind: 'direct' | 'inherited' | 'everyone' | 'administrative';
    path: string[];
}
export interface AccessRow {
    account: string; assigned: string[] | null; locked: boolean | null;
    object: Grant | null; app: Grant | null;
    match: boolean; last: number | null; counts: Record<ObjectUsageKind, number>;
}
export interface Entitlements {
    objectId: string; scanId: string; windowDays: UsageWindowDays; checkedAt: number;
    start: number; end: number; notBefore: number;
    rules: AccessRules; rows: AccessRow[]; directorySize: number | null;
    rolePaths: Array<{ role: string; object: Grant | null; app: Grant | null }>;
    graphIncomplete: boolean; directoryIncomplete: boolean; rolesAvailable: boolean;
    activity: 'limited' | 'available' | 'unavailable';
    sources: Array<{ label: string; coverage: UsageCoverage; hours: number | null }>;
}

export function roleNames(input: unknown, everyone = false): string[] | null {
    if (!Array.isArray(input) || input.length > 10000 || input.some(value => typeof value !== 'string' ||
        !value || value.trim() !== value || value.length > 256 || (!everyone && value === '*'))) { return null; }
    return [...new Set<string>(input)].sort();
}

// Traverse in reverse from the roles named by the ACL. Each role is visited
// once per rule, even in a diamond or cycle. Store one shortest proof, not
// every possible path for each directory account.
const maxDepth = 32;
export function roleImportGraph(roles: RoleImports[]) {
    const visible = new Set(roles.map(role => role.name));
    const children = new Map<string, string[]>();
    let incomplete = false;
    roles.forEach(role => {
        if (!role.imports) { incomplete = true; return; }
        role.imports.forEach(parent => {
            if (!visible.has(parent)) { incomplete = true; return; }
            const list = children.get(parent) ?? [];
            list.push(role.name); children.set(parent, list);
        });
    });
    const paths = (roots: string[]) => {
        const queue = roots.filter(root => visible.has(root)).sort();
        const proofs = new Map(queue.map(root => [root, [root]]));
        for (let i = 0; i < queue.length; i += 1) {
            const name = queue[i];
            const proof = proofs.get(name)!;
            const imports = children.get(name) ?? [];
            for (let j = 0; j < imports.length; j += 1) {
                const child = imports[j];
                if (!proofs.has(child)) {
                    if (proof.length >= maxDepth) { incomplete = true; }
                    else { proofs.set(child, [child, ...proof]); queue.push(child); }
                }
            }
        }
        return proofs;
    };
    return { visible, paths, incomplete: () => incomplete };
}

export function grantResolver(roles: AccessRole[]) {
    const graph = roleImportGraph(roles);
    const { visible } = graph;
    let incomplete = roles.some(r => r.bypass === null);
    const paths = (roots: string[]) => {
        const proofs = graph.paths(roots);
        return (assigned: string[]) => {
            let path: string[] | null = null;
            for (let i = 0; i < assigned.length; i += 1) {
                const proof = proofs.get(assigned[i]);
                if (proof && (!path || proof.length < path.length)) { path = proof; }
            }
            return path;
        };
    };
    const admin = paths(roles.filter(role => role.bypass).map(role => role.name));
    const rule = (read: string[] | null) => {
        const names = read ?? [];
        const everyone = names.includes('*');
        const lookup = paths(names);
        if (names.some(r => r !== '*' && !visible.has(r))) { incomplete = true; }
        return (assigned: string[] | null): Grant | null => {
            if (!assigned?.length || !read) { return null; }
            if (assigned.some(role => !visible.has(role))) { incomplete = true; }
            const path = lookup(assigned);
            if (path) { return { kind: path.length === 1 ? 'direct' : 'inherited', path }; }
            if (everyone && assigned.some(role => visible.has(role))) { return { kind: 'everyone', path: [] }; }
            const bypass = admin(assigned);
            return bypass ? { kind: 'administrative', path: bypass } : null;
        };
    };
    return { rule, incomplete: () => incomplete || graph.incomplete() };
}

const iso = (n: number) => new Date(n * 1000).toISOString();
const stamp = (raw: unknown, start: number, end: number) => {
    const n = Number(raw);
    return n >= start && n < end ? iso(n) : null;
};

export function compareAccess(
    usage: ObjectUsageReport, telemetry: UsageTelemetry | null, rules: AccessRules,
    directory: AccessUser[] | null, roles: AccessRole[] | null,
): Entitlements {
    const { objectId, scanId, windowDays, start, end, notBefore } = usage;
    const resolver = grantResolver(roles ?? []);
    const objectGrant = resolver.rule(rules.object);
    const appGrant = resolver.rule(rules.app);
    const rolePaths = (roles ?? []).map(({ name }) => ({ role: name, object: objectGrant([name]), app: appGrant([name]) }))
        .filter(row => row.object || row.app);
    const users = new Map(directory?.map(user => [user.name, user]));
    const seen = new Map<string, Pick<AccessRow, 'counts' | 'last'>>();
    usage.rows.forEach(row => {
        const observation = seen.get(row.account) ?? {
            counts: { dashboard_requests: 0, scheduled_jobs: 0, unverified_jobs: 0 }, last: null };
        observation.counts[row.kind] += row.count;
        observation.last = Math.max(row.lastObserved, observation.last ?? 0);
        seen.set(row.account, observation);
    });
    const rows = [...new Set([...users.keys(), ...seen.keys()])].map(account => {
        const user = users.get(account);
        const assigned = user?.assigned ?? null;
        const object = objectGrant(assigned);
        const app = appGrant(assigned);
        const observation = seen.get(account);
        return { account, assigned, locked: user?.locked ?? null, object, app,
            match: Boolean(object && app && user?.locked === false && rules.disabled === false),
            last: observation?.last ?? null, counts: observation?.counts ?? {
                dashboard_requests: 0, scheduled_jobs: 0, unverified_jobs: 0 } };
    }).sort((a, b) => Number(Boolean(b.last)) - Number(Boolean(a.last)) || Number(a.match) - Number(b.match) ||
        (b.last ?? 0) - (a.last ?? 0) || a.account.localeCompare(b.account));
    const sources = usage.sources.map(source => {
        const raw = telemetry?.results?.filter(row => row.kind === 'source' && row.stream === source.stream);
        const span = raw?.length === 1 ? raw[0] : null;
        const hours = readHours(span?.hours);
        return { label: source.label, hours, coverage: sourceCoverageForWindow(Number(span?.events),
            stamp(span?.first, start, end), stamp(span?.last, start, end), iso(start), iso(end), hours) };
    });
    let activity: Entitlements['activity'] = 'available';
    if (usage.limited || notBefore > start || sources.some(s => s.coverage !== 'complete')) { activity = 'limited'; }
    if (!telemetry || (!seen.size && sources.every(source => source.coverage === 'unavailable'))) { activity = 'unavailable'; }
    return { objectId, scanId, windowDays, start, end, notBefore, checkedAt: Math.floor(Date.now() / 1000),
        rows, rules, sources, activity, rolePaths, directorySize: directory?.length ?? null,
        directoryIncomplete: !directory || directory.some(user => !user.assigned || user.locked === null),
        rolesAvailable: Boolean(roles?.length), graphIncomplete: !roles?.length || resolver.incomplete() };
}
