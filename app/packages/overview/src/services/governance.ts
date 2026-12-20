import type { ContentObject, InventorySnapshot, ReviewRecord, ReviewStage } from '../types';
import { candidateIndex } from './candidateIndex';
import type { ReviewValidity } from './reviewEvidence';
import { assessReview, type DecisionRisk } from './decisionRisk';
import type { PolicyProtection } from './appPolicies';
import type { SnapshotChange } from './snapshotChanges';

export const workLabels = {
    unreviewed: 'Not started', open: 'In progress', blocked: 'Blocked', decided: 'Decision recorded', uncertain: 'Check record',
};
export type Work = keyof typeof workLabels;
export interface GovernanceRow {
    risk?: DecisionRisk;
    id: string; name: string; type: string; candidate: boolean; present: boolean; work: Work;
    stage?: ReviewStage; validity: ReviewValidity; reason: string; policyConflict: boolean;
}
export function governanceScope(snapshot: InventorySnapshot, app: string, reviews: ReviewRecord[]) {
    const objects = snapshot.objects.filter(item => item.app === app);
    const present = new Map(objects.map(item => [item.objectId, item]));
    const active = reviews.filter(review => !review.removed && review.app === app);
    const byId = new Map(active.map(review => [review.objectId, review]));
    if (byId.size !== active.length || present.size !== objects.length ||
        objects.some(item => item.inventoryScanId !== snapshot.scan.scanId) ||
        reviews.some(review => !review.removed && present.has(review.objectId) && review.app !== app)) { return null; }
    const candidates = new Set(candidateIndex(objects, snapshot.findings).candidates.map(item => item.objectId));
    const ids = [...new Set([...byId.keys(), ...candidates])];
    const toCheck = [...byId.keys()].filter(id => present.has(id) && !byId.get(id)?.persistenceIssue);
    const inventory = new Map(snapshot.objects.map(item => [item.objectId, item]));
    if (inventory.size !== snapshot.objects.length) { return null; }
    return { present, byId, candidates, ids, toCheck, inventory };
}

function workFor(review?: ReviewRecord): Work {
    if (!review) { return 'unreviewed'; }
    if (review.persistenceIssue) { return 'uncertain'; }
    if (review.stage === 'retain' || review.stage === 'confirmed_eligible') { return 'decided'; }
    if (review.stage === 'blocked') { return 'blocked'; }
    return 'open';
}

export type GovernanceScope = NonNullable<ReturnType<typeof governanceScope>>;
export type EvidenceMap = ReadonlyMap<string, ContentObject['reviewEvidence']>;
const priority = (row: GovernanceRow) => {
    if (row.policyConflict || row.work === 'uncertain') { return 0; }
    if (row.risk?.kind === 'added') { return 0; }
    if (row.validity === 'needs_review') { return 1; }
    if (row.validity === 'cannot_verify') { return 2; }
    if (row.work === 'decided') { return 4; }
    return 3;
};

// Count each candidate once. Reassessment is an overlapping evidence check,
// never a stage transition, policy decision or inferred remediation.
export function governanceReport(scope: GovernanceScope, scan: InventorySnapshot['scan'], evidence: EvidenceMap,
    policies: ReadonlyMap<string, PolicyProtection>, now: number) {
    const counts: Record<Work, number> = { unreviewed: 0, open: 0, blocked: 0, decided: 0, uncertain: 0 };
    const rows = scope.ids.map((id): GovernanceRow => {
        const object = scope.present.get(id);
        const review = scope.byId.get(id);
        const work = workFor(review);
        const candidate = scope.candidates.has(id);
        if (candidate) { counts[work] += 1; }
        const policyConflict = Boolean(policies.get(id)?.conflict);
        const base = { id, candidate, work, policyConflict, present: Boolean(object),
            name: object?.name ?? review!.objectName, type: object?.objectType ?? review!.objectType };
        if (!review) {
            return { ...base, validity: 'unreviewed', reason: 'Open the candidate and check its evidence.' };
        }
        const check = assessReview(review, scope.inventory, scan, now, { value: evidence.get(id) });
        if (review.persistenceIssue) {
            return { ...base, validity: 'cannot_verify', risk: check.risk, reason: 'Review history needs attention. Check the original record in the library.' };
        }
        const reason = check.status === 'cannot_verify' ? check.limitations[0] ?? check.reasons[0] : check.reasons[0];
        return { ...base, stage: review.stage, validity: check.status, risk: check.risk, reason };
    }).sort((a, b) => priority(a) - priority(b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    return { rows, counts, total: scope.candidates.size, active: scope.byId.size };
}

// Only differences in fields observed on both sides qualify. Relationship
// differences, missing identities and unmatched scope are not verified edits.
export function governanceChanges(rows: SnapshotChange[], comparable: boolean, reviewed: ReadonlySet<string>) {
    const edits = rows.filter(row => comparable && row.kind === 'changed' && row.earlier && row.later &&
        row.earlier.app === row.later.app && row.earlier.objectId === row.later.objectId &&
        (row.definitionFields.length > 0 || row.accessChanged || row.stateChanged));
    return {
        edits: edits.length,
        reviewed: edits.filter(row => reviewed.has(row.object.objectId)).length,
        missing: rows.filter(row => row.kind === 'no_longer_observed').length,
        added: rows.filter(row => row.kind === 'newly_observed').length,
    };
}
