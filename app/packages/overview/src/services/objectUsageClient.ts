import type { ObjectUsageScope, UsageWindowDays, ObjectUsageReport } from '../types';
import { buildObjectUsage, objectUsageQuery, objectUsageStart, objectUsageType } from './objectUsage';
import { readUsageCatalog, readUsageRoles, readUsageTelemetry, requireNamedUsageAccess } from './userUsageClient';
import { eventRoleQuery, parseEventRoles } from './eventRoles';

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
            return Promise.all([
                readUsageTelemetry(objectUsageQuery(scope.object, notBefore), start, end, signal),
                type === 'saved_search_execution' ? readUsageTelemetry(eventRoleQuery(scope.object, notBefore), notBefore, end, signal).catch(() => null) : null,
            ]).then(([data, structured]) => ({ data, structured, notBefore }));
        }),
        readUsageRoles(signal),
    ]);
    if (signal.aborted) { throw new Error('Usage read cancelled.'); }
    const report = buildObjectUsage(scope, days, end, telemetry.notBefore, telemetry.data, roles);
    if (type === 'dashboard_view') { return report; }
    const eventRoles = parseEventRoles(telemetry.structured, telemetry.notBefore, end);
    const current = new Map(report.currentRoles.map(row => [row.account, row.roles]));
    eventRoles.rows.forEach(({ account }) => {
        const assigned = roles?.roles.get(account);
        if (assigned) { current.set(account, assigned); }
    });
    return { ...report, eventRoles, currentRoles: [...current].map(([account, assigned]) => ({ account, roles: assigned })) };
}
