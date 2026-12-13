import type { InventoryClient, UsageWindowDays } from '../types';
import { activityQuery, buildActivity, validApps } from './activity';
import { userUsageKinds } from './userUsage';
import { readUsageCatalog, readUsageRoles, readUsageTelemetry, requireNamedUsageAccess } from './userUsageClient';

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
    const [directory, inputs] = await Promise.all([readUsageRoles(signal), Promise.all(userUsageKinds.map(async kind => {
        const catalogs = new Map(await Promise.all(apps.map(async app =>
            [app, await readUsageCatalog(kind, app, signal).catch(() => null)] as const)));
        const eligible = apps.filter(app => catalogs.get(app));
        const telemetry = !signal.aborted && eligible.length ?
            await readUsageTelemetry(activityQuery(kind, eligible, start, end), start, end, signal).catch(() => null) : null;
        return { kind, catalogs, telemetry };
    }))]);
    if (signal.aborted) { throw new Error('Activity read cancelled.'); }
    return buildActivity(apps, scanId, days, end, snapshot.objects, snapshot.scan.completedAt, inputs, directory);
}
