import React, { useEffect, useMemo, useRef, useState } from 'react';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import { ButtonRow, Card, CardHeader, CardTitle, CardBody, FilterBar, FilterField, InlineNotice, RowButton,
    Select, SmallText, StyledButton, Table, TableScroller } from '../AppStyles';
import { buildQueueEvidence, queueExplorerParams, unresolvedQueueCsv } from '../services/unresolvedQueue';
import type { ChangeSnapshotInfo, InventoryClient } from '../types';
import type { SavedQueueExplorerParams } from '../utils/navigation';
import { viewPath } from '../utils/navigation';
import { downloadCsv } from '../utils/downloadCsv';
import { downloadJson } from '../utils/downloadJson';
import { readInvestigationHistory, useInvestigationHistory } from '../utils/investigationHistory';
import { ExportMenu } from './ExportMenu';
import { ResultPagination } from './ResultPagination';
import { UnresolvedTargetQueue } from './UnresolvedTargetQueue';

const PAGE_SIZE = 15;
type QueueHistory = { app: string; scanId: string; loaded: boolean; reason: string; page: number; mode: 'reason' | 'target' };
type SnapshotList = { options: ChangeSnapshotInfo[]; error: boolean };
type QueueResult = { scanId: string; evidence: ReturnType<typeof buildQueueEvidence> | null };
type Props = {
    app: string;
    client: InventoryClient;
    currentScanId: string;
    openExplorer?: (params: SavedQueueExplorerParams) => void;
};

export function UnresolvedQueuePanel({ app, client, currentScanId, openExplorer }: Props): React.ReactElement {
    const [restored] = useState(() => {
        const value = readInvestigationHistory<QueueHistory>('unresolvedQueue');
        return value.app === app ? value : {};
    });
    const [list, setList] = useState<SnapshotList | null>(null);
    const [attempt, setAttempt] = useState(0);
    const [selection, setSelection] = useState(restored.scanId ?? '');
    const [requested, setRequested] = useState(restored.loaded ? restored.scanId ?? '' : '');
    const [result, setResult] = useState<QueueResult | null>(null);
    const [mode, setMode] = useState(restored.mode ?? 'reason');
    const [reason, setReason] = useState(restored.reason ?? '');
    const [page, setPage] = useState(restored.page ?? 0);
    const heading = useRef<HTMLHeadingElement | null>(null);
    useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
    useEffect(() => {
        let active = true;
        const load = client.listChangeSnapshots?.();
        if (load) {
            load.then(options => { if (active) { setList({ options, error: false }); } },
                () => { if (active) { setList({ options: [], error: true }); } });
        }
        return () => { active = false; };
    }, [client, attempt]);
    // An explicit expired scan stays selected until the user chooses another.
    const scanId = selection || list?.options.find(item => item.scanId === currentScanId)?.scanId || list?.options[0]?.scanId || '';
    const selectable = list?.options.some(item => item.scanId === scanId) ?? false;
    const requestId = selectable && requested === scanId ? requested : '';
    const current = result?.scanId === requestId ? result : null;
    const evidence = current?.evidence;
    const report = evidence?.report;
    const busy = Boolean(requestId && !current);
    const group = useMemo(() => report?.groups.find(entry => entry.reason === reason) ?? report?.groups[0], [report, reason]);
    const activePage = group ? Math.min(page, Math.max(0, Math.ceil(group.objects.length / PAGE_SIZE) - 1)) : 0;
    useInvestigationHistory<QueueHistory>('unresolvedQueue', list ? { app, scanId, loaded: Boolean(requestId), reason: group?.reason ?? reason, page, mode } : null);
    useEffect(() => {
        if (!requestId) { return undefined; }
        let active = true;
        const read = client.getSavedDependencySnapshot?.(requestId, 'queue');
        if (read) {
            read.then(snapshot => {
                if (!active) { return; }
                if (snapshot.scan.scanId !== requestId) { throw new Error('Saved scan identity changed.'); }
                setResult({ scanId: requestId, evidence: buildQueueEvidence(app, snapshot) });
            }).catch(() => { if (active) { setResult({ scanId: requestId, evidence: null }); } });
        }
        return () => { active = false; };
    }, [client, app, requestId]);
    const reset = (): void => { setResult(null); setRequested(''); setReason(''); setPage(0); };
    const refreshList = (): void => { reset(); setList(null); setAttempt(value => value + 1); };
    return <Card aria-label="Unresolved reference queue">
        <CardHeader>
            <CardTitle ref={heading} tabIndex={-1}>Unresolved reference queue</CardTitle>
            {report ? <ExportMenu label="Export unresolved queue" items={[
                { label: 'Unresolved queue CSV', onClick: () => {
                    const csv = unresolvedQueueCsv(report);
                    downloadCsv('content-hygiene-unresolved-queue.csv', csv.columns, csv.rows);
                } },
                { label: 'Unresolved queue JSON', onClick: () => downloadJson('content-hygiene-unresolved-queue.json', report) },
            ]} /> : null}
        </CardHeader>
        <CardBody>
            <SmallText>References recorded on objects in this app, including links to targets elsewhere. The queue does not run a search or determine what is safe to remove.</SmallText>
            {list === null ? <SmallText role="status">Loading retained scans…</SmallText> : null}
            {list?.error ? <InlineNotice role="alert">Unable to list retained scans. No other inventory was used.</InlineNotice> : null}
            {list && !list.error && !list.options.length ? <InlineNotice>No retained full scans are available for this queue.</InlineNotice> : null}
            {list?.options.length ? <FilterBar aria-label="Queue scan controls" onSubmit={event => event.preventDefault()}>
                <FilterField>Queue saved scan<Select value={scanId} onChange={event => { setSelection(event.currentTarget.value); reset(); }}>
                    {!selectable && scanId ? <option value={scanId}>Previously selected scan is unavailable</option> : null}
                    {list.options.map(item => <option key={item.scanId} value={item.scanId}>
                        {new Date(item.completedAt).toLocaleString()}{item.limited ? ' · limited evidence' : ''} · {item.scanId}
                    </option>)}
                </Select></FilterField>
                <StyledButton type="button" appearance="primary" disabled={!selectable || busy || Boolean(current)}
                    onClick={() => { setResult(null); setRequested(scanId); setSelection(scanId); }}>
                    Load queue
                </StyledButton>
            </FilterBar> : null}
            {busy ? <SmallText role="status">Reading the selected saved scan…</SmallText> : null}
            {current && !report ? <InlineNotice role="alert">The selected saved scan could not be verified. No other scan was used.</InlineNotice> : null}
            {list && (list.error || (current && !report) || Boolean(selection && !selectable)) ?
                <StyledButton type="button" onClick={refreshList}>Refresh saved scan list</StyledButton> : null}
            {report ? <>
                <SmallText>Saved scan {report.scanId} · {report.affectedObjectCount.toLocaleString()} affected objects · {report.referenceCount.toLocaleString()} unresolved references</SmallText>
                {report.limited ? <InlineNotice>This scan has limited evidence. The queue shows only captured references.</InlineNotice> : null}
                {!report.appObjectCount ? <InlineNotice>This scan did not capture any objects in this app. That does not mean the app is empty.</InlineNotice> : null}
                {report.appObjectCount > 0 && !report.groups.length ?
                    <InlineNotice>No unresolved references were captured on objects in this app. This does not establish absence or removal safety.</InlineNotice> : null}
                {report.groups.length ? <ButtonRow role="group" aria-label="Group unresolved references">
                    <StyledButton type="button" aria-pressed={mode === 'reason'} onClick={() => setMode('reason')}>By reason</StyledButton>
                    <StyledButton type="button" aria-pressed={mode === 'target'} onClick={() => setMode('target')}>By target</StyledButton>
                </ButtonRow> : null}
                {mode === 'target' && evidence && report.groups.length ?
                    <UnresolvedTargetQueue key={report.scanId} report={report} targets={evidence.targets} openExplorer={openExplorer} /> : null}
                {mode === 'reason' && report.groups.length ? <>
                    <SmallText>Reasons are sorted by affected object count. An object can appear under more than one reason. Exports include all reasons and objects in this app and scan.</SmallText>
                    <TableScroller role="region" aria-label="Unresolved reasons ranked by affected objects"><Table>
                        <thead><tr><th scope="col">Reason</th><th scope="col" aria-sort="descending">Affected objects</th><th scope="col">References</th></tr></thead>
                        <tbody>{report.groups.map(entry => <tr key={entry.reason}>
                            <td><RowButton type="button" aria-pressed={entry.reason === group?.reason}
                                onClick={() => { setReason(entry.reason); setPage(0); }}>{entry.label}</RowButton></td>
                            <td>{entry.affectedObjectCount.toLocaleString()}</td><td>{entry.referenceCount.toLocaleString()}</td>
                        </tr>)}</tbody>
                    </Table></TableScroller>
                </> : null}
                {mode === 'reason' && group ? <CollapsiblePanel key={group.reason} appearance="subtle" defaultOpen
                    renderChildrenWhenCollapsed={false} title={`Objects to inspect: ${group.label}`}>
                    {group.objects.length > PAGE_SIZE ?
                        <ResultPagination page={activePage} total={group.objects.length} pageSize={PAGE_SIZE} onChange={setPage} /> : null}
                    <TableScroller role="region" aria-label={`Objects: ${group.label}`}><Table>
                        <thead><tr><th scope="col">Source object</th><th scope="col">Type</th><th scope="col">References</th></tr></thead>
                        <tbody>{group.objects.slice(activePage * PAGE_SIZE, (activePage + 1) * PAGE_SIZE).map(object => {
                            const params = queueExplorerParams(report.scanId, object.objectId, group.reason);
                            return <tr key={object.objectId}><td><RowButton to={viewPath('dependencies', params)} onClick={event => {
                                if (!openExplorer || event.defaultPrevented || event.button !== 0 || event.metaKey ||
                                    event.ctrlKey || event.shiftKey || event.altKey) { return; }
                                event.preventDefault(); event.stopPropagation(); openExplorer(params);
                            }}>{object.name}</RowButton></td><td>{object.objectType}</td><td>{object.referenceCount.toLocaleString()}</td></tr>;
                        })}</tbody>
                    </Table></TableScroller>
                </CollapsiblePanel> : null}
            </> : null}
        </CardBody>
    </Card>;
}
