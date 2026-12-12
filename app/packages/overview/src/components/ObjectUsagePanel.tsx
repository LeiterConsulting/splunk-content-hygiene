import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Card, CardBody, CardHeader, CardTitle, FilterBar, FilterField, InlineNotice, Select, SmallText, StyledButton, Table, TableScroller } from '../AppStyles';
import { objectUsageLabels, USAGE_WEEK, usageWeeks } from '../services/objectUsage';
import type { EventRoleEvidence, InventoryClient, ObjectUsageKind, ObjectUsageReport, ObjectUsageScope, UsageWindowDays } from '../types';
import { ResultPagination } from './ResultPagination';

const pageSize = 15;
const utcDay = (epoch: number): string => new Date(epoch * 1000).toISOString().slice(0, 10);
const observedAt = (epoch: number): string => new Date(epoch * 1000).toLocaleString();
const perKind = (): Record<ObjectUsageKind, number> => ({ dashboard_requests: 0, scheduled_jobs: 0, unverified_jobs: 0 });

function EventRoles({ evidence, current }: { evidence: EventRoleEvidence | undefined; current: Map<string, string[]> }): React.ReactElement {
    const [page, setPage] = useState(0);
    return <section aria-label="Roles recorded at event time">
        <h3>Roles recorded at event time</h3>
        <SmallText>From structured search audit events for this object only. These records do not establish job completion or whether a person ran the search. They are not added to the usage counts above.</SmallText>
        {evidence?.status !== 'observed' ? <InlineNotice><strong>Not verified.</strong> {evidence?.limited ?
            'The structured audit read was incomplete or could not be validated.' : 'No matching structured role records could be verified. Current assignments and legacy audit are not used as substitutes.'}</InlineNotice> : null}
        {evidence?.withheldJobs ? <SmallText>{evidence.withheldJobs.toLocaleString()} job records withheld because the actor or roles were missing, invalid, or conflicting.</SmallText> : null}
        {evidence?.status === 'observed' ? <>
            {evidence.rows.length > pageSize ? <ResultPagination page={page} total={evidence.rows.length} pageSize={pageSize} onChange={setPage} /> : null}
            <TableScroller role="region" aria-label="Structured audit role records"><Table>
                <thead><tr><th scope="col">Account</th><th scope="col">Current assigned roles</th><th scope="col">Roles recorded at event time</th>
                    <th scope="col">Jobs with this role set</th><th scope="col">Last recorded</th></tr></thead>
                <tbody>{evidence.rows.slice(page * pageSize, (page + 1) * pageSize).map(row => <tr key={JSON.stringify([row.account, row.roles])}>
                    <td>{row.account}</td><td>{current.get(row.account)?.join(', ') || (current.has(row.account) ? 'None returned' : 'Not verified')}</td>
                    <td>{row.roles.join(', ')}</td><td>{row.jobs.toLocaleString()}</td><td>{observedAt(row.lastObserved)}</td>
                </tr>)}</tbody>
            </Table></TableScroller>
        </> : null}
    </section>;
}

function summarize(report: ObjectUsageReport | null) {
    const weeks = new Map<number, { accounts: Set<string>; counts: Record<ObjectUsageKind, number> }>();
    const accounts = new Map<string, { account: string; weeks: Set<number>; counts: Record<ObjectUsageKind, number>; last: number }>();
    report?.rows.forEach(row => {
        const week = weeks.get(row.week) ?? { accounts: new Set<string>(), counts: perKind() };
        week.accounts.add(row.account); week.counts[row.kind] += row.count; weeks.set(row.week, week);
        const user = accounts.get(row.account) ?? { account: row.account, weeks: new Set<number>(), counts: perKind(), last: 0 };
        user.weeks.add(row.week); user.counts[row.kind] += row.count; user.last = Math.max(user.last, row.lastObserved); accounts.set(row.account, user);
    });
    return { weeks, users: [...accounts.values()].sort((a, b) => b.weeks.size - a.weeks.size || b.last - a.last || a.account.localeCompare(b.account)),
        roles: new Map(report?.currentRoles.map(row => [row.account, row.roles])),
        periods: report ? usageWeeks(report.start, report.end).reverse() : [] };
}

export function ObjectUsagePanel({ scope, read }: { scope: ObjectUsageScope; read: NonNullable<InventoryClient['readObjectUsage']> }): React.ReactElement {
    const [days, setDays] = useState<UsageWindowDays>(30);
    const [result, setResult] = useState<ObjectUsageReport | null>(null);
    const [busy, setBusy] = useState(false);
    const [unavailable, setUnavailable] = useState(false);
    const [page, setPage] = useState(0);
    const request = useRef<AbortController | null>(null);
    const summary = useMemo(() => summarize(result), [result]);
    const clear = useCallback((): void => {
        request.current?.abort(); request.current = null;
        setResult(null); setBusy(false); setUnavailable(false); setPage(0);
    }, []);
    useEffect(() => {
        window.addEventListener('pagehide', clear);
        // A page restored from the browser back-forward cache must not show old account data.
        const onRestore = (event: PageTransitionEvent): void => { if (event.persisted) { clear(); } };
        window.addEventListener('pageshow', onRestore);
        return () => {
            request.current?.abort();
            window.removeEventListener('pagehide', clear);
            window.removeEventListener('pageshow', onRestore);
        };
    }, [clear]);
    const load = (): void => {
        clear();
        const controller = new AbortController(); request.current = controller; setBusy(true);
        read(scope, days, controller.signal).then(report => {
            if (request.current !== controller || controller.signal.aborted) { return; }
            if (report.objectId !== scope.object.objectId || report.scanId !== scope.scanId || report.windowDays !== days) { throw new Error('Usage scope changed'); }
            setResult(report);
        }).catch(() => {
            if (request.current === controller && !controller.signal.aborted) { setUnavailable(true); }
        }).finally(() => {
            if (request.current === controller && !controller.signal.aborted) { request.current = null; setBusy(false); }
        });
    };
    return <Card aria-label="Observed object usage"><CardHeader><CardTitle>Observed object usage</CardTitle></CardHeader><CardBody>
        <SmallText>Live evidence for {scope.object.name}, matched to this saved object. Only direct activity is shown. It does not change the removal assessment or any decision.</SmallText>
        <SmallText>Account details are cleared when you close this section, switch objects, or leave Removal impact. Results are not saved or exported.</SmallText>
        <FilterBar aria-label="Object usage controls" onSubmit={event => { event.preventDefault(); if (!busy) { load(); } }}>
            <FilterField>Activity window<Select value={String(days)} onChange={event => { clear(); setDays(Number(event.currentTarget.value) as UsageWindowDays); }}>
                <option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="180">Last 180 days</option>
            </Select></FilterField>
            <StyledButton type="submit" appearance="primary" disabled={busy}>Load activity</StyledButton>
            {busy ? <StyledButton type="button" onClick={clear}>Cancel activity read</StyledButton> : null}
        </FilterBar>
        {busy ? <SmallText role="status">Reading available activity and role evidence…</SmallText> : null}
        {unavailable ? <InlineNotice role="alert">Activity could not be verified. Check audit access and existing all-object visibility, or open the latest saved inventory if the object changed.</InlineNotice> : null}
        {result ? <>
            <SmallText role="status">{summary.users.length ? `${summary.users.length.toLocaleString()} distinct accounts observed` : 'No matching named activity was observed'}. This is not proof of use by a person or of non-use.</SmallText>
            {result.limited ? <InlineNotice>Results are limited or incomplete. Counts only describe returned, verified rows.</InlineNotice> : null}
            <SmallText>Requested: {observedAt(result.start)} to {observedAt(result.end)}. Source spans do not prove continuous coverage.</SmallText>
            {result.notBefore > result.start ? <SmallText>Activity before the object timestamp ({observedAt(result.notBefore)}) is excluded.</SmallText> : null}
            <ul aria-label="Object usage source coverage">{result.sources.map(source => <li key={source.label}>
                {source.label}: {source.first && source.last ? `${observedAt(source.first)} to ${observedAt(source.last)}` : 'Source span unavailable'}
            </li>)}</ul>
            <SmallText>{result.kinds.includes('dashboard_requests') ? 'A dashboard request does not prove someone read it.' : 'Successful scheduled jobs use the scheduler’s recorded account. Other named jobs may be automated; their origin is not verified.'}</SmallText>
            <h3>Weekly activity</h3>
            <SmallText>Weeks start Monday (UTC). Partial weeks are labeled. A dash means no verified observation, not zero usage.</SmallText>
            <TableScroller role="region" aria-label="Weekly activity"><Table>
                <thead><tr><th scope="col">Week starting (UTC)</th><th scope="col">Observed accounts</th>{result.kinds.map(kind => <th key={kind} scope="col">{objectUsageLabels[kind]}</th>)}</tr></thead>
                <tbody>{summary.periods.map(period => {
                    const week = summary.weeks.get(period.week);
                    return <tr key={period.week}><th scope="row">{utcDay(period.week)}{period.partial || period.week < result.notBefore ? ' (partial)' : ''}</th>
                        <td>{week?.accounts.size.toLocaleString() ?? '—'}</td>{result.kinds.map(kind => <td key={kind}>{week?.counts[kind] ? week.counts[kind].toLocaleString() : '—'}</td>)}</tr>;
                })}</tbody>
            </Table></TableScroller>
            <h3>Observed accounts</h3>
            <SmallText>{result.rolesReadAt ? `Roles read ${new Date(result.rolesReadAt).toLocaleString()}. These are current assignments, not roles at event time.` : 'Current roles are unavailable. Unknown roles are not treated as no roles.'}</SmallText>
            {summary.users.length > pageSize ? <ResultPagination page={page} total={summary.users.length} pageSize={pageSize} onChange={setPage} /> : null}
            {summary.users.length ? <TableScroller role="region" aria-label="Observed accounts"><Table>
                <thead><tr><th scope="col">Account</th><th scope="col">Current assigned roles</th><th scope="col">Active weeks</th>
                    {result.kinds.map(kind => <th key={kind} scope="col">{objectUsageLabels[kind]}</th>)}<th scope="col">Last observed</th></tr></thead>
                <tbody>{summary.users.slice(page * pageSize, (page + 1) * pageSize).map(user => <tr key={user.account}>
                    <td>{user.account}</td><td>{summary.roles.get(user.account)?.join(', ') || (summary.roles.has(user.account) ? 'None returned' : 'Not verified')}</td>
                    <td>{user.weeks.size}</td>{result.kinds.map(kind => <td key={kind}>{user.counts[kind] ? user.counts[kind].toLocaleString() : '—'}</td>)}<td>{observedAt(user.last)}</td>
                </tr>)}</tbody>
            </Table></TableScroller> : null}
            {!result.kinds.includes('dashboard_requests') ? <EventRoles evidence={result.eventRoles} current={summary.roles} /> : null}
        </> : null}
    </CardBody></Card>;
}
