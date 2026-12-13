import { ContentFinding, ContentObject, InventorySnapshot } from '../types';
import { candidateIndex } from './candidateIndex';
import { assessUsage, UsageAssessment } from './usage';
import type { PerspectiveExplorerParams } from '../utils/navigation';

export const perspectives = {
    health: {
        label: 'Environment Health',
        question: 'What needs attention?',
        help: 'Start with broken references, ownership gaps and job problems. Check analysis limits separately; a gap is not a broken object.',
        filters: [
            ['priority', 'Issues to investigate'], ['repair', 'Broken references'], ['owner', 'Ownership gaps'],
            ['jobs', 'Job problems'], ['conflict', 'Conflicting activity evidence'], ['limits', 'Analysis limits'],
        ],
    },
    optimization: {
        label: 'Content Optimization',
        question: 'What should I review for cleanup?',
        help: 'These are Cleanup Candidates, not approvals. Check the usage window, saved decision, protection and dependencies before planning a change.',
        filters: [
            ['all', 'All candidates'], ['zero', 'No activity observed, checks passed'],
            ['limited', 'Usage not established'], ['observed', 'Successful run or request'],
            ['attempted', 'No verified success'],
        ],
    },
    impact: {
        label: 'Dependency & Impact',
        question: 'What could break if I change an object?',
        help: 'Incoming links can include potential dependencies and app membership. Outgoing links can include unresolved targets. A count of zero does not rule out impact.',
        filters: [
            ['all', 'All inventory objects'], ['incoming', 'Objects with incoming links'],
            ['outgoing', 'Objects with outgoing links'], ['apps', 'Apps'], ['protected', 'Protected objects'],
        ],
    },
} as const;

export type Perspective = keyof typeof perspectives;
export type PerspectiveSort = 'priority' | 'name' | 'incoming' | 'outgoing';
export const perspectiveIds = Object.keys(perspectives) as Perspective[];

export interface PerspectiveRow {
    object: ContentObject;
    activity: UsageAssessment;
    issues: string[];
    reason: string;
    priority: number;
    abandonmentScore?: number | null;
    tab: PerspectiveExplorerParams['tab'];
}

function healthRow(object: ContentObject, findings: ContentFinding[], activity: UsageAssessment): PerspectiveRow | null {
    const issues: string[] = [];
    const labels: string[] = [];
    const add = (key: string, label: string) => { issues.push(key); labels.push(label); };
    if (object.healthStatus === 'broken' || findings.some(f => ['broken_reference', 'repair_required'].includes(f.findingType))) {
        add('repair', 'Broken reference');
    }
    if (object.healthStatus === 'unowned' || (!object.owner && object.sharing === 'user') ||
        findings.some(f => f.findingType === 'unowned')) { add('owner', 'Ownership gap'); }
    const usage = object.usageEvidence;
    if (activity.state === 'attempted' || (activity.state === 'observed' && usage?.activityKind === 'saved_search_execution' &&
        (usage.failedCount > 0 || usage.skippedCount > 0))) {
        add('jobs', activity.state === 'attempted' ? 'No verified success' : 'Failed or skipped runs alongside successes');
    }
    if (activity.state === 'conflict') { add('conflict', activity.label); }
    if (object.analysisWarnings?.length) { add('limits', 'Analysis limits'); }
    if (!issues.length) { return null; }
    const priority = ['repair', 'owner', 'jobs', 'conflict', 'limits'].indexOf(issues[0]);
    return { object, activity, issues, reason: labels.join(' · '), priority,
        tab: issues[0] === 'repair' || issues[0] === 'limits' ? 'relationships' : 'object' };
}

/** Project one saved inventory, never reclassify it or infer links from an unloaded edge list. */
export function perspectiveRows(snapshot: InventorySnapshot, view: Perspective, now: number): PerspectiveRow[] {
    const { candidates, findingsByObject } = candidateIndex(snapshot.objects, snapshot.findings);
    const rows: PerspectiveRow[] = [];
    const items = view === 'optimization' ? candidates : snapshot.objects;
    items.forEach(object => {
        const activity = assessUsage(object, snapshot.scan.scanId, now);
        const findings = findingsByObject.get(object.objectId) ?? [];
        if (view === 'health') {
            const row = healthRow(object, findings, activity);
            if (row) { rows.push(row); }
        } else if (view === 'optimization') {
            const score = findings[0]?.abandonmentConfidence ?? object.abandonmentConfidence;
            rows.push({ object, activity, issues: [], reason: findings[0]?.reasons[0] || object.suggestedAction,
                abandonmentScore: score, priority: -(score ?? -1), tab: 'impact' });
        } else {
            rows.push({ object, activity, issues: [], reason: '', priority: -object.inboundReferences, tab: 'impact' });
        }
    });
    return rows;
}

export function matchesFocus(row: PerspectiveRow, filter: string): boolean {
    switch (filter) {
        case 'priority': return row.issues.some(issue => issue !== 'limits');
        case 'zero': return row.activity.state === 'no_observations_complete';
        case 'limited': return !['observed', 'no_observations_complete', 'attempted'].includes(row.activity.state);
        case 'observed':
        case 'attempted': return row.activity.state === filter;
        case 'incoming': return row.object.inboundReferences > 0;
        case 'outgoing': return row.object.outboundReferences > 0;
        case 'protected': return row.object.protected;
        case 'apps': return row.object.objectType === 'App';
        case 'all': return true;
        default: return row.issues.includes(filter);
    }
}

export function sortPerspectiveRows(rows: PerspectiveRow[], order: PerspectiveSort): PerspectiveRow[] {
    return [...rows].sort((a, b) => {
        const left = a.object;
        const right = b.object;
        let diff = 0;
        if (order === 'priority') { diff = a.priority - b.priority; }
        if (order === 'incoming') { diff = right.inboundReferences - left.inboundReferences; }
        if (order === 'outgoing') { diff = right.outboundReferences - left.outboundReferences; }
        return diff || left.name.localeCompare(right.name) || left.objectId.localeCompare(right.objectId);
    });
}
