import React, { lazy, Suspense, useState } from 'react';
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
    MetricGrid,
    RowButton,
    Select,
    SmallText,
    StackedContent,
    StyledButton,
    Table,
    TableScroller,
    TwoColumnGrid,
} from '../AppStyles';
import { SummaryMetric } from './SummaryMetric';
import { ResultPagination } from './ResultPagination';
import { RemovalImpactAnalysis, RemovalImpactLevel } from '../services/removalImpact';
import { ContentObject, InventoryClient, ObjectUsageScope } from '../types';
import { PathContextDetails } from './PathContextDetails';
import { PATH_CONTEXT_LABELS } from '../services/pathContext';
import { useSelectionFocus } from './useSelectionFocus';
import { AlternativePathPanel } from './AlternativePathPanel';
import { DependencyIndex } from '../services/dependencyGraph';
import { ObjectDependencyEvidence } from '../services/objectDependencyEvidence';
import { DependencyEvidence, UnresolvedReferenceLink, UnresolvedReasonLink } from './DependencyEvidence';
import { objectUsageType } from '../services/objectUsage';

const ObjectUsagePanel = lazy(() => import('./ObjectUsagePanel').then(module => ({ default: module.ObjectUsagePanel })));
const EntitlementsPanel = lazy(() => import('./EntitlementsPanel').then(module => ({ default: module.EntitlementsPanel })));
const DownstreamUsagePanel = lazy(() => import('./DownstreamUsagePanel').then(module => ({ default: module.DownstreamUsagePanel })));

function DownstreamUsage({ scope, index, analysis, read, onDrillTo }: { scope: ObjectUsageScope; index: DependencyIndex;
    analysis: RemovalImpactAnalysis; read: NonNullable<InventoryClient['readDownstreamUsage']>; onDrillTo: (id: string) => void;
}): React.ReactElement {
    const [open, setOpen] = useState(false);
    return <Card><CardHeader><StyledButton type="button" aria-expanded={open} onClick={() => setOpen(value => !value)}>Observed downstream usage</StyledButton></CardHeader>
        {open ? <Suspense fallback={<SmallText role="status">Opening downstream activity…</SmallText>}>
            <DownstreamUsagePanel scope={scope} index={index} analysis={analysis} read={read} onDrillTo={onDrillTo} />
        </Suspense> : null}
    </Card>;
}

function DirectUsage({ scope, read }: { scope: ObjectUsageScope; read: NonNullable<InventoryClient['readObjectUsage']> }): React.ReactElement {
    const [open, setOpen] = useState(false);
    return <Card><CardHeader><StyledButton type="button" aria-expanded={open} onClick={() => setOpen(value => !value)}>Who uses this?</StyledButton></CardHeader>
        {open ? <Suspense fallback={<SmallText role="status">Opening activity controls…</SmallText>}>
            <ObjectUsagePanel scope={scope} read={read} />
        </Suspense> : null}
    </Card>;
}

function AccessUsage({ scope, read }: { scope: ObjectUsageScope; read: NonNullable<InventoryClient['readEntitlements']> }): React.ReactElement {
    const [open, setOpen] = useState(false);
    return <Card><CardHeader><StyledButton type="button" aria-expanded={open} onClick={() => setOpen(value => !value)}>Access &amp; Entitlements</StyledButton>
        <SmallText>Compare current read access with observed activity.</SmallText></CardHeader>
        {open ? <Suspense fallback={<SmallText role="status">Opening access controls…</SmallText>}>
            <EntitlementsPanel scope={scope} read={read} />
        </Suspense> : null}
    </Card>;
}

interface RemovalImpactPanelProps {
    index?: DependencyIndex;
    selected: ContentObject;
    analysis: RemovalImpactAnalysis;
    dependencyEvidence?: ObjectDependencyEvidence;
    objectUsageScope?: ObjectUsageScope;
    readObjectUsage?: InventoryClient['readObjectUsage'];
    readEntitlements?: InventoryClient['readEntitlements'];
    readDownstreamUsage?: InventoryClient['readDownstreamUsage'];
    onInspectEvidenceSource?: (objectId: string) => void;
    unresolvedLink?: UnresolvedReferenceLink;
    reasonLink?: UnresolvedReasonLink;
    depth: number;
    onDepthChange: (depth: number) => void;
    onDrillTo: (objectId: string) => void;
}

const impactAccent: Record<RemovalImpactLevel, 'positive' | 'warning' | 'negative' | 'neutral'> = {
    critical: 'negative',
    high: 'negative',
    medium: 'warning',
    low: 'positive',
    unknown: 'neutral',
};

function plural(value: number, singular: string, pluralValue = `${singular}s`): string {
    return value === 1 ? singular : pluralValue;
}

function impactLabel(level: RemovalImpactLevel): string {
    return level === 'unknown' ? 'Unknown' : `${level.charAt(0).toUpperCase()}${level.slice(1)}`;
}

export function RemovalImpactPanel({
    index,
    selected,
    analysis,
    dependencyEvidence,
    objectUsageScope,
    readObjectUsage,
    readEntitlements,
    readDownstreamUsage,
    onInspectEvidenceSource,
    unresolvedLink,
    reasonLink,
    depth,
    onDepthChange,
    onDrillTo,
}: RemovalImpactPanelProps): React.ReactElement {
    const [page, setPage] = useState(0);
    const [contextId, setContextId] = useState('');
    const contextItem = analysis.affectedObjects.find(item => item.objectId === contextId);
    // Preserve the whole result header/paginator when closing the witness.
    const { detailTitle, listTitle } = useSelectionFocus(contextItem?.objectId, true);
    const currentPage = Math.min(
        page,
        Math.max(0, Math.ceil(analysis.affectedObjects.length / 25) - 1),
    );
    const affectedPage = analysis.affectedObjects.slice(currentPage * 25, currentPage * 25 + 25);
    const nextBlockingStep = analysis.removalPlan.find((step) => step.blocking);
    return (
        <StackedContent>
            <Card>
                <CardHeader>
                    <div>
                        <CardTitle>Impact of removal</CardTitle>
                        <SmallText>
                            Checking <strong>{selected.name}</strong> · {selected.app}. Relationship filters do not limit this check.
                        </SmallText>
                    </div>
                    <FilterField>
                        How far to follow links
                        <Select
                            value={depth}
                            onChange={(event) => onDepthChange(Number(event.currentTarget.value))}
                        >
                            <option value={1}>Direct links only</option>
                            <option value={2}>Up to 2 links away</option>
                            <option value={3}>Up to 3 links away</option>
                            <option value={5}>Up to 5 links away</option>
                        </Select>
                    </FilterField>
                </CardHeader>
                <CardBody>
                    <InlineNotice>
                        <strong>{analysis.readinessLabel}.</strong> {analysis.summary}
                    </InlineNotice>
                    {nextBlockingStep?.phase === 'validate' && dependencyEvidence && analysis.truncated ? <SmallText>
                        <strong>Check next: </strong>The impact traversal reached a depth or work limit. Inspect individual branches; the direct evidence below does not establish the full impact.
                    </SmallText> : null}
                    {nextBlockingStep?.phase === 'validate' && dependencyEvidence && !analysis.truncated ? <SmallText>
                        <strong>Check next: </strong>{dependencyEvidence.next.title}. This evidence check does not change the removal blocker.
                    </SmallText> : null}
                    {nextBlockingStep && (nextBlockingStep.phase !== 'validate' || !dependencyEvidence) ? (
                        <SmallText><strong>Check next: </strong>{nextBlockingStep.title}</SmallText>
                    ) : null}
                    {analysis.policyAffectedCount > 0 ? <InlineNotice>Check app-wide protection for {analysis.policyAffectedCount} affected objects before planning cleanup. This is separate from impact scores and individual decisions.</InlineNotice> : null}
                    <MetricGrid>
                        <SummaryMetric
                            label="Impact level"
                            value={impactLabel(analysis.impactLevel)}
                            hint={`Impact score: ${
                                analysis.impactScore === null
                                    ? 'unknown'
                                    : `${analysis.impactScore}/100`
                            }`}
                            accent={impactAccent[analysis.impactLevel]}
                        />
                        <SummaryMetric
                            label="Objects linked directly"
                            value={analysis.directDependents.length.toLocaleString()}
                            hint={`Includes ${analysis.directDependents.filter((item) => item.conditional).length} possible links that need checking`}
                            accent={analysis.directDependents.length > 0 ? 'negative' : 'positive'}
                        />
                        <SummaryMetric
                            label="Objects linked indirectly"
                            value={analysis.indirectDependents.length.toLocaleString()}
                            hint={`Follows up to ${analysis.maxDepth} links in a chain`}
                            accent={analysis.indirectDependents.length > 0 ? 'warning' : 'positive'}
                        />
                        <SummaryMetric
                            label="Affected apps"
                            value={analysis.affectedAppCount.toLocaleString()}
                            hint="Apps with objects that could be affected"
                            accent={analysis.affectedAppCount > 1 ? 'warning' : 'neutral'}
                        />
                        <SummaryMetric
                            label="Usage evidence"
                            value={analysis.usageAssessment.label}
                            hint={analysis.usageAssessment.detail}
                            accent={analysis.usageAssessment.state === 'no_observations_complete' ? 'neutral' : 'warning'}
                        />
                    </MetricGrid>
                    <p><strong>Activity check:</strong> {analysis.usageAssessment.next}</p>
                    <DefinitionList>
                        <dt>Protected objects that could be affected</dt>
                        <dd>{analysis.protectedAffectedCount}</dd>
                        <dt>References that could not be matched</dt>
                        <dd>{analysis.unresolvedAffectedCount}</dd>
                        <dt>Check limits</dt>
                        <dd>
                            {analysis.truncated
                                ? `Stopped at the ${analysis.maxDepth}-link depth or object limit`
                                : `Checked recorded paths up to ${analysis.maxDepth} links away`}
                        </dd>
                    </DefinitionList>
                </CardBody>
            </Card>
            {objectUsageScope && readObjectUsage && objectUsageType(selected) ?
                <DirectUsage key={JSON.stringify([objectUsageScope.scanId, selected.objectId, selected.updated])}
                    scope={objectUsageScope} read={readObjectUsage} /> : null}
            {objectUsageScope && readEntitlements && objectUsageType(selected) ?
                <AccessUsage key={JSON.stringify(['access', objectUsageScope.scanId, selected.objectId, selected.updated])}
                    scope={objectUsageScope} read={readEntitlements} /> : null}
            {objectUsageScope && readDownstreamUsage && index && analysis.affectedObjects.length ?
                <DownstreamUsage key={JSON.stringify([objectUsageScope.scanId, selected.objectId, analysis.maxDepth])}
                    scope={objectUsageScope} index={index} analysis={analysis} read={readDownstreamUsage} onDrillTo={onDrillTo} /> : null}
            {dependencyEvidence ? <DependencyEvidence evidence={dependencyEvidence} onInspectSource={onInspectEvidenceSource}
                unresolvedLink={unresolvedLink} reasonLink={reasonLink} /> : null}

            {contextItem ? <Card aria-label="Selected impact witness context" data-investigation-workspace>
                <CardHeader>
                    <CardTitle ref={detailTitle} tabIndex={-1}>Witness context for {contextItem.name}</CardTitle>
                    <StyledButton onClick={() => setContextId('')}>Close witness context</StyledButton>
                </CardHeader>
                <CardBody>
                    <SmallText>{contextItem.pathNames.join(' → ')}</SmallText>
                    <PathContextDetails key={`${analysis.selectedObjectId}:${contextItem.objectId}`} context={contextItem.pathContext} defaultOpen />
                    {index ? <AlternativePathPanel index={index} sourceId={contextItem.objectId} targetId={analysis.selectedObjectId} baselineEdgeIds={contextItem.pathEdgeIds} onInspect={onDrillTo} /> : null}
                </CardBody>
            </Card> : null}
            {analysis.affectedObjects.length > 0 ? (
                <Card data-investigation-workspace>
                    <CardHeader>
                        <CardTitle ref={listTitle} tabIndex={-1}>
                            {analysis.affectedObjects.length} known affected{' '}
                            {plural(analysis.affectedObjects.length, 'object')}
                        </CardTitle>
                        <ResultPagination
                            page={currentPage}
                            pageSize={25}
                            total={analysis.affectedObjects.length}
                            onChange={setPage}
                        />
                    </CardHeader>
                    <TableScroller>
                        <Table>
                            <thead>
                                <tr>
                                    <th scope="col">Affected object</th>
                                    <th scope="col">Impact</th>
                                    <th scope="col">Path to selected object</th>
                                    <th scope="col">Likely outcome</th>
                                    <th scope="col">Evidence</th>
                                </tr>
                            </thead>
                            <tbody>
                                {affectedPage.map((affected) => (
                                    <tr key={affected.objectId}>
                                        <td>
                                            <RowButton
                                                type="button"
                                                onClick={() => onDrillTo(affected.objectId)}
                                                disabled={!affected.resolved}
                                            >
                                                {affected.name}
                                            </RowButton>
                                            <div>
                                                {affected.objectType} · {affected.app}
                                            </div>
                                        </td>
                                        <td>
                                            {affected.direct ? 'Direct' : `${affected.depth} hops`}
                                            <div>{affected.confidence} confidence</div>
                                            {affected.conditional ? <SmallText>Potential implicit path</SmallText> : null}
                                        </td>
                                        <td>{affected.pathNames.join(' → ')}
                                            <SmallText>{PATH_CONTEXT_LABELS[affected.pathContext.status]}</SmallText>
                                            <RowButton aria-label={`Inspect witness context for ${affected.name}`} onClick={() => setContextId(affected.objectId)}>Inspect witness context</RowButton>
                                        </td>
                                        <td>{affected.likelyOutcome}</td>
                                        <td>
                                            {affected.evidence}
                                            {affected.sourceLocation
                                                ? ` [${affected.sourceLocation}]`
                                                : ''}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    </TableScroller>
                </Card>
            ) : (
                <Card>
                    <CardBody>
                        <InlineNotice>
                            The scan found no affected objects within these limits. That does not mean there is no impact. Follow the checks below.
                        </InlineNotice>
                    </CardBody>
                </Card>
            )}

            <TwoColumnGrid>
                <Card>
                    <CardHeader>
                        <CardTitle>What could happen</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <EvidenceList>
                            {analysis.potentialConsequences.map((consequence) => (
                                <li key={consequence}>{consequence}</li>
                            ))}
                        </EvidenceList>
                    </CardBody>
                </Card>
                <Card>
                    <CardHeader>
                        <CardTitle>What this check could miss</CardTitle>
                    </CardHeader>
                    <CardBody>
                        <EvidenceList>
                            {analysis.caveats.map((caveat) => (
                                <li key={caveat}>{caveat}</li>
                            ))}
                        </EvidenceList>
                    </CardBody>
                </Card>
            </TwoColumnGrid>

            <Card>
                <CardHeader>
                    <CardTitle>Checklist before and after removal</CardTitle>
                </CardHeader>
                <CardBody>
                    <EvidenceList as="ol">
                        {analysis.removalPlan.map((step) => (
                            <li key={step.sequence}>
                                <strong>{step.title}</strong>
                                <div>{step.detail}</div>
                                <SmallText>
                                    {step.blocking
                                        ? 'Blocking prerequisite'
                                        : 'Required change-control evidence'}
                                </SmallText>
                                {step.objectIds.length > 0 ? (
                                    <ButtonRow>
                                        {step.objectIds.slice(0, 8).map((objectId) => {
                                            const affected = analysis.affectedObjects.find(
                                                (item) => item.objectId === objectId,
                                            );
                                            return affected?.resolved ? (
                                                <StyledButton
                                                    key={objectId}
                                                    type="button"
                                                    onClick={() => onDrillTo(objectId)}
                                                >
                                                    Inspect {affected.name}
                                                </StyledButton>
                                            ) : null;
                                        })}
                                    </ButtonRow>
                                ) : null}
                            </li>
                        ))}
                    </EvidenceList>
                </CardBody>
            </Card>

            {analysis.dependencyFollowUps.length > 0 ? (
                <Card>
                    <CardHeader>
                            <CardTitle>Linked objects to reassess after removal</CardTitle>
                    </CardHeader>
                    <TableScroller>
                        <Table>
                            <thead>
                                <tr>
                                    <th scope="col">Linked object</th>
                                    <th scope="col">Relationship</th>
                                    <th scope="col">Configured / potential consumers</th>
                                    <th scope="col">Follow-up</th>
                                    <th scope="col">Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {analysis.dependencyFollowUps.map((followUp) => (
                                    <tr key={`${followUp.objectId}-${followUp.relation}`}>
                                        <td>
                                            {followUp.name}
                                            <div>
                                                {followUp.objectType} · {followUp.app}
                                            </div>
                                        </td>
                                        <td>
                                            {followUp.relation === 'belongs_to' ? 'App membership — not usage' : followUp.relation}
                                            <div>{followUp.confidence} confidence</div>
                                        </td>
                                        <td>{followUp.knownDependentCount} configured<SmallText>{followUp.potentialDependentCount} potential</SmallText></td>
                                        <td>{followUp.recommendation}</td>
                                        <td>
                                            <StyledButton
                                                type="button"
                                                disabled={
                                                    !analysis.affectedObjects.some(
                                                        ({ objectId }) =>
                                                            objectId === followUp.objectId,
                                                    ) && followUp.objectId.startsWith('missing::')
                                                }
                                                onClick={() => onDrillTo(followUp.objectId)}
                                            >
                                                Inspect dependency
                                            </StyledButton>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </Table>
                    </TableScroller>
                </Card>
            ) : null}
        </StackedContent>
    );
}
