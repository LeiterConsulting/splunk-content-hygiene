import { ContentFinding, ContentObject, FindingType, HealthStatus } from '../types';

export const candidateStatuses: HealthStatus[] = ['dormant', 'orphaned', 'broken', 'unowned'];
const candidateTypes = new Set<FindingType>([
    'cleanup_candidate', 'broken_reference', 'unowned', 'needs_review', 'repair_required',
]);

/** A candidate is a review target, never a statement of removal eligibility. */
export function candidateIndex(objects: ContentObject[], findings: ContentFinding[]) {
    const findingsByObject = new Map<string, ContentFinding[]>();
    findings.forEach(finding => {
        if (!candidateTypes.has(finding.findingType)) { return; }
        const list = findingsByObject.get(finding.objectId) ?? [];
        list.push(finding);
        findingsByObject.set(finding.objectId, list);
    });
    const candidates = objects.filter(item =>
        candidateStatuses.includes(item.healthStatus) || findingsByObject.has(item.objectId));
    return { candidates, findingsByObject };
}
