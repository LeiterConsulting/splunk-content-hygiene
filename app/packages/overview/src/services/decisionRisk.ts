import type { ContentObject, ObjectReviewEvidence, ReviewRecord, ReviewRelationshipEvidence, ScanSummary } from '../types';
import { isPotentialRelation } from '../utils/dependencySemantics';
import { SHARED_STATIC_POLICY } from './dependencyCoverage';
import { evidenceDigest } from './evidenceDigest';
import { compareReviewEvidence, type ReviewFreshness } from './reviewEvidence';
import { evidenceWindowFresh } from './usage';

export const riskLabels = {
    added: 'New dependent',
    strengthened: 'Stronger evidence',
    possible: 'Possible dependent',
    unknown: 'Cannot verify dependents',
    waiting: 'Awaiting a later scan',
    unchanged: 'No new dependent observed',
};
type RiskKind = keyof typeof riskLabels;
interface Caller {
    id: string;
    name: string;
    app: string;
    type: string;
    relation: string;
    location: string | null;
    kind: 'added' | 'possible' | 'strengthened';
}
export interface DecisionRisk {
    kind: RiskKind;
    reason: string;
    callers: Caller[];
}
export interface AssessedReview extends ReviewFreshness { risk?: DecisionRisk }
export const needsRiskCheck = (risk?: DecisionRisk): boolean => Boolean(risk && risk.kind !== 'unchanged' && risk.kind !== 'waiting');

function unknown(reason: string): DecisionRisk {
    return { kind: 'unknown', reason, callers: [] };
}

function intact(evidence: ObjectReviewEvidence) {
    const rows = evidence.relationships;
    if (rows.length !== evidence.relationshipCount || new Set(rows.map(row => row.key)).size !== rows.length ||
        evidenceDigest(rows) !== evidence.relationshipDigest) { return false; }
    return rows.every(row => {
        const pair = row.direction === 'inbound' ? [row.objectId, evidence.objectId] : [evidence.objectId, row.objectId];
        return row.objectId && row.relation && row.key === evidenceDigest([...pair, row.relation]);
    });
}

function direct(row: ReviewRelationshipEvidence) {
    return row.resolved && row.confidence !== 'unknown' && row.confidence !== 'low' &&
        row.relation !== 'unknown' && !isPotentialRelation(row.relation);
}

// A consumer is a distinct source, not a link receipt. Moving a clause, adding
// another use by the same caller or changing its confidence is not a new caller.
function consumers(evidence: ObjectReviewEvidence) {
    const result = new Map<string, ReviewRelationshipEvidence>();
    evidence.relationships.forEach(row => {
        if (row.direction !== 'inbound' || row.objectId === evidence.objectId || ['belongs_to', 'owned_by'].includes(row.relation)) { return; }
        const prior = result.get(row.objectId);
        if (!prior || (!direct(prior) && direct(row))) { result.set(row.objectId, row); }
    });
    return result;
}

function decisionRisk(review: ReviewRecord, object: ContentObject | undefined, scan: ScanSummary | undefined,
    comparison: ReviewFreshness, objects: ReadonlyMap<string, ContentObject>, now: number): DecisionRisk {
    const { baseline, current } = comparison;
    const before = baseline?.evidence;
    if (review.persistenceIssue) { return unknown('The saved review history could not be verified. Check the record in Review Library.'); }
    if (!before || !baseline) { return unknown('No supported evidence was captured with this review. Inspect current dependencies first.'); }
    if (!scan || !object || !current || current.scanId !== scan.scanId || object.inventoryScanId !== scan.scanId ||
        object.objectId !== review.objectId || object.app !== review.app || current.objectId !== review.objectId ||
        before.objectId !== review.objectId || before.objectType !== current.objectType || current.objectType !== object.objectType) {
        return unknown('The reviewed object or its evidence could not be matched to this scan.');
    }
    if (before.version !== 2 || current.version !== 2 || before.coverage?.policy !== SHARED_STATIC_POLICY ||
        current.coverage?.policy !== SHARED_STATIC_POLICY || before.scopeDigest !== current.scopeDigest) {
        return unknown('Scan visibility or coverage changed, or the review uses older evidence. Check both scopes.');
    }
    if (before.relationshipsTruncated || current.relationshipsTruncated) {
        return unknown('Only part of the relationship list was saved. Check the full dependency map before reassessing.');
    }
    if (scan.scanType !== 'full' || !['succeeded', 'partial'].includes(scan.status) ||
        !['complete', 'partial'].includes(scan.analysisStatus) || scan.retainedBaseline || scan.errors.length ||
        before.coverage.inbound.status !== 'complete' || current.coverage.inbound.status !== 'complete') {
        return unknown('Incoming references were not fully checked. Inspect coverage before relying on this comparison.');
    }
    if (!evidenceWindowFresh(current.observedAt, now) || !scan.completedAt || !evidenceWindowFresh(scan.completedAt, now)) {
        return unknown('The displayed scan is stale or undated. Check the most recent full inventory.');
    }
    const captured = Date.parse(baseline.capturedAt);
    if (!before.scanId || !current.scanId || !intact(before) || !intact(current)) {
        return unknown('The saved relationship details do not match their recorded checks. Verify the scan and baseline.');
    }
    if (before.scanId === current.scanId && before.observedAt === current.observedAt &&
        before.relationshipDigest === current.relationshipDigest && Date.parse(before.observedAt) <= captured) {
        return { kind: 'waiting', callers: [], reason: 'The displayed scan is the review baseline. No later evidence has been compared.' };
    }
    if (before.scanId === current.scanId || !(Date.parse(before.observedAt) <= captured && captured < Date.parse(current.observedAt))) {
        return unknown('No later scan is verified after the review evidence was captured.');
    }

    const previous = consumers(before);
    const latest = consumers(current);
    const callers: Caller[] = [];
    let incomplete = false;
    let changed = false;
    latest.forEach((row, id) => {
        const source = objects.get(id);
        if (!source || source.objectId !== id || source.inventoryScanId !== scan.scanId || !source.app || !row.resolved) {
            incomplete = true;
            return;
        }
        const old = previous.get(id);
        if (old && (direct(old) || !direct(row))) {
            if (old.sourceLocation !== row.sourceLocation || old.confidence !== row.confidence ||
                old.relation !== row.relation || old.evidenceDigest !== row.evidenceDigest) { changed = true; }
            return;
        }
        let kind: Caller['kind'] = 'possible';
        if (direct(row)) { kind = old ? 'strengthened' : 'added'; }
        callers.push({ id, name: source.name, type: source.objectType, app: source.app,
            location: row.sourceLocation, relation: row.relation, kind });
    });
    if (incomplete) { return unknown('A dependent could not be verified in the same saved scan. Check the full graph.'); }
    const order = { added: 0, strengthened: 1, possible: 2 };
    callers.sort((a, b) => order[a.kind] - order[b.kind] || Number(a.app === review.app) - Number(b.app === review.app) ||
        a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    if (!callers.length) {
        return { kind: 'unchanged', callers, reason: changed ?
            'Evidence for an existing caller changed. It is not a new dependent.' :
            'No additional incoming source was identified in this comparison.' };
    }
    const { kind } = callers[0];
    const reasons = {
        added: 'A different source now references this object. Check its removal impact before proceeding.',
        strengthened: 'An existing possible caller now has a direct reference. Check the source before proceeding.',
        possible: 'A possible caller appeared. Verify the relationship before treating it as a dependency.',
    };
    return { kind, callers, reason: reasons[kind] };
}

// Keep decision risk separate from validity and removal readiness. Reuse the
// existing review comparison and the displayed scan; never read activity here.
export function assessReview(review: ReviewRecord, objects: ReadonlyMap<string, ContentObject>,
    scan: ScanSummary | undefined, now: number, evidence?: { value: ObjectReviewEvidence | undefined }): AssessedReview {
    const subject = objects.get(review.objectId);
    const object = subject && evidence ? { ...subject, reviewEvidence: evidence.value } : subject;
    const result = compareReviewEvidence(review, object, scan, now);
    if (review.removed || review.stage !== 'confirmed_eligible') { return result; }
    return { ...result, risk: decisionRisk(review, object, scan, result, objects, now) };
}
