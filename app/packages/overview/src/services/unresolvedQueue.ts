import { buildDependencyIndex } from './dependencyGraph';
import { unresolvedReasonCode, unresolvedReasonLabels } from './objectDependencyEvidence';
import type { UnresolvedReasonCode } from './objectDependencyEvidence';
import type { DependencyEdge, InventorySnapshot } from '../types';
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

interface TargetReference {
    edgeId: string;
    objectId: string;
    name: string;
    objectType: string;
    relation: string;
    reason: UnresolvedReasonCode;
    sourceLocation: string | null;
}
export interface QueueTarget {
    key: string;
    targetId: string | null;
    name: string;
    type: string | null;
    namespace: string | null;
    affectedObjectCount: number;
    reasons: UnresolvedReasonCode[];
    references: TargetReference[];
}

export const targetNextCheck: Record<UnresolvedReasonCode, string> = {
    catalog_no_match: 'Check the recorded name in the requested app and whether it is shared there.',
    catalog_unverified: 'Check the saved scan’s catalog coverage before interpreting the missing match.',
    ambiguous_scope: 'Check which exact-name candidates are visible from the source app.',
    variable_index: 'Check where the source sets the index variable. The saved scan does not know its value.',
    conflicting_records: 'Inspect the source’s conflicting saved references before drawing a conclusion.',
    endpoint_not_captured: 'Check whether the saved scan covered the linked object and its app.',
    not_recorded: 'Open a source in Explorer and inspect the recorded reference and scan coverage.',
};

function targetIdentity(edge: DependencyEdge, reason: UnresolvedReasonCode, index: ReturnType<typeof buildDependencyIndex>) {
    const known = index.objects.get(edge.targetId);
    // Captured IDs encode exact type, lookup context, and selector. Do not
    // infer a namespace from the source app when the record doesn't name one.
    const parts = /^(?:missing::)?([a-z][a-z0-9_]*)::([A-Za-z0-9][A-Za-z0-9._-]{0,255})::(.+)$/s.exec(edge.targetId);
    const conflict = reason === 'conflicting_records';
    const scoped = !conflict && Boolean(known?.app || parts);
    return {
        key: scoped ? JSON.stringify(['target', edge.targetId]) : JSON.stringify(['reference', edge.sourceId, edge.edgeId]),
        targetId: conflict ? null : edge.targetId,
        name: conflict ? 'Conflicting target records' : known?.name ?? parts?.[3] ?? (edge.targetId || 'Target not recorded'),
        type: conflict ? null : known?.objectType ?? parts?.[1] ?? null,
        namespace: conflict ? null : known?.app || parts?.[2] || null,
    };
}

/** Each recorded outgoing reference belongs to its source object, not the
 * unresolved target or the app enabled in the current browser session. */
export function buildUnresolvedQueue(app: string, snapshot: InventorySnapshot): UnresolvedQueueReport {
    return buildQueueEvidence(app, snapshot).report;
}

export function buildQueueEvidence(app: string, snapshot: InventorySnapshot): { report: UnresolvedQueueReport; targets: QueueTarget[] } {
    const index = buildDependencyIndex(snapshot.objects, snapshot.edges);
    const appObjects = [...index.objects.values()].filter(object => object.app === app);
    const affected = new Set<string>();
    const groupsByReason = new Map<UnresolvedReasonCode, QueueGroup>();
    const targetsById = new Map<string, { target: QueueTarget; sources: Set<string>; reasons: Set<UnresolvedReasonCode> }>();
    let referenceCount = 0;
    appObjects.forEach(object => {
        const counts = new Map<UnresolvedReasonCode, number>();
        const seen = new Set<string>();
        (index.outbound.get(object.objectId) ?? []).forEach(edge => {
            if (seen.has(edge.edgeId)) { return; }
            seen.add(edge.edgeId);
            const reason = unresolvedReasonCode(edge, index);
            if (!reason) { return; }
            counts.set(reason, (counts.get(reason) ?? 0) + 1);
            const identity = targetIdentity(edge, reason, index);
            let entry = targetsById.get(identity.key);
            if (!entry) {
                entry = { target: { ...identity, affectedObjectCount: 0, reasons: [], references: [] }, sources: new Set(), reasons: new Set() };
                targetsById.set(identity.key, entry);
            }
            entry.sources.add(object.objectId);
            entry.reasons.add(reason);
            entry.target.references.push({ edgeId: edge.edgeId, objectId: object.objectId, name: object.name,
                objectType: object.objectType, relation: edge.relation, reason, sourceLocation: reason === 'conflicting_records' ? null : edge.sourceLocation });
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
    const targets = [...targetsById.values()].map(({ target, sources, reasons }) => ({ ...target,
        affectedObjectCount: sources.size, reasons: [...reasons].sort(),
        references: target.references.sort((a, b) => a.name.localeCompare(b.name) || a.objectId.localeCompare(b.objectId) ||
            (a.sourceLocation ?? '').localeCompare(b.sourceLocation ?? '') || a.edgeId.localeCompare(b.edgeId)),
    })).sort((a, b) => b.affectedObjectCount - a.affectedObjectCount || b.references.length - a.references.length ||
        a.name.localeCompare(b.name) || a.key.localeCompare(b.key));
    const report: UnresolvedQueueReport = { version: 1, app, scanId: scan.scanId, capturedAt: scan.completedAt ?? scan.startedAt,
        limited: scan.status !== 'succeeded' || scan.analysisStatus !== 'complete' || scan.errors.length > 0,
        appObjectCount: appObjects.length, affectedObjectCount: affected.size, referenceCount, groups };
    return { report, targets };
}

export function queueExplorerParams(scan: string, object: string, reason: UnresolvedReasonCode, reference?: string): SavedQueueExplorerParams {
    return { object, scan, tab: 'relationships', direction: 'outbound', group: 'all', related: 'all',
        kind: 'unresolved', reason, evidenceScan: '1', ...(reference ? { reference } : {}) };
}

export function queueTargetReport(report: UnresolvedQueueReport, target: QueueTarget) {
    const { version, app, scanId, capturedAt, limited } = report;
    return { version, app, scanId, capturedAt, limited, target };
}

export function queueTargetCsv(report: UnresolvedQueueReport, target: QueueTarget) {
    const scope = [report.app, report.scanId, report.capturedAt, report.limited, target.targetId ?? '', target.name,
        target.type ?? '', target.namespace ?? '', target.affectedObjectCount, target.references.length];
    return {
        columns: ['App', 'Saved scan ID', 'Scan captured', 'Limited evidence', 'Recorded target ID', 'Recorded target', 'Target type',
            'Recorded namespace', 'Affected objects', 'Target references', 'Reference ID', 'Source object ID', 'Source object',
            'Source type', 'Relationship', 'Reason code', 'Reason', 'Source location'],
        rows: target.references.map(row => [...scope, row.edgeId, row.objectId, row.name, row.objectType, row.relation,
            row.reason, unresolvedReasonLabels[row.reason], row.sourceLocation ?? '']),
    };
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
