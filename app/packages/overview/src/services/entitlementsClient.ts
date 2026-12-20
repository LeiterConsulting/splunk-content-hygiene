import type { ObjectUsageScope, UsageWindowDays } from '../types';
import { buildObjectUsage, objectUsageQuery, objectUsageStart, objectUsageType } from './objectUsage';
import { readEntries, readPermissions, readUsageCatalog, readUsageTelemetry, requireNamedUsageAccess } from './userUsageClient';
import { compareAccess, roleNames, type Entitlements } from './entitlements';

const flag = (input: unknown): boolean | null => typeof input === 'boolean' ? input : null;

export async function readAccessContext(appName: string, signal: AbortSignal) {
    // Keep independent evidence usable if a particular source is unavailable.
    const list = (endpoint: string, fields: string[]) =>
        readEntries(endpoint, {}, entry => entry.name ?? '', ['name', ...fields], signal);
    const [directory, roles, app] = await Promise.all([
        list('authentication/users', ['roles', 'locked-out']).then(entries => entries.map(entry => ({
            name: entry.name!, assigned: roleNames(entry.content?.roles), locked: flag(entry.content?.['locked-out']),
        }))).catch(() => null),
        list('authorization/roles', ['imported_roles', 'capabilities']).then(entries => entries.map(entry => ({
            name: entry.name!, imports: roleNames(entry.content?.imported_roles),
            bypass: roleNames(entry.content?.capabilities)?.includes('admin_all_objects') ?? null,
        }))).catch(() => null),
        list('apps/local', ['disabled', 'eai:acl']).then(entries => entries.find(entry => entry.name === appName)).catch(() => null),
    ]);
    return { directory, roles, appRead: app ? roleNames(readPermissions(app), true) : null, disabled: flag(app?.content?.disabled) };
}

export async function readEntitlements(scope: ObjectUsageScope, days: UsageWindowDays, signal: AbortSignal): Promise<Entitlements> {
    const { object, scanId } = scope;
    const type = objectUsageType(object);
    if (signal.aborted || !type || object.inventoryScanId !== scanId || !/^scan-[A-Za-z0-9-]+$/.test(scanId) || ![30, 90, 180].includes(days)) {
        throw new Error('Unsupported saved object scope.');
    }
    await requireNamedUsageAccess(signal);
    const end = Math.floor(Date.now() / 1000);
    const start = end - days * 86400;
    const catalog = await readUsageCatalog(type, object.app, signal);
    const notBefore = Math.ceil(objectUsageStart(scope, catalog, start));
    const match = catalog.find(entry => entry.app === object.app && entry.name === object.canonicalName);
    if (signal.aborted || !match || !(notBefore < end)) { throw new Error('No verified object.'); }

    const [{ directory, roles, appRead, disabled }, telemetry] = await Promise.all([
        readAccessContext(object.app, signal),
        readUsageTelemetry(objectUsageQuery(object, notBefore, { start, end }), start, end, signal).catch(() => null),
    ]);
    if (signal.aborted) { throw new Error('Access read cancelled.'); }
    const usage = buildObjectUsage(scope, days, end, notBefore, telemetry ?? { results: [] }, null);
    return compareAccess(usage, telemetry, {
        app: appRead, disabled,
        object: roleNames(match.readRoles, true),
    }, directory, roles);
}
