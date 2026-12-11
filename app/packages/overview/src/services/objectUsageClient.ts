import type { ObjectUsageScope, UsageWindowDays, ObjectUsageReport } from '../types';
import { buildObjectUsage, objectUsageQuery, objectUsageStart, objectUsageType } from './objectUsage';
import { readUsageCatalog, readUsageRoles, readUsageTelemetry, requireNamedUsageAccess } from './userUsageClient';

export async function readObjectUsage(scope: ObjectUsageScope, days: UsageWindowDays, signal: AbortSignal): Promise<ObjectUsageReport> {
    const type = objectUsageType(scope.object);
    if (!type || scope.object.inventoryScanId !== scope.scanId || !/^scan-[A-Za-z0-9-]+$/.test(scope.scanId) || ![30, 90, 180].includes(days)) {
        throw new Error('Unsupported saved object scope.');
    }
    await requireNamedUsageAccess(signal);
    const end = Math.floor(Date.now() / 1000);
    const start = end - days * 86400;
    const [telemetry, roles] = await Promise.all([
        readUsageCatalog(type, scope.object.app, signal).then(catalog => {
            const notBefore = Math.ceil(objectUsageStart(scope, catalog, start));
            return readUsageTelemetry(objectUsageQuery(scope.object, notBefore), start, end, signal).then(data => ({ data, notBefore }));
        }),
        readUsageRoles(signal),
    ]);
    if (signal.aborted) { throw new Error('Usage read cancelled.'); }
    return buildObjectUsage(scope, days, end, telemetry.notBefore, telemetry.data, roles);
}
