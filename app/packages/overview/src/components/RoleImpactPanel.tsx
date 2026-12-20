import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ButtonRow, FactGrid, FilterField, InlineNotice, Input, Select, SmallText, StyledButton, Table, WrappingEvidenceSection } from '../AppStyles';
import type { InventoryClient } from '../types';
import type { ActivityReport } from '../services/activity';
import type { Grant } from '../services/entitlements';
import { activePair, type Finding, type ImpactPair, type RoleImpact } from '../services/roleImpact';
import { CellLabel, Filters, Results } from './InvestigationPerspective';
import { ResultPagination } from './ResultPagination';
import { useEphemeralUsage } from './useEphemeralUsage';

type Link = (item: ImpactPair['item']) => React.ReactNode;
const labels: Record<Finding, string> = { potential: 'Potentially affected', unknown: 'Not verified',
    alternative: 'Alternative verified', independent: 'No demonstrated reliance' };
const kinds = Object.keys(labels) as Finding[];
const pageSize = 6;
const rank = (p: ImpactPair) => kinds.indexOf(p.status) * 2 + Number(!activePair(p));
const stamp = (seconds: number) => new Date(seconds * 1000).toISOString().slice(0, 16).replace('T', ' ');
const grant = (g: Grant | null) => {
    if (!g) { return 'Not verified'; }
    if (g.kind === 'everyone') { return 'Everyone (*)'; }
    return `${g.path.join(' → ')}${g.kind === 'administrative' ? ' · Administrative' : ''}`;
};

function PathEvidence({ pair }: { pair: ImpactPair }) {
    const { current, remaining, through } = pair;
    return <details>
        <summary>Why this result?</summary>
        <p>{pair.reason}</p>
        <FactGrid>
            <dt>Membership</dt><dd>{pair.membership.join(' → ')}</dd>
            <dt>App now</dt><dd>{grant(current.app)}</dd>
            <dt>Object now</dt><dd>{grant(current.object)}</dd>
            {through.app ? <><dt>App via role</dt><dd>{grant(through.app)}</dd></> : null}
            {through.object ? <><dt>Object via role</dt><dd>{grant(through.object)}</dd></> : null}
            <dt>App without role</dt><dd>{grant(remaining.app)}</dd>
            <dt>Object without role</dt><dd>{grant(remaining.object)}</dd>
        </FactGrid>
    </details>;
}

function usage(pair: ImpactPair) {
    if (!pair.versionVerified) { return 'Activity withheld · version not verified'; }
    if (!pair.last) { return 'No observation returned'; }
    return [pair.requests && `Dashboard requests: ${pair.requests}`, pair.jobs && `Successful scheduled jobs: ${pair.jobs}`,
        pair.other && `Jobs of unverified origin: ${pair.other}`, `Last record: ${stamp(pair.last)} UTC`].filter(Boolean).join(' · ');
}

function Drill({ pairs, byObject, link }: { pairs: ImpactPair[]; byObject: boolean; link: Link }) {
    const [page, setPage] = useState(0);
    return <details>
        <summary>{byObject ? 'Inspect accounts' : 'Inspect objects'} ({pairs.length})</summary>
        {pairs.length > pageSize ? <ResultPagination page={page} total={pairs.length} pageSize={pageSize} onChange={setPage} /> : null}
        {pairs.slice(page * pageSize, (page + 1) * pageSize).map(pair =>
            <div key={byObject ? pair.account : pair.item.objectId}>
                <p><strong>{byObject ? pair.account : link(pair.item)}</strong> · {labels[pair.status]}</p>
                <SmallText>{usage(pair)}</SmallText>
                <PathEvidence pair={pair} />
            </div>)}
    </details>;
}

const unique = (pairs: ImpactPair[], byObject: boolean) =>
    new Set(pairs.map(p => byObject ? p.item.objectId : p.account)).size;

function ImpactResults({ data, link }: { data: RoleImpact; link: Link }) {
    const [grantPage, setGrantPage] = useState(0);
    const [byObject, setByObject] = useState(false);
    const [filter, setFilter] = useState('');
    const [query, setQuery] = useState('');
    const [page, setPage] = useState(0);
    const summary = useMemo(() => {
        const affected = data.pairs.filter(p => p.status === 'potential');
        return { accounts: unique(affected, false), objects: unique(affected, true), active: unique(affected.filter(activePair), true),
            allActive: unique(data.pairs.filter(activePair), true),
            alternatives: unique(data.pairs.filter(p => p.status === 'alternative'), false),
            unknown: unique(data.pairs.filter(p => p.status === 'unknown'), false) };
    }, [data]);

    const groups = useMemo(() => {
        const rows = new Map<string, ImpactPair[]>();
        const text = query.trim().toLowerCase();
        data.pairs.forEach(pair => {
            if (filter && pair.status !== filter) { return; }
            if (text && ![pair.account, pair.item.name].some(v => v.toLowerCase().includes(text))) { return; }
            const id = byObject ? pair.item.objectId : pair.account;
            const list = rows.get(id) ?? [];
            list.push(pair); rows.set(id, list);
        });
        return [...rows].map(([id, pairs]) => {
            pairs.sort((a, b) => rank(a) - rank(b) || (b.last ?? 0) - (a.last ?? 0));
            const potential = pairs.filter(p => p.status === 'potential');
            return { id, pairs, first: pairs[0], active: pairs.filter(activePair).length, potential: potential.length,
                priority: potential.filter(activePair).length, unknown: pairs.filter(p => p.status === 'unknown').length };
        }).sort((a, b) => b.priority - a.priority || b.potential - a.potential ||
            b.active - a.active || rank(a.first) - rank(b.first) || a.id.localeCompare(b.id));
    }, [data, filter, query, byObject]);
    return <>
        <h4>Without this role · {data.app}</h4>
        <SmallText>Permissions checked {new Date(data.checkedAt).toLocaleString()}. Excludes this role and imports through it in memory only.
            Read paths are not proof of login, index access, job execution or past authorization.</SmallText>
        <FactGrid>
            <dt>Visible members</dt><dd>{data.members} · {data.direct} direct · {data.members - data.direct} additional via imports</dd>
            <dt>Compared</dt><dd>{data.checkedMembers} members · {data.checkedObjects} of {data.objects} shared objects</dd>
            <dt>Object grants through role</dt><dd>{data.grants.length} excluding Everyone</dd>
            <dt>Potentially affected</dt><dd>{summary.accounts} accounts · {summary.objects} objects</dd>
            <dt>Observed use</dt><dd>{summary.allActive} objects · {summary.active} with use by a potentially affected account</dd>
            <dt>Alternative verified</dt><dd>{summary.alternatives} accounts</dd>
            <dt>Not verified</dt><dd>{summary.unknown} accounts</dd>
        </FactGrid>
        <SmallText>Counts cover checked pairs only. One account can have different outcomes across objects.
            Observed use counts dashboard requests and successful scheduled jobs, not jobs of unverified origin.</SmallText>
        {data.limited.length || data.activityLimited ? <InlineNotice>Partial evidence. {data.limited.join(' ')}
            {data.activityLimited ? ' Activity coverage is limited. Missing observations are not inactivity.' : ''}</InlineNotice> : null}
        <details>
            <summary>Read rules for this role</summary>
            <SmallText>App grant: {grant(data.appGrant)}. Object grants below do not establish access by themselves.
                Private objects and paths through other apps are outside this check.</SmallText>
            {data.grants.length > pageSize ? <ResultPagination page={grantPage} total={data.grants.length}
                pageSize={pageSize} onChange={setGrantPage} /> : null}
            {data.grants.slice(grantPage * pageSize, (grantPage + 1) * pageSize).map(g =>
                <div key={g.item.objectId}>{link(g.item)} · {grant(g.path)}</div>)}
        </details>
        {!data.pairs.length ? <p>No visible member and object pairs to compare. Check directory and inventory coverage.</p> : <>
            <p>Review active, potentially affected pairs first. Confirm replacement grants for both the app and object.
                No result certifies a role is safe to remove.</p>
            <Filters aria-label="Role impact filters" onSubmit={event => event.preventDefault()}>
                <FilterField>Start from<Select value={byObject ? 'object' : 'account'} onChange={event => {
                    setByObject(event.currentTarget.value === 'object'); setPage(0);
                }}><option value="account">Accounts</option><option value="object">Objects</option></Select></FilterField>
                <FilterField>Impact result<Select value={filter} onChange={event => {
                    setFilter(event.currentTarget.value); setPage(0);
                }}>
                    <option value="">All results</option>
                    {kinds.map(k => <option key={k} value={k}>{labels[k]}</option>)}
                </Select></FilterField>
                <FilterField>Account or object<Input type="search" autoComplete="off" value={query}
                    onChange={event => { setQuery(event.currentTarget.value); setPage(0); }} /></FilterField>
            </Filters>
            <SmallText>Filters narrow the list, not the summary. Expand a result for activity and the paths behind it.
                Arrows show role imports. Object names open the saved scan, not a live copy.</SmallText>
            {groups.length > pageSize ? <ResultPagination page={page} total={groups.length} pageSize={pageSize} onChange={setPage} /> : null}
            {groups.length ? <Results role="region" aria-label="Role impact results"><Table>
                <thead><tr><th>{byObject ? 'Object' : 'Account'}</th><th>Observed use</th><th>Read paths</th></tr></thead>
                <tbody>{groups.slice(page * pageSize, (page + 1) * pageSize).map(group =>
                    <tr key={group.id}>
                        <td>{byObject ? link(group.first.item) : group.id}
                            <SmallText>{byObject ? group.first.item.objectType : group.first.membership.join(' → ')}</SmallText></td>
                        <td><CellLabel>Observed use</CellLabel>{group.active} {byObject ? 'accounts' : 'objects'}
                            <SmallText>{group.priority} potentially affected with observed use</SmallText></td>
                        <td><CellLabel>Read paths</CellLabel><strong>{group.potential} potentially affected</strong> · {group.unknown} not verified
                            <Drill key={JSON.stringify([filter, query, byObject])} pairs={group.pairs} byObject={byObject} link={link} />
                        </td>
                    </tr>)}</tbody>
            </Table></Results> : <p role="status">No matching pairs. Try another filter.</p>}
        </>}
    </>;
}

export function RoleImpactPanel({ report, selected, read, renderLink }: {
    report: ActivityReport; selected: string; read: NonNullable<InventoryClient['readRoleImpact']>; renderLink: Link;
}) {
    const [result, setResult] = useState<RoleImpact | null>(null);
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const request = useRef<AbortController | null>(null);
    const reset = useCallback(() => {
        request.current?.abort(); request.current = null;
        setResult(null); setFailed(false); setBusy(false);
    }, []);
    useEphemeralUsage(request, reset);
    const check = async () => {
        if (request.current) { return; }
        const controller = new AbortController();
        request.current = controller; setBusy(true); setFailed(false);
        try {
            const data = await read(report, selected, controller.signal);
            if (data.scanId !== report.scanId || data.role !== selected || data.end !== report.end ||
                report.apps.length !== 1 || data.app !== report.apps[0]) { throw new Error('Scope mismatch.'); }
            if (!controller.signal.aborted) { setResult(data); }
        } catch {
            if (!controller.signal.aborted) { setFailed(true); }
        } finally {
            if (request.current === controller) { request.current = null; setBusy(false); }
        }
    };
    return <WrappingEvidenceSection aria-label="Role change impact">
        <ButtonRow>
            <StyledButton type="button" onClick={busy || result ? reset : check}>
                {busy && 'Cancel role check'}
                {!busy && (result ? 'Close role impact' : 'Investigate role impact')}
            </StyledButton>
        </ButtonRow>
        {!busy && !result ? <SmallText>Which shared dashboards and searches could lose a read path if this role were removed?</SmallText> : null}
        {busy ? <SmallText role="status">Checking app and object read paths with and without this role…</SmallText> : null}
        {failed ? <InlineNotice role="alert">Could not verify this comparison. Check permissions and reload activity for the current scan.</InlineNotice> : null}
        {result ? <ImpactResults data={result} link={renderLink} /> : null}
    </WrappingEvidenceSection>;
}
