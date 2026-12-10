import React, { useMemo, useState } from 'react';
import { ButtonRow, FilterBar, FilterField, InlineNotice, Input, RowButton, Select, SmallText, Table, TableScroller } from '../AppStyles';
import { queueExplorerParams, queueTargetCsv, queueTargetReport, targetNextCheck } from '../services/unresolvedQueue';
import type { QueueTarget, UnresolvedQueueReport } from '../services/unresolvedQueue';
import { readUnresolvedReason, unresolvedReasonLabels } from '../services/objectDependencyEvidence';
import { downloadCsv } from '../utils/downloadCsv';
import { downloadJson } from '../utils/downloadJson';
import { readInvestigationHistory, useInvestigationHistory } from '../utils/investigationHistory';
import { viewPath } from '../utils/navigation';
import type { SavedQueueExplorerParams } from '../utils/navigation';
import { ExportMenu } from './ExportMenu';
import { ResultPagination } from './ResultPagination';

const PAGE_SIZE = 15;
type TargetHistory = { app: string; scanId: string; query: string; reason: string; key: string; page: number; sourcePage: number };

export function UnresolvedTargetQueue({ report, targets, openExplorer }: {
    report: UnresolvedQueueReport;
    targets: QueueTarget[];
    openExplorer?: (params: SavedQueueExplorerParams) => void;
}): React.ReactElement {
    const [restored] = useState(() => {
        const value = readInvestigationHistory<TargetHistory>('unresolvedTargets');
        return value.app === report.app && value.scanId === report.scanId ? value : {};
    });
    const [query, setQuery] = useState(restored.query ?? '');
    const [reason, setReason] = useState(() => readUnresolvedReason(restored.reason ?? null));
    const [key, setKey] = useState(restored.key ?? '');
    const [page, setPage] = useState(restored.page ?? 0);
    const [sourcePage, setSourcePage] = useState(restored.sourcePage ?? 0);
    const shown = useMemo(() => {
        const term = query.trim().toLowerCase();
        return targets.filter(target => (!reason || target.reasons.includes(reason)) && (!term ||
            [target.name, target.namespace, target.type].some(value => value?.toLowerCase().includes(term))));
    }, [targets, query, reason]);
    const currentPage = Math.min(page, Math.max(0, Math.ceil(shown.length / PAGE_SIZE) - 1));
    const selected = shown.find(target => target.key === key) ?? shown[currentPage * PAGE_SIZE];
    const currentSourcePage = Math.min(sourcePage, Math.max(0, Math.ceil((selected?.references.length ?? 0) / PAGE_SIZE) - 1));
    useInvestigationHistory<TargetHistory>('unresolvedTargets', {
        app: report.app, scanId: report.scanId, query, reason: reason ?? '', key, page, sourcePage,
    });
    const resetPages = (): void => { setKey(''); setPage(0); setSourcePage(0); };
    const nextReason = reason ?? (selected?.reasons.length === 1 ? selected.reasons[0] : null);
    return <>
        <SmallText>Targets are grouped by their exact recorded identity, not a verified binding. Unscoped or conflicting references stay separate.</SmallText>
        <FilterBar aria-label="Target filters" onSubmit={event => event.preventDefault()}>
            <FilterField>Find a target<Input value={query} onChange={event => { setQuery(event.currentTarget.value); resetPages(); }} /></FilterField>
            <FilterField>Target reason<Select value={reason ?? ''} onChange={event => {
                setReason(readUnresolvedReason(event.currentTarget.value)); resetPages();
            }}>
                <option value="">All reasons</option>
                {report.groups.map(group => <option key={group.reason} value={group.reason}>{group.label}</option>)}
            </Select></FilterField>
        </FilterBar>
        {shown.length === 0 ? <InlineNotice>No targets match these filters in this saved scan.</InlineNotice> : null}
        {shown.length > PAGE_SIZE ? <ResultPagination page={currentPage} total={shown.length} pageSize={PAGE_SIZE}
            onChange={value => { setPage(value); setKey(''); setSourcePage(0); }} /> : null}
        {shown.length > 0 ? <TableScroller role="region" aria-label="Unresolved targets ranked by affected objects"><Table>
            <thead><tr><th scope="col">Recorded target</th><th scope="col">Type and namespace</th>
                <th scope="col" aria-sort="descending">Affected objects</th><th scope="col">References</th></tr></thead>
            <tbody>{shown.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map(target => <tr key={target.key}>
                <td><RowButton type="button" aria-pressed={target.key === selected?.key}
                    onClick={() => { setKey(target.key); setSourcePage(0); }}>{target.name}</RowButton></td>
                <td>{target.type ?? 'Type not recorded'} · {target.namespace ?? 'Namespace not recorded'}</td>
                <td>{target.affectedObjectCount.toLocaleString()}</td><td>{target.references.length.toLocaleString()}</td>
            </tr>)}</tbody>
        </Table></TableScroller> : null}
        {selected ? <section aria-label="Selected target evidence">
            <ButtonRow><h3>Sources for {selected.name}</h3><ExportMenu label="Export selected target" items={[
                { label: 'Selected target CSV', onClick: () => {
                    const csv = queueTargetCsv(report, selected);
                    downloadCsv('content-hygiene-unresolved-target.csv', csv.columns, csv.rows);
                } },
                { label: 'Selected target JSON', onClick: () => downloadJson('content-hygiene-unresolved-target.json', queueTargetReport(report, selected)) },
            ]} /></ButtonRow>
            <SmallText><strong>Next check:</strong> {nextReason ? targetNextCheck[nextReason] : 'Start with the reason on an affected source below; these references could not be verified for different reasons.'}</SmallText>
            <SmallText>Details and exports include all references for this target, even when you filter the target list by reason.</SmallText>
            {selected.references.length > PAGE_SIZE ? <ResultPagination page={currentSourcePage} total={selected.references.length}
                pageSize={PAGE_SIZE} onChange={setSourcePage} /> : null}
            <TableScroller role="region" aria-label="Target source references"><Table>
                <thead><tr><th scope="col">Source object</th><th scope="col">Reason</th><th scope="col">Source location</th></tr></thead>
                <tbody>{selected.references.slice(currentSourcePage * PAGE_SIZE, (currentSourcePage + 1) * PAGE_SIZE).map(row => {
                    const params = queueExplorerParams(report.scanId, row.objectId, row.reason, row.edgeId);
                    return <tr key={JSON.stringify([row.objectId, row.edgeId])}><td><RowButton to={viewPath('dependencies', params)} onClick={event => {
                        if (!openExplorer || event.defaultPrevented || event.button !== 0 || event.metaKey ||
                            event.ctrlKey || event.shiftKey || event.altKey) { return; }
                        event.preventDefault(); event.stopPropagation(); openExplorer(params);
                    }}>{row.name}</RowButton><SmallText>{row.objectType}</SmallText></td>
                        <td>{unresolvedReasonLabels[row.reason]}</td><td>{row.sourceLocation ?? 'Not recorded'}</td></tr>;
                })}</tbody>
            </Table></TableScroller>
        </section> : null}
    </>;
}
