import { username } from '@splunk/splunk-utils/config';
import { createRESTURL } from '@splunk/splunk-utils/url';
import { splunkRequest } from './rest';
import { buildUserUsage, USER_USAGE_APP, userUsageKinds, userUsageQuery } from './userUsage';
import type { UsageCatalog, UsageRow, UsageTelemetry } from './userUsage';
import type { InventoryClient, UsageActivityKind, UsageWindowDays, UserUsageReport } from '../types';

interface Entry { name?: string; updated?: string; acl?: UsageRow; content?: UsageRow }
interface Entries { entry?: Entry[]; paging?: { total?: number } }
const bound = 10000;
const get = async <T,>(endpoint: string, namespace: { owner?: string; app?: string }, params: URLSearchParams, signal: AbortSignal): Promise<T> => {
    params.set('output_mode', 'json');
    return splunkRequest<T>(`${createRESTURL(endpoint, namespace)}?${params}`, { signal, cache: 'no-store' }, [200], 15000, 2 * 1024 * 1024);
};

export async function readEntries(endpoint: string, namespace: { owner?: string; app?: string }, key: (entry: Entry) => string,
    fields: string[], signal: AbortSignal): Promise<Entry[]> {
    const entries = new Map<string, Entry>();
    let total: number | undefined;
    /* eslint-disable no-await-in-loop -- Bound sequential native pages per catalog. */
    while (total === undefined || entries.size < total) {
        const params = new URLSearchParams({ offset: String(entries.size), count: '200', sort_key: 'name', sort_dir: 'asc' });
        fields.forEach(field => params.append('f', field));
        const response = await get<Entries>(endpoint, namespace, params, signal);
        const next = response?.paging?.total;
        const rows = response?.entry;
        if (typeof next !== 'number' || !Number.isSafeInteger(next) || next < 0 || next > bound || (total !== undefined && next !== total) ||
            !Array.isArray(rows) || rows.length > 200 || entries.size + rows.length > next || (!rows.length && entries.size < next)) {
            throw new Error('The visible catalog could not be verified.');
        }
        rows.forEach(entry => {
            const id = key(entry);
            if (!entry.name || entries.has(id)) { throw new Error('The visible catalog was inconsistent.'); }
            entries.set(id, entry);
        });
        total = next;
    }
    /* eslint-enable no-await-in-loop */
    return [...entries.values()];
}

const accessList = (entry: Entry): UsageRow => entry.acl ?? (typeof entry.content?.['eai:acl'] === 'object' ? entry.content['eai:acl'] as UsageRow : {}) ?? {};
export const readPermissions = (entry: Entry): unknown => (accessList(entry).perms as UsageRow | undefined)?.read;

const identity = (entry: Entry): UsageCatalog[number] => {
    const acl = accessList(entry);
    if (!entry.name || typeof acl.app !== 'string' || typeof acl.sharing !== 'string') { throw new Error('Catalog identity unavailable.'); }
    return { name: entry.name, app: acl.app, sharing: acl.sharing, owner: typeof acl.owner === 'string' ? acl.owner : null,
        updated: entry.updated, readRoles: readPermissions(entry) };
};
export const readUsageCatalog = async (kind: UsageActivityKind, app: string, signal: AbortSignal, schedules = false): Promise<UsageCatalog> => {
    const scheduleFields = schedules && kind === 'saved_search_execution' ? ['is_scheduled', 'disabled'] : [];
    const entries = await readEntries(kind === 'dashboard_view' ? 'data/ui/views' : 'saved/searches', { owner: '-', app },
        entry => { const { name, app: scope, owner, sharing } = identity(entry); return JSON.stringify([name, scope, owner, sharing]); },
        ['name', 'eai:acl', 'updated', ...scheduleFields], signal);
    return entries.map(entry => {
        const item = identity(entry);
        if (!scheduleFields.length) { return item; }
        const { is_scheduled: scheduled, disabled } = entry.content ?? {};
        return { ...item, scheduled: typeof scheduled === 'boolean' ? scheduled : undefined,
            disabled: typeof disabled === 'boolean' ? disabled : undefined };
    });
};

export async function readUsageTelemetry(search: string, earliest: number, latest: number, signal: AbortSignal): Promise<UsageTelemetry> {
    const body = new URLSearchParams({ search, exec_mode: 'oneshot', output_mode: 'json', count: '0',
        earliest_time: String(earliest), latest_time: String(latest), max_time: '110', timeout: '120' });
    const response = await splunkRequest<UsageTelemetry>(createRESTURL('search/jobs', { owner: username || '-', app: 'content_hygiene' }), {
        method: 'POST', body: String(body), signal, cache: 'no-store', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    }, [200, 201], 130000, 8 * 1024 * 1024);
    if (!Array.isArray(response?.results)) { throw new Error('No verified telemetry result.'); }
    return response;
}

export async function requireNamedUsageAccess(signal: AbortSignal): Promise<void> {
    const context = await get<Entries>('authentication/current-context', {}, new URLSearchParams(), signal);
    const capabilities = context?.entry?.[0]?.content?.capabilities;
    const callerRoles = context?.entry?.[0]?.content?.roles;
    // Resolving a name based on a catalog that cannot see its private shadow
    // would disclose activity against the wrong object. Do not elevate callers.
    if (!Array.isArray(capabilities) || !capabilities.includes('admin_all_objects') ||
        !Array.isArray(callerRoles) || !callerRoles.some(role => ['admin', 'sc_admin', 'content_hygiene_operator'].includes(role))) {
        throw new Error('Usage by user requires existing permission to see all object namespaces. No permissions were changed.');
    }
}

export const readUsageRoles = (signal: AbortSignal): Promise<{ readAt: string; roles: Map<string, string[]>; incomplete: boolean } | null> =>
    readEntries('authentication/users', {}, entry => entry.name ?? '', ['name', 'roles'], signal)
        .then(entries => {
            const roles = new Map<string, string[]>();
            entries.forEach(entry => {
                const assigned = entry.content?.roles;
                if (Array.isArray(assigned) && assigned.every(role => typeof role === 'string' && role.trim())) {
                    roles.set(entry.name!, [...new Set<string>(assigned)]);
                }
            });
            return { readAt: new Date().toISOString(), roles, incomplete: roles.size !== entries.length };
        })
        .catch(() => null);

export async function readUserUsage(readInventory: InventoryClient['getLatestSnapshot'], app: string, scanId: string,
    windowDays: UsageWindowDays, signal: AbortSignal): Promise<UserUsageReport> {
    if (!USER_USAGE_APP.test(app) || !/^scan-[A-Za-z0-9-]+$/.test(scanId) || ![30, 90, 180].includes(windowDays)) {
        throw new Error('Choose a supported app, inventory, and usage window.');
    }
    await requireNamedUsageAccess(signal);
    const snapshot = await readInventory('overview');
    if (signal.aborted || !snapshot || snapshot.scan.scanId !== scanId || !snapshot.objects.some(object => object.app === app)) {
        throw new Error('The inventory changed or is unavailable. Reopen App inventory and retry.');
    }
    const latest = Math.floor(Date.now() / 1000);
    const earliest = latest - windowDays * 86400;
    const rolesPromise = readUsageRoles(signal);
    const sourcesPromise = Promise.all(userUsageKinds.map(async kind => {
        try {
            const currentCatalog = await readUsageCatalog(kind, app, signal);
            return { kind, catalog: currentCatalog, telemetry: await readUsageTelemetry(userUsageQuery(kind, app, earliest, latest), earliest, latest, signal) };
        } catch { return { kind, catalog: null, telemetry: null }; }
    }));
    const [directory, inputs] = await Promise.all([rolesPromise, sourcesPromise]);
    if (signal.aborted) { throw new Error('Usage read cancelled.'); }
    return buildUserUsage(app, scanId, windowDays, new Date(earliest * 1000).toISOString(), new Date(latest * 1000).toISOString(),
        snapshot.objects, directory?.roles ?? null, directory?.readAt ?? null, inputs, snapshot.scan.completedAt);
}
