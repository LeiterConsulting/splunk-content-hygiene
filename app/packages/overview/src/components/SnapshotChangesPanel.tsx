import React, { useEffect, useId, useRef, useState } from 'react';
import Link from '@splunk/react-ui/Link';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import {
    ButtonRow, Card, CardBody, CardHeader, CardTitle, DefinitionList, FilterField,
    InlineNotice, RowButton, Select, SmallText, StackedContent, StyledButton, Table,
} from '../AppStyles';
import { CellLabel, Filters, Results } from './InvestigationPerspective';
import { ChangeSnapshotInfo, InventoryClient } from '../types';
import { compareSnapshots, sameChangeCollectorVersions, SnapshotChange } from '../services/snapshotChanges';
import { governanceChanges } from '../services/governance';
import { downloadCsv } from '../utils/downloadCsv';
import { downloadJson } from '../utils/downloadJson';
import { ComparisonExplorerParams, navigateToView, viewPath } from '../utils/navigation';
import { readInvestigationHistory, useInvestigationHistory } from '../utils/investigationHistory';
import { ExportMenu } from './ExportMenu';
import { ResultPagination } from './ResultPagination';

const kindLabels: Record<SnapshotChange['kind'], string> = {
    changed: 'Changed',
    newly_observed: 'Newly observed',
    no_longer_observed: 'No longer observed',
    not_comparable: 'Cannot compare',
};
const PAGE_SIZE = 15;
const displayDate = (scan: ChangeSnapshotInfo): string =>
    `${new Date(scan.completedAt).toLocaleString()}${scan.limited ? ' · limited evidence' : ''}`;
const present = (value: string | null | undefined): string => value || 'Not recorded';
type ComparisonHistory = { earlier: string; later: string; app: string; page: number; expanded: string; compared: boolean };
type ComparisonResult = ReturnType<typeof compareSnapshots> & {
    app: string; earlier: string; later: string; earlierCompletedAt: string; laterCompletedAt: string;
    comparableScope: boolean;
};

async function readComparison(client: InventoryClient, app: string, earlier: string, later: string): Promise<ComparisonResult> {
    if (!client.getChangeSnapshot) { throw new Error('Saved scan comparison is unavailable.'); }
    const [a, b] = await Promise.all([client.getChangeSnapshot(earlier, app), client.getChangeSnapshot(later, app)]);
    if (a.info.scanId !== earlier || b.info.scanId !== later) {
        throw new Error('The results do not match the selected scans. Reload the scan list and try again.');
    }
    const comparableScope = Boolean(a.info.scopeDigest && a.info.scopeDigest === b.info.scopeDigest && sameChangeCollectorVersions(a.info, b.info));
    return { app, earlier, later, earlierCompletedAt: a.info.completedAt, laterCompletedAt: b.info.completedAt,
        comparableScope, ...compareSnapshots(app, a, b) };
}

function InventoryChanges({ result, reviewed }: { result: ComparisonResult; reviewed: ReadonlySet<string> | null }) {
    const counts = governanceChanges(result.rows, result.comparableScope, reviewed ?? new Set());
    return <section aria-label="Inventory change summary">
        <strong>{result.comparableScope ? `Recorded settings, access or state changed: ${counts.edits.toLocaleString()}`
            : 'Change count unavailable: scan scope or collector versions could not be matched.'}</strong>
        {result.comparableScope && reviewed ? <SmallText>With an active review now: {counts.reviewed}. Reviews may predate or follow these scans.</SmallText> : null}
        <SmallText>Newly observed: {counts.added} · No longer observed: {counts.missing}. Neither absence nor a review proves removal.
            Link differences are listed separately below.</SmallText>
    </section>;
}

function changeLabels(row: SnapshotChange): string {
    return [row.definitionFields.length ? 'Definition' : '', row.accessChanged ? 'Access' : '',
        row.stateChanged ? 'State' : '', row.linksChanged ? 'Captured links' : ''].filter(Boolean).join(', ') || '—';
}

type OpenComparisonExplorer = (params: ComparisonExplorerParams) => void;

function ComparisonExplorerLink({ object, scan, tab = 'relationships', openExplorer, children }: {
    object: string; scan: string; tab?: 'relationships' | 'impact'; openExplorer?: OpenComparisonExplorer; children: React.ReactNode;
}): React.ReactElement {
    // Preserve a native deep link for opening in a new tab or copying the URL.
    const params: ComparisonExplorerParams = { object, scan, tab, direction: 'all', group: 'all', related: 'all' };
    return <Link to={viewPath('dependencies', params)} onClick={(event) => {
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) { return; }
        event.preventDefault();
        event.stopPropagation();
        if (openExplorer) { openExplorer(params); }
        else { navigateToView('dependencies', params); }
    }}>{children}</Link>;
}

function ChangeDetails({ row, scanId, currentIds, openExplorer }: {
    row: SnapshotChange; scanId: string; currentIds: Set<string>; openExplorer?: OpenComparisonExplorer;
}): React.ReactElement {
    return <StackedContent style={{ overflowWrap: 'anywhere' }}>
        <DefinitionList>
            <dt>Earlier owner / sharing</dt><dd>{row.earlier ? `${present(row.earlier.owner)} / ${present(row.earlier.sharing)}` : 'Not observed'}</dd>
            <dt>Later owner / sharing</dt><dd>{row.later ? `${present(row.later.owner)} / ${present(row.later.sharing)}` : 'Not observed'}</dd>
            {row.definitionFields.length ? <><dt>Changed configuration fields</dt><dd>{row.definitionFields.join(', ')}</dd></> : null}
            {row.stateChanged ? <>
                <dt>Earlier state</dt><dd>{row.earlier?.objectType} · Enabled: {String(row.earlier?.enabled ?? 'Unknown')} · Scheduled: {String(row.earlier?.scheduled ?? 'Unknown')}</dd>
                <dt>Later state</dt><dd>{row.later?.objectType} · Enabled: {String(row.later?.enabled ?? 'Unknown')} · Scheduled: {String(row.later?.scheduled ?? 'Unknown')}</dd>
            </> : null}
            <dt>What to check next</dt><dd>{row.nextCheck}</dd>
        </DefinitionList>
        {row.limitations.length ? <SmallText>{row.limitations.join(' ')}</SmallText> : null}
        {row.linksChanged ? <CollapsiblePanel appearance="subtle"
            title={`Links that differ between scans (${row.linkDeltaCount})`} renderChildrenWhenCollapsed={false}>
            <SmallText>Shows up to 25 examples in each list. These are changes in what the scans found, not proof that links changed at runtime.</SmallText>
            {row.addedLinks.length ? <><strong>Newly observed links</strong><ul>{row.addedLinks.map((link) => <li key={link}>{link}</li>)}</ul></> : null}
            {row.noLongerObservedLinks.length ? <><strong>No longer observed links</strong><ul>{row.noLongerObservedLinks.map((link) => <li key={link}>{link}</li>)}</ul></> : null}
        </CollapsiblePanel> : null}
        {currentIds.has(row.object.objectId) ? <><SmallText>These links open the inventory currently shown in Overview, not either scan in this comparison.</SmallText><ButtonRow>
            <ComparisonExplorerLink object={row.object.objectId} scan={scanId} openExplorer={openExplorer}>Current dependencies</ComparisonExplorerLink>
            <ComparisonExplorerLink object={row.object.objectId} scan={scanId} tab="impact" openExplorer={openExplorer}>Current removal impact</ComparisonExplorerLink>
        </ButtonRow></> : null}
        <strong>Objects with a direct link to this one</strong>
        {row.consumers.length ? <>
            <SmallText>{row.consumerCount} distinct objects found across both scans. Shows up to 25 links, with other apps first. A link does not tell us whether the object ran or failed.</SmallText>
            <ul>{row.consumers.map((witness) => <li key={JSON.stringify(witness)}>
                {currentIds.has(witness.consumer.objectId) ? <ComparisonExplorerLink object={witness.consumer.objectId} scan={scanId} openExplorer={openExplorer}>
                    {witness.consumer.name}
                </ComparisonExplorerLink> : <strong>{witness.consumer.name}</strong>}
                {' · '}{witness.consumer.app}{' · '}{witness.potential ? 'Potential' : 'Captured'}{' · '}
                {witness.relation.replace(/_/g, ' ')}{' · '}{witness.confidence} confidence{' · '}
                {witness.observedIn === 'both' ? 'Both snapshots' : `${witness.observedIn} snapshot`}
                {witness.sourceLocation ? ` · ${witness.sourceLocation}` : ''}
            </li>)}</ul>
        </> : <SmallText>Neither scan found objects linked directly. This does not mean the object is unused.</SmallText>}
    </StackedContent>;
}

export function SnapshotChangesPanel({ client, apps, initialApp = '', currentScanId, currentIds, onClose, openExplorer, governance }: {
    client: InventoryClient;
    apps: string[];
    initialApp?: string;
    currentScanId: string;
    currentIds: Set<string>;
    onClose: () => void;
    openExplorer?: OpenComparisonExplorer;
    governance?: { reviewed: ReadonlySet<string> | null };
}): React.ReactElement {
    const headingId = useId();
    const heading = useRef<HTMLHeadingElement | null>(null);
    const detailHeading = useRef<HTMLHeadingElement | null>(null);
    const historyKey = governance ? 'governanceComparison' : 'comparison';
    const [restored] = useState<Partial<ComparisonHistory>>(() => {
        const prior = readInvestigationHistory<ComparisonHistory>(historyKey);
        return governance && prior.app !== initialApp ? {} : prior;
    });
    const [snapshots, setSnapshots] = useState<ChangeSnapshotInfo[] | null>(null);
    const [earlier, setEarlier] = useState('');
    const [later, setLater] = useState('');
    const [app, setApp] = useState(restored.app ?? initialApp);
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState('');
    const [page, setPage] = useState(0);
    const [expanded, setExpanded] = useState('');
    const [result, setResult] = useState<ComparisonResult | null>(null);
    const inFlight = useRef(false);
    const earlierScan = snapshots?.find((scan) => scan.scanId === earlier);
    const laterScan = snapshots?.find((scan) => scan.scanId === later);
    const expandedRow = result?.rows.find((row) => row.object.objectId === expanded);
    const unavailableCount = result?.rows.reduce((count, row) => count + Number(row.kind === 'not_comparable'), 0) ?? 0;
    useInvestigationHistory(historyKey, !snapshots || busy ? null : { earlier, later, app, page, expanded, compared: Boolean(result) });
    useEffect(() => { heading.current?.focus(); }, []);
    useEffect(() => { if (expanded) { detailHeading.current?.focus(); } }, [expanded]);

    const resetResults = (): void => { setResult(null); setExpanded(''); setPage(0); setError(''); };
    useEffect(() => {
        if (!client.listChangeSnapshots) { setBusy(false); return undefined; }
        let active = true;
        inFlight.current = true;
        setBusy(true);
        const restore = async (): Promise<void> => {
            try {
                const available = await client.listChangeSnapshots!();
                if (!active) { return; }
                setSnapshots(available);
                const savedEarlier = available.find(item => item.scanId === restored.earlier);
                const savedLater = available.find(item => item.scanId === restored.later);
                setLater(savedLater?.scanId ?? available[0]?.scanId ?? '');
                setEarlier(savedEarlier?.scanId ?? available.find(item => item.completedAt < available[0].completedAt)?.scanId ?? '');
                if (restored.compared && restored.app && savedEarlier && savedLater && savedEarlier.completedAt < savedLater.completedAt) {
                    const saved = await readComparison(client, restored.app, savedEarlier.scanId, savedLater.scanId);
                    if (!active) { return; }
                    setResult(saved);
                    setPage(Math.min(restored.page ?? 0, Math.max(0, Math.ceil(saved.rows.length / PAGE_SIZE) - 1)));
                    if (saved.rows.some(row => row.object.objectId === restored.expanded)) { setExpanded(restored.expanded ?? ''); }
                } else if (restored.compared) { setError('One of your previous scans is no longer available. Choose another scan to compare.'); }
            } catch (failure) {
                if (active) { setError(failure instanceof Error ? failure.message : 'Could not load saved scans.'); }
            } finally { if (active) { inFlight.current = false; setBusy(false); } }
        };
        restore();
        return () => { active = false; };
    }, [client, restored]);
    const load = async (): Promise<void> => {
        if (!client.listChangeSnapshots || inFlight.current) { return; }
        inFlight.current = true; setBusy(true); resetResults();
        try {
            const available = await client.listChangeSnapshots();
            setSnapshots(available);
            setLater(available[0]?.scanId ?? '');
            setEarlier(available.find((item) => item.completedAt < available[0].completedAt)?.scanId ?? '');
        } catch (failure) {
            setSnapshots(null);
            setError(failure instanceof Error ? failure.message : 'Could not load saved scans.');
        } finally { setBusy(false); inFlight.current = false; }
    };

    const compare = async (): Promise<void> => {
        if (!client.getChangeSnapshot || !earlierScan || !laterScan || !app ||
            earlierScan.completedAt >= laterScan.completedAt || inFlight.current) { return; }
        inFlight.current = true; setBusy(true); resetResults();
        try {
            setResult(await readComparison(client, app, earlier, later));
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Could not compare the selected scans.');
        } finally { setBusy(false); inFlight.current = false; }
    };

    return <Card as="section" aria-labelledby={headingId}>
        <CardHeader>
            <div><CardTitle id={headingId} ref={heading} tabIndex={-1}>Review changes</CardTitle>
                <SmallText>{governance ? `Choose two saved scans for ${app}.` : 'Choose one app and two saved scans.'} Compare results without running a new scan or changing any review.</SmallText>
            </div>
            <StyledButton onClick={onClose}>Close comparison</StyledButton>
        </CardHeader>
        <CardBody>
            <StackedContent>
                {error ? <InlineNotice role="alert">{error}</InlineNotice> : null}
                {busy ? <SmallText role="status">Loading saved scan results…</SmallText> : null}
                {!snapshots || snapshots.length < 2 ? <>
                    {snapshots ? <InlineNotice>You need two different full inventory scans. Run a full scan in Settings if needed. Quick scans and usage checks do not count.</InlineNotice> : null}
                    {!busy ? <ButtonRow><StyledButton $primary onClick={load}>
                        {snapshots ? 'Refresh scan list' : 'Load saved scans'}
                    </StyledButton></ButtonRow> : null}
                </> : <>
                    <Filters aria-label="Snapshot comparison options" onSubmit={(event) => event.preventDefault()}>
                        {!governance ? <FilterField>App<Select value={app} disabled={busy} onChange={(event) => { resetResults(); setApp(event.currentTarget.value); }}>
                            <option value="" disabled>Choose an app</option>
                            {apps.map((name) => <option key={name} value={name}>{name}</option>)}
                        </Select></FilterField> : null}
                        <FilterField>Earlier scan<Select value={earlier} disabled={busy} onChange={(event) => { resetResults(); setEarlier(event.currentTarget.value); }}>
                            {snapshots.map((scan) => <option key={scan.scanId} value={scan.scanId} data-description={scan.scanId}>{displayDate(scan)}</option>)}
                        </Select></FilterField>
                        <FilterField>Later scan<Select value={later} disabled={busy} onChange={(event) => { resetResults(); setLater(event.currentTarget.value); }}>
                            {snapshots.map((scan) => <option key={scan.scanId} value={scan.scanId} data-description={scan.scanId}>{displayDate(scan)}</option>)}
                        </Select></FilterField>
                        <StyledButton type="button" onClick={compare} $primary disabled={busy || !app || !earlierScan || !laterScan || earlierScan.completedAt >= laterScan.completedAt}>
                            Compare scans
                        </StyledButton>
                        {error ? <StyledButton disabled={busy} onClick={load}>Refresh scan list</StyledButton> : null}
                    </Filters>
                    {earlierScan && laterScan && earlierScan.completedAt >= laterScan.completedAt ?
                        <InlineNotice>Choose two different scans, with the older scan first.</InlineNotice> : null}
                    {!result && earlierScan && laterScan && earlierScan.completedAt < laterScan.completedAt &&
                        (!sameChangeCollectorVersions(earlierScan, laterScan) || !earlierScan.scopeDigest || earlierScan.scopeDigest !== laterScan.scopeDigest || earlierScan.limited || laterScan.limited) ?
                        <SmallText>These scans have limited or unmatched coverage. You can compare returned evidence, but missing objects or links might not be actual changes.</SmallText> : null}
                </>}
                {result ? <>
                    {governance ? <InventoryChanges result={result} reviewed={governance.reviewed} /> : null}
                    <SmallText role="status">{result.rows.length - unavailableCount} observed differences · {unavailableCount} cannot be compared · {result.matchingCount} with matching returned evidence</SmallText>
                    <InlineNotice>{result.limitations.map((line) => <p key={line}>{line}</p>)}</InlineNotice>
                    <ButtonRow><ExportMenu label="Export change evidence" items={[
                        { label: 'Change evidence JSON', onClick: () => downloadJson('content-hygiene-changes.json', { version: 1, ...result }) },
                        { label: 'Change evidence CSV', onClick: () => downloadCsv('content-hygiene-changes.csv',
                            ['App', 'Earlier scan', 'Later scan', 'Earlier scan completed', 'Later scan completed', 'Object ID', 'Object', 'Finding', 'Changes', 'Earlier sharing', 'Later sharing', 'Earlier owner', 'Later owner', 'Changed fields', 'Captured link differences', 'Link witnesses', 'Captured consumer count', 'Consumer witnesses', 'Next check', 'Limits'],
                            (result.rows.length ? result.rows : [null]).map((row) => [result.app, result.earlier, result.later,
                                result.earlierCompletedAt, result.laterCompletedAt,
                                row?.object.objectId ?? '', row?.object.name ?? '', row ? kindLabels[row.kind] : 'No differences identified',
                                row ? changeLabels(row) : '', row?.earlier?.sharing ?? '', row?.later?.sharing ?? '',
                                row?.earlier?.owner ?? '', row?.later?.owner ?? '', row?.definitionFields.join('; ') ?? '',
                                row?.linkDeltaCount ?? '', row?.linksChanged ? JSON.stringify({ newlyObserved: row.addedLinks, noLongerObserved: row.noLongerObservedLinks }) : '',
                                row?.consumerCount ?? '', row ? JSON.stringify(row.consumers) : '', row?.nextCheck ?? '',
                                [...result.limitations, ...(row?.limitations ?? [])].join(' ') ])) },
                    ]} /></ButtonRow>
                    {result.rows.length ? <>
                        <Results role="region" aria-label="Snapshot change findings"><Table>
                            <thead><tr><th scope="col">Object</th><th scope="col">Finding</th><th scope="col">Changes</th><th scope="col">Direct consumers</th></tr></thead>
                            <tbody>{result.rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((row) => {
                                const open = expanded === row.object.objectId;
                                return <tr key={row.object.objectId}>
                                    <td><RowButton id={`${headingId}-row-${row.object.objectId}`} aria-expanded={open}
                                        onClick={() => setExpanded(open ? '' : row.object.objectId)}>{row.object.name}</RowButton>
                                        <SmallText>{row.object.objectType}</SmallText></td>
                                    <td><CellLabel aria-hidden="true">Finding</CellLabel>{kindLabels[row.kind]}</td>
                                    <td><CellLabel aria-hidden="true">Changes</CellLabel>{changeLabels(row)}</td>
                                    <td><CellLabel aria-hidden="true">Direct consumers</CellLabel>{row.consumerCount}</td>
                                </tr>;
                            })}</tbody>
                        </Table></Results>
                        {expandedRow ? <Card as="section" aria-label={`Change evidence for ${expandedRow.object.name}`}>
                                <CardHeader><CardTitle ref={detailHeading} tabIndex={-1}>{expandedRow.object.name}</CardTitle>
                                    <StyledButton onClick={() => {
                                        setExpanded('');
                                        document.getElementById(`${headingId}-row-${expandedRow.object.objectId}`)?.focus();
                                    }}>Close change details</StyledButton>
                                </CardHeader>
                                <CardBody><ChangeDetails row={expandedRow} scanId={currentScanId} currentIds={currentIds} openExplorer={openExplorer} /></CardBody>
                            </Card> : null}
                        {result.rows.length > PAGE_SIZE ? <ResultPagination page={page} pageSize={PAGE_SIZE} total={result.rows.length}
                            onChange={(value) => { setPage(value); setExpanded(''); }} /> : null}
                    </> : <InlineNotice>No differences found in these scan results. The scans may have missed changes.</InlineNotice>}
                </> : null}
            </StackedContent>
        </CardBody>
    </Card>;
}
