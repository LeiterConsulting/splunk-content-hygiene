import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hourlyDetail } from '../services/usageCoverage';
import { useEphemeralUsage } from './useEphemeralUsage';
import { Card, CardBody, CardHeader, CardTitle, FilterBar, FilterField, InlineNotice, RowButton, Select,
    SmallText, StyledButton, Table, TableScroller } from '../AppStyles';
import type { InventoryClient, UsageWindowDays, UserUsageReport } from '../types';
import type { UsageExplorerParams } from '../utils/navigation';
import { viewPath } from '../utils/navigation';
import { ResultPagination } from './ResultPagination';

const size = 15;
const kinds = { dashboard_view: 'Dashboard requests', saved_search_execution: 'Named search jobs' } as const;
const coverageLabels = { complete: 'Hourly checks passed', partial: 'Limited evidence', unavailable: 'Unavailable' } as const;
const date = (value: string): string => new Date(value).toLocaleString();

export function UserUsagePanel({ app, scanId, read, openExplorer }: {
    app: string; scanId: string; read: NonNullable<InventoryClient['readUserUsage']>;
    openExplorer?: (params: UsageExplorerParams) => void;
}): React.ReactElement {
    const [days, setDays] = useState<UsageWindowDays>(30);
    const [result, setResult] = useState<UserUsageReport | null>(null);
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const [role, setRole] = useState('');
    const [account, setAccount] = useState('');
    const [page, setPage] = useState(0);
    const [activityPage, setActivityPage] = useState(0);
    const request = useRef<AbortController | null>(null);
    const heading = useRef<HTMLHeadingElement | null>(null);
    useEffect(() => {
        heading.current?.focus({ preventScroll: true });
    }, []);
    const roles = useMemo(() => [...new Set(result?.users.flatMap(row => row.roles ?? []))].sort(), [result]);
    const users = useMemo(() => result?.users.filter(row => !role || row.roles?.includes(role)) ?? [], [result, role]);
    const selected = users.find(row => row.account === account);
    const reset = useCallback((): void => {
        request.current?.abort(); request.current = null;
        setBusy(false); setResult(null); setMessage(''); setRole(''); setAccount(''); setPage(0); setActivityPage(0);
    }, []);
    useEphemeralUsage(request, reset);
    const load = (): void => {
        reset();
        const controller = new AbortController(); request.current = controller; setBusy(true);
        read(app, scanId, days, controller.signal).then(report => {
            if (request.current !== controller || controller.signal.aborted) { return; }
            if (report.app !== app || report.scanId !== scanId || report.windowDays !== days) { throw new Error('Scope changed'); }
            setResult(report);
        }).catch(() => {
            if (request.current !== controller || controller.signal.aborted) { return; }
            setMessage('Unable to read usage for this app. Check your existing object visibility and audit permissions, or reopen App inventory if the snapshot changed.');
        }).finally(() => {
            if (request.current === controller && !controller.signal.aborted) { request.current = null; setBusy(false); }
        });
    };
    return <Card aria-label="Usage by user">
        <CardHeader><CardTitle ref={heading} tabIndex={-1}>Usage by user</CardTitle></CardHeader>
        <CardBody>
            <SmallText>See which accounts were recorded using shared content in this app. A dashboard request does not prove it was read. Named jobs include attempts, not just successes, and may be automated. This view does not measure logins.</SmallText>
            <SmallText>Names are held only while this panel is open. Returning from Explorer requires loading usage again. Nothing is saved in scan or review history.</SmallText>
            <FilterBar aria-label="User usage controls" onSubmit={event => { event.preventDefault(); if (!busy && scanId) { load(); } }}>
                <FilterField>Activity window<Select value={String(days)} onChange={event => { reset(); setDays(Number(event.currentTarget.value) as UsageWindowDays); }}>
                    <option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="180">Last 180 days</option>
                </Select></FilterField>
                <StyledButton type="submit" appearance="primary" disabled={!scanId || busy}>Load usage</StyledButton>
                {busy ? <StyledButton type="button" onClick={reset}>Cancel usage</StyledButton> : null}
            </FilterBar>
            {!scanId ? <InlineNotice>A verified inventory snapshot is required.</InlineNotice> : null}
            {busy ? <SmallText role="status">Reading visible telemetry and current roles…</SmallText> : null}
            {message ? <InlineNotice role="alert">{message}</InlineNotice> : null}
            {result ? <>
                <SmallText>{date(result.windowStart)} – {date(result.windowEnd)}. Unobserved activity is not evidence of non-use.</SmallText>
                <ul aria-label="Usage coverage">{result.sources.map(source => <li key={source.kind}>
                    <strong>{kinds[source.kind]}:</strong> {coverageLabels[source.coverage]}
                    {' · '}{hourlyDetail(result.windowStart, result.windowEnd, source.coveredHours)}
                    {source.coverageStart && source.coverageEnd ? ` · first and last events ${date(source.coverageStart)} – ${date(source.coverageEnd)}` : ''}
                    {source.omittedRows ? ` · ${source.omittedRows} returned rows not linked to a verified shared object` : ''}
                </li>)}</ul>
                <FilterBar aria-label="Filter usage accounts" onSubmit={event => event.preventDefault()}>
                    <FilterField>Current role<Select value={role} disabled={!roles.length} onChange={event => {
                        setRole(event.currentTarget.value); setPage(0); setAccount(''); setActivityPage(0);
                    }}>
                        <option value="">All observed accounts</option>{roles.map(name => <option key={name} value={name}>{name}</option>)}
                    </Select></FilterField>
                </FilterBar>
                <SmallText>{result.rolesReadAt ? `Assigned roles read ${date(result.rolesReadAt)}; they are not roles at event time. Accounts can have more than one role.` : 'Current role directory unavailable. Activity is not assigned to roles.'}</SmallText>
                {!users.length ? <InlineNotice>No named activity could be linked to a verified shared object in this window.</InlineNotice> : null}
                {users.length > size ? <ResultPagination page={page} total={users.length} pageSize={size} onChange={value => {
                    setPage(value); setAccount(''); setActivityPage(0);
                }} /> : null}
                {users.length ? <TableScroller role="region" aria-label="Observed accounts"><Table>
                    <thead><tr><th scope="col">Account</th><th scope="col">Current assigned roles</th><th scope="col">Objects with activity</th></tr></thead>
                    <tbody>{users.slice(page * size, (page + 1) * size).map(user => <tr key={user.account}>
                        <td><RowButton type="button" aria-pressed={account === user.account} onClick={() => {
                            setAccount(user.account); setActivityPage(0);
                        }}>{user.account}</RowButton></td>
                        <td>{user.roles === null ? 'Not verified' : user.roles.join(', ') || 'None returned'}</td><td>{user.activity.length}</td>
                    </tr>)}</tbody>
                </Table></TableScroller> : null}
                {selected ? <section aria-label="Selected account activity">
                    <h3>Observed content for {selected.account}</h3>
                    {selected.activity.length > size ? <ResultPagination page={activityPage} total={selected.activity.length} pageSize={size} onChange={setActivityPage} /> : null}
                    <TableScroller role="region" aria-label="Observed content"><Table>
                        <thead><tr><th scope="col">Object</th><th scope="col">Evidence</th><th scope="col">Count</th><th scope="col">Last observed</th></tr></thead>
                        <tbody>{selected.activity.slice(activityPage * size, (activityPage + 1) * size).map(item => {
                            const params: UsageExplorerParams = { object: item.objectId, scan: result.scanId, tab: 'object', evidenceScan: '1' };
                            return <tr key={`${item.kind}:${item.objectId}`}><td><RowButton to={viewPath('dependencies', params)} onClick={event => {
                                if (!openExplorer || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) { return; }
                                event.preventDefault(); openExplorer(params);
                            }}>{item.name}</RowButton></td><td>{kinds[item.kind]}</td><td>{item.count.toLocaleString()}</td><td>{date(item.lastObserved)}</td></tr>;
                        })}</tbody>
                    </Table></TableScroller>
                </section> : null}
            </> : null}
        </CardBody>
    </Card>;
}
