import React, { useMemo, useState } from 'react';
import { FactGrid, FilterField, InlineNotice, Input, RowButton, SmallText, Table } from '../AppStyles';
import type { ActivityReport, activitySummary } from '../services/activity';
import { activityLimited } from '../services/activity';
import { CellLabel, Filters, Results } from './InvestigationPerspective';
import { ResultPagination } from './ResultPagination';

const pageSize = 10;
type Summary = ReturnType<typeof activitySummary>;
const lockLabel = (locked: boolean | null) => {
    if (locked === null) { return 'Lock not verified'; }
    return locked ? 'Locked' : 'Not locked';
};

export function RoleActivity({ report, selected, data, investigate, children }: {
    children?: React.ReactNode;
    report: ActivityReport; selected: string; data: Summary; investigate: (account: string) => void;
}) {
    const [page, setPage] = useState(0);
    const [filter, setFilter] = useState('');
    const { role, accounts, totals } = data;
    const members = useMemo(() => [...(role?.members.values() ?? [])].sort((a, b) =>
        (b.last ?? 0) - (a.last ?? 0) || a.account.localeCompare(b.account)), [role]);
    if (!role) { return null; }
    const matches = members.filter(member => member.account.toLowerCase().includes(filter.trim().toLowerCase()));
    const limited = activityLimited(report) || role.incomplete || report.incompleteDirectory;
    const scheduledOnly = members.filter(({ counts }) =>
        counts.scheduled_jobs && !counts.dashboard_requests && !counts.unverified_jobs).length;
    return <section aria-label="Role investigation">
        <h3>Role activity · {selected}</h3>
        {children}
        <SmallText>These are today’s visible assignments across Splunk. Activity is for {report.apps[0]} only.
            It does not show which role authorized a request or who held the role at the time.</SmallText>
        {role.incomplete || report.incompleteDirectory ? <InlineNotice>
            Membership is incomplete. {role.incomplete ? 'Some role imports could not be verified. ' : ''}
            Only confirmed matches are shown.
        </InlineNotice> : null}
        {!members.length ? <InlineNotice>{!report.rolesReadAt ? 'Account directory unavailable.' :
            'No visible accounts matched this role.'} Check directory and role visibility before drawing conclusions.</InlineNotice> : <>
            <FactGrid>
                <dt>Directly assigned</dt><dd>{role.directCount || (report.incompleteDirectory ? '—' : 0)}</dd>
                <dt>Additional via imports</dt><dd>{role.additional || (role.incomplete || report.incompleteDirectory ? '—' : 0)}</dd>
                <dt>Accounts observed</dt><dd>{accounts || '—'}{limited ? ' · partial evidence' : ''}</dd>
                <dt>Schedule only in results</dt><dd>{scheduledOnly || '—'}</dd>
                <dt>Dashboard requests</dt><dd>{totals.dashboard_requests || '—'}</dd>
                <dt>Successful scheduled jobs</dt><dd>{totals.scheduled_jobs || '—'}</dd>
                <dt>Jobs of unverified origin</dt><dd>{totals.unverified_jobs || '—'}</dd>
                <dt>Shared objects owned at scan</dt><dd>{members.reduce((sum, m) => sum + m.owned, 0)}</dd>
            </FactGrid>
            {!accounts ? <InlineNotice>No verified observations returned for these accounts. This does not establish inactivity.</InlineNotice> : null}
            <details open={members.length <= 5 || !accounts}>
                <summary>Visible members ({members.length})</summary>
                <SmallText>Each account counts once. Select an account for login, ownership and weekly activity.
                    Imported roles are not directory groups.</SmallText>
                {members.length > pageSize ? <Filters onSubmit={event => event.preventDefault()}>
                    <FilterField>Find a member<Input type="search" autoComplete="off" value={filter}
                        onChange={event => { setFilter(event.currentTarget.value); setPage(0); }} /></FilterField>
                    <ResultPagination page={page} total={matches.length} pageSize={pageSize} onChange={setPage} />
                </Filters> : null}
                <Results role="region" aria-label="Role members"><Table>
                    <thead><tr><th>Account</th><th>Current assignment</th><th>Observed in this app</th><th>Owned at scan</th></tr></thead>
                    <tbody>{matches.slice(page * pageSize, (page + 1) * pageSize).map(member =>
                        <tr key={member.account}>
                            <td><RowButton type="button" onClick={() => investigate(member.account)}>{member.account}</RowButton>
                                <SmallText>{lockLabel(member.locked)}</SmallText></td>
                            <td><CellLabel>Current assignment</CellLabel>{member.direct ? 'Direct' : 'Via import'}
                                {member.via.length ? <SmallText>Imported through: {member.via.slice(0, 5).join(', ')}
                                    {member.via.length > 5 ? ` and ${member.via.length - 5} more` : ''}</SmallText> : null}</td>
                            <td><CellLabel>Observed in this app</CellLabel>
                                {member.counts.dashboard_requests ? <div>Requests: {member.counts.dashboard_requests}</div> : null}
                                {member.counts.scheduled_jobs ? <div>Scheduled: {member.counts.scheduled_jobs}</div> : null}
                                {member.counts.unverified_jobs ? <div>Origin unverified: {member.counts.unverified_jobs}</div> : null}
                                {member.last ? <SmallText>Last: {new Date(member.last * 1000).toISOString().slice(0, 16).replace('T', ' ')} UTC</SmallText> :
                                    'No observation returned'}</td>
                            <td><CellLabel>Owned at scan</CellLabel>{member.owned} shared
                                <SmallText>Enabled schedules: {member.schedules}</SmallText></td>
                        </tr>)}</tbody>
                </Table></Results>
            </details>
        </>}
    </section>;
}
