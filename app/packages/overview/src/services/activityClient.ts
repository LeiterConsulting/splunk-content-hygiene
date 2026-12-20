import type { InventoryClient, UsageWindowDays } from '../types';
import { activityQuery, buildActivity, validApps } from './activity';
import { userUsageKinds } from './userUsage';
import { readEntries, readUsageCatalog, readUsageTelemetry, requireNamedUsageAccess } from './userUsageClient';
import { accountEvidence } from './accountEvidence';
import { roleNames } from './entitlements';
import { dashboardInventoryVerified } from './appAdoption';

async function readRoleCatalog(signal: AbortSignal) {
    const entries = await readEntries('authorization/roles', {}, entry => entry.name ?? '',
        ['name', 'imported_roles'], signal);
    return entries.map(entry => {
        if (!roleNames([entry.name])) { throw new Error('Invalid role name.'); }
        return { name: entry.name!, imports: roleNames(entry.content?.imported_roles) };
    });
}

async function readDirectory(signal: AbortSignal) {
    const entries = await readEntries('authentication/users', {}, entry => entry.name ?? '',
        ['name', 'roles', 'locked-out', 'last_successful_login'], signal);
    const readAt = new Date();
    const accounts = new Map(entries.map(entry => {
        if (typeof entry.name !== 'string' || !entry.name.trim()) { throw new Error('Invalid directory name.'); }
        return [entry.name, accountEvidence(entry.content, readAt.getTime() / 1000)] as const;
    }));
    const roles = new Map<string, string[]>();
    accounts.forEach(({ assigned }, name) => { if (assigned) { roles.set(name, assigned); } });
    return { readAt: readAt.toISOString(), roles, accounts, incomplete: roles.size !== entries.length };
}

export async function readActivity(readInventory: InventoryClient['getLatestSnapshot'], apps: string[], scanId: string,
    days: UsageWindowDays, signal: AbortSignal) {
    if (!validApps(apps) || !/^scan-[A-Za-z0-9-]+$/.test(scanId) || ![30, 90, 180].includes(days)) {
        throw new Error('Invalid activity scope.');
    }
    await requireNamedUsageAccess(signal);
    const snapshot = await readInventory('overview');
    if (signal.aborted || !snapshot || snapshot.scan.scanId !== scanId ||
        apps.some(app => !snapshot.objects.some(object => object.app === app && object.inventoryScanId === scanId))) {
        throw new Error('The selected inventory is unavailable.');
    }
    const end = Math.floor(Date.now() / 1000);
    const start = end - days * 86400;
    // Do not issue a search for each account, object or role. Multi-app reads stay direct-only.
    const roleCatalog = apps.length === 1 ? readRoleCatalog(signal).catch(() => null) : null;
    const [directory, roles, inputs] = await Promise.all([readDirectory(signal).catch(() => null), roleCatalog, Promise.all(userUsageKinds.map(async kind => {
        const catalogs = new Map(await Promise.all(apps.map(async app =>
            [app, await readUsageCatalog(kind, app, signal).catch(() => null)] as const)));
        const eligible = apps.filter(app => catalogs.get(app));
        const telemetry = !signal.aborted && eligible.length ?
            await readUsageTelemetry(activityQuery(kind, eligible, start, end), start, end, signal).catch(() => null) : null;
        return { kind, catalogs, telemetry, dashboardInventoryVerified: kind === 'dashboard_view' && apps.length === 1 &&
            dashboardInventoryVerified(snapshot.scan, snapshot.objects) };
    }))]);
    if (signal.aborted) { throw new Error('Activity read cancelled.'); }
    return buildActivity(apps, scanId, days, end, snapshot.objects, snapshot.scan.completedAt, inputs, directory,
        snapshot.scan.analysisStatus !== 'complete' || snapshot.scan.scanType !== 'full' ||
        snapshot.scan.status !== 'succeeded' || snapshot.scan.warningCount > 0, roles);
}
