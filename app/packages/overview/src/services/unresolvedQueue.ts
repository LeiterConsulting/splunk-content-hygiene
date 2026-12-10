import { buildDependencyIndex } from './dependencyGraph';
import { unresolvedReasonCode, unresolvedReasonLabels } from './objectDependencyEvidence';
import type { UnresolvedReasonCode } from './objectDependencyEvidence';
import type { InventorySnapshot } from '../types';
import type { SavedQueueExplorerParams } from '../utils/navigation';

interface QueueObject {
    objectId: string;
    name: string;
    objectType: string;
    referenceCount: number;
}
interface QueueGroup {
    reason: UnresolvedReasonCode;
    label: string;
    affectedObjectCount: number;
    referenceCount: number;
    objects: QueueObject[];
}
export interface UnresolvedQueueReport {
    version: 1;
    app: string;
    scanId: string;
    capturedAt: string;
    limited: boolean;
    appObjectCount: number;
    affectedObjectCount: number;
    referenceCount: number;
    groups: QueueGroup[];
}

/** Each recorded outgoing reference belongs to its source object, not the
 * unresolved target or the app enabled in the current browser session. */
export function buildUnresolvedQueue(app: string, snapshot: InventorySnapshot): UnresolvedQueueReport {
    const index = buildDependencyIndex(snapshot.objects, snapshot.edges);
    const appObjects = [...index.objects.values()].filter(object => object.app === app);
    const affected = new Set<string>();
    const groupsByReason = new Map<UnresolvedReasonCode, QueueGroup>();
    let referenceCount = 0;
    appObjects.forEach(object => {
        const counts = new Map<UnresolvedReasonCode, number>();
        const seen = new Set<string>();
        (index.outbound.get(object.objectId) ?? []).forEach(edge => {
            if (seen.has(edge.edgeId)) { return; }
            seen.add(edge.edgeId);
            const reason = unresolvedReasonCode(edge, index);
            if (reason) { counts.set(reason, (counts.get(reason) ?? 0) + 1); }
        });
        counts.forEach((count, reason) => {
            affected.add(object.objectId);
            referenceCount += count;
            const group = groupsByReason.get(reason) ?? { reason, label: unresolvedReasonLabels[reason],
                affectedObjectCount: 0, referenceCount: 0, objects: [] };
            group.affectedObjectCount += 1;
            group.referenceCount += count;
            group.objects.push({ objectId: object.objectId, name: object.name, objectType: object.objectType, referenceCount: count });
            groupsByReason.set(reason, group);
        });
    });
    const groups = [...groupsByReason.values()].sort((a, b) =>
        b.affectedObjectCount - a.affectedObjectCount || b.referenceCount - a.referenceCount || a.reason.localeCompare(b.reason));
    groups.forEach(group => group.objects.sort((a, b) =>
        b.referenceCount - a.referenceCount || a.name.localeCompare(b.name) || a.objectId.localeCompare(b.objectId)));
    const { scan } = snapshot;
    return { version: 1, app, scanId: scan.scanId, capturedAt: scan.completedAt ?? scan.startedAt,
        limited: scan.status !== 'succeeded' || scan.analysisStatus !== 'complete' || scan.errors.length > 0,
        appObjectCount: appObjects.length, affectedObjectCount: affected.size, referenceCount, groups };
}

export function queueExplorerParams(scan: string, object: string, reason: UnresolvedReasonCode): SavedQueueExplorerParams {
    return { object, scan, tab: 'relationships', direction: 'outbound', group: 'all', related: 'all',
        kind: 'unresolved', reason, evidenceScan: '1' };
}

export function unresolvedQueueCsv(report: UnresolvedQueueReport) {
    const scope = [report.app, report.scanId, report.capturedAt, report.limited, report.appObjectCount, report.affectedObjectCount, report.referenceCount];
    return {
        columns: ['App', 'Saved scan ID', 'Scan captured', 'Limited evidence', 'Captured app objects', 'Affected app objects',
            'App unresolved references', 'Reason code', 'Reason', 'Affected objects for reason', 'References for reason',
            'Source object ID', 'Source object', 'Type', 'References on source object'],
        rows: report.groups.length ? report.groups.flatMap(group => group.objects.map(object => [...scope, group.reason, group.label,
            group.affectedObjectCount, group.referenceCount, object.objectId, object.name, object.objectType, object.referenceCount])) :
            [[...scope, '', '', '', '', '', '', '', '']],
    };
}
