import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import Link from '@splunk/react-ui/Link';
import {
    Card, CardBody, CardHeader, CardTitle, FilterField, InlineNotice, Select,
    SmallText, StackedContent, StyledButton, Table,
} from '../AppStyles';
import type { InventoryClient, InventorySnapshot, ReviewRecord } from '../types';
import { governanceReport, governanceScope, workLabels, type EvidenceMap, type GovernanceScope } from '../services/governance';
import { needsRiskCheck } from '../services/decisionRisk';
import { RiskSummary } from './DecisionRisk';
import { reviewValidityLabels } from '../services/reviewEvidence';
import { readInvestigationHistory, useInvestigationHistory } from '../utils/investigationHistory';
import { viewPath, type OverviewExplorerParams } from '../utils/navigation';
import { AppPolicyContext, AppRetentionLabel } from './AppPolicyContext';
import { CellLabel, Filters, Results } from './InvestigationPerspective';
import { ResultPagination } from './ResultPagination';
import { reviewStageLabel } from './ReviewStageBadge';
import { SnapshotChangesPanel } from './SnapshotChangesPanel';
import { useEvidenceClock } from './useEvidenceClock';
import { governanceFilters as filters, GovernanceFilter as Filter, Investigation } from '../services/investigations';

const pageSize = 15;
type Settings = { app: string; filter: Filter; page: number; compare: boolean; scan: string };
interface Props {
    initialApp: string; snapshot: InventorySnapshot; reviews: ReviewRecord[]; verified: boolean;
    client?: InventoryClient; openExplorer?: (params: OverviewExplorerParams) => void;
    start?: Investigation;
    saveControl?: (value: Investigation) => React.ReactNode;
}

export function GovernancePanel({ initialApp, snapshot, reviews, verified, client, openExplorer, start, saveControl }: Props) {
    const { scan } = snapshot;
    const [state, setState] = useState<Settings>(() => {
        if (start?.view === 'governance') {
            return { app: start.app, filter: start.filter as Filter, page: 0, compare: false, scan: scan.scanId };
        }
        const saved = readInvestigationHistory<Settings>('governanceScope');
        const app = initialApp || saved.app || '';
        return saved.scan === scan.scanId && saved.app === app ?
            { app, scan: scan.scanId, filter: saved.filter ?? 'all', page: saved.page ?? 0, compare: Boolean(saved.compare) } :
            { app, scan: scan.scanId, filter: 'all', page: 0, compare: false };
    });
    const { app, compare } = state;
    const change = (patch: Partial<Settings>) => setState(current => ({ ...current, page: 0, ...patch }));
    useInvestigationHistory('governanceScope', state);
    const compareButton = useRef<HTMLButtonElement>(null);
    const apps = useMemo(() => [...new Set([...snapshot.objects.map(item => item.app),
        ...reviews.filter(item => verified && !item.removed).map(item => item.app)])].sort(), [reviews, snapshot, verified]);
    const scope = useMemo(() => app && verified ? governanceScope(snapshot, app, reviews) : null, [app, verified, snapshot, reviews]);
    const currentIds = useMemo(() => new Set(snapshot.objects.map(item => item.objectId)), [snapshot]);
    const missing = Boolean(app && !apps.includes(app));
    const reviewed = useMemo(() => scope ? new Set([...scope.byId.values()].filter(item => !item.persistenceIssue)
        .map(item => item.objectId)) : null, [scope]);
    const close = () => { change({ compare: false, page: state.page }); compareButton.current?.focus(); };
    return <StackedContent>
        <Filters aria-label="Governance scope" onSubmit={e => e.preventDefault()}>
            {initialApp ? <strong>App: {app}</strong> :
                <FilterField>App<Select value={app} onChange={e => change({ app: e.currentTarget.value, filter: 'all', compare: false })}>
                    <option value="">Choose an app</option>
                    {missing ? <option value={app}>Previously selected app unavailable</option> : null}
                    {apps.map(name => <option key={name} value={name}>{name}</option>)}
                </Select></FilterField>}
            {app && !missing && verified && scope && snapshot.objects.some(o => o.app === app) ?
                saveControl?.({ view: 'governance', app, filter: state.filter, order: 'priority' }) : null}
            {app && !missing && client?.getChangeSnapshot && client.listChangeSnapshots ?
                <StyledButton type="button" ref={compareButton} aria-expanded={compare}
                    onClick={() => change({ compare: !compare, page: state.page })}>Compare inventory changes</StyledButton> : null}
        </Filters>
        {!app ? <SmallText>Choose one app to see open work, recorded decisions and reviews that need another look.</SmallText> : null}
        {compare && app && client ? <SnapshotChangesPanel key={`compare:${app}`} client={client} apps={[app]} initialApp={app}
            governance={{ reviewed }} currentScanId={scan.scanId} currentIds={currentIds} onClose={close} openExplorer={openExplorer} /> : null}
        {app && !verified ? <InlineNotice role="status">Review Library is loading or unavailable. Progress is not verified.</InlineNotice> : null}
        {app && verified && !scope ? <InlineNotice role="alert">The review and inventory identities do not agree. Refresh before relying on these counts.</InlineNotice> : null}
        {missing && verified ? <InlineNotice role="alert">The selected app is no longer available. Check the inventory and your access.</InlineNotice> : null}
        {scope && !missing ? <Progress key={`progress:${app}`} scope={scope} snapshot={snapshot} state={state} change={change} openExplorer={openExplorer} read={client?.readReviewEvidence} /> : null}
    </StackedContent>;
}

function Progress({ scope, snapshot, state, read, change, openExplorer }: {
    openExplorer?: Props['openExplorer'];
    scope: GovernanceScope; snapshot: InventorySnapshot; state: Settings;
    read?: InventoryClient['readReviewEvidence']; change: (patch: Partial<Settings>) => void;
}) {
    const { app, filter } = state;
    const { scan } = snapshot;
    const now = useEvidenceClock();
    const policies = useContext(AppPolicyContext);
    const [loaded, setLoaded] = useState<{ scope: GovernanceScope; evidence: EvidenceMap | null }>();
    useEffect(() => {
        if (!scope.toCheck.length || !read) { return undefined; }
        const controller = new AbortController();
        const { signal } = controller;
        read(scan.scanId, app, scope.toCheck, signal).then(evidence => {
            if (!signal.aborted) { setLoaded({ scope, evidence }); }
        }).catch(() => { if (!signal.aborted) { setLoaded({ scope, evidence: null }); } });
        return () => controller.abort();
    }, [scope, read, scan.scanId, app]);
    const pending = Boolean(scope.toCheck.length && read && loaded?.scope !== scope);
    const failed = scope.toCheck.length && (!read || loaded?.evidence === null);
    const report = useMemo(() => pending ? null : governanceReport(scope, scan,
        loaded?.scope === scope && loaded.evidence ? loaded.evidence : new Map(), policies.protection, now),
    [scope, scan, pending, loaded, policies.protection, now]);
    if (!report) { return <SmallText role="status">Checking the saved evidence for this app’s reviews…</SmallText>; }
    const { total, counts, active, rows } = report;
    const groups = {
        all: rows, ...Object.fromEntries(Object.keys(workLabels).map(key => [key, rows.filter(row => row.candidate && row.work === key)])),
        decisions_at_risk: rows.filter(row => needsRiskCheck(row.risk)),
        needs_review: rows.filter(row => row.validity === 'needs_review'),
        cannot_verify: rows.filter(row => row.validity === 'cannot_verify'),
        conflict: rows.filter(row => row.policyConflict), outside: rows.filter(row => !row.candidate),
    } as Record<Filter, typeof rows>;
    const riskView = filter === 'decisions_at_risk';
    const risks = groups.decisions_at_risk;
    const confirmations = rows.filter(row => row.risk).length;
    const waiting = rows.filter(row => row.risk?.kind === 'waiting').length;
    const riskEmpty = confirmations ? 'No confirmations need a dependent check in this view. This does not establish removal safety.' :
        'No active Confirmed eligible reviews for this app. No decisions to check.';
    const policyKnown = policies.store.verified && !policies.loading;
    const unavailable = filter === 'conflict' && !policyKnown;
    const selected = unavailable ? [] : groups[filter] ?? rows;
    const empty = rows.length ? 'No matching reviews or candidates.' :
        'No active reviews or candidates were found for this app. This does not establish cleanup or removal.';
    const page = Math.max(0, Math.min(state.page, Math.ceil(selected.length / pageSize) - 1));
    const limited = scan.status !== 'succeeded' || scan.analysisStatus !== 'complete' || scan.scanType !== 'full' || scan.retainedBaseline;
    return <Card aria-label="Review progress">
        <CardHeader>
            <div>
                <CardTitle>{total ? `${counts.decided} of ${total} candidates with a recorded decision` : 'No candidates observed'}</CardTitle>
                <SmallText>{app} · Saved inventory: {scan.completedAt ? new Date(scan.completedAt).toLocaleString() : 'Date unavailable'}</SmallText>
                <SmallText>Retain and Confirmed eligible count as decisions, not approval or proof of removal. Archived reviews do not count.</SmallText>
            </div>
        </CardHeader>
        <CardBody><StackedContent>
            {limited ? <InlineNotice>Limited inventory. Counts cover only the displayed scan. A missing object may still exist.</InlineNotice> : null}
            {failed ? <InlineNotice role="alert">Detailed review evidence is unavailable. Open Review Library to verify the saved reviews.</InlineNotice> : null}
            {total ? <section aria-label="Candidate progress">
                <strong>Outstanding or unverified: {total - counts.decided}</strong>
                <SmallText>Not started: {counts.unreviewed} · In progress: {counts.open} · Blocked: {counts.blocked} · Check record: {counts.uncertain}</SmallText>
                <SmallText>Recorded decisions: {groups.decided.filter(row => row.stage === 'retain').length} Retain · {groups.decided.filter(row => row.stage === 'confirmed_eligible').length} Confirmed eligible</SmallText>
                <SmallText>In progress includes Triage, Investigating and Awaiting owner. Check record means we could not verify the review history.</SmallText>
            </section> : null}
            <section aria-label="Review evidence">
                <strong>Active reviews: {active} · Outside the candidate list: {groups.outside.length}</strong>
                <SmallText>Needs re-review: {groups.needs_review.length} · Cannot verify: {groups.cannot_verify.length}
                    {' · '}Retention conflicts: {policyKnown ? groups.conflict.length : 'Unknown'}</SmallText>
                <SmallText>These checks cover all active reviews and can overlap the candidate counts. A retention policy is not an individual review.</SmallText>
            </section>
            {riskView || confirmations ? <section aria-label="Decisions at risk">
                <strong>Decisions at risk · {confirmations} marked Confirmed eligible</strong>
                {confirmations ? <>
                    <SmallText>New dependents: {risks.filter(row => row.risk?.kind === 'added').length} · Stronger evidence: {risks.filter(row => row.risk?.kind === 'strengthened').length}
                        {' · '}Possible only: {risks.filter(row => row.risk?.kind === 'possible').length} · Cannot verify: {risks.filter(row => row.risk?.kind === 'unknown').length}</SmallText>
                    <SmallText>Awaiting a later scan: {waiting} · No additional dependent observed: {confirmations - waiting - risks.length}</SmallText>
                    <SmallText>Counts are decisions, not links. Each decision appears once, under its strongest signal. Compare with the last captured evidence, not the stage date.</SmallText>
                    {!riskView ? <StyledButton onClick={() => change({ filter: 'decisions_at_risk' })}>Check decisions at risk</StyledButton> : null}
                </> : null}
            </section> : null}
            {rows.length || riskView ? <Filters aria-label="Review worklist filters" onSubmit={e => e.preventDefault()}>
                <FilterField>Show<Select value={filter} onChange={e => change({ filter: e.currentTarget.value as Filter })}>
                    {(Object.keys(filters) as Filter[]).map(key =>
                        <option key={key} value={key}>{filters[key]} ({key === 'conflict' && !policyKnown ? '?' : groups[key].length})</option>)}
                </Select></FilterField>
                {selected.length > pageSize ? <ResultPagination page={page} total={selected.length} pageSize={pageSize}
                    onChange={value => change({ page: value })} /> : null}
            </Filters> : null}
            {riskView && !selected.length ? <SmallText role="status">{riskEmpty}</SmallText> : null}
            {selected.length ? <Results role="region" aria-label="Review worklist"><Table>
                <thead><tr><th scope="col">Object</th><th scope="col">Review stage</th><th scope="col">Evidence and next step</th></tr></thead>
                <tbody>{selected.slice(page * pageSize, (page + 1) * pageSize).map(row => <tr key={row.id}>
                    <td><CellLabel aria-hidden="true">Object</CellLabel>
                        <Link to={row.work === 'unreviewed' ? viewPath('candidates', { app, object: row.id }) : viewPath('reviews', { object: row.id })}>
                            {row.name || row.id}
                        </Link>
                        <SmallText>{row.type} · {row.candidate ? 'Candidate' : 'Outside candidates'}
                            {!row.present ? ' · Not observed in this scan' : null}</SmallText>
                    </td>
                    <td><CellLabel aria-hidden="true">Review stage</CellLabel>
                        {row.stage ? reviewStageLabel(row.stage) : workLabels[row.work]}
                        {policies.protection.get(row.id)?.blocksCleanup ? <SmallText><AppRetentionLabel objectId={row.id} /></SmallText> : null}
                    </td>
                    <td><CellLabel aria-hidden="true">Evidence and next step</CellLabel>
                        {riskView && row.risk ? <>
                            <RiskSummary risk={row.risk} />
                            {row.present ? <Link to={viewPath('dependencies', { object: row.id, scan: scan.scanId, tab: 'changes', evidenceScan: '1' })}
                                aria-label={`Inspect changes for ${row.name}`} onClick={event => {
                                    if (!openExplorer || event.defaultPrevented || event.button !== 0 ||
                                        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) { return; }
                                    event.preventDefault(); event.stopPropagation();
                                    openExplorer({ object: row.id, scan: scan.scanId, tab: 'changes', evidenceScan: '1' });
                                }}>Inspect changes</Link> : null}
                        </> : <>
                            <strong>{reviewValidityLabels[row.validity]}</strong>
                            <SmallText>{row.reason}</SmallText>
                        </>}
                    </td>
                </tr>)}</tbody>
            </Table></Results> : !riskView && <SmallText role="status">{unavailable ?
                'Retention conflicts cannot be verified. Check app-wide policies in Review Library, then reopen this investigation.' : empty}</SmallText>}
        </StackedContent></CardBody>
    </Card>;
}
