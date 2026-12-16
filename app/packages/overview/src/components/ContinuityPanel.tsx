import React, { useCallback, useRef, useState } from 'react';
import { ButtonRow, FactGrid, InlineNotice, SmallText, StyledButton, Table, WrappingEvidenceSection } from '../AppStyles';
import type { InventoryClient } from '../types';
import { continuityLimits, observed, type ContinuityReport, type ContinuityRow, type ContinuityScope } from '../services/continuity';
import { DOWNSTREAM_LIMIT, type DownstreamResult } from '../services/downstreamUsage';
import { CellLabel, Results } from './InvestigationPerspective';
import { ResultPagination } from './ResultPagination';
import { useEphemeralUsage } from './useEphemeralUsage';

type Link = (item: ContinuityRow['item']) => React.ReactNode;
const pageSize = 6;
const ownership = { confirmed: 'Owner confirmed', changed_owner: 'Owner no longer matches', unverified: 'Owner not verified', scan_only: 'Owner at scan only' };
const schedules = { enabled: 'Schedule enabled', disabled: 'Schedule disabled', off: 'Not scheduled', unknown: 'Schedule not verified', na: '' };

function evidence(result?: DownstreamResult) {
    if (!result || result.status !== 'read') { return 'Activity not verified'; }
    const hits = (kind: string) => result.weeks.reduce((sum, w) => sum + (w.kind === kind ? w.count : 0), 0);
    const jobs = hits('scheduled_jobs');
    const requests = hits('dashboard_requests');
    const other = hits('unverified_jobs');
    return [jobs && `Successful scheduled jobs: ${jobs.toLocaleString()}`,
        requests && `Dashboard requests: ${requests.toLocaleString()}`, other && `Jobs of unverified origin: ${other.toLocaleString()}`]
        .filter(Boolean).join(' · ') || 'No matching activity returned';
}

function Dependents({ row, link }: { row: ContinuityRow; link: Link }) {
    const { paths } = row;
    const [page, setPage] = useState(0);
    if (!paths.length) { return <>No supported dependent found in scope</>; }
    return <>
        <strong>{paths.filter(observed).length} with observed use · {paths.length} linked</strong>
        <details open={paths.length === 1}>
            <summary>Saved paths and activity</summary>
            {paths.length > pageSize ? <ResultPagination page={page} total={paths.length} pageSize={pageSize} onChange={setPage} /> : null}
            {paths.slice(page * pageSize, (page + 1) * pageSize).map(path => <div key={path.source.objectId}>
                {link(path.source)}
                <SmallText>{path.source.objectType} · {evidence(path.activity)}</SmallText>
                <SmallText>{path.potential ? 'Possible path' : 'Saved path'}: {[path.source.name, ...path.via, row.item.name].join(' → ')}</SmallText>
            </div>)}
        </details>
    </>;
}

function Handoff({ report, link }: { report: ContinuityReport; link: Link }) {
    const [page, setPage] = useState(0);
    const { rows, owned, additional, skippedEdges, unchecked, unverified, missingCatalogs } = report;
    const enabled = rows.filter(row => row.current === 'confirmed' && row.schedule === 'enabled').length;
    return <>
        <h4>Before retiring this account · {report.app}</h4>
        <FactGrid>
            <dt>Shared objects at scan</dt><dd>{owned}</dd>
            <dt>Enabled schedules with this owner now</dt><dd>{enabled} confirmed in {rows.length} reviewed objects</dd>
            <dt>Distinct dependents with observed use</dt><dd>{report.activeDependents}</dd>
        </FactGrid>
        {enabled || report.additionalSchedules.length ? <InlineNotice>Scheduled reports and alerts may stop if their owner is removed. Identify a replacement,
            check their search and data permissions, then verify the next run and any alert delivery.</InlineNotice> : null}
        <p>Check who still needs each object and confirm access before handoff. A dashboard request or successful scheduled job
            shows use of the dependent, not that the saved path ran or that retirement will break it.</p>
        <SmallText>Across accounts · {report.days} days ending {new Date(report.end * 1000).toLocaleString()}.
            Only usage since the verified definition counts. Jobs of unverified origin do not count as observed use.</SmallText>
        {additional ? <InlineNotice>{additional} additional shared dashboards or searches now list this owner outside the saved set.
            Check them in Splunk, including their schedules. They are not included below.</InlineNotice> : null}
        {report.additionalSchedules.length ? <details open>
            <summary>Additional enabled schedules without saved ownership paths ({report.additionalSchedules.length})</summary>
            <SmallText>{report.additionalSchedules.slice(0, continuityLimits.roots).join(' · ')}
                {report.additionalSchedules.length > continuityLimits.roots ? ' … Check the full listing in Splunk.' : ''}</SmallText>
        </details> : null}
        {report.graphLimited || report.scanLimited || missingCatalogs || report.activityLimited || unchecked || unverified || skippedEdges ?
            <InlineNotice>Partial evidence.
                {report.scanLimited ? ' The saved inventory has limits or warnings.' : ''}
                {report.graphLimited ? ` Graph limit reached. Showing ${rows.length} of ${owned} owned objects.` : ''}
                {missingCatalogs ? ` Live catalogs unavailable: ${missingCatalogs}.` : ''}
                {skippedEdges ? ` Unresolved, ambiguous or out-of-scope links skipped: ${skippedEdges}.` : ''}
                {unverified ? ` Activity identities not verified: ${unverified}.` : ''}
                {unchecked ? ` Beyond the activity limit: ${unchecked}.` : ''}
                {report.activityLimited ? ' Activity sources have gaps or warnings.' : ''}
            </InlineNotice> : null}
        <SmallText>One app, shared objects only. Private content, other apps and dynamic references need separate review.
            Missing evidence never means safe to retire.</SmallText>
        {rows.length ? <>
            {rows.length > pageSize ? <ResultPagination page={page} total={rows.length} pageSize={pageSize} onChange={setPage} /> : null}
            <Results role="region" aria-label="Handoff priorities"><Table>
                <thead><tr><th>Owned at scan</th><th>Current checks</th><th>Dependents in this app</th></tr></thead>
                <tbody>{rows.slice(page * pageSize, (page + 1) * pageSize).map(row => <tr key={row.item.objectId}>
                    <td>{link(row.item)}<SmallText>{row.item.objectType}{row.savedSchedule ? ' · Schedule enabled at scan' : ''}</SmallText></td>
                    <td><CellLabel>Current checks</CellLabel>{ownership[row.current]}
                        {row.changed ? <SmallText>Definition or timestamp not verified. Recheck saved links.</SmallText> : null}
                        {schedules[row.schedule] ? <div>{schedules[row.schedule]}</div> : null}
                        {row.schedule === 'enabled' && row.current === 'confirmed' ? <SmallText>{evidence(row.scheduleActivity)}</SmallText> : null}
                    </td>
                    <td><CellLabel>Dependents in this app</CellLabel><Dependents row={row} link={link} /></td>
                </tr>)}</tbody>
            </Table></Results>
        </> : <p>No shared objects listed this account as owner in the saved scan.</p>}
        <details><summary>What this checks</summary>
            <SmallText>Current owners and schedules come from matching dashboard and saved search listings. Other types use saved ownership only.
                Follows one shortest saved path per dependent, up to {continuityLimits.hops} links from the first {continuityLimits.roots} objects.
                Checked activity for {report.checked} dashboards or searches (limit {DOWNSTREAM_LIMIT}, enabled schedules first).
                Counts can be incomplete even when sources are visible.</SmallText>
        </details>
    </>;
}

export function ContinuityPanel({ scope, read, renderLink }: {
    scope: ContinuityScope; read: NonNullable<InventoryClient['readContinuity']>; renderLink: Link;
}) {
    const [report, setReport] = useState<ContinuityReport | null>(null);
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const request = useRef<AbortController | null>(null);
    const reset = useCallback(() => {
        request.current?.abort(); request.current = null;
        setReport(null); setFailed(false); setBusy(false);
    }, []);
    useEphemeralUsage(request, reset);
    const check = async () => {
        if (request.current) { return; }
        const controller = new AbortController();
        request.current = controller; setBusy(true); setFailed(false);
        try {
            const data = await read(scope, controller.signal);
            if (data.scanId !== scope.scanId || data.account !== scope.account || data.days !== scope.days ||
                data.end !== scope.end || data.app !== scope.app) { throw new Error('Retirement scope changed.'); }
            if (!controller.signal.aborted) { setReport(data); }
        } catch {
            if (!controller.signal.aborted) { setFailed(true); }
        } finally {
            if (request.current === controller) { request.current = null; setBusy(false); }
        }
    };
    return <WrappingEvidenceSection aria-label="Ownership continuity">
        <h4>Ownership continuity</h4>
        <ButtonRow>
            <StyledButton type="button" onClick={busy || report ? reset : check}>
                {busy && 'Cancel retirement check'}
                {!busy && (report ? 'Close retirement check' : 'Check retirement impact')}
            </StyledButton>
        </ButtonRow>
        {busy ? <SmallText role="status">Checking current schedules and activity on saved paths…</SmallText> : null}
        {failed ? <InlineNotice role="alert">Could not verify this check. Confirm permissions and that the saved scan is still available.</InlineNotice> : null}
        {report ? <Handoff report={report} link={renderLink} /> : null}
    </WrappingEvidenceSection>;
}
