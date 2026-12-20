import React, { useState } from 'react';
import WaitSpinner from '@splunk/react-ui/WaitSpinner';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import { hourlyDetail } from '../services/usageCoverage';
import {
    ButtonRow,
    Card,
    CardBody,
    CardHeader,
    CardTitle,
    DefinitionList,
    EvidenceList,
    FilterField,
    InlineNotice,
    ProgressBar,
    ProgressTrack,
    Select,
    SmallText,
    SpacedBlock,
    StyledButton,
    Table,
    TableScroller,
    TwoColumnGrid,
} from '../AppStyles';
import { PageHeader } from '../components/PageHeader';
import { McpSettings } from '../components/McpSettings';
import { ExportMenu } from '../components/ExportMenu';
import { evidenceWindowFresh, usageCoverageLabel } from '../services/usage';
import {
    InventoryClient,
    InventorySnapshot,
    ReviewRecord,
    ScanProgress,
    ScanSummary,
    UsageSummary,
    UsageWindowDays,
} from '../types';
import { downloadCsv } from '../utils/downloadCsv';
import { downloadJson } from '../utils/downloadJson';
import { readQueryParam } from '../utils/navigation';

const collections = [
    ['ch_objects', 'Objects found by scans', 'Defined'],
    ['ch_edges', 'Links between objects', 'Defined'],
    ['ch_findings', 'Scan-specific review findings', 'Defined'],
    ['ch_owners', 'Ownership summaries', 'Defined'],
    ['ch_usage_evidence', 'Activity counts and dates covered by the logs', 'Defined'],
    ['ch_exemptions', 'Reserved for future exemptions', 'Unused'],
    ['ch_scan_runs', 'Scan status and warnings', 'Defined'],
    ['ch_settings', 'Application settings', 'Defined'],
    ['ch_reviews', 'Preserved legacy review decisions (read-only in the app)', 'Defined'],
    ['ch_review_revisions', 'Saved review history', 'Defined'],
    ['ch_app_policy_revisions', 'History of app-wide rules', 'Defined'],
];

interface SettingsPageProps {
    inventoryClient: InventoryClient;
    canCollect?: boolean;
    snapshot: InventorySnapshot | null;
    snapshotLoadError: string | null;
    reviews: ReviewRecord[];
    reviewsVerified?: boolean;
    onScanCompleted: (snapshot: InventorySnapshot) => void;
}

function startingStage(
    mode: 'bounded' | 'full' | 'usage',
    usageWindowDays: UsageWindowDays,
): string {
    if (mode === 'bounded') {
        return 'Starting quick scan';
    }
    if (mode === 'full') {
        return 'Starting full inventory scan';
    }
    return `Checking ${usageWindowDays} days of activity`;
}

function scanTypeLabel(type?: ScanSummary['scanType']): string {
    if (type === 'bounded') { return 'Quick scan'; }
    if (type === 'full') { return 'Full inventory scan'; }
    if (type === 'usage') { return 'Usage check'; }
    return type ?? 'Not run';
}

function inventoryMatchLabel(usage: UsageSummary | null | undefined): string {
    if (!usage) {
        return '—';
    }
    return usage.matchesCurrentInventory ? 'Matches the displayed scan' : 'From an earlier scan';
}

export function SettingsPage({
    inventoryClient,
    canCollect = true,
    snapshot,
    snapshotLoadError,
    reviews,
    reviewsVerified = true,
    onScanCompleted,
}: SettingsPageProps): React.ReactElement {
    const [scanProgress, setScanProgress] = useState<ScanProgress | null>(null);
    const [scanError, setScanError] = useState<string | null>(null);
    const [isRunning, setIsRunning] = useState(false);
    const [runningMode, setRunningMode] = useState<'bounded' | 'full' | 'usage' | null>(null);
    const [usageWindowDays, setUsageWindowDays] = useState<UsageWindowDays>(90);
    const [requestedScanDetails, setRequestedScanDetails] = useState(() => readQueryParam('scanDetails'));
    const displayedScan = requestedScanDetails && snapshot?.scan.scanId === requestedScanDetails
        ? snapshot.scan : snapshot?.latestCheck ?? snapshot?.scan ?? null;
    const scanTitle = requestedScanDetails && displayedScan?.scanId === requestedScanDetails
        ? 'Scan used for this inventory' : 'Latest scan';
    let runFreshness = 'Not measured';
    if (snapshot?.usage) {
        runFreshness =
            snapshot.usage.matchesCurrentInventory && evidenceWindowFresh(snapshot.usage.windowEnd)
                ? 'Current window'
                : 'Historical — cannot establish current readiness';
    }
    const canRunScan = inventoryClient.isAvailable() && canCollect;
    const reviewCount = reviewsVerified ? reviews.length : null;
    const progressPercent = scanProgress
        ? Math.round((scanProgress.completedCollectors / scanProgress.totalCollectors) * 100)
        : 0;

    const handleRunScan = async (mode: 'bounded' | 'full' | 'usage'): Promise<void> => {
        setRequestedScanDetails('');
        setIsRunning(true);
        setRunningMode(mode);
        setScanError(null);
        setScanProgress({
            completedCollectors: 0,
            totalCollectors: 1,
            stage: startingStage(mode, usageWindowDays),
        });
        try {
            let completed: InventorySnapshot;
            if (mode === 'bounded') {
                completed = await inventoryClient.runBoundedScan(setScanProgress);
            } else if (mode === 'full') {
                completed = await inventoryClient.runFullScan(setScanProgress);
            } else {
                completed = await inventoryClient.runUsageScan(usageWindowDays, setScanProgress);
            }
            onScanCompleted(completed);
        } catch (error) {
            setScanError(
                error instanceof Error ? error.message : 'The live inventory scan failed.',
            );
        } finally {
            setIsRunning(false);
            setRunningMode(null);
            setScanProgress(null);
        }
    };

    return (
        <>
            <PageHeader
                title="Settings & Scan Status"
                subtitle={canCollect ? 'Check inventory, dependencies and activity without changing Splunk objects.' : 'See when the inventory was collected and which sources were checked.'}
                actions={
                    <ExportMenu label="Export scan report" disabled={!displayedScan} items={[
                        { label: 'Scan report CSV', onClick: () =>
                                downloadCsv(
                                    'content-hygiene-scan-report.csv',
                                    [
                                        'Scan ID',
                                        'Status',
                                        'Type',
                                        'Started',
                                        'Completed',
                                        'Analysis',
                                        'Objects',
                                        'Relationships',
                                        'Findings',
                                        'Warnings',
                                        'Review records',
                                        'Usage run',
                                        'Usage coverage',
                                        'Usage window days',
                                        'Usage observed objects',
                                        'Normalized collector records',
                                        'Collected native entries',
                                        'Visible native entries',
                                        'Analysis counters',
                                    ],
                                    displayedScan
                                        ? [
                                              [
                                                  displayedScan.scanId,
                                                  displayedScan.status,
                                                  displayedScan.scanType,
                                                  displayedScan.startedAt,
                                                  displayedScan.completedAt,
                                                  displayedScan.analysisStatus,
                                                  displayedScan.objectCount,
                                                  displayedScan.edgeCount,
                                                  displayedScan.findingCount,
                                                  displayedScan.warningCount,
                                                  reviewCount,
                                                  snapshot?.usage?.runId ?? '',
                                                  snapshot?.usage?.coverage ?? '',
                                                  snapshot?.usage?.windowDays ?? '',
                                                  snapshot?.usage?.observedObjectCount ?? '',
                                                  JSON.stringify(displayedScan.collectorCounts),
                                                  JSON.stringify(displayedScan.collectorNativeCounts ?? {}),
                                                  JSON.stringify(displayedScan.collectorTotals),
                                                  JSON.stringify(displayedScan.parserCounts ?? {}),
                                              ],
                                          ]
                                        : [],
                                )
                            },
                        { label: 'Scan report JSON', onClick: () =>
                                downloadJson('content-hygiene-scan-report.json', {
                                    exportedAt: new Date().toISOString(),
                                    scan: displayedScan,
                                    operationalBaseline: snapshot?.scan ?? null,
                                    usage: snapshot?.usage ?? null,
                                    reviewRecordCount: reviewCount,
                                })
                            },
                    ]} />
                }
            />

            {!canCollect ? (
                <InlineNotice>
                    You can view scan results. To run a scan, ask a Content Hygiene operator.
                </InlineNotice>
            ) : null}
            {isRunning ? (
                <ButtonRow>
                    <WaitSpinner screenReaderText="Collecting live evidence" />
                    <StyledButton
                        onClick={() => inventoryClient.cancelScan?.()}
                        disabled={!inventoryClient.cancelScan}
                    >
                        Cancel scan
                    </StyledButton>
                </ButtonRow>
            ) : null}

            {(snapshotLoadError || scanError) && (
                <SpacedBlock>
                    <InlineNotice role="alert">
                        {scanError ?? `Could not load scan results: ${snapshotLoadError}`}
                    </InlineNotice>
                </SpacedBlock>
            )}

            {scanProgress && (
                <SpacedBlock aria-live="polite">
                    <strong>{scanProgress.stage}</strong>
                    <ProgressTrack
                        role="progressbar"
                        aria-label="Live inventory scan progress"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={progressPercent}
                    >
                        <ProgressBar $percent={progressPercent} />
                    </ProgressTrack>
                </SpacedBlock>
            )}

            <SpacedBlock>
                <TwoColumnGrid>
                    <Card>
                        <CardHeader>
                            <CardTitle>{displayedScan ? scanTitle : 'Inventory scan'}</CardTitle>
                            <ButtonRow>
                                <StyledButton
                                    type="button"
                                    $primary
                                    disabled={!canRunScan || isRunning}
                                    onClick={() => handleRunScan('bounded')}
                                >
                                    {runningMode === 'bounded'
                                        ? 'Running quick scan…'
                                        : 'Run quick scan'}
                                </StyledButton>
                                <StyledButton
                                    type="button"
                                    disabled={!canRunScan || isRunning}
                                    onClick={() => handleRunScan('full')}
                                >
                                    {runningMode === 'full'
                                        ? 'Running full scan…'
                                        : 'Run full inventory scan'}
                                </StyledButton>
                            </ButtonRow>
                        </CardHeader>
                        <CardBody>
                            {requestedScanDetails && displayedScan && displayedScan.scanId !== requestedScanDetails ? <InlineNotice>The requested scan is not in the current inventory. Details below are for a different scan.</InlineNotice> : null}
                            {displayedScan?.warnings.length ? <CollapsiblePanel appearance="subtle" title={`Scan warnings (${displayedScan.warnings.length})`}
                                defaultOpen={Boolean(requestedScanDetails)} renderChildrenWhenCollapsed={false}>
                                <SmallText>Warnings explain what this scan could not verify. Check the affected source before relying on a missing object or link. A new scan can update results, but does not fix permissions or unsupported checks.</SmallText>
                                <EvidenceList>{[...new Set(displayedScan.warnings)].map(warning => <li key={warning}>{warning}</li>)}</EvidenceList>
                            </CollapsiblePanel> : null}
                            <SmallText>A quick scan checks access and reads up to 100 items per source. A full scan reads up to 10,000 per source and reports any gaps. Keep this tab open while scanning.</SmallText>
                            {!displayedScan && canRunScan && !snapshotLoadError ? <p>Start with a quick scan. Review any warnings before running a full inventory scan.</p> : null}
                            {displayedScan ? <DefinitionList>
                                <dt>Scan ID</dt>
                                <dd>{displayedScan?.scanId ?? '—'}</dd>
                                <dt>Status</dt>
                                <dd>{displayedScan?.status ?? 'Not run'}</dd>
                                <dt>Scan type</dt>
                                <dd>{scanTypeLabel(displayedScan?.scanType)}</dd>
                                <dt>Objects</dt>
                                <dd>{displayedScan?.objectCount.toLocaleString() ?? '—'}</dd>
                                <dt>Relationships</dt>
                                <dd>{displayedScan?.edgeCount.toLocaleString() ?? '—'}</dd>
                                <dt>Findings</dt>
                                <dd>{displayedScan?.findingCount.toLocaleString() ?? '—'}</dd>
                                <dt>Analysis</dt>
                                <dd>{displayedScan?.analysisStatus ?? 'Not run'}</dd>
                                <dt>Warnings</dt>
                                <dd>{displayedScan?.warningCount ?? '—'}</dd>
                                <dt>Data source</dt>
                                <dd>{snapshot ? 'Saved results from Splunk' : 'None'}</dd>
                                <dt>Review library</dt>
                                <dd>{reviewCount?.toLocaleString() ?? 'Not verified'}</dd>
                            </DefinitionList> : null}
                            {displayedScan?.collectorVersions?.props_precedence === '1.0.0' ? <section aria-label="Shared props scan diagnostics">
                                <CollapsiblePanel appearance="subtle" title="Shared props context diagnostics">
                                    <SmallText>These checks show shared props rules the scan could read. They do not prove which rules ran or rule out links the scan did not find.</SmallText>
                                    <DefinitionList>
                                        <dt>Pattern/default coverage</dt><dd>{displayedScan.collectorVersions?.props_patterns === '1.0.0' ? 'Bounded caller matching recorded' : 'Not recorded; run a complete scan'}</dd>
                                        <dt>Producer-domain coverage</dt><dd>{displayedScan.collectorVersions?.props_domains === '1.0.0' ? 'Bounded same-dimension/default compatibility recorded' : 'Not recorded; run a complete scan'}</dd>
                                        <dt>Cross-dimension caller evidence</dt><dd>{displayedScan.collectorVersions?.props_callers === '1.0.0' ? 'Strict captured-conjunction matching recorded' : 'Not recorded; run a complete scan'}</dd>
                                        {displayedScan.collectorVersions?.props_callers === '1.0.0' ? <>
                                            <dt>Caller-supported producer links</dt><dd>{displayedScan.parserCounts?.props_domain_captured_conjunction ?? 0} potential links · not observed execution</dd>
                                            <dt>Caller conjunctions / retained projections</dt><dd>{displayedScan.parserCounts?.props_caller_scopes ?? 0} / {displayedScan.parserCounts?.props_caller_projections ?? 0}</dd>
                                            <dt>Caller candidate visits / pattern work</dt><dd>{displayedScan.parserCounts?.props_caller_visits ?? 0} / {displayedScan.parserCounts?.props_caller_work ?? 0}</dd>
                                            <dt>Caller index ceilings</dt><dd>{displayedScan.parserCounts?.props_caller_index_limited ? 'Reached; additional paths unverified' : 'Not reached in this scan; not complete runtime coverage'}</dd>
                                            <dt>Caller receipt bytes: index / edges</dt><dd>{displayedScan.parserCounts?.props_caller_index_bytes ?? 0} / {displayedScan.parserCounts?.props_caller_edge_bytes ?? 0}</dd>
                                            <dt>Caller evidence budgets</dt><dd>50,000 declarations / scopes / projections · 5,000 visits per query / 100,000 per scan · 2,000,000 pattern-work cells per query / 20,000,000 per scan · 32 receipts / 32 KiB per declaration or edge · separate 16 MiB index / edge receipt ceilings</dd>
                                        </> : null}
                                        {displayedScan.collectorVersions?.props_domains === '1.0.0' ? <>
                                            <dt>Literal / overlapping / default producer links</dt><dd>{displayedScan.parserCounts?.props_domain_same_literal ?? 0} / {displayedScan.parserCounts?.props_domain_bounded_intersection ?? 0} / {displayedScan.parserCounts?.props_domain_captured_default ?? 0}</dd>
                                        </> : null}
                                        {displayedScan.collectorVersions?.props_patterns === '1.0.0' ? <>
                                            <dt>Literal / bounded pattern rules</dt><dd>{displayedScan.parserCounts?.props_scope_literal ?? 0} / {displayedScan.parserCounts?.props_scope_pattern ?? 0}</dd>
                                            <dt>Default / unsupported rules</dt><dd>{displayedScan.parserCounts?.props_scope_default ?? 0} / {displayedScan.parserCounts?.props_scope_unsupported ?? 0}</dd>
                                        </> : null}
                                        <dt>Context observations</dt><dd>{(displayedScan.parserCounts?.props_context_checks ?? 0).toLocaleString()}</dd>
                                        <dt>Native GET reads</dt><dd>{(displayedScan.parserCounts?.props_context_reads ?? 0).toLocaleString()}</dd>
                                        <dt>Local / inherited</dt><dd>{displayedScan.parserCounts?.props_context_local ?? 0} / {displayedScan.parserCounts?.props_context_inherited ?? 0}</dd>
                                        <dt>Shadowed / unverified</dt><dd>{displayedScan.parserCounts?.props_context_shadowed ?? 0} / {displayedScan.parserCounts?.props_context_unverified ?? 0}</dd>
                                        <dt>Truncated edges / objects</dt><dd>{displayedScan.parserCounts?.props_context_truncated_edges ?? 0} / {displayedScan.parserCounts?.props_context_truncated_objects ?? 0}</dd>
                                        <dt>Cross-stanza groups</dt><dd>{displayedScan.parserCounts?.props_cross_stanza_groups ?? 0}</dd>
                                        <dt>Conditional highest / lower</dt><dd>{displayedScan.parserCounts?.props_cross_stanza_highest ?? 0} / {displayedScan.parserCounts?.props_cross_stanza_lower ?? 0}</dd>
                                        <dt>Unverified comparisons</dt><dd>{displayedScan.parserCounts?.props_cross_stanza_unverified ?? 0}</dd>
                                        <dt>Cross-stanza truncated edges / objects</dt><dd>{displayedScan.parserCounts?.props_cross_stanza_truncated_edges ?? 0} / {displayedScan.parserCounts?.props_cross_stanza_truncated_objects ?? 0}</dd>
                                    </DefinitionList>
                                    <SmallText>Complete-scan ceiling: 256 native attribute/app pairs, two reads per pair, four workers, 90 seconds; 128 KiB per response and eight seconds per read. Bounded scans use 32 pairs and 15 seconds. Fixed callers are prioritized. Additional candidate/task/row ceilings remain explicit in context details and JSON diagnostics.</SmallText>
                                    <SmallText>Cross-stanza comparisons reuse these reads. They inspect at most 100,000 indexed work items, 10,000 groups and 16 members per group in five seconds, with 32 rows/32 KiB per object or relationship. Only identical attributes in a supported literal conjunction are compared; partial or budget-limited evidence stays unverified.</SmallText>
                                    <SmallText>Producer domains use declared field/output/namespace indexes, up to 5,000 candidates per source and 100,000 per scan. Bounded intersection processes at most 65,536 states per pair, two million work units per source and 20 million per scan. Defaults are only explicitly captured shared declarations. No event samples or lookup rows are read.</SmallText>
                                </CollapsiblePanel>
                            </section> : null}
                        </CardBody>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Usage evidence</CardTitle>
                            {snapshot && canCollect ? <ButtonRow>
                                <FilterField>
                                    Days to check
                                    <Select
                                        aria-label="Usage observation window"
                                        value={usageWindowDays}
                                        disabled={isRunning}
                                        onChange={(event) =>
                                            setUsageWindowDays(
                                                Number(
                                                    event.currentTarget.value,
                                                ) as UsageWindowDays,
                                            )
                                        }
                                    >
                                        <option value={30}>30 days</option>
                                        <option value={90}>90 days</option>
                                        <option value={180}>180 days</option>
                                    </Select>
                                </FilterField>
                                <StyledButton
                                    type="button"
                                    $primary
                                    disabled={!canRunScan || isRunning || !snapshot}
                                    onClick={() => handleRunScan('usage')}
                                >
                                    {runningMode === 'usage'
                                        ? 'Collecting usage…'
                                        : 'Collect usage evidence'}
                                </StyledButton>
                            </ButtonRow> : null}
                        </CardHeader>
                        <CardBody>
                            {!snapshot ? <SmallText>Usage checks become available after an inventory scan. They are optional.</SmallText> : null}
                            {snapshot && !snapshot.usage ? <SmallText>No saved usage evidence. This does not mean the content is unused.</SmallText> : null}
                            <InlineNotice>
                                This checks Splunk logs for activity. It does not run your saved searches or change your objects. Only summary results are saved, not users’ raw searches or lists of users who ran them.
                            </InlineNotice>
                            {snapshot?.usage ? <DefinitionList>
                                <dt>Usage check ID</dt>
                                <dd>{snapshot?.usage?.runId ?? 'Not run'}</dd>
                                <dt>Status</dt>
                                <dd>{snapshot?.usage?.status ?? 'Not run'}</dd>
                                <dt>Coverage</dt>
                                <dd>{usageCoverageLabel(snapshot.usage.coverage)}</dd>
                                <dt>Days checked</dt>
                                <dd>
                                    {snapshot?.usage
                                        ? `${snapshot.usage.windowDays} days`
                                        : 'Not measured'}
                                </dd>
                                <dt>Objects that can be checked</dt>
                                <dd>
                                    {snapshot?.usage?.eligibleObjectCount.toLocaleString() ?? '—'}
                                </dd>
                                <dt>Objects passing hourly and identity checks</dt>
                                <dd>
                                    {snapshot?.usage?.fullyCoveredObjectCount.toLocaleString() ??
                                        '—'}
                                </dd>
                                <dt>Objects with reported events (including attempts)</dt>
                                <dd>
                                    {snapshot?.usage?.observedObjectCount.toLocaleString() ?? '—'}
                                </dd>
                                <dt>Inventory match</dt>
                                <dd>{inventoryMatchLabel(snapshot?.usage)}</dd>
                                <dt>How recent the results are</dt>
                                <dd>{runFreshness}</dd>
                                <dt>Window ended</dt>
                                <dd>{snapshot?.usage?.windowEnd ?? 'Not measured'}</dd>
                            </DefinitionList> : null}
                            {snapshot?.usage?.sources.length ? (
                                <SpacedBlock>
                                    <strong>Logs checked</strong>
                                    <p>Each full hour needs a source event, and both ends of the window must be visible. A quiet hour may mean no activity or missing logs. Even a complete check cannot prove non-use.</p>
                                    <EvidenceList>
                                        {snapshot.usage.sources.map((source) => (
                                            <li key={source.sourceId}>
                                                {source.label}: {usageCoverageLabel(source.coverage)};{' '}
                                                {hourlyDetail(snapshot.usage!.windowStart, snapshot.usage!.windowEnd, source.coveredHours)};{' '}
                                                {source.sourceEventCount.toLocaleString()} source
                                                events and{' '}
                                                {source.matchedObjectCount.toLocaleString()} matched
                                                objects
                                                {source.warning ? ` — ${source.warning}` : ''}
                                            </li>
                                        ))}
                                    </EvidenceList>
                                </SpacedBlock>
                            ) : null}
                            {snapshot?.usage?.warnings.length ? (
                                <SpacedBlock>
                                    <strong>Usage warnings</strong>
                                    <EvidenceList>
                                        {snapshot.usage.warnings.map((warning) => (
                                            <li key={warning}>{warning}</li>
                                        ))}
                                    </EvidenceList>
                                </SpacedBlock>
                            ) : null}
                        </CardBody>
                    </Card>

                    <Card>
                        <CardHeader>
                            <CardTitle>Compatibility</CardTitle>
                        </CardHeader>
                        <CardBody>
                            <DefinitionList>
                                <dt>Minimum version</dt>
                                <dd>Splunk Enterprise 10.2.5 or later on a standalone Linux x86-64 search head with KV Store.</dd>
                                <dt>Frontend</dt>
                                <dd>Splunk UI Toolkit / React</dd>
                                <dt>App ID</dt>
                                <dd>content_hygiene</dd>
                                <dt>Changes to Splunk objects</dt>
                                <dd>None. Reviews are saved only in Content Hygiene.</dd>
                                <dt>Quick scan limit</dt>
                                <dd>100 records per source</dd>
                                <dt>Full scan limit</dt>
                                <dd>10,000 records per source</dd>
                                <dt>When scans run</dt>
                                <dd>Only when started here. Keep this tab open.</dd>
                                <dt>Interaction coverage</dt>
                                <dd>Declared navigation/workflow targets only. No link, field token or workflow search is executed.</dd>
                            </DefinitionList>
                        </CardBody>
                    </Card>
                </TwoColumnGrid>
            </SpacedBlock>

            {canCollect && inventoryClient.isAvailable() ? <McpSettings /> : null}

            {displayedScan && Object.keys(displayedScan.collectorCounts).length > 0 ? (
                <SpacedBlock>
                    <Card>
                        <CardHeader>
                            <CardTitle>What each source returned</CardTitle>
                        </CardHeader>
                        <TableScroller>
                            <Table>
                                <thead>
                                    <tr>
                                        <th scope="col">Collector</th>
                                        <th scope="col">Collected native entries</th>
                                        <th scope="col">Visible native entries</th>
                                        <th scope="col">Normalized records</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {Object.entries(displayedScan.collectorCounts).map(
                                        ([collector, count]) => (
                                            <tr key={collector}>
                                                <td>{collector === 'tag_bindings' ? 'tag binding stanzas' : collector.replace(/_/g, ' ')}</td>
                                                <td>{displayedScan.collectorNativeCounts?.[collector]?.toLocaleString() ?? '—'}</td>
                                                <td>
                                                    {(
                                                        displayedScan.collectorTotals[collector] ??
                                                        count
                                                    ).toLocaleString()}
                                                </td>
                                                <td>{count.toLocaleString()}</td>
                                            </tr>
                                        ),
                                    )}
                                </tbody>
                            </Table>
                        </TableScroller>
                        <CardBody>
                            Native entries and normalized records are different units: a tag stanza can produce several assignment objects. Private or unsupported entries are excluded from the shared inventory. Earlier snapshots did not record native-entry counts.
                        </CardBody>
                    </Card>
                </SpacedBlock>
            ) : null}

            <SpacedBlock>
                <Card>
                    <CardHeader>
                        <CardTitle>Data stored by Content Hygiene</CardTitle>
                    </CardHeader>
                    <TableScroller>
                        <Table>
                            <thead>
                                <tr>
                                    <th scope="col">Collection</th>
                                    <th scope="col">Purpose</th>
                                    <th scope="col">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {collections.map(([name, purpose, status]) => (
                                    <tr key={name}>
                                        <td>
                                            <code>{name}</code>
                                        </td>
                                        <td>{purpose}</td>
                                        <td>{status}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    </TableScroller>
                </Card>
            </SpacedBlock>
        </>
    );
}
