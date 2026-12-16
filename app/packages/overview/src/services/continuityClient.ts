import type { InventoryClient } from '../types';
import { planContinuity, type ContinuityScope } from './continuity';
import { readVerifiedActivity } from './downstreamUsageClient';
import { inventoryOwner, USER_USAGE_APP } from './userUsage';
import { readUsageCatalog, requireNamedUsageAccess } from './userUsageClient';

export async function readContinuity(readSnapshot: NonNullable<InventoryClient['getSavedDependencySnapshot']>,
    scope: ContinuityScope, signal: AbortSignal) {
    const { app, account, scanId, end, days } = scope;
    if (signal.aborted || !USER_USAGE_APP.test(app) || !/^scan-[A-Za-z0-9-]+$/.test(scanId) ||
        !account?.trim() || account.length > 256 || !inventoryOwner(account) || ![30, 90, 180].includes(days) ||
        !Number.isSafeInteger(end) || end <= days * 86400 || end > Date.now() / 1000) {
        throw new Error('Invalid retirement check.');
    }
    await requireNamedUsageAccess(signal);
    if (signal.aborted) { throw new Error('Retirement check cancelled.'); }
    const snapshot = await readSnapshot(scanId);
    if (signal.aborted || snapshot.scan.scanId !== scanId || !snapshot.objects.some(o => o.app === app)) {
        throw new Error('The selected inventory is unavailable.');
    }
    const [dashboards, searches] = await Promise.all([
        readUsageCatalog('dashboard_view', app, signal).catch(() => null),
        readUsageCatalog('saved_search_execution', app, signal, true).catch(() => null),
    ]);
    if (signal.aborted) { throw new Error('Retirement check cancelled.'); }
    const plan = planContinuity(scope, snapshot, { dashboards, searches });
    const { rows, limited, sources } = await readVerifiedActivity(plan.verified, end - days * 86400, end, signal);
    return plan.finish(rows, limited || sources.some(source => source.first > end - days * 86400 || source.last < end - 86400));
}
