import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ButtonRow, Card, CardBody, CardHeader, CardTitle, FactGrid, FilterField, InlineNotice, Input, RowButton, Select, SmallText, StyledButton, Table } from '../AppStyles';
import { accountChoices, activityLimited, activitySummary, APP_LIMIT, validApps } from '../services/activity';
import type { ActivityReport, Pivot } from '../services/activity';
import type { OwnedObject } from '../services/accountEvidence';
import { hourlyDetail } from '../services/usageCoverage';
import { USER_USAGE_APP } from '../services/userUsage';
import type { InventoryClient, UsageWindowDays } from '../types';
import { readInvestigationHistory, useInvestigationHistory } from '../utils/investigationHistory';
import { UsageExplorerParams, viewPath } from '../utils/navigation';
import { CellLabel, Filters, Results } from './InvestigationPerspective';
import { ResultPagination } from './ResultPagination';
import { RoleActivity } from './RoleActivity';
import { DashboardAdoption } from './AppAdoption';
import { RoleImpactPanel } from './RoleImpactPanel';
import { ContinuityPanel } from './ContinuityPanel';
import { useEphemeralUsage } from './useEphemeralUsage';

const pageSize = 12;
const iso = (seconds: number) => new Date(seconds * 1000).toISOString();
const day = (seconds: number) => iso(seconds).slice(0, 10);
const timestamp = (seconds: number) => iso(seconds).slice(0, 16).replace('T', ' ');
const count = (n: number) => n ? n.toLocaleString() : '—';
const sources = { dashboard_view: 'Web', saved_search_execution: 'Search audit', scheduler: 'Scheduler' };
const coverage = { partial: 'Limited', unavailable: 'Not verified', complete: 'Hourly checks passed' };
type Open = (params: UsageExplorerParams) => void;

function ObjectLink({ item, scanId, open }: {
    item: { objectId: string; name: string }; scanId: string; open?: Open;
}) {
    const params: UsageExplorerParams = { object: item.objectId, scan: scanId, tab: 'object', evidenceScan: '1' };
    return <RowButton to={viewPath('dependencies', params)} onClick={event => {
        if (!open || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) { return; }
        event.preventDefault(); open(params);
    }}>{item.name}</RowButton>;
}

function scheduleLabel(item: OwnedObject) {
    if (item.scheduled !== true) { return item.scheduled === false ? 'Not scheduled' : '—'; }
    if (item.enabled === null) { return 'Scheduled · state unknown'; }
    return item.enabled ? 'Enabled' : 'Disabled';
}

function AccountBrief({ report, selected, data, open, readContinuity }: {
    report: ActivityReport; selected: string; data: ReturnType<typeof activitySummary>; open?: Open;
    readContinuity?: InventoryClient['readContinuity'];
}) {
    const [page, setPage] = useState(0);
    const account = report.directory.get(selected);
    const owned = report.ownership.get(selected) ?? [];
    const enabledSchedules = owned.filter(item => item.enabled === true && item.scheduled === true).length;
    const listed = report.rolesReadAt ? 'Not returned · check visibility' : 'Directory unavailable';
    const assigned = account?.assigned;
    const lock = account?.locked ? 'Locked' : 'Not locked';
    return <section aria-label="Account investigation">
        <h3>Account investigation · {selected}</h3>
        <FactGrid>
            <dt>Directory listing</dt><dd>{account ? 'Listed' : listed}</dd>
            <dt>Lock status</dt><dd>{typeof account?.locked === 'boolean' ? lock : 'Not verified'}</dd>
            <dt>Current roles</dt><dd>{assigned ? assigned.join(', ') || 'None returned' : 'Not verified'}</dd>
            <dt>Last successful login</dt><dd>{account?.lastLogin ? `${timestamp(account.lastLogin)} UTC` : 'Not verified'}</dd>
            <dt>Dashboard requests</dt><dd>{count(data.totals.dashboard_requests)}</dd>
            <dt>Successful scheduled jobs</dt><dd>{count(data.totals.scheduled_jobs)}</dd>
            <dt>Jobs of unverified origin</dt><dd>{count(data.totals.unverified_jobs)}</dd>
            <dt>Owned at scan</dt><dd>{owned.length} shared · {enabledSchedules} enabled {enabledSchedules === 1 ? 'schedule' : 'schedules'}</dd>
        </FactGrid>
        <SmallText>Login is the directory’s last reported success across Splunk, independent of the activity window.
            A lock can be temporary. An exact account name does not prove the same person held it throughout.</SmallText>
        {!data.objects.length ? <InlineNotice>No verified activity for this account in the selected apps and window.
            Check coverage before drawing conclusions. This does not mean the account is inactive.</InlineNotice> : null}
        {readContinuity && report.apps.length === 1 ? <ContinuityPanel
            scope={{ app: report.apps[0], account: selected, scanId: report.scanId, days: report.days, end: report.end }}
            read={readContinuity} renderLink={item => <ObjectLink item={item} scanId={report.scanId} open={open} />} /> : null}
        {readContinuity && report.apps.length > 1 ?
            <SmallText>Choose one app and reload activity to check retirement impact for this account.</SmallText> : null}
        {owned.length ? <details open={!data.objects.length}>
            <summary>Owned objects at scan ({owned.length})</summary>
            <SmallText>{report.scanCompleted ? `Scan: ${new Date(report.scanCompleted).toLocaleString()}. ` : ''}
                Ownership and schedules are saved metadata, not evidence of execution. Open an object to check its impact.</SmallText>
            {owned.length > pageSize ? <ResultPagination page={page} total={owned.length} pageSize={pageSize} onChange={setPage} /> : null}
            <Results role="region" aria-label="Owned objects"><Table>
                <thead><tr><th>Object</th><th>App</th><th>Schedule at scan</th></tr></thead>
                <tbody>{owned.slice(page * pageSize, (page + 1) * pageSize).map(item => <tr key={item.objectId}>
                    <td><ObjectLink item={item} scanId={report.scanId} open={open} /><SmallText>{item.objectType}</SmallText></td>
                    <td><CellLabel>App</CellLabel>{item.app}</td>
                    <td><CellLabel>Schedule at scan</CellLabel>{scheduleLabel(item)}</td>
                </tr>)}</tbody>
            </Table></Results>
        </details> : null}
    </section>;
}

function Evidence({ report }: { report: ActivityReport }) {
    const gaps = activityLimited(report);
    return <>
        {report.limited ? <InlineNotice role="status">Partial results. A row limit or search warning may hide activity for entire accounts or roles.
            Try a shorter window or check one object in Explorer → Who uses this?</InlineNotice> : null}
        {report.scanLimited ? <InlineNotice>The saved scan has limits or warnings. Some objects or owners may be missing.</InlineNotice> : null}
        <details>
            <summary>{gaps ? 'Limited evidence' : 'Hourly checks passed'} · {report.omitted.toLocaleString()} rows withheld · Check coverage</summary>
            <SmallText>{timestamp(report.start)} – {timestamp(report.end)} UTC. Source hours do not verify individual objects.</SmallText>
            <ul>{report.sources.map(source => <li key={source.stream}>{sources[source.stream]}: {coverage[source.coverage]}
                {' · '}{hourlyDetail(iso(report.start), iso(report.end), source.hours)}</li>)}</ul>
            {report.missing.length ? <p>Catalog unavailable: {report.missing.join(', ')}.</p> : null}
            {report.omitted ? <p>{report.unmatched.toLocaleString()} rows had no matching shared object in the saved scan.
                {' '}{(report.omitted - report.unmatched).toLocaleString()} others had changed, ambiguous or invalid evidence. Only verified shared objects are shown.</p> : null}
        </details>
    </>;
}

function ActivityResults({ report, openExplorer, readContinuity, readRoleImpact }: {
    report: ActivityReport; openExplorer?: Open; readContinuity?: InventoryClient['readContinuity'];
    readRoleImpact?: InventoryClient['readRoleImpact'];
}) {
    const { names, observed } = useMemo(() => accountChoices(report), [report]);
    const [pivot, setPivot] = useState<Pivot>(names.length ? 'account' : 'role');
    const [selected, setSelected] = useState('');
    const [focus, setFocus] = useState('');
    const [page, setPage] = useState(0);
    const [filter, setFilter] = useState('');
    const [returnRole, setReturnRole] = useState('');
    const resultHeading = useRef<HTMLDivElement>(null);
    const roles = useMemo(() => [...report.members.keys()].sort(), [report]);
    const byRole = pivot === 'role';
    const choices = byRole ? roles : names;
    const matches = choices.filter(name => name.toLowerCase().includes(filter.trim().toLowerCase()));
    const options = matches.slice(0, 100);
    if (selected && !options.includes(selected)) { options.splice(99, 1, selected); }
    const data = useMemo(() => activitySummary(report, pivot, selected, focus), [report, pivot, selected, focus]);
    const select = (value: string) => { setSelected(value); setFocus(''); setPage(0); };
    const switchTo = (value: string, next: Pivot) => {
        setReturnRole(next === 'account' ? selected : '');
        select(value); setPivot(next); setFilter('');
        resultHeading.current?.focus();
    };
    const denominator = !activityLimited(report) && !report.incompleteDirectory && byRole && !data.role ?
        ` of ${report.members.get(selected)} currently assigned` : '';
    const trendHeading = useRef<HTMLHeadingElement>(null);
    const trends = (id: string) => {
        setFocus(id);
        trendHeading.current?.focus();
    };
    const unmapped = [...observed].filter(account => !report.assignments.has(account)).length;
    return <Card aria-label="Activity results">
        <CardHeader><CardTitle>Account and role evidence</CardTitle><SmallText role="status">
            {names.length} {names.length === 1 ? 'account' : 'accounts'} available · {observed.size} observed · {report.apps.length} {report.apps.length === 1 ? 'app' : 'apps'} selected
        </SmallText></CardHeader>
        <CardBody>
            <Evidence report={report} />
            <DashboardAdoption report={report} />
            <p>Dashboard requests don’t prove readership. Scheduled jobs show successful automation. Other named jobs may be automated or incomplete.
                A dash means no verified observation, not zero use.</p>
            {!names.length && !roles.length ? <InlineNotice>No directory accounts, roles, shared owners or verified activity returned. Check coverage or change the scope.</InlineNotice> : <>
                <Filters aria-label="Explore activity" onSubmit={event => event.preventDefault()}>
                    <FilterField>Group by<Select value={pivot} onChange={event => {
                        select(''); setFilter(''); setReturnRole(''); setPivot(event.currentTarget.value as Pivot);
                    }}>
                        <option value="account" disabled={!names.length}>Account</option><option value="role" disabled={!roles.length}>Current role</option>
                    </Select></FilterField>
                    {choices.length > 100 ? <FilterField>Filter names<Input type="search" autoComplete="off" value={filter}
                        onChange={event => { select(''); setReturnRole(''); setFilter(event.currentTarget.value); }} /></FilterField> : null}
                    <FilterField>{byRole ? 'Current role' : 'Account'}<Select value={selected} onChange={event => {
                        setReturnRole(''); select(event.currentTarget.value);
                    }}>
                        <option value="">{byRole ? 'Choose a role' : 'Choose an account'}</option>
                        {options.map(name => <option key={name} value={name}>{name}</option>)}
                    </Select></FilterField>
                </Filters>
                {choices.length > 100 ? <SmallText role="status">Showing {options.length} of {matches.length} matches. Filter names to narrow the list.</SmallText> : null}
                <SmallText>{report.rolesReadAt ? `Directory read ${new Date(report.rolesReadAt).toLocaleString()}. ` : 'Account directory unavailable. '}
                    {report.apps.length > 1 ? 'Multiple apps use direct assignments only. Choose one app to include role imports.' :
                        'Current roles are not roles at event time or proof of access.'}
                    {unmapped ? ` Current roles not verified for ${unmapped} observed accounts.` : ''}
                    {report.incompleteDirectory ? ' Membership totals unavailable.' : ''}</SmallText>
                {report.apps.length === 1 && !report.roleCatalog?.length ?
                    <SmallText>Role catalog unavailable or empty. Only visible direct assignments can be checked.</SmallText> : null}
            </>}
            <div tabIndex={-1} ref={resultHeading}>
                {returnRole ? <RowButton type="button" onClick={() => switchTo(returnRole, 'role')}>Back to role · {returnRole}</RowButton> : null}
                {data.role ? <RoleActivity key={selected} report={report} selected={selected} data={data}
                    investigate={account => switchTo(account, 'account')}>
                    {readRoleImpact ? <RoleImpactPanel report={report} selected={selected} read={readRoleImpact}
                        renderLink={item => <ObjectLink item={item} scanId={report.scanId} open={openExplorer} />} /> : null}
                </RoleActivity> : null}
                {byRole && selected && !data.role && !data.objects.length ?
                    <InlineNotice>No verified observations for visible direct assignments. This does not establish inactivity.</InlineNotice> : null}
                {selected && !byRole ? <AccountBrief key={selected} report={report} selected={selected} data={data}
                    open={openExplorer} readContinuity={readContinuity} /> : null}
            </div>
            {selected && data.objects.length ? <>
                <h3>{data.objects.length} {data.objects.length === 1 ? 'object' : 'objects'} across {data.apps} {data.apps === 1 ? 'app' : 'apps'}</h3>
                {byRole ? <p>{!data.role ? `${data.accounts} observed ${data.accounts === 1 ? 'account' : 'accounts'}${denominator}. ` : ''}
                    Counts include scheduler accounts. Select a trend to see the accounts for that object.</p> : null}
                <SmallText>Sorted by distinct accounts, then active UTC days. Open an object in Explorer to check dependencies and removal impact.</SmallText>
                {data.objects.length > pageSize ? <ResultPagination page={page} total={data.objects.length} pageSize={pageSize}
                    onChange={setPage} /> : null}
                <Results role="region" aria-label="Objects with activity"><Table>
                    <thead><tr><th>Object</th><th>Evidence</th><th>Observed (UTC)</th><th>Details</th></tr></thead>
                    <tbody>{data.objects.slice(page * pageSize, (page + 1) * pageSize).map(row => {
                        return <tr key={row.objectId}>
                            <td><ObjectLink item={row} scanId={report.scanId} open={openExplorer} /><SmallText>{row.app} · {row.type}</SmallText></td>
                            <td>{byRole ? <div>{row.accounts.size} observed {row.accounts.size === 1 ? 'account' : 'accounts'}</div> : null}
                                {row.type === 'Dashboard' ? <div>Requests: {count(row.counts.dashboard_requests)}</div> :
                                    <><div>Scheduled: {count(row.counts.scheduled_jobs)}</div><div>Origin unverified: {count(row.counts.unverified_jobs)}</div></>}</td>
                            <td><CellLabel>Observed (UTC)</CellLabel>{row.days.size} active {row.days.size === 1 ? 'day' : 'days'}
                                <SmallText>First: {timestamp(row.first)}<br />Last: {timestamp(row.last)}</SmallText></td>
                            <td><RowButton type="button" aria-pressed={focus === row.objectId} aria-label={`Weekly trend for ${row.name} in ${row.app}`}
                                onClick={() => trends(row.objectId)}>Weekly trend</RowButton></td>
                        </tr>;
                    })}</tbody>
                </Table></Results>
                <h3 ref={trendHeading} tabIndex={-1}>Weekly trend · {data.focus ? `${data.focus.app} / ${data.focus.name}` : 'All matching objects'}</h3>
                {data.focus ? <>{byRole ? <p>Observed accounts: {[...data.focus.accounts].sort().slice(0, 50).join(', ')}
                    {data.focus.accounts.size > 50 ? ` and ${data.focus.accounts.size - 50} more` : ''}</p> : null}
                    <StyledButton onClick={() => trends('')}>Show all trends</StyledButton></> : null}
                <SmallText>Weeks start Monday UTC. Partial weeks cover only part of the selected window. Check source coverage before comparing weeks.</SmallText>
                <Results role="region" aria-label="Weekly activity"><Table>
                    <thead><tr><th>Week of</th><th>Accounts</th><th>Requests</th><th>Scheduled</th><th>Origin unverified</th></tr></thead>
                    <tbody>{data.weeks.map(row => <tr key={row.week}>
                        <td>{day(row.week)}{row.partial ? ' (partial)' : ''}</td>
                        <td><CellLabel>Accounts</CellLabel>{count(row.accounts.size)}</td>
                        <td><CellLabel>Requests</CellLabel>{count(row.counts.dashboard_requests)}</td>
                        <td><CellLabel>Scheduled</CellLabel>{count(row.counts.scheduled_jobs)}</td>
                        <td><CellLabel>Origin unverified</CellLabel>{count(row.counts.unverified_jobs)}</td>
                    </tr>)}</tbody>
                </Table></Results>
            </> : null}
        </CardBody>
    </Card>;
}

interface Props {
    readRoleImpact?: InventoryClient['readRoleImpact'];
    readContinuity?: InventoryClient['readContinuity'];
    apps: string[]; initialApp: string; scanId: string;
    read: NonNullable<InventoryClient['readActivity']>; openExplorer?: Open;
}

export function ActivityPanel({ apps, initialApp, scanId, read, openExplorer, readContinuity, readRoleImpact }: Props) {
    const supported = apps.filter(app => USER_USAGE_APP.test(app));
    const [saved] = useState(() => readInvestigationHistory<{ apps: string[]; days: UsageWindowDays; scanId: string }>('activityScope'));
    const [selected, setSelected] = useState<string[]>(() => {
        if (saved.scanId === scanId && saved.apps && validApps(saved.apps) &&
            saved.apps.every(app => supported.includes(app))) { return saved.apps; }
        return supported.includes(initialApp) ? [initialApp] : [];
    });
    const [days, setDays] = useState<UsageWindowDays>(saved.days && [30, 90, 180].includes(saved.days) ? saved.days : 30);
    // Only the non-identifying scope can survive Explorer or browser Back.
    useInvestigationHistory('activityScope', { apps: selected, scanId, days });
    const [result, setResult] = useState<ActivityReport | null>(null);
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const request = useRef<AbortController | null>(null);
    const reset = useCallback(() => {
        request.current?.abort(); request.current = null;
        setResult(null); setFailed(false); setBusy(false);
    }, []);
    useEphemeralUsage(request, reset);
    const load = async () => {
        if (busy || !validApps(selected)) { return; }
        reset();
        const controller = new AbortController(); request.current = controller; setBusy(true);
        try {
            const response = await read(selected, scanId, days, controller.signal);
            if (response.scanId !== scanId || response.days !== days || JSON.stringify(response.apps) !== JSON.stringify(selected)) {
                throw new Error('Activity scope changed.');
            }
            if (!controller.signal.aborted) { setResult(response); }
        } catch {
            if (!controller.signal.aborted) { setFailed(true); }
        } finally {
            if (request.current === controller) { request.current = null; setBusy(false); }
        }
    };
    return <>
        <SmallText>Choose one app to compare dashboard use or investigate a role and its members. Choose up to {APP_LIMIT} to compare accounts and direct roles.
            Named results stay in this panel. Returning from Explorer requires a new read.</SmallText>
        <Filters aria-label="Activity scope" onSubmit={event => { event.preventDefault(); load(); }}>
            {Array.from({ length: Math.min(supported.length, APP_LIMIT, selected.length + 1) }, (_, index) =>
                <FilterField key={index}>{index === 0 ? 'First app' : `App ${index + 1} (optional)`}
                    <Select value={selected[index] ?? ''} onChange={event => {
                        const next = selected.slice(); next[index] = event.currentTarget.value;
                        reset(); setSelected(next.filter(Boolean));
                    }}>
                        <option value="">{selected[index] ? 'Remove app' : 'Choose an app'}</option>
                        {supported.filter(app => app === selected[index] || !selected.includes(app)).map(app =>
                            <option key={app} value={app}>{app}</option>)}
                    </Select>
                </FilterField>)}
            <FilterField>Activity window<Select value={String(days)} onChange={event => {
                reset(); setDays(Number(event.currentTarget.value) as UsageWindowDays);
            }}>
                {[30, 90, 180].map(n => <option key={n} value={String(n)}>Last {n} days</option>)}
            </Select></FilterField>
            <ButtonRow>
                <StyledButton type="submit" $primary disabled={!validApps(selected) || busy || !scanId}>Load activity</StyledButton>
                {busy || result ? <StyledButton type="button" onClick={reset}>{busy ? 'Cancel' : 'Clear results'}</StyledButton> : null}
            </ButtonRow>
        </Filters>
        {supported.length !== apps.length ? <InlineNotice>{apps.length - supported.length} apps have unsupported identifiers.</InlineNotice> : null}
        {busy ? <SmallText role="status">Checking the saved inventory, current assignments and activity sources…</SmallText> : null}
        {failed ? <InlineNotice role="alert">Could not verify activity. Check your operator and all-object permissions, or reopen Overview if the scan changed.</InlineNotice> : null}
        {result ? <ActivityResults report={result} openExplorer={openExplorer}
            readContinuity={readContinuity} readRoleImpact={readRoleImpact} /> : null}
    </>;
}
