import React from 'react';
import styled from 'styled-components';
import { variables } from '@splunk/themes';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import { ButtonRow, DefinitionList, EvidenceList, InlineNotice, SmallText, StyledButton, WrappingEvidenceSection } from '../AppStyles';
import { BriefAction, InvestigationBriefInput, investigationBrief, investigationBriefCsv } from '../services/investigationBrief';
import { downloadCsv } from '../utils/downloadCsv';
import { downloadJson } from '../utils/downloadJson';
import { ExportMenu } from './ExportMenu';
import { useEvidenceClock } from './useEvidenceClock';
import { ObjectDependencyEvidence } from '../services/objectDependencyEvidence';

const Brief = styled(WrappingEvidenceSection)`
    margin-bottom: ${variables.spacingLarge};
    padding: ${variables.spacingLarge};
    border: 1px solid ${variables.borderColor};
    border-radius: ${variables.borderRadius};
    background: ${variables.backgroundColorSection};
    color: ${variables.contentColorDefault};
    h3 {
        margin: 0 0 ${variables.spacingSmall};
        font-size: ${variables.fontSizeLarge};
    }
    h4 {
        margin: 0 0 ${variables.spacingXSmall};
        font-size: ${variables.fontSize};
    }
    p { margin: 0; }
`;
const BriefGrid = styled.div`
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: ${variables.spacingMedium} ${variables.spacingLarge};
    margin: ${variables.spacingMedium} 0;
    > div { min-width: 0; }
    @media (width <= 680px) { grid-template-columns: minmax(0, 1fr); }
`;

function formatCapture(value: string | null): string {
    return value ? new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(value)) : 'Not available';
}

export function InvestigationBrief({ onAction, dependencyEvidence, ...input }: InvestigationBriefInput & {
    onAction: (action: BriefAction) => void;
    dependencyEvidence?: ObjectDependencyEvidence | null;
}): React.ReactElement {
    const clock = useEvidenceClock();
    const report = investigationBrief({ ...input, now: input.now ?? clock });
    let presenceLabel = 'Could not check';
    if (report.object.presence === 'captured') { presenceLabel = 'Yes'; }
    else if (report.object.presence === 'not_observed') { presenceLabel = 'Not observed'; }
    return <Brief aria-label="Investigation brief" data-investigation-brief={report.object.objectId}>
        <h3>Investigation brief: {report.object.name}</h3>
        <ButtonRow>
            <span><strong>Saved decision:</strong> {report.decision.label}</span>
            <span><strong>Review evidence:</strong> {report.decision.evidenceLabel}{report.decision.evidenceStatus === 'current' ? ' — no change found in the scan' : ''}</span>
        </ButtonRow>
        {report.protection ? <InlineNotice>{report.protection}</InlineNotice> : null}
        <BriefGrid>
            <div><h4>Why review?</h4><p>{report.why.summary}</p>{report.why.recordedReason ? <SmallText>Recorded reason: {report.why.recordedReason}</SmallText> : null}</div>
            <div><h4>What did the scan find?</h4>{dependencyEvidence?.objectId === report.object.objectId ?
                <p>Dependency evidence shows configured, potential, unresolved, and membership links separately for this object.</p> :
                <p>{report.known.incoming === null && report.known.outgoing === null ? 'Current relationship counts are unknown.' : `Captured links (all kinds): ${report.known.incoming ?? 'Unknown'} incoming · ${report.known.outgoing ?? 'Unknown'} outgoing`}</p>}
                <SmallText>{report.known.usageLabel}</SmallText></div>
            <div><h4>What is still unknown?</h4><p>{report.uncertainty.preview}</p>{report.uncertainty.count > 1 ? <SmallText>See {report.uncertainty.count} items to check in the evidence details below.</SmallText> : null}</div>
            <div><h4>What should I check next?</h4><p>{report.nextCheck.reason}</p><ButtonRow><StyledButton $primary onClick={() => onAction(report.nextCheck.action)}>{report.nextCheck.label}</StyledButton>
                <ExportMenu label="Export brief" items={[
                    { label: 'Investigation brief JSON', onClick: () => downloadJson('content-hygiene-investigation-brief.json', report) },
                    { label: 'Investigation brief CSV', onClick: () => { const csv = investigationBriefCsv(report); downloadCsv('content-hygiene-investigation-brief.csv', csv.columns, csv.rows); } },
                ]} />
            </ButtonRow></div>
        </BriefGrid>
        <SmallText>Scan collected {formatCapture(report.snapshot.capturedAt)} · {report.snapshot.ageState === 'recent' ? 'within the last seven days' : 'older than seven days or date unknown'}{report.snapshot.retainedBaseline ? ' · earlier full scan' : ''}.</SmallText>
        <CollapsiblePanel appearance="subtle" title="Show evidence details" renderChildrenWhenCollapsed={false}>
            <DefinitionList><dt>Object ID</dt><dd>{report.object.objectId}</dd><dt>Seen in scan</dt><dd>{presenceLabel}</dd><dt>Scan ID</dt><dd>{report.snapshot.scanId ?? 'Unavailable'}</dd>
                <dt>Activity checked through</dt><dd>{report.known.usageWindowEnded ?? 'Unknown or not checked'}</dd><dt>Warnings for the whole scan</dt><dd>{report.snapshot.globalWarningCount ?? 'Unavailable'}</dd></DefinitionList>
            {report.uncertainty.summaries.length ? <EvidenceList>{report.uncertainty.summaries.map(reason => <li key={reason}>{reason}</li>)}</EvidenceList> : null}
            {report.uncertainty.moreAvailable ? <SmallText>Shows up to six shortened messages. Open the detailed views for the full evidence.</SmallText> : null}
        </CollapsiblePanel>
        <SmallText>{report.limitation}</SmallText>
    </Brief>;
}
