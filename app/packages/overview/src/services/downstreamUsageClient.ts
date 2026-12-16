import type { ContentObject, UsageActivityKind, UsageWindowDays } from '../types';
import { objectUsageStart, objectUsageType } from './objectUsage';
import { DOWNSTREAM_LIMIT, downstreamIdentity, downstreamQuery, parseDownstream } from './downstreamUsage';
import type { DownstreamReport, DownstreamScope, DownstreamResult, VerifiedDependent } from './downstreamUsage';
import { readUsageCatalog, readUsageTelemetry, requireNamedUsageAccess } from './userUsageClient';

export async function readDownstreamUsage(scope: DownstreamScope, days: UsageWindowDays, signal: AbortSignal): Promise<DownstreamReport> {
    const { candidates, scanId, scanCompletedAt } = scope;
    if (!/^scan-[A-Za-z0-9-]+$/.test(scanId) || ![30, 90, 180].includes(days) || !candidates.length || candidates.length > DOWNSTREAM_LIMIT ||
        candidates.some(object => object.inventoryScanId !== scanId || !objectUsageType(object)) ||
        new Set(candidates.map(object => object.objectId)).size !== candidates.length ||
        new Set(candidates.map(downstreamIdentity)).size !== candidates.length) {
        throw new Error('Invalid saved activity scope.');
    }
    await requireNamedUsageAccess(signal);
    const end = Math.floor(Date.now() / 1000);
    const start = end - days * 86400;
    type Group = { type: UsageActivityKind; app: string; items: Array<{ object: ContentObject; slot: number }> };
    const groups = new Map<string, Group>();
    candidates.forEach((object, slot) => {
        const type = objectUsageType(object)!;
        const key = `${type}:${object.app}`;
        const group = groups.get(key) ?? { type, app: object.app, items: [] };
        group.items.push({ object, slot }); groups.set(key, group);
    });
    const verified: VerifiedDependent[] = [];
    const outcomes = new Map<string, DownstreamResult>();
    const pending = [...groups.values()];
    const verify = async ({ type, app, items }: Group): Promise<void> => {
        const catalog = await readUsageCatalog(type, app, signal).catch(() => null);
        items.forEach(({ object, slot }) => {
            const candidate = { object, scanId, scanCompletedAt };
            try {
                if (!catalog) { throw new Error('Catalog unavailable'); }
                verified.push({ scope: candidate, slot, notBefore: Math.ceil(objectUsageStart(candidate, catalog, start)) });
            } catch { outcomes.set(object.objectId, { objectId: object.objectId, status: 'identity_unverified', weeks: [] }); }
        });
    };
    // Group reads by app/type and keep catalog requests bounded on large graphs.
    for (let offset = 0; offset < pending.length && !signal.aborted; offset += 4) {
        // eslint-disable-next-line no-await-in-loop -- Bound concurrency to four catalogs.
        await Promise.all(pending.slice(offset, offset + 4).map(verify));
    }
    if (signal.aborted) { throw new Error('Activity read cancelled.'); }
    const activity = await readVerifiedActivity(verified, start, end, signal);
    activity.rows.forEach(row => outcomes.set(row.objectId, row));
    return { scanId, days, start, end, rows: candidates.map(object => outcomes.get(object.objectId)!),
        sources: activity.sources, limited: activity.limited };
}

// Callers have already checked the operator, exact inventory and live identities.
export async function readVerifiedActivity(verified: VerifiedDependent[], start: number, end: number, signal: AbortSignal) {
    if (signal.aborted) { throw new Error('Activity read cancelled.'); }
    const types: UsageActivityKind[] = ['dashboard_view', 'saved_search_execution'];
    const responses = await Promise.all(types.map(async type => {
        const batch = verified.filter(item => objectUsageType(item.scope.object) === type).sort((a, b) => a.slot - b.slot);
        if (!batch.length) { return null; }
        try {
            const data = await readUsageTelemetry(downstreamQuery(type, batch), start, end, signal);
            return parseDownstream(type, batch, data, start, end);
        } catch {
            return { objects: batch.map(({ scope: { object } }) => ({ objectId: object.objectId, status: 'source_unavailable', weeks: [] } as DownstreamResult)),
                sources: [], limited: true };
        }
    }));
    if (signal.aborted) { throw new Error('Activity read cancelled.'); }
    return { rows: responses.flatMap(response => response?.objects ?? []),
        sources: responses.flatMap(response => response?.sources ?? []), limited: responses.some(response => response?.limited) };
}
