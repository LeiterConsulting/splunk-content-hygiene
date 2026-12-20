import type { InventoryClient } from '../types';
import { validApps, type ActivityReport } from './activity';
import { roleNames } from './entitlements';
import { readAccessContext } from './entitlementsClient';
import { compareRoleImpact } from './roleImpact';
import { readUsageCatalog, requireNamedUsageAccess } from './userUsageClient';

export async function readRoleImpact(load: InventoryClient['getLatestSnapshot'], report: ActivityReport,
    selected: string, signal: AbortSignal) {
    const { scanId, apps, end, start, days } = report;
    if (signal.aborted || !validApps(apps) || apps.length !== 1 || !/^scan-[A-Za-z0-9-]+$/.test(scanId) ||
        !roleNames([selected]) || !report.members.has(selected) || ![30, 90, 180].includes(days) ||
        !Number.isSafeInteger(end) || end - start !== days * 86400 || start <= 0 || end > Date.now() / 1000) {
        throw new Error('Invalid role impact scope.');
    }
    await requireNamedUsageAccess(signal);
    if (signal.aborted) { throw new Error('Role check cancelled.'); }
    const snapshot = await load('overview');
    const [app] = apps;
    if (!snapshot || signal.aborted || snapshot.scan.scanId !== scanId || snapshot.scan.completedAt !== report.scanCompleted ||
        !snapshot.objects.some(o => o.app === app)) { throw new Error('The selected inventory changed.'); }
    const [access, dashboards, searches] = await Promise.all([
        readAccessContext(app, signal),
        readUsageCatalog('dashboard_view', app, signal).catch(() => null),
        readUsageCatalog('saved_search_execution', app, signal).catch(() => null),
    ]);
    if (signal.aborted) { throw new Error('Role check cancelled.'); }
    return compareRoleImpact(report, selected, snapshot, { ...access, dashboards, searches });
}
