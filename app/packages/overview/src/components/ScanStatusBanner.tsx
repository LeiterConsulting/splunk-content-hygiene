import React from 'react';
import WaitSpinner from '@splunk/react-ui/WaitSpinner';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import { ScanBanner, ScanMeta, SourceBadge, StyledButton } from '../AppStyles';
import { ScanSummary } from '../types';
import { navigateToView } from '../utils/navigation';
import { useReviewNavigation } from './ReviewNavigationContext';

const numberFormatter = new Intl.NumberFormat('en-US');
const dateFormatter = new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
});

interface ScanStatusBannerProps {
    scan: ScanSummary | null;
    isLoading: boolean;
    loadError: string | null;
    canCollect?: boolean;
}

function scanTitle(scan: ScanSummary): string {
    if (scan.status === 'failed') { return 'Inventory scan failed'; }
    if (scan.status === 'running') { return 'Inventory scan in progress'; }
    if (scan.status === 'partial' || scan.analysisStatus !== 'complete') { return 'Some inventory evidence is incomplete'; }
    return 'Saved inventory ready';
}

function emptyScanTitle(isLoading: boolean, loadError: string | null): string {
    if (isLoading) {
        return 'Loading inventory';
    }
    return loadError ? 'Inventory unavailable' : 'No inventory scan yet';
}

function emptyScanMessage(isLoading: boolean, loadError: string | null, canCollect: boolean): string {
    if (loadError) {
        return loadError;
    }
    if (isLoading) { return 'Opening the saved scan results.'; }
    return canCollect
        ? 'Start in Settings. Scans save results in this app without changing your Splunk objects.'
        : 'Ask a Content Hygiene operator to run the first inventory scan.';
}

function missingChecks(scan: ScanSummary): string[] {
    const has = (keys: string[]): boolean =>
        keys.every((key) => Object.prototype.hasOwnProperty.call(scan.collectorCounts, key));
    const recorded = (key: string, version = '1.0.0'): boolean => scan.collectorVersions?.[key] === version;
    return [
        !has(['event_types', 'tag_bindings']) ? 'Event types and tags' : '',
        !has(['field_extractions', 'field_aliases', 'calculated_fields', 'field_transforms']) ||
            !['1.2.0', '1.3.0', '1.4.0'].includes(scan.collectorVersions?.field_lineage ?? '') ? 'Field extraction, lookup outputs, and related field checks' : '',
        !recorded('props_precedence') ? 'Which shared props rules take priority' : '',
        !recorded('props_cross_stanza') ? 'Priority between different matching props rules' : '',
        !recorded('props_patterns') ? 'Props rules with patterns or defaults' : '',
        !recorded('props_domains') ? 'Where field-producing rules could overlap' : '',
        !recorded('props_callers') ? 'Searches that could use both field rules' : '',
        !has(['workflow_actions', 'navigation']) || !recorded('interaction_dependencies', '1.0.1') ? 'Workflow actions and app navigation links' : '',
    ].filter(Boolean);
}

export function ScanStatusBanner({
    scan,
    isLoading,
    loadError,
    canCollect = false,
}: ScanStatusBannerProps): React.ReactElement {
    const { navigate } = useReviewNavigation();
    if (scan) {
        const timestamp = scan.completedAt ?? scan.startedAt;
        const missing = missingChecks(scan);
        let bannerState: 'ready' | 'warning' | 'error' = 'ready';
        if (scan.status === 'failed') { bannerState = 'error'; }
        else if (scan.status === 'partial' || scan.warningCount > 0 || scan.analysisStatus !== 'complete') { bannerState = 'warning'; }
        return (
            <ScanBanner aria-label="Scan status" $state={bannerState}>
                <div>
                    <strong>{scanTitle(scan)}</strong>
                    {scan.status === 'partial' || scan.analysisStatus !== 'complete' ? <div>Use these results to investigate. Missing objects or links are not evidence that they don’t exist.</div> : null}
                    {scan.retainedBaseline ? (
                        <div>
                            Showing an earlier full scan. The newer check did not replace it.
                        </div>
                    ) : null}
                    <ScanMeta>
                        <span>
                            {numberFormatter.format(scan.objectCount)} objects in this scan
                        </span>
                        <span aria-hidden="true">•</span>
                        <span>{scan.warningCount} scan {scan.warningCount === 1 ? 'warning' : 'warnings'}</span>
                    </ScanMeta>
                    {missing.length ? <CollapsiblePanel appearance="subtle" title={`Checks not recorded (${missing.length})`} renderChildrenWhenCollapsed={false}>
                        <p>A new full scan can check these areas. Your saved decisions and review evidence stay unchanged.</p>
                        <ul>{missing.map((label) => <li key={label}>{label}</li>)}</ul>
                    </CollapsiblePanel> : null}
                </div>
                <ScanMeta>
                    <SourceBadge>Splunk scan results</SourceBadge>
                    <span>Collected {dateFormatter.format(new Date(timestamp))}</span>
                    <StyledButton appearance="standalone" onClick={() => navigate(() => navigateToView('settings', { scanDetails: scan.scanId }))}>View scan details</StyledButton>
                </ScanMeta>
            </ScanBanner>
        );
    }

    return (
        <ScanBanner aria-label="Scan status" $state={loadError ? 'error' : 'unknown'}>
            <div>
                {isLoading ? <WaitSpinner screenReaderText="Loading verified inventory" /> : null}
                <strong>{emptyScanTitle(isLoading, loadError)}</strong>
                <ScanMeta>
                    <span>{emptyScanMessage(isLoading, loadError, canCollect)}</span>
                </ScanMeta>
            </div>
            <SourceBadge>Live data only</SourceBadge>
        </ScanBanner>
    );
}
