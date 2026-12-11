import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CardBody, FilterBar, FilterField, InlineNotice, RowButton, Select, SmallText, StyledButton, Table, TableScroller } from '../AppStyles';
import { downstreamKinds, planDownstream } from '../services/downstreamUsage';
import type { DownstreamReport, DownstreamResult } from '../services/downstreamUsage';
import type { DependencyIndex } from '../services/dependencyGraph';
import type { RemovalImpactAnalysis } from '../services/removalImpact';
import { objectUsageLabels, usageWeeks, USAGE_WEEK } from '../services/objectUsage';
import { PATH_CONTEXT_LABELS } from '../services/pathContext';
import type { InventoryClient, ObjectUsageScope, UsageWindowDays } from '../types';

const utcDay = (epoch: number): string => new Date(epoch * 1000).toISOString().slice(0, 10);
const observation = (row: DownstreamResult | undefined): string => {
    if (row?.status === 'identity_unverified') { return 'Object match not verified'; }
    if (row?.status === 'source_unavailable') { return 'Source unavailable'; }
    if (!row?.weeks.length) { return 'No activity observed'; }
    return `Observed in ${new Set(row.weeks.map(week => week.week)).size} weeks`;
};

export function DownstreamUsagePanel({ scope, analysis, index, read, onDrillTo }: {
    scope: ObjectUsageScope; analysis: RemovalImpactAnalysis; index: DependencyIndex;
    read: NonNullable<InventoryClient['readDownstreamUsage']>; onDrillTo: (id: string) => void;
}): React.ReactElement {
    const plan = useMemo(() => planDownstream(scope, analysis, index), [scope, analysis, index]);
    const [days, setDays] = useState<UsageWindowDays>(30);
    const [report, setReport] = useState<DownstreamReport | null>(null);
    const [selectedId, setSelectedId] = useState('');
    const [busy, setBusy] = useState(false);
    const [unavailable, setUnavailable] = useState(false);
    const request = useRef<AbortController | null>(null);
    const clear = useCallback((): void => {
        request.current?.abort(); request.current = null;
        setReport(null); setSelectedId(''); setBusy(false); setUnavailable(false);
    }, []);
    useEffect(() => {
        window.addEventListener('pagehide', clear);
        return () => { window.removeEventListener('pagehide', clear); request.current?.abort(); };
    }, [clear]);
    const load = (): void => {
        clear();
        const controller = new AbortController(); request.current = controller; setBusy(true);
        const candidates = plan.candidates.map(candidate => candidate.object);
        const allowed = new Set(candidates.map(object => object.objectId));
        read({ scanId: scope.scanId, scanCompletedAt: scope.scanCompletedAt, candidates }, days, controller.signal).then(result => {
            if (request.current !== controller || controller.signal.aborted) { return; }
            if (result.scanId !== scope.scanId || result.days !== days || result.rows.length !== allowed.size ||
                new Set(result.rows.map(row => row.objectId)).size !== allowed.size || result.rows.some(row => !allowed.has(row.objectId))) {
                throw new Error('Activity scope changed.');
            }
            setReport(result);
        }).catch(() => { if (request.current === controller && !controller.signal.aborted) { setUnavailable(true); } })
            .finally(() => { if (request.current === controller && !controller.signal.aborted) { request.current = null; setBusy(false); } });
    };
    const byId = useMemo(() => new Map(report?.rows.map(row => [row.objectId, row])), [report]);
    const sorted = useMemo(() => [...plan.candidates].sort((a, b) => Number(Boolean(byId.get(b.object.objectId)?.weeks.length)) -
        Number(Boolean(byId.get(a.object.objectId)?.weeks.length)) || Number(a.potential) - Number(b.potential)), [plan, byId]);
    const chosen = sorted.find(candidate => candidate.object.objectId === selectedId);
    const rows = chosen ? report?.rows.filter(row => row.objectId === selectedId) : report?.rows;
    const counts = new Map<string, number>();
    rows?.forEach(row => row.weeks.forEach(({ week, kind, count }) => {
        const key = `${week}:${kind}`; counts.set(key, (counts.get(key) ?? 0) + count);
    }));
    return <CardBody>
        <SmallText>Activity was observed on dependents, not on the selected object or along the path. It does not change removal eligibility or saved decisions.</SmallText>
        <SmallText>Checks {plan.candidates.length} of {plan.eligible} supported dependents within {analysis.maxDepth} links. {plan.excluded > 0 ?
            `${plan.excluded} captured objects are outside this check (unsupported, ambiguous, unresolved, or membership/ownership only). ` : ''}
        {analysis.truncated ? 'The saved impact traversal reached a limit. ' : ''}{plan.eligible > plan.candidates.length ? 'Closest stronger paths are checked first. ' : ''}No account names are requested or stored.</SmallText>
        {!plan.candidates.length ? <InlineNotice>No supported, resolved dependent paths are in this scope. This does not establish non-use.</InlineNotice> : <FilterBar
            aria-label="Downstream usage controls" onSubmit={event => { event.preventDefault(); if (!busy) { load(); } }}>
            <FilterField>Downstream activity window<Select value={String(days)} onChange={event => { clear(); setDays(Number(event.currentTarget.value) as UsageWindowDays); }}>
                <option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="180">Last 180 days</option>
            </Select></FilterField>
            <StyledButton appearance="primary" type="submit" disabled={busy}>Load downstream activity</StyledButton>
            {busy ? <StyledButton type="button" onClick={clear}>Cancel downstream read</StyledButton> : null}
        </FilterBar>}
        {busy ? <SmallText role="status">Checking saved identities and reading aggregate activity…</SmallText> : null}
        {unavailable ? <InlineNotice role="alert">Downstream activity could not be read. Check existing all-object visibility and audit access.</InlineNotice> : null}
        {report ? <>
            <SmallText role="status">{report.rows.filter(row => row.weeks.length).length} dependents with observed activity. No observation is not proof of non-use.</SmallText>
            {report.limited || report.rows.some(row => row.status !== 'read') ? <InlineNotice>Some evidence is incomplete or unavailable. Check the source and object status before drawing conclusions.</InlineNotice> : null}
            <h3>Dependents and saved paths</h3>
            <TableScroller role="region" aria-label="Dependents and saved paths"><Table>
                <thead><tr><th scope="col">Dependent</th><th scope="col">Path to selected object</th><th scope="col">Activity</th></tr></thead>
                <tbody>{sorted.map(({ object, path, potential }) => <tr key={object.objectId}>
                    <td><RowButton type="button" aria-pressed={selectedId === object.objectId} onClick={() => setSelectedId(id => id === object.objectId ? '' : object.objectId)}>{object.name}</RowButton>
                        <SmallText>{object.app} · {object.objectType}</SmallText></td>
                    <td>{path.pathNames.join(' → ')}<SmallText>{potential ? 'Potential or unverified path' : 'Captured path'} · {PATH_CONTEXT_LABELS[path.pathContext.status]}</SmallText></td>
                    <td>{observation(byId.get(object.objectId))}</td>
                </tr>)}</tbody>
            </Table></TableScroller>
            <h3>Downstream weekly activity</h3>
            <SmallText>{chosen ? chosen.object.name : 'All checked dependents'}. Weeks start Monday (UTC). Partial weeks are labeled. A dash means no verified observation.</SmallText>
            {chosen ? <SmallText>{observation(byId.get(chosen.object.objectId))}. <RowButton type="button" onClick={() => onDrillTo(chosen.object.objectId)}>Open dependent in Explorer</RowButton></SmallText> : null}
            {report.sources.length ? <SmallText>Visible source spans: {report.sources.map(source => `${source.label}: ${utcDay(source.first)}–${utcDay(source.last)}`).join('; ')}. Spans do not establish continuous coverage.</SmallText> : <SmallText>No source spans could be verified.</SmallText>}
            <TableScroller role="region" aria-label="Downstream weekly activity"><Table>
                <thead><tr><th scope="col">Week starting (UTC)</th>{downstreamKinds.map(kind => <th key={kind} scope="col">{objectUsageLabels[kind]}</th>)}</tr></thead>
                <tbody>{usageWeeks(report.start, report.end).reverse().map(({ week, partial }) => <tr key={week}>
                    <th scope="row">{utcDay(week)}{partial || rows?.some(row => row.notBefore && row.notBefore > week && row.notBefore < week + USAGE_WEEK) ? ' (partial)' : ''}</th>
                    {downstreamKinds.map(kind => <td key={kind}>{counts.get(`${week}:${kind}`)?.toLocaleString() ?? '—'}</td>)}
                </tr>)}</tbody>
            </Table></TableScroller>
        </> : null}
    </CardBody>;
}
