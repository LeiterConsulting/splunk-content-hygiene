import React, { useEffect, useRef, useState } from 'react';
import { ButtonRow, Card, CardBody, CardHeader, CardTitle, FilterField, InlineNotice, RowButton, Select, SmallText, StyledButton, Table } from '../AppStyles';
import type { ChangeSnapshotInfo, InventoryClient } from '../types';
import { OverviewExplorerParams, viewPath } from '../utils/navigation';
import { changeLabels, readReferenceChanges, ReferenceChange, validPair } from '../services/referenceChanges';
import { queueExplorerParams } from '../services/unresolvedQueue';
import { CellLabel, Filters, Results } from './InvestigationPerspective';
import { ResultPagination } from './ResultPagination';

type Report = Awaited<ReturnType<typeof readReferenceChanges>>;
export interface ReferenceSettings {
    earlier?: string;
    later?: string;
    compare?: boolean;
    filter: string;
    page: number;
}
interface Props {
    client: InventoryClient;
    app: string;
    settings: ReferenceSettings;
    update: (value?: ReferenceSettings) => void;
    openExplorer?: (params: OverviewExplorerParams) => void;
}

const pageSize = 10;

function Evidence({ row, scan, side, openExplorer }: {
    row: ReferenceChange; scan: string; side: 'earlier' | 'later'; openExplorer: Props['openExplorer'];
}) {
    const observation = row[side];
    if (!observation) { return <>Not seen in this scan</>; }
    const { witnesses, name, flagged } = observation;
    const link = (label: string, edgeId?: string) => {
        const params: OverviewExplorerParams = edgeId ? queueExplorerParams(scan, row.id, 'catalog_no_match', edgeId) :
            { object: row.id, scan, tab: 'relationships', evidenceScan: '1', activityRun: 'none' };
        return <RowButton to={viewPath('dependencies', params)} aria-label={`Inspect ${name} in the ${side} scan: ${label}`}
            onClick={event => {
                if (!openExplorer || event.defaultPrevented || event.button !== 0 ||
                    event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) { return; }
                event.preventDefault(); event.stopPropagation(); openExplorer(params);
            }}>{label}</RowButton>;
    };
    if (!flagged) { return link('Not flagged'); }
    if (!witnesses.length) { return link('Flagged · target not verified'); }
    const opposite = row[side === 'earlier' ? 'later' : 'earlier'];
    const other = new Set(opposite?.witnesses.map(w => w.key));
    // Put the differing targets first, even if the shared prefix exceeds the preview.
    const preview = row.kind === 'changed' ? [...witnesses].sort((a, b) =>
        Number(other.has(a.key)) - Number(other.has(b.key))) : witnesses;
    return <>{preview.slice(0, 5).map(w => <div key={w.key}>
        {row.kind === 'changed' && !other.has(w.key) && <SmallText>Flagged only in this scan</SmallText>}
        {link(w.target, w.edgeId)}
        <SmallText>{w.relation} · {w.location || 'Location not recorded'}</SmallText>
    </div>)}
        {witnesses.length > 5 ? link(`See all ${witnesses.length} targets in Explorer`) : null}
    </>;
}

function Findings({ report, app, settings, update, openExplorer }: Omit<Props, 'client'> & { report: Report }) {
    const { rows, limits, limited, earlierCount, laterCount } = report;
    const { earlier, later, filter } = settings;
    const matches = filter && !limits.length ? rows.filter(row => row.kind === filter) : rows;
    const page = Math.max(0, Math.min(settings.page, Math.ceil(matches.length / pageSize) - 1));
    return <>
        <CardBody>
            {limits.length ? <InlineNotice><strong>Changes cannot be verified.</strong> {limits.join(' ')} Check each scan separately.</InlineNotice> : null}
            {!limits.length && limited ? <InlineNotice>Limited coverage. Only matching observations in both scans are identified. Differences are not verified.</InlineNotice> : null}
            <p role="status">Objects flagged in {app}: earlier {earlierCount ?? 'not available'} · later {laterCount ?? 'not available'}.</p>
            <SmallText>Each object counts once per scan. A missing flag does not prove a fix. Check the source and its targets in Explorer.</SmallText>
            {!limits.length && rows.length ? <Filters aria-label="Filter broken reference changes" onSubmit={e => e.preventDefault()}>
                <FilterField>Finding status<Select value={filter} onChange={e => update({ ...settings, filter: e.currentTarget.value, page: 0 })}>
                    <option value="">All affected objects ({rows.length})</option>
                    {Object.entries(changeLabels).map(([key, label]) => {
                        const count = rows.filter(row => row.kind === key).length;
                        return count || filter === key ? <option key={key} value={key}>{label} ({count})</option> : null;
                    })}
                </Select></FilterField>
            </Filters> : null}
            {matches.length > pageSize && <ResultPagination page={page} pageSize={pageSize} total={matches.length}
                onChange={value => update({ ...settings, page: value })} />}
            {!matches.length && <p>{filter && !limits.length ? 'No findings match this status.' :
                'No broken references were recorded for this app in the available evidence.'}</p>}
        </CardBody>
        {matches.length > 0 && <Results><Table>
            <thead><tr><th scope="col">Source object</th><th scope="col">Earlier scan</th><th scope="col">Later scan</th></tr></thead>
            <tbody>{matches.slice(page * pageSize, (page + 1) * pageSize).map(row => {
                const obj = (row.later ?? row.earlier)!;
                return <tr key={row.id}>
                    <td><CellLabel aria-hidden="true">Source object</CellLabel><strong>{obj.name}</strong>
                        <SmallText>{obj.type}</SmallText>
                        <strong>{changeLabels[row.kind]}</strong><SmallText>{row.explanation}</SmallText></td>
                    <td><CellLabel aria-hidden="true">Earlier scan</CellLabel>
                        <Evidence row={row} side="earlier" scan={earlier!} openExplorer={openExplorer} /></td>
                    <td><CellLabel aria-hidden="true">Later scan</CellLabel>
                        <Evidence row={row} side="later" scan={later!} openExplorer={openExplorer} /></td>
                </tr>;
            })}</tbody>
        </Table></Results>}
    </>;
}

function Comparison({ client, app, earlier, later, settings, update, openExplorer }: Props & {
    earlier: ChangeSnapshotInfo; later: ChangeSnapshotInfo;
}) {
    const [report, setReport] = useState<Report | null>(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        let current = true;
        readReferenceChanges(client, app, earlier, later).then(
            value => { if (current) { setReport(value); } },
            () => { if (current) { setFailed(true); } },
        );
        return () => { current = false; };
    }, [app, client, earlier, later]);
    if (failed) { return <CardBody><InlineNotice role="alert">Could not verify both retained scans. Check access, retention and scan status, then refresh the scan list.</InlineNotice></CardBody>; }
    if (!report) { return <CardBody role="status">Reading saved findings…</CardBody>; }
    return <Findings report={report} app={app} settings={settings} update={update} openExplorer={openExplorer} />;
}

export default function ReferenceChangesPanel(props: Props) {
    const { client, app, settings, update } = props;
    const [scans, setScans] = useState<ChangeSnapshotInfo[]>();
    const [retry, setRetry] = useState(0);
    const [failed, setFailed] = useState(false);
    const heading = useRef<HTMLHeadingElement>(null);
    useEffect(() => { heading.current?.focus(); }, []);
    useEffect(() => {
        let current = true;
        client.listChangeSnapshots!().then(
            list => { if (current) { setScans(list); } },
            () => { if (current) { setFailed(true); } },
        );
        return () => { current = false; };
    }, [client, retry]);
    const later = settings.later ? scans?.find(s => s.scanId === settings.later) : scans?.[0];
    const earlier = settings.earlier ? scans?.find(s => s.scanId === settings.earlier) :
        scans?.find(s => later && validPair(s, later));
    const ready = scans && scans.length >= 2 && earlier && later && validPair(earlier, later);
    const select = (side: 'earlier' | 'later', label: string) => <FilterField>{label}
        <Select value={(side === 'earlier' ? earlier : later)?.scanId ?? ''} onChange={e => update({
            earlier: settings.earlier || earlier?.scanId, later: settings.later || later?.scanId,
            [side]: e.currentTarget.value, filter: '', page: 0,
        })}>
            <option disabled value="">Select a retained scan</option>
            {scans?.map(s => <option key={s.scanId} value={s.scanId}>
                {new Date(s.completedAt).toLocaleString()}{s.limited ? ' · limited' : ''} · {s.scanId}
            </option>)}
        </Select>
    </FilterField>;
    return <Card as="section" aria-label="Broken reference changes" style={{ overflowWrap: 'anywhere' }}>
        <CardHeader>
            <div><CardTitle ref={heading} tabIndex={-1}>Broken reference changes</CardTitle>
                <SmallText>{app} · Compare two retained full scans. This does not run a scan or save results.</SmallText></div>
            <StyledButton onClick={() => update()}>Close comparison</StyledButton>
        </CardHeader>
        <CardBody>
            {failed ? <InlineNotice role="alert">Could not list retained scans. Check your access and try again.</InlineNotice> : null}
            {!failed && !scans ? <SmallText role="status">Loading retained scans…</SmallText> : null}
            {scans && scans.length < 2 ? <InlineNotice>Two retained full scans are needed. Quick scans and usage checks do not count.</InlineNotice> : null}
            {scans && scans.length >= 2 && <>
                        <Filters aria-label="Choose saved scans" onSubmit={e => e.preventDefault()}>
                            {select('earlier', 'Earlier scan')}
                            {select('later', 'Later scan')}
                            <StyledButton type="button" $primary disabled={!ready || settings.compare}
                                onClick={() => update({ ...settings, earlier: earlier!.scanId, later: later!.scanId, compare: true })}>
                                Compare findings
                            </StyledButton>
                        </Filters>
                        {!ready && <InlineNotice role="alert">{!earlier || !later ? 'A selected scan is unavailable. ' : ''}
                            Choose two different scans in time order.</InlineNotice>}
                    </>}
            <ButtonRow><StyledButton disabled={!failed && !scans} onClick={() => {
                setFailed(false); setScans(undefined); setRetry(x => x + 1);
                update({ ...settings, compare: false, filter: '', page: 0 });
            }}>Refresh scan list</StyledButton></ButtonRow>
        </CardBody>
        {ready && settings.compare && <Comparison {...props} earlier={earlier} later={later} />}
    </Card>;
}
