import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { variables } from '@splunk/themes';
import {
    ButtonRow, Card, CardBody, CardHeader, CardTitle, EmptyState, FilterBar, FilterField, InlineNotice,
    Input, RowButton, Select, SmallText, StyledButton, Table, TableScroller,
} from '../AppStyles';
import { InventoryClient, InventorySnapshot, ReviewRecord } from '../types';
import type { ReferenceSettings } from './ReferenceChangesPanel';
import { matchesFocus, Perspective, perspectiveIds, perspectiveRows, perspectives, PerspectiveSort, sortPerspectiveRows } from '../services/perspectives';
import { readInvestigationHistory, useInvestigationHistory } from '../utils/investigationHistory';
import { OverviewExplorerParams, PerspectiveExplorerParams, viewPath } from '../utils/navigation';
import { AppPolicyContext, AppRetentionLabel } from './AppPolicyContext';
import { normalizeObjectQuery } from './ObjectFinder';
import { PageHeader } from './PageHeader';
import { ResultPagination } from './ResultPagination';
import { ReviewStageBadge } from './ReviewStageBadge';
import { useEvidenceClock } from './useEvidenceClock';
import { Investigation, ordersFor } from '../services/investigations';

const ReferenceChangesPanel = React.lazy(() => import('./ReferenceChangesPanel'));

const Choices = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 235px), 1fr));
    gap: ${variables.spacingSmall};
    margin-bottom: ${variables.spacingLarge};
    > div { min-width: 0; }
    button {
        width: 100%;
        height: auto;
        min-height: 32px;
    }
`;

// Let the filters wrap into another row before a long selection squeezes out
// the search field. The SUI menu and the closed toggle have separate labels.
export const Filters = styled(FilterBar)`
    > ${FilterField} {
        flex-basis: 215px;
    }
    [role='combobox'] {
        height: auto;
        white-space: normal;
    }
    [role='combobox'] [data-test='label'] {
        white-space: normal;
        overflow-wrap: anywhere;
        text-overflow: clip;
    }
`;

export const CellLabel = styled.div`
    display: none;
    font-weight: 600;
    color: ${variables.contentColorDefault};
`;

export const Results = styled(TableScroller)`
    [data-overview-width='stacked'] &,
    [data-overview-width='compact'] & {
        table,
        tbody,
        tr,
        td,
        td:first-child {
            display: block;
            box-sizing: border-box;
            height: auto;
            width: 100%;
            min-width: 0;
        }
        thead {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
        }
        tr {
            border-bottom: 1px solid ${variables.borderColor};
            padding: ${variables.spacingSmall} 0;
        }
        td {
            padding: ${variables.spacingXSmall} ${variables.spacingSmall};
            border: none;
            white-space: normal;
            overflow-wrap: anywhere;
        }
        ${CellLabel} {
            display: block;
        }
        [data-content-hygiene-cell] {
            max-width: 100%;
        }
    }
`;

interface Scope {
    comparison?: ReferenceSettings;
    view: Perspective | null;
    app: string;
    query: string;
    filter: string;
    order: PerspectiveSort;
    page: number;
    scan: string;
    run: string;
}

const initialScope: Scope = { view: null, app: '', query: '', filter: '', order: 'priority', page: 0, scan: '', run: '' };
const pageSize = 20;

interface Props {
    client?: InventoryClient;
    snapshot: InventorySnapshot;
    appScope: string;
    apps: string[];
    reviews: ReviewRecord[];
    reviewsVerified: boolean;
    saveControl?: React.ReactNode;
    openExplorer?: (params: OverviewExplorerParams) => void;
}

export function usePerspective(snapshot: InventorySnapshot | null, appScope: string, allowActivity = false, start?: Investigation) {
    // Native permissions arrive after Overview mounts on Back. Remember only
    // intent while pending; still gate the chooser and panel on current access.
    const [requested, setActivity] = useState(() => !start && readInvestigationHistory<{ open: boolean }>('activity').open === true);
    const activity = requested && allowActivity;
    useInvestigationHistory('activity', { open: requested });
    const [governance, setGovernance] = useState(() => start ? start.view === 'governance' : readInvestigationHistory<{ open: boolean }>('governance').open === true);
    useInvestigationHistory('governance', { open: governance });
    const [scope, setScope] = useState<Scope>(() => {
        if (start) {
            if (start.view === 'governance' || !snapshot) { return initialScope; }
            return { ...initialScope, ...start, view: start.view, scan: snapshot.scan.scanId, run: snapshot.usage?.runId ?? '' };
        }
        const saved = readInvestigationHistory<Scope>('perspective');
        if (!saved.view || !perspectiveIds.includes(saved.view)) { return initialScope; }
        return { ...initialScope, ...saved, app: appScope || saved.app || '' };
    });
    useInvestigationHistory('perspective', scope.view ? scope : initialScope);
    const choices = useRef<HTMLDivElement>(null);
    const previous = useRef<Perspective | 'activity' | 'governance' | null>(null);
    const visible = Boolean(snapshot && scope.scan === snapshot.scan.scanId && scope.run === (snapshot.usage?.runId ?? ''));
    useEffect(() => {
        // Switching the page body remounts the controls. Keep the keyboard on the same question.
        const primary = activity ? 'activity' : scope.view;
        const current = governance ? 'governance' : primary;
        const target = current || previous.current;
        if (target && choices.current) {
            choices.current.querySelector<HTMLButtonElement>(`[data-choice="${target}"] button`)?.focus();
        }
        previous.current = current;
    }, [scope.view, visible, activity, governance]);
    const change = (patch: Partial<Scope>) => setScope(current => ({
        ...current, page: patch.comparison ? current.page : 0, comparison: undefined, ...patch,
    }));
    const choose = (view: Perspective | null) => {
        if (!snapshot) { return; }
        setActivity(false);
        setGovernance(false);
        if (!view) { setScope(initialScope); return; }
        change({ view, app: appScope || scope.app, filter: perspectives[view].filters[0][0],
            order: 'priority', scan: snapshot.scan.scanId, run: snapshot.usage?.runId ?? '' });
    };
    const chooser = <Choices role="group" aria-label="Choose an investigation" ref={choices}>
        {perspectiveIds.map(id => <div key={id} data-choice={id}>
            <StyledButton type="button" aria-pressed={scope.view === id} $primary={scope.view === id}
                onClick={() => choose(id)}>{perspectives[id].label}</StyledButton>
            {!scope.view && !activity && !governance ? <SmallText>{perspectives[id].question}</SmallText> : null}
        </div>)}
        {allowActivity ? <div data-choice="activity">
            <StyledButton type="button" aria-pressed={activity} $primary={activity}
                onClick={() => { choose(null); setActivity(true); }}>User Activity</StyledButton>
            {!scope.view && !activity && !governance ? <SmallText>What does an account own or use? Compare activity by role.</SmallText> : null}
        </div> : null}
        <div data-choice="governance">
            <StyledButton type="button" aria-pressed={governance} $primary={governance}
                onClick={() => { choose(null); setGovernance(true); }}>Governance &amp; Progress</StyledButton>
            {!scope.view && !activity && !governance ? <SmallText>Which reviews need attention? What changed between scans?</SmallText> : null}
        </div>
    </Choices>;
    return { scope, change, choose, chooser, visible, activity, governance };
}

export function InvestigationPerspective({ snapshot, appScope, apps, reviews, reviewsVerified, openExplorer, saveControl, client,
    state }: Props & { state: ReturnType<typeof usePerspective> }): React.ReactElement {
    const { scope, choose, change, chooser } = state;
    const view = scope.view!;
    const definition = perspectives[view];
    const now = useEvidenceClock();
    const policies = useContext(AppPolicyContext);
    const reviewed = useMemo(() => new Map(reviews.filter(r => !r.removed).map(r => [r.objectId, r])), [reviews]);
    const changed = !state.visible;
    const missingApp = Boolean(scope.app && !apps.includes(scope.app));
    const rows = useMemo(() => changed ? [] : perspectiveRows(snapshot, view, now), [snapshot, view, now, changed]);
    const query = normalizeObjectQuery(scope.query);
    const inScope = useMemo(() => rows.filter(({ object }) =>
        (!scope.app || object.app === scope.app) && (!query ||
            [object.name, object.canonicalName, object.objectType].some(value => normalizeObjectQuery(value).includes(query)))),
    [rows, scope.app, query]);
    const results = useMemo(() => sortPerspectiveRows(inScope.filter(row => matchesFocus(row, scope.filter)), scope.order),
        [inScope, scope.filter, scope.order]);
    const page = Math.max(0, Math.min(scope.page, Math.ceil(results.length / pageSize) - 1));
    const reset = () => change({ app: appScope, query: '', filter: definition.filters[0][0], order: 'priority' });
    const header = <PageHeader title={definition.label} subtitle={definition.question}
        actions={<StyledButton onClick={() => choose(null)}>{appScope ? 'Back to app inventory' : 'Back to overview'}</StyledButton>} />;
    if (changed) {
        return <>{header}<InlineNotice role="alert">
            <strong>The saved inventory or usage check changed.</strong> The previous results have not been replaced here.
            <ButtonRow><StyledButton onClick={() => change({ scan: snapshot.scan.scanId, run: snapshot.usage?.runId ?? '' })}>
                Use updated evidence
            </StyledButton></ButtonRow>
        </InlineNotice></>;
    }
    const analysisReady = ['complete', 'partial'].includes(snapshot.scan.analysisStatus);
    const health = view === 'health';
    const impact = view === 'impact';
    const canCompare = health && scope.filter === 'repair' && !missingApp && client?.listChangeSnapshots && client.getSavedDependencySnapshot;
    if (canCompare && client && scope.app && !query && scope.comparison) {
        return <>{header}{chooser}
            <React.Suspense fallback={<SmallText role="status">Opening broken reference changes…</SmallText>}>
                <ReferenceChangesPanel client={client} app={scope.app} settings={scope.comparison} openExplorer={openExplorer}
                    update={comparison => change({ comparison, page: scope.page })} />
            </React.Suspense>
        </>;
    }
    const action = health ? 'Select an object to inspect the issue.' : 'Select an object to assess removal impact.';
    return <>
        {header}
        {chooser}
        <Filters aria-label="Investigation filters" onSubmit={event => event.preventDefault()}>
            {!appScope ? <FilterField>App<Select value={scope.app} onChange={event => change({ app: event.currentTarget.value })}>
                <option value="">All apps</option>
                {missingApp ? <option value={scope.app}>Previously selected app unavailable</option> : null}
                {apps.map(app => <option key={app} value={app}>{app}</option>)}
            </Select></FilterField> : <strong style={{ overflowWrap: 'anywhere' }}>App: {appScope}</strong>}
            <FilterField>Show<Select value={scope.filter} onChange={event => change({ filter: event.currentTarget.value })}>
                {definition.filters.map(([key, label]) => <option key={key} value={key}>
                    {label} ({inScope.filter(row => matchesFocus(row, key)).length.toLocaleString()})
                </option>)}
            </Select></FilterField>
            <FilterField>Object name or type<Input value={scope.query} onChange={event => change({ query: event.currentTarget.value })} /></FilterField>
            <FilterField>Sort results<Select value={scope.order}
                onChange={event => change({ order: event.currentTarget.value as PerspectiveSort })}>
                {ordersFor(view).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </Select></FilterField>
            <StyledButton type="button" onClick={reset}>Reset filters</StyledButton>
            {canCompare && (!scope.app || query ? <SmallText>Choose one app and clear the object search to compare broken references.</SmallText> :
                <StyledButton type="button" onClick={() => change({ comparison: { filter: '', page: 0 } })}>
                    Compare broken references
                </StyledButton>)}
            {!missingApp ? saveControl : null}
        </Filters>
        <Card aria-label={`${definition.label} results`}>
            <CardHeader>
                <div style={{ minWidth: 0 }}>
                    <CardTitle aria-live="polite">{results.length.toLocaleString()} {results.length === 1 ? 'object' : 'objects'}</CardTitle>
                    <SmallText>{action} {definition.help}</SmallText>
                    <SmallText>{snapshot.usage ? `Saved activity: ${snapshot.usage.windowDays} days ending ${new Date(snapshot.usage.windowEnd).toLocaleDateString()}.`
                        : 'No saved activity check.'} A request does not prove readership. Missing activity does not prove non-use.</SmallText>
                </div>
                {results.length > pageSize ? <ResultPagination page={page} pageSize={pageSize} total={results.length}
                    onChange={value => change({ page: value })} /> : null}
            </CardHeader>
            {missingApp ? <CardBody role="status">This app was not visible to the saved scan. That does not mean it is empty.</CardBody> : null}
            {!analysisReady ? <CardBody role="status">Dependency analysis is unavailable. Check scan status before interpreting these results.</CardBody> : null}
            {results.length > 0 ? <Results><Table>
                <thead><tr>
                    <th scope="col">Object</th>
                    {health ? <th scope="col">Issue to check</th> : null}
                    {view === 'optimization' ? <th scope="col">Why review?</th> : null}
                    {impact ? <th scope="col">Incoming links</th> : null}
                    {impact ? <th scope="col">Outgoing links</th> : null}
                    <th scope="col">Usage evidence</th>
                    <th scope="col">Saved decision &amp; protection</th>
                </tr></thead>
                <tbody>{results.slice(page * pageSize, (page + 1) * pageSize).map(row => {
                    const { object, activity } = row;
                    const decision = reviewed.get(object.objectId);
                    const params: PerspectiveExplorerParams = { object: object.objectId, scan: snapshot.scan.scanId,
                        tab: row.tab, evidenceScan: '1', activityRun: scope.run || 'none' };
                    if (health && scope.filter !== 'priority') {
                        params.tab = ['repair', 'limits'].includes(scope.filter) ? 'relationships' : 'object';
                    }
                    const verified = reviewsVerified && !decision?.persistenceIssue;
                    return <tr key={object.objectId}>
                        <td>
                            <RowButton to={viewPath('dependencies', params)} onClick={event => {
                                if (!openExplorer || event.defaultPrevented || event.button !== 0 ||
                                    event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) { return; }
                                event.preventDefault(); event.stopPropagation(); openExplorer(params);
                            }}>{object.name}</RowButton>
                            <SmallText>{object.objectType} · {object.app}</SmallText>
                            {object.name !== object.canonicalName ? <SmallText>{object.canonicalName}</SmallText> : null}
                        </td>
                        {!impact ? <td><CellLabel aria-hidden="true">{health ? 'Issue to check' : 'Why review?'}</CellLabel>{row.reason}
                            {view === 'optimization' ? <SmallText>Abandonment score: {row.abandonmentScore ?? 'Not scored'}</SmallText> : null}
                        </td> : null}
                        {impact ? <td><CellLabel aria-hidden="true">Incoming links</CellLabel>{analysisReady ? object.inboundReferences.toLocaleString() : 'Not checked'}</td> : null}
                        {impact ? <td><CellLabel aria-hidden="true">Outgoing links</CellLabel>{analysisReady ? object.outboundReferences.toLocaleString() : 'Not checked'}</td> : null}
                        <td><CellLabel aria-hidden="true">Usage evidence</CellLabel><strong>{activity.label}</strong><SmallText>{activity.next}</SmallText></td>
                        <td>
                            <CellLabel aria-hidden="true">Saved decision &amp; protection</CellLabel>
                            {!verified && 'Decision not verified'}
                            {verified && (decision ? <ReviewStageBadge stage={decision.stage} /> : 'No saved decision')}
                            {object.protected ? <SmallText>Protected object</SmallText> : null}
                            {policies.protection.get(object.objectId)?.blocksCleanup ?
                                <SmallText><AppRetentionLabel objectId={object.objectId} /></SmallText> : null}
                        </td>
                    </tr>;
                })}</tbody>
            </Table></Results> : !missingApp && analysisReady && <EmptyState>
                <div><strong>No objects match this view</strong>
                    <p>Check the filters and scan coverage. Missing results do not establish inactivity or safety.</p></div>
            </EmptyState>}
        </Card>
    </>;
}
