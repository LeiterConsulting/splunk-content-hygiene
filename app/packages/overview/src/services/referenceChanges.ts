import type { ChangeSnapshotInfo, InventoryClient, InventorySnapshot } from '../types';
import { isPotentialRelation } from '../utils/dependencySemantics';
import { buildDependencyIndex } from './dependencyGraph';
import { unresolvedReasonCode } from './objectDependencyEvidence';
import { sameChangeCollectorVersions } from './snapshotChanges';

export const changeLabels = {
    new: 'New finding',
    changed: 'Different missing targets',
    repeated: 'Recorded in both',
    absent: 'No longer flagged',
    unknown: 'Cannot verify',
};
export type ChangeKind = keyof typeof changeLabels;
type Witness = { key: string; target: string; relation: string; location: string | null; edgeId: string };
interface Observation {
    name: string;
    type: string;
    flagged: boolean;
    uncertain: boolean;
    witnesses: Witness[];
}

function matchesInfo(a: ChangeSnapshotInfo, b?: ChangeSnapshotInfo) {
    return b && a.scanId === b.scanId && a.completedAt === b.completedAt && a.limited === b.limited &&
        a.scopeDigest === b.scopeDigest && JSON.stringify(Object.entries(a.collectorVersions).sort()) ===
        JSON.stringify(Object.entries(b.collectorVersions).sort());
}

// A repair flag is an observation. Only explicit, corroborating catalog receipts
// can identify what was missing. Ignore scan-local edge IDs and location changes.
function observations(app: string, info: ChangeSnapshotInfo, data: InventorySnapshot) {
    const { scan, objects, edges, findings } = data;
    if (scan.scanId !== info.scanId || scan.scanType !== 'full' || !scan.completedAt ||
        Date.parse(scan.completedAt) !== Date.parse(info.completedAt) ||
        (scan.status !== 'succeeded' && scan.status !== 'partial') ||
        !['complete', 'partial'].includes(scan.analysisStatus) ||
        !matchesInfo(info, { ...info, limited: scan.status !== 'succeeded' || scan.analysisStatus !== 'complete',
            collectorVersions: scan.collectorVersions ?? {} }) ||
        scan.findingCount !== findings.length || scan.objectCount !== objects.length || scan.edgeCount !== edges.length) {
        throw new Error('The saved analysis is incomplete or changed.');
    }
    const index = buildDependencyIndex(objects, edges);
    const repairs = new Set<string>();
    const ids = new Set<string>();
    findings.forEach(finding => {
        if (!finding.findingId || ids.has(finding.findingId) || !index.objects.has(finding.objectId)) {
            throw new Error('The saved findings could not be verified.');
        }
        ids.add(finding.findingId);
        if (['broken_reference', 'repair_required'].includes(finding.findingType)) { repairs.add(finding.objectId); }
    });
    const rows = new Map<string, Observation>();
    objects.forEach(obj => {
        if (obj.app !== app) { return; }
        const flagged = repairs.has(obj.objectId) || obj.healthStatus === 'broken';
        const byTarget = new Map<string, Witness>();
        let uncertain = false;
        (index.outbound.get(obj.objectId) ?? []).forEach(edge => {
            const reason = unresolvedReasonCode(edge, index);
            if (!reason) { return; }
            const match = /^missing::([a-z][a-z0-9_]*)::([^:]+)::(.+)$/s.exec(edge.targetId);
            if (reason !== 'catalog_no_match' || !match || !edge.edgeId || !edge.relation ||
                edge.relation === 'unknown' || edge.confidence === 'unknown' || isPotentialRelation(edge.relation)) {
                uncertain = true;
                return;
            }
            const key = JSON.stringify([edge.relation, edge.targetId]);
            byTarget.set(key, { key, target: `${match[3]} · ${match[1]} in ${match[2]}`, relation: edge.relation,
                location: edge.sourceLocation, edgeId: edge.edgeId });
        });
        const witnesses = [...byTarget.values()].sort((a, b) => Number(a.key > b.key) - Number(a.key < b.key));
        rows.set(obj.objectId, { name: obj.name, type: obj.objectType, flagged, witnesses,
            uncertain: uncertain || flagged !== Boolean(witnesses.length) });
    });
    return rows;
}

export interface ReferenceChange {
    id: string;
    kind: ChangeKind;
    explanation: string;
    earlier?: Observation;
    later?: Observation;
}

function classify(earlier: Observation | undefined, later: Observation | undefined, limited: boolean, blocked: boolean):
    Pick<ReferenceChange, 'kind' | 'explanation'> {
    if (blocked) { return { kind: 'unknown', explanation: 'Read each scan separately.' }; }
    if (!earlier || !later || earlier.type !== later.type) {
        return { kind: 'unknown', explanation: 'The same source object was not seen in both scans.' };
    }
    const repeated = earlier.flagged && later.flagged && earlier.witnesses.length > 0 &&
        earlier.witnesses.length === later.witnesses.length && earlier.witnesses.every((w, i) => w.key === later.witnesses[i].key);
    if (repeated) {
        return { kind: 'repeated', explanation: earlier.uncertain || later.uncertain ?
            'Both scans recorded these missing targets. Other references remain uncertain.' :
            'Both scans recorded the same missing targets.' };
    }
    if (earlier.uncertain || later.uncertain) {
        return { kind: 'unknown', explanation: 'A flag lacks a matching reference or some targets could not be checked.' };
    }
    if (limited) { return { kind: 'unknown', explanation: 'Limited coverage could explain this difference.' }; }
    if (!earlier.flagged) { return { kind: 'new', explanation: 'Only the later scan flagged this object.' }; }
    if (!later.flagged) { return { kind: 'absent', explanation: 'The later scan did not flag this object. Verify it still works.' }; }
    return { kind: 'changed', explanation: 'The missing target or its relationship differs.' };
}

export function validPair(a: ChangeSnapshotInfo, b: ChangeSnapshotInfo) {
    return Boolean(a && b && a.scanId !== b.scanId && Date.parse(a.completedAt) < Date.parse(b.completedAt));
}

export async function readReferenceChanges(client: InventoryClient, app: string, a: ChangeSnapshotInfo, b: ChangeSnapshotInfo) {
    if (!app || !validPair(a, b) || !client.getSavedDependencySnapshot || !client.listChangeSnapshots) {
        throw new Error('Select an app and two different full scans in time order.');
    }
    const read = client.getSavedDependencySnapshot;
    const [before, after] = await Promise.all([a, b].map(async info =>
        observations(app, info, await read(info.scanId, 'queue'))));
    // Do not substitute the latest baseline if either scan expired mid-read.
    const retained = await client.listChangeSnapshots();
    if (![a, b].every(info => matchesInfo(info, retained.find(item => item.scanId === info.scanId)))) {
        throw new Error('The selected scans are no longer available.');
    }
    const limits: string[] = [];
    if (!a.scopeDigest || a.scopeDigest !== b.scopeDigest) {
        limits.push('The scans do not confirm the same visibility and scope.');
    }
    if (!sameChangeCollectorVersions(a, b) || a.collectorVersions.dependency_analysis !== '1.11.1') {
        limits.push('The scans do not confirm matching, supported analysis and collector versions.');
    }
    if (!before.size || !after.size) { limits.push('This app was not visible to both scans.'); }
    const limited = a.limited || b.limited;
    const rows: ReferenceChange[] = [];
    let earlierCount = 0;
    let laterCount = 0;
    new Set([...before.keys(), ...after.keys()]).forEach(id => {
        const earlier = before.get(id);
        const later = after.get(id);
        if (!earlier?.flagged && !later?.flagged) { return; }
        if (earlier?.flagged) { earlierCount += 1; }
        if (later?.flagged) { laterCount += 1; }
        rows.push({ id, earlier, later, ...classify(earlier, later, limited, Boolean(limits.length)) });
    });
    const order = Object.keys(changeLabels);
    rows.sort((x, y) => order.indexOf(x.kind) - order.indexOf(y.kind) ||
        (x.later ?? x.earlier)!.name.localeCompare((y.later ?? y.earlier)!.name) || x.id.localeCompare(y.id));
    return { limits, limited, rows, earlierCount: before.size ? earlierCount : null, laterCount: after.size ? laterCount : null };
}
