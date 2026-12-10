import React from 'react';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import styled from 'styled-components';
import { variables } from '@splunk/themes';
import { Card, CardBody, CardHeader, CardTitle, EvidenceList, RowButton, SmallText } from '../AppStyles';
import { catalogCoverageLabels, evidenceCoverageLabels, evidenceDirectionLabels, ObjectDependencyEvidence, relationshipKindLabels, relationshipKinds, unresolvedReasonLabels } from '../services/objectDependencyEvidence';
import type { EvidenceDirection, UnresolvedReasonCode } from '../services/objectDependencyEvidence';
import { isSavedVariableIndexReference, savedVariableIndexNote } from '../services/indexSelectors';
import { LookupReadDetails } from './LookupReadDetails';
import { SourcetypeDetails } from './SourcetypeDetails';
import { NavigationTargetDetails } from './NavigationTargetDetails';

const DirectionGrid = styled.div`
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
    gap: ${variables.spacingMedium};

    > section { min-width: 0; }
`;

const CountList = styled.dl`
    display: flex;
    flex-wrap: wrap;
    gap: ${variables.spacingXSmall} ${variables.spacingMedium};
    margin: ${variables.spacingXSmall} 0;

    div {
        display: inline-flex;
        gap: ${variables.spacingXSmall};
        align-items: baseline;
    }

    dd {
        margin: 0;
        font-weight: 600;
    }
`;

function scanDate(value: string): string {
    const time = Date.parse(value);
    return Number.isFinite(time) ? new Date(time).toLocaleString() : 'Unknown';
}

export interface UnresolvedReferenceLink {
    href: string;
    onClick: React.MouseEventHandler;
}

export type UnresolvedReasonLink = (direction: EvidenceDirection, reason: UnresolvedReasonCode) => UnresolvedReferenceLink;

export function DependencyEvidence({ evidence, onInspectSource, unresolvedLink, reasonLink }: {
    evidence: ObjectDependencyEvidence;
    onInspectSource?: (objectId: string) => void;
    unresolvedLink?: UnresolvedReferenceLink;
    reasonLink?: UnresolvedReasonLink;
}): React.ReactElement {
    const visibleKinds = relationshipKinds.filter(kind => ['configured', 'potential', 'unresolved'].includes(kind) ||
        evidence.directions.some(row => row.counts[kind] > 0));
    const date = evidence.scan;
    return <Card as="section" aria-label="Dependency evidence" style={{ overflowWrap: 'anywhere' }}>
        <CardHeader><div><CardTitle>Dependency evidence</CardTitle>
            <SmallText>{evidence.objectName} · {evidence.app} · Scan collected {scanDate(date.capturedAt)}
                {date.current ? '' : ' · historical or unknown date'}{date.retainedBaseline ? ' · retained full scan' : ''}</SmallText>
        </div></CardHeader>
        <CardBody>
            <DirectionGrid>{evidence.directions.map(row => <section key={row.direction}
                aria-label={`${evidenceDirectionLabels[row.direction]} dependency evidence`}>
                <strong>{evidenceDirectionLabels[row.direction]} · {evidenceCoverageLabels[row.coverage]}</strong>
                <SmallText>{row.summary}</SmallText>
                <CountList>{visibleKinds.map(kind => <div key={kind}>
                    <dt>{relationshipKindLabels[kind]}</dt><dd>{row.counts[kind].toLocaleString()}</dd>
                </div>)}</CountList>
                {row.unresolvedReasonCounts.length ? <>
                    <SmallText><strong>Why references are unresolved</strong></SmallText>
                    <EvidenceList aria-label={`${evidenceDirectionLabels[row.direction]} unresolved reasons`}>
                        {row.unresolvedReasonCounts.map(({ reason, count }) => {
                            const link = reasonLink?.(row.direction, reason);
                            const label = `${unresolvedReasonLabels[reason]}: ${count.toLocaleString()}`;
                            return <li key={reason}>{link ?
                                <RowButton to={link.href} onClick={link.onClick}>{label}</RowButton> : label}</li>;
                        })}
                    </EvidenceList>
                </> : null}
                {row.limitation ? <SmallText>{row.limitation}</SmallText> : null}
            </section>)}</DirectionGrid>
            <SmallText>{evidence.limitation} App membership and ownership are not dependencies or activity.</SmallText>
            {date.olderPolicy ? <SmallText>This scan used an older coverage policy. The newer checks were not verified for this object.</SmallText> : null}
            {date.limited ? <SmallText>The overall scan was limited. Object coverage above describes only the checks recorded for the selected object.</SmallText> : null}
            <SmallText><strong>Next evidence check: </strong>{unresolvedLink && evidence.next.kind === 'references'
                ? <RowButton to={unresolvedLink.href} onClick={unresolvedLink.onClick}>{evidence.next.title}</RowButton>
                : <strong>{evidence.next.title}</strong>}. {evidence.next.detail}</SmallText>
            <CollapsiblePanel appearance="subtle" title="Show dependency coverage details" renderChildrenWhenCollapsed={false}>
                <SmallText>Scan ID: {date.id} · Coverage policy: {date.coveragePolicy ?? 'Not recorded'}</SmallText>
                {evidence.parserWarning ? <SmallText>Recorded parser example: {evidence.parserWarning}</SmallText> : null}
                {evidence.directions.map(row => <section key={row.direction} aria-label={`${evidenceDirectionLabels[row.direction]} coverage details`}>
                    <h3>{evidenceDirectionLabels[row.direction]} coverage details</h3>
                    {row.reasons.length ? <EvidenceList>{row.reasons.map(reason => <li key={reason}>{reason}</li>)}</EvidenceList> :
                        <SmallText>No object-scoped reason recorded for this direction.</SmallText>}
                    {row.catalogs.length ? <><strong>Incomplete sources recorded for this object</strong><EvidenceList>
                        {row.catalogs.map(catalog => <li key={catalog.id}><strong>{catalog.label}: {catalogCoverageLabels[catalog.status]}.</strong>{' '}
                            {catalog.status === 'limited' ? `${catalog.nativeRead} of ${catalog.nativeVisibleTotal} visible entries read. ` : ''}{catalog.detail}
                        </li>)}
                    </EvidenceList></> : null}
                    {row.sourceExamples.length ? <><strong>Examples of source objects to inspect</strong><EvidenceList>
                        {row.sourceExamples.map(source => <li key={source.id}>{onInspectSource ?
                            <RowButton type="button" onClick={() => onInspectSource(source.id)}>{source.name}</RowButton> : source.name} · {source.app}</li>)}
                    </EvidenceList></> : null}
                    {row.unresolvedExamples.length ? <><strong>Unresolved reference examples</strong><EvidenceList>
                        {row.unresolvedExamples.map(reference => <li key={reference.id}>
                            <strong>{reference.sourceName} → {reference.sourcetype?.value ?? reference.targetName}</strong>
                            {reference.sourceLocation && !reference.sourcetype ? ` · ${reference.sourceLocation}` : ''}
                            {reference.reason === 'conflicting_records' ? <SmallText>Conflicting records for this reference.</SmallText> : null}
                            {reference.reason === 'ambiguous_scope' && !reference.navigationTarget && !reference.lookupRead ? <SmallText>Ambiguous target or namespace visibility.</SmallText> : null}
                            {reference.navigationTarget ? <NavigationTargetDetails evidence={reference.navigationTarget} onInspect={onInspectSource} /> : null}
                            {reference.lookupRead ? <LookupReadDetails evidence={reference.lookupRead} onInspect={onInspectSource} /> : null}
                            {reference.sourcetype ? <SourcetypeDetails evidence={reference.sourcetype} /> : <div>
                                {reference.reason !== 'conflicting_records' && isSavedVariableIndexReference(reference)
                                    ? savedVariableIndexNote : reference.evidence}</div>}
                        </li>)}
                    </EvidenceList><SmallText>Shows up to five examples. The graph keeps the original captured references.</SmallText></> : null}
                </section>)}
            </CollapsiblePanel>
        </CardBody>
    </Card>;
}
