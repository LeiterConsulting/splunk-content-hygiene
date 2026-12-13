import React, { useCallback, useRef, useState } from 'react';
import styled from 'styled-components';
import { variables } from '@splunk/themes';
import { CardBody, FilterBar, FilterField, InlineNotice, Input, Select, SmallText, StyledButton } from '../AppStyles';
import type { AccessRow, Entitlements, Grant } from '../services/entitlements';
import { objectUsageLabels } from '../services/objectUsage';
import { hourlyDetail } from '../services/usageCoverage';
import type { InventoryClient, ObjectUsageKind, ObjectUsageScope, UsageWindowDays } from '../types';
import { ResultPagination } from './ResultPagination';
import { useEphemeralUsage } from './useEphemeralUsage';

const Body = styled(CardBody)`
    display: grid;
    gap: ${variables.spacingMedium};
    grid-template-columns: minmax(0, 1fr);
    overflow-wrap: anywhere;
    form { margin-bottom: 0; }
    summary {
        cursor: pointer;
        font-weight: bold;
    }
    summary:focus-visible {
        outline: 2px solid currentColor;
        outline-offset: 2px;
    }
`;
const Line = styled.div`
    display: grid;
    gap: ${variables.spacingMedium};
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 215px), 1fr));
    padding: ${variables.spacingMedium} 0;
    border-top: 1px solid ${variables.borderColor};
    > div { min-width: 0; }
`;
const pageSize = 10;
const accounts = (count: number, qualifier = '') => `${count.toLocaleString()} ${qualifier}${count === 1 ? 'account' : 'accounts'}`;
const when = (epoch: number) => new Date(epoch * 1000).toLocaleString();
const iso = (epoch: number) => new Date(epoch * 1000).toISOString();
const list = (roles: string[] | null) => roles ? roles.join(', ') || 'None listed' : 'Not verified';
const proof = (grant: Grant | null): string => {
    if (!grant) { return 'Not verified'; }
    if (grant.kind === 'everyone') { return 'Everyone (*)'; }
    const path = grant.path.join(' → ');
    if (grant.kind === 'administrative') { return `Administrative: ${path} → admin_all_objects`; }
    return `${grant.kind === 'direct' ? 'Direct' : 'Inherited'}: ${path}`;
};
const inherited = ({ object, app }: Pick<AccessRow, 'object' | 'app'>) =>
    [object, app].some(grant => grant && grant.path.length > 1);

function RolePaths({ report }: { report: Entitlements }): React.ReactElement {
    const [page, setPage] = useState(0);
    const { rolePaths, rules } = report;
    return <details>
        <summary>Read rules and role paths ({rolePaths.length})</summary>
        <div>Object read roles: {list(rules.object)}</div>
        <div>App read roles: {list(rules.app)}</div>
        <SmallText>Each arrow follows a role import toward the grant. One shortest path per rule is shown, even for roles with no visible accounts. A single rule alone is not enough.</SmallText>
        {rolePaths.length > pageSize ? <ResultPagination page={page} total={rolePaths.length} pageSize={pageSize} onChange={setPage} /> : null}
        {rolePaths.slice(page * pageSize, (page + 1) * pageSize).map(row => <Line key={row.role}>
            <div><strong>{row.role}</strong></div><div>Object: {proof(row.object)}</div><div>App: {proof(row.app)}</div>
        </Line>)}
    </details>;
}

const filters = [
    { label: 'Read path or activity', test: (row: AccessRow) => row.match || row.last !== null },
    { label: 'Read path and activity', test: (row: AccessRow) => row.match && row.last !== null },
    { label: 'Read path, no observation', test: (row: AccessRow) => row.match && row.last === null },
    { label: 'Activity, access not verified', test: (row: AccessRow) => !row.match && row.last !== null },
    { label: 'Inherited grants', test: inherited },
    { label: 'All accounts returned', test: () => true },
];
function Comparison({ report }: { report: Entitlements }): React.ReactElement {
    const [filter, setFilter] = useState(0);
    const [query, setQuery] = useState('');
    const [page, setPage] = useState(0);
    const { rows, rules, activity, directorySize } = report;
    const read = rows.filter(row => row.match);
    const observed = rows.filter(row => row.last !== null);
    const both = observed.filter(row => row.match);
    const term = query.trim().toLowerCase();
    const shown = rows.filter(row => filters[filter].test(row) && (!term ||
        [row.account, ...row.assigned ?? [], ...row.object?.path ?? [], ...row.app?.path ?? []].some(name => name.toLowerCase().includes(term))));
    const unavailable = directorySize === null || !report.rolesAvailable || !rules.app || !rules.object || rules.disabled !== false;
    const noActivity = activity === 'unavailable';
    const noObservation = noActivity ? 'Activity unavailable' : 'Not observed in returned evidence';
    return <>
        <Line role="status">
            <div><strong>Current read path</strong><br />{unavailable ? 'Not verified' : `${read.length} of ${accounts(directorySize, 'visible ')}`}</div>
            <div><strong>Activity observed</strong><br />{noActivity ? 'Unavailable' : accounts(observed.length)}</div>
            <div><strong>Both</strong><br />{unavailable || noActivity ? 'Not verified' : accounts(both.length)}</div>
        </Line>
        <SmallText>Checked {when(report.checkedAt)}. A read path needs both object and app access, an enabled app and an account not marked locked. It does not prove login, search or data access. Roles are current, not historical.</SmallText>
        {unavailable || report.directoryIncomplete || report.graphIncomplete ? <InlineNotice>
            {rules.disabled === true ? 'The app is disabled. ' : null}
            {rules.disabled === null || !rules.app || !rules.object ? 'Read rules or app status could not be verified. ' : null}
            {report.directoryIncomplete ? 'Account or lock information is incomplete. ' : null}
            {report.graphIncomplete ? 'Role coverage is incomplete. ' : null}
            Only verified paths are counted.
        </InlineNotice> : null}
        {activity !== 'available' ? <InlineNotice>{noActivity ? 'Activity is unavailable.' : 'Activity coverage is limited. Only verified observations are counted.'} Missing activity does not mean unused.</InlineNotice> : null}
        <SmallText>Past activity without a current path is not proof of unauthorized access. {report.sources.length === 1 ?
            'A request does not prove a person viewed the dashboard.' : 'Scheduled jobs are automation. Other named jobs may also be automated.'}</SmallText>
        <RolePaths report={report} />
        <details><summary>Activity coverage · {report.windowDays} days</summary>
            <div>Requested: {when(report.start)} to {when(report.end)}.</div>
            {report.start < report.notBefore ? <div>Activity before the object timestamp ({when(report.notBefore)}) is excluded.</div> : null}
            {report.sources.map(source => <div key={source.label}>{source.label}: {source.coverage} · {hourlyDetail(iso(report.start), iso(report.end), source.hours)}</div>)}
            <SmallText>Source events do not prove continuous tracking or use of this object.</SmallText>
        </details>
        <FilterBar autoComplete="off" aria-label="Filter access results" onSubmit={e => e.preventDefault()}>
            <FilterField>Show accounts<Select value={String(filter)} onChange={e => { setFilter(Number(e.currentTarget.value)); setPage(0); }}>
                {filters.map(({ label }, i) => <option key={label} value={String(i)}>{label}</option>)}
            </Select></FilterField>
            <FilterField>Account or role<Input value={query} onChange={e => { setQuery(e.currentTarget.value); setPage(0); }} /></FilterField>
        </FilterBar>
        <section aria-label="Account comparison">
            <SmallText role="status">{shown.length ? accounts(shown.length, 'matching ') : 'No accounts match this filter in the returned evidence.'}</SmallText>
            {shown.length > pageSize ? <ResultPagination page={page} total={shown.length} pageSize={pageSize} onChange={setPage} /> : null}
            {shown.slice(page * pageSize, (page + 1) * pageSize).map(row => <Line key={row.account}>
                <div><strong>{row.account}</strong><div>Assigned: {list(row.assigned)}</div>
                    {row.locked !== false ? <div>{row.locked ? 'Account locked' : 'Account status not verified'}</div> : null}</div>
                <div><strong>{row.match ? 'Read path found' : 'Access not verified'}</strong>
                    <div>Object: {proof(row.object)}</div><div>App: {proof(row.app)}</div></div>
                <div>{row.last ? <>
                    <strong>Last observed: {when(row.last)}</strong>
                    {(Object.keys(row.counts) as ObjectUsageKind[]).map(kind => row.counts[kind] ?
                        <div key={kind}>{objectUsageLabels[kind]}: {row.counts[kind].toLocaleString()}</div> : null)}
                </> : noObservation}</div>
            </Line>)}
        </section>
    </>;
}

export function EntitlementsPanel({ scope, read }: {
    scope: ObjectUsageScope; read: NonNullable<InventoryClient['readEntitlements']>;
}): React.ReactElement {
    const [days, setDays] = useState<UsageWindowDays>(30);
    const [result, setResult] = useState<Entitlements | null>(null);
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const request = useRef<AbortController | null>(null);
    const clear = useCallback(() => {
        request.current?.abort(); request.current = null;
        setResult(null); setBusy(false); setFailed(false);
    }, []);
    useEphemeralUsage(request, clear);
    const load = async (): Promise<void> => {
        clear();
        const controller = new AbortController();
        request.current = controller; setBusy(true);
        try {
            const report = await read(scope, days, controller.signal);
            if (controller.signal.aborted) { return; }
            if (report.scanId !== scope.scanId || report.objectId !== scope.object.objectId || report.windowDays !== days) {
                throw new Error('Scope changed.');
            }
            setResult(report);
        } catch {
            if (!controller.signal.aborted) { setFailed(true); }
        } finally {
            if (!controller.signal.aborted) { request.current = null; setBusy(false); }
        }
    };
    return <Body>
        <SmallText>Check live permissions and direct activity for <strong>{scope.object.canonicalName}</strong> in {scope.object.app}. Closing this section clears the comparison. Names are not saved or exported.</SmallText>
        {scope.object.enabled === false ? <InlineNotice>This object was disabled in the scan. Read paths do not establish that it can run.</InlineNotice> : null}
        <FilterBar aria-label="Access comparison controls" onSubmit={event => { event.preventDefault(); if (!busy) { load(); } }}>
            <FilterField>Comparison window<Select value={String(days)} onChange={event => { clear(); setDays(Number(event.currentTarget.value) as UsageWindowDays); }}>
                <option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="180">Last 180 days</option>
            </Select></FilterField>
            <StyledButton type="submit" appearance="primary" disabled={busy}>Compare access</StyledButton>
            {busy || result ? <StyledButton type="button" onClick={clear}>{busy ? 'Cancel comparison' : 'Clear comparison'}</StyledButton> : null}
        </FilterBar>
        {busy ? <SmallText role="status">Checking permissions, role imports and activity…</SmallText> : null}
        {failed ? <InlineNotice role="alert">Comparison unavailable. Check all-object visibility and the latest inventory. The object must still match one shared item.</InlineNotice> : null}
        {result ? <Comparison report={result} /> : null}
    </Body>;
}
