import { Perspective, perspectives, PerspectiveSort } from './perspectives';

export const governanceFilters = {
    all: 'All candidates and reviews', unreviewed: 'Not started', open: 'In progress', blocked: 'Blocked',
    decisions_at_risk: 'Decisions at risk', decided: 'Decision recorded', uncertain: 'Check record', needs_review: 'Needs re-review',
    cannot_verify: 'Cannot verify', conflict: 'Retention conflict', outside: 'Reviewed outside candidates',
};
export type GovernanceFilter = keyof typeof governanceFilters;
export type InvestigationView = Perspective | 'governance';
export interface Investigation {
    view: InvestigationView;
    app: string;
    filter: string;
    order: PerspectiveSort;
}
export interface SavedInvestigation extends Investigation { id: string }
export const investigationLimit = 30;
export const viewLabels = {
    health: perspectives.health.label, optimization: perspectives.optimization.label,
    impact: perspectives.impact.label, governance: 'Governance & Progress',
};
export function filtersFor(view: InvestigationView): ReadonlyArray<readonly [string, string]> {
    return view === 'governance' ? Object.entries(governanceFilters) : perspectives[view].filters;
}
export function ordersFor(view: InvestigationView): [PerspectiveSort, string][] {
    if (view === 'governance') { return [['priority', 'Review priority']]; }
    const first = { impact: 'Most incoming links', optimization: 'Highest abandonment score', health: 'Repairs first' };
    const options: [PerspectiveSort, string][] = [['priority', first[view]], ['name', 'Object name']];
    if (view !== 'impact') { options.push(['incoming', 'Most incoming links']); }
    return [...options, ['outgoing', 'Most outgoing links']];
}

export const templates: { title: string; view: InvestigationView; filter: string }[] = [
    { title: 'Weekly cleanup review', view: 'governance', filter: 'unreviewed' },
    { title: 'Broken references', view: 'health', filter: 'repair' },
    { title: 'Decisions at risk', view: 'governance', filter: 'decisions_at_risk' },
    { title: 'Decisions to revisit', view: 'governance', filter: 'needs_review' },
    { title: 'Ownership gaps', view: 'health', filter: 'owner' },
    { title: 'Retention conflicts', view: 'governance', filter: 'conflict' },
    { title: 'Job problems', view: 'health', filter: 'jobs' },
];

export function validInvestigation(row: Investigation): boolean {
    return Object.hasOwnProperty.call(viewLabels, row.view) && typeof row.view === 'string' &&
        typeof row.app === 'string' && (row.app === '' ? row.view !== 'governance' : /^[A-Za-z0-9][A-Za-z0-9._-]{0,255}$/.test(row.app)) &&
        filtersFor(row.view).some(([key]) => row.filter === key) &&
        ordersFor(row.view).some(([key]) => row.order === key);
}
export function sameInvestigation(a: Investigation, b: Investigation): boolean {
    return a.view === b.view && a.filter === b.filter && a.app === b.app && a.order === b.order;
}
export function investigationTitle(row: Investigation): string {
    return filtersFor(row.view).find(([key]) => row.filter === key)![1];
}
export interface InvestigationClient {
    list: () => Promise<SavedInvestigation[]>;
    save: (value: Investigation, previous?: SavedInvestigation) => Promise<SavedInvestigation[]>;
    remove: (previous: SavedInvestigation) => Promise<SavedInvestigation[]>;
    verify: (value: Investigation, previous?: SavedInvestigation) => Promise<void>;
}
