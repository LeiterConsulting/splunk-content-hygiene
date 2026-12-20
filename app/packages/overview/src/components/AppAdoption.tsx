import React from 'react';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import { FactGrid, SmallText, Table, WrappingEvidenceSection } from '../AppStyles';
import type { ActivityReport } from '../services/activity';
import { CellLabel, Results } from './InvestigationPerspective';

const date = (epoch: number) => new Date(epoch * 1000).toISOString().slice(0, 10);
const dates = (start: number, stop: number) => `${date(start)} to ${date(stop - 1)}`;
const delta = (value: number) => value > 0 ? `+${value.toLocaleString()}` : value.toLocaleString();

export function DashboardAdoption({ report }: { report: ActivityReport }) {
    const comparison = report.adoption;
    if (!comparison || report.apps.length !== 1) { return null; }
    if ('reasons' in comparison) {
        const rows = report.rows.filter(row => row.kind === 'dashboard_requests' && row.app === report.apps[0]);
        const requests = rows.reduce((sum, row) => sum + row.hits, 0);
        return <CollapsiblePanel appearance="subtle" title="Dashboard use · comparison unavailable">
            <WrappingEvidenceSection aria-label="Dashboard use evidence">
                <SmallText>{report.apps[0]} · Last {report.days} days · Before account or role filters</SmallText>
                <ul>{comparison.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>
                {rows.length ? <>
                    <SmallText>Matched requests across the loaded window. These counts may be incomplete.</SmallText>
                    <FactGrid>
                        <dt>Distinct accounts</dt><dd>{new Set(rows.map(row => row.account)).size.toLocaleString()}</dd>
                        <dt>Dashboards requested</dt><dd>{new Set(rows.map(row => row.objectId)).size.toLocaleString()}</dd>
                        <dt>Dashboard requests</dt><dd>{Number.isSafeInteger(requests) ? requests.toLocaleString() : 'Out of range'}</dd>
                    </FactGrid>
                    <SmallText>Requests do not prove readership. Accounts may be shared. Jobs are excluded.</SmallText>
                </> : <SmallText>No matched requests returned. This does not establish inactivity.</SmallText>}
            </WrappingEvidenceSection>
        </CollapsiblePanel>;
    }
    const { window: period, earlier, recent, returning } = comparison;
    const metrics = { accounts: 'Distinct accounts', dashboards: 'Dashboards requested', requests: 'Dashboard requests' };
    const change = recent.accounts - earlier.accounts;
    const title = `Dashboard use · ${recent.accounts.toLocaleString()} distinct ${recent.accounts === 1 ? 'account' : 'accounts'} in ${period.days} days`;
    return <CollapsiblePanel appearance="subtle" title={title}>
        <p>Distinct accounts: {change ? delta(change) : 'no change'} compared with the prior {period.days} full days.</p>
        <SmallText>All shared dashboards in <bdi style={{ overflowWrap: 'anywhere' }}>{report.apps[0]}</bdi>, before account or role filters. Full UTC days only.</SmallText>
        <Results role="region" aria-label="Dashboard use comparison"><Table>
            <thead><tr><th>Observed</th><th>Earlier<br />{dates(period.start, period.split)}</th>
                <th>Recent<br />{dates(period.split, period.stop)}</th><th>Change</th></tr></thead>
            <tbody>{(Object.keys(metrics) as Array<keyof typeof metrics>).map(key => <tr key={key}>
                <td>{metrics[key]}</td>
                <td><CellLabel>Earlier · {dates(period.start, period.split)}</CellLabel>{earlier[key].toLocaleString()}</td>
                <td><CellLabel>Recent · {dates(period.split, period.stop)}</CellLabel>{recent[key].toLocaleString()}</td>
                <td><CellLabel>Change</CellLabel>{delta(recent[key] - earlier[key])}</td>
            </tr>)}</tbody>
        </Table></Results>
        <SmallText>Accounts seen in both periods: {returning.toLocaleString()}. Accounts are not necessarily people.
            Only requests with an account are counted. Jobs are excluded.</SmallText>
    </CollapsiblePanel>;
}
