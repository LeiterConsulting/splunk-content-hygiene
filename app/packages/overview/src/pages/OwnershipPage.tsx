import React, { useState } from 'react';
import {
    ButtonRow,
    Card,
    CardHeader,
    CardTitle,
    FactGrid,
    DetailLayout,
    DetailPanel,
    DetailSection,
    DetailTitle,
    EmptyState,
    FilterBar,
    FilterField,
    Input,
    MetricGrid,
    ProgressBar,
    ProgressTrack,
    RowButton,
    SpacedBlock,
    StyledButton,
    Table,
    TableScroller,
    WorkspaceHeader,
    WorkspaceNavigation,
} from '../AppStyles';
import { ResultPagination } from '../components/ResultPagination';
import { PageHeader } from '../components/PageHeader';
import { ReviewStageBadge } from '../components/ReviewStageBadge';
import { StatusBadge } from '../components/StatusBadge';
import { SummaryMetric } from '../components/SummaryMetric';
import { useSelectionFocus } from '../components/useSelectionFocus';
import { ExportMenu } from '../components/ExportMenu';
import { ContentObject, InventorySnapshot, ReviewRecord } from '../types';
import { downloadCsv } from '../utils/downloadCsv';
import { downloadJson } from '../utils/downloadJson';
import { navigateToView } from '../utils/navigation';

const numberFormatter = new Intl.NumberFormat('en-US');

interface OwnershipPageProps {
    snapshot: InventorySnapshot | null;
    isLoading: boolean;
    reviews: ReviewRecord[];
}

function exportOwnershipWorksheet(
    objects: ContentObject[],
    reviewByObject: Map<string, ReviewRecord>,
): void {
    downloadCsv(
        'content-hygiene-ownership-review.csv',
        [
            'Object ID',
            'Name',
            'Type',
            'App',
            'Current owner',
            'Sharing',
            'Status',
            'Review stage',
            'Review assignee',
            'Suggested reviewer',
        ],
        objects.map((contentObject) => [
            contentObject.objectId,
            contentObject.name,
            contentObject.objectType,
            contentObject.app,
            contentObject.owner,
            contentObject.sharing,
            contentObject.healthStatus,
            reviewByObject.get(contentObject.objectId)?.stage ?? '',
            reviewByObject.get(contentObject.objectId)?.assignedTo ?? '',
            '',
        ]),
    );
}

function objectsForOwner(owner: string, objects: ContentObject[]): ContentObject[] {
    if (owner === 'App/global scope') {
        return objects.filter(
            (contentObject) =>
                !contentObject.owner &&
                (contentObject.sharing === 'app' || contentObject.sharing === 'global'),
        );
    }
    if (owner === 'Unowned') {
        return objects.filter(
            (contentObject) => !contentObject.owner && contentObject.sharing === 'user',
        );
    }
    if (owner === 'Ownership metadata unavailable') {
        return objects.filter(
            (contentObject) =>
                !contentObject.owner &&
                contentObject.sharing !== 'app' &&
                contentObject.sharing !== 'global' &&
                contentObject.sharing !== 'user',
        );
    }
    return objects.filter((contentObject) => contentObject.owner === owner);
}

function ownershipEmptyTitle(isLoading: boolean, ownerCount: number): string {
    if (isLoading) {
        return 'Loading live ownership data…';
    }
    return ownerCount === 0
        ? 'No live ownership data is cached'
        : 'No owners match the current search';
}

function ownerInterpretation(
    owner: string,
    status: 'active' | 'disabled' | 'missing' | 'shared' | 'unknown',
): string {
    if (status === 'shared') {
        return 'These objects are owned by their app or shared globally in Splunk. They are not treated as missing-owner findings.';
    }
    if (owner === 'Unowned') {
        return 'These user-scoped objects have no named individual in their cached ACL metadata. Export the worksheet to assign reviewers.';
    }
    if (status === 'unknown') {
        return 'Splunk did not expose owner or sharing metadata for these objects. They are disclosed separately and are not asserted as ownership gaps.';
    }
    if (status === 'active') {
        return 'This account is active. Object health remains unknown until live analysis produces evidence.';
    }
    return 'This account is disabled or absent from the collected user records. Assign an administrative reviewer.';
}

export function OwnershipPage({
    snapshot,
    isLoading,
    reviews,
}: OwnershipPageProps): React.ReactElement {
    const [query, setQuery] = useState('');
    const [selectedOwner, setSelectedOwner] = useState('');
    const [ownerPage, setOwnerPage] = useState(0);
    const [objectPage, setObjectPage] = useState(0);
    const [gapPage, setGapPage] = useState(0);
    const objects = snapshot?.objects ?? [];
    const reviewByObject = new Map(reviews.map((review) => [review.objectId, review]));
    const ownerSummaries = snapshot?.owners ?? [];
    const unownedObjects = objects.filter(
        (contentObject) => contentObject.owner === null && contentObject.sharing === 'user',
    );
    const sharedScopeObjects = objects.filter(
        (contentObject) =>
            contentObject.owner === null &&
            (contentObject.sharing === 'app' || contentObject.sharing === 'global'),
    );
    const unknownScopeObjects = objects.filter(
        (contentObject) =>
            contentObject.owner === null &&
            contentObject.sharing !== 'user' &&
            contentObject.sharing !== 'app' &&
            contentObject.sharing !== 'global',
    );
    const accountableObjects = objects.filter(
        (contentObject) =>
            Boolean(contentObject.owner) ||
            contentObject.sharing === 'app' ||
            contentObject.sharing === 'global',
    ).length;
    const coverage =
        objects.length === 0 ? 0 : Math.round((accountableObjects / objects.length) * 1000) / 10;
    const activeOwnersWithContent = ownerSummaries.filter(
        (summary) => summary.status === 'active' && summary.objectCount > 0,
    ).length;
    const disabledOwnerObjects = ownerSummaries
        .filter((summary) => summary.status === 'disabled')
        .reduce((total, summary) => total + summary.objectCount, 0);
    const normalizedQuery = query.trim().toLowerCase();
    const filteredOwners = ownerSummaries.filter((summary) =>
        summary.owner.toLowerCase().includes(normalizedQuery),
    );
    const selected = ownerSummaries.find((summary) => summary.owner === selectedOwner);
    const { detailTitle, listTitle } = useSelectionFocus(selected?.owner);
    const selectedObjects = selected ? objectsForOwner(selected.owner, objects) : [];

    const currentOwnerPage = Math.min(
        ownerPage,
        Math.max(0, Math.ceil(filteredOwners.length / 25) - 1),
    );
    const currentObjectPage = Math.min(
        objectPage,
        Math.max(0, Math.ceil(selectedObjects.length / 25) - 1),
    );
    const currentGapPage = Math.min(
        gapPage,
        Math.max(0, Math.ceil(unownedObjects.length / 25) - 1),
    );
    return (
        <>
            <PageHeader
                title="Ownership"
                subtitle="See who owns the objects found by the scan and which owners need checking. Export the list to follow up."
                actions={
                    <ButtonRow>
                        <ExportMenu label="Export ownership" disabled={!objects.length} items={[
                            { label: 'Full ownership CSV', onClick: () => exportOwnershipWorksheet(objects, reviewByObject) },
                            { label: 'Full ownership JSON', onClick: () =>
                                downloadJson('content-hygiene-ownership-report.json', {
                                    exportedAt: new Date().toISOString(),
                                    scanId: snapshot?.scan.scanId ?? null,
                                    owners: ownerSummaries,
                                    objects: objects.map((contentObject) => ({
                                        ...contentObject,
                                        review: reviewByObject.get(contentObject.objectId) ?? null,
                                    })),
                                })
                            },
                        ]} />
                    </ButtonRow>
                }
            />

            <div hidden={Boolean(selected)}><MetricGrid aria-label="Ownership summary">
                <SummaryMetric
                    label="Active named owners"
                    value={snapshot ? numberFormatter.format(activeOwnersWithContent) : '—'}
                    hint="Active accounts named as owners in the scan"
                    accent="positive"
                />
                <SummaryMetric
                    label="Ownership gaps"
                    value={snapshot ? numberFormatter.format(unownedObjects.length) : '—'}
                    hint="User-owned objects whose owner could not be found"
                    accent="negative"
                />
                <SummaryMetric
                    label="Disabled-owner objects"
                    value={snapshot ? numberFormatter.format(disabledOwnerObjects) : '—'}
                    hint="Objects whose owner’s account is disabled"
                    accent="warning"
                />
                <SummaryMetric
                    label="Shared objects"
                    value={snapshot ? numberFormatter.format(sharedScopeObjects.length) : '—'}
                    hint="Objects shared within an app or across apps"
                    accent="warning"
                />
                <SummaryMetric
                    label="Ownership coverage"
                    value={snapshot ? `${coverage}%` : '—'}
                    hint="Objects with a named owner or explicit shared scope"
                    accent="info"
                />
                <SummaryMetric
                    label="Ownership unknown"
                    value={snapshot ? numberFormatter.format(unknownScopeObjects.length) : '—'}
                    hint="The scan could not tell who owns these or how they are shared"
                    accent="info"
                />
            </MetricGrid>

            <FilterBar aria-label="Ownership filters" onSubmit={(event) => event.preventDefault()}>
                <FilterField>
                    Search owners
                    <Input
                        type="search"
                        value={query}
                        placeholder="Owner name"
                        onChange={(event) => setQuery(event.currentTarget.value)}
                    />
                </FilterField>
                <StyledButton type="button" onClick={() => setQuery('')}>
                    Clear filter
                </StyledButton>
            </FilterBar>
            </div>

            <DetailLayout>
                <div hidden={Boolean(selected)}>
                    <Card>
                        <CardHeader>
                            <CardTitle ref={listTitle} tabIndex={-1}>Live ownership inventory</CardTitle>
                            <ResultPagination
                                page={currentOwnerPage}
                                pageSize={25}
                                total={filteredOwners.length}
                                onChange={setOwnerPage}
                            />
                        </CardHeader>
                        {filteredOwners.length === 0 ? (
                            <EmptyState>
                                <div>
                                    <strong>
                                        {ownershipEmptyTitle(isLoading, ownerSummaries.length)}
                                    </strong>
                                    <p>
                                        {ownerSummaries.length === 0
                                            ? 'Run an inventory scan from Settings to see owners here.'
                                            : 'Clear the search to show all cached owners.'}
                                    </p>
                                </div>
                            </EmptyState>
                        ) : (
                            <TableScroller>
                                <Table>
                                    <thead>
                                        <tr>
                                            <th scope="col">Owner</th>
                                            <th scope="col">Account status</th>
                                            <th scope="col">Objects</th>
                                            <th scope="col">Needs review</th>
                                            <th scope="col">Known-active share</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredOwners
                                            .slice(
                                                currentOwnerPage * 25,
                                                currentOwnerPage * 25 + 25,
                                            )
                                            .map((summary) => {
                                                const activePercent =
                                                    summary.objectCount === 0
                                                        ? 0
                                                        : Math.round(
                                                              (summary.activeCount /
                                                                  summary.objectCount) *
                                                                  100,
                                                          );
                                                return (
                                                    <tr key={summary.owner}>
                                                        <td>
                                                            <RowButton
                                                                type="button"
                                                                onClick={() => {
                                                                    setSelectedOwner(summary.owner);
                                                                    setObjectPage(0);
                                                                }}
                                                            >
                                                                {summary.owner}
                                                            </RowButton>
                                                        </td>
                                                        <td>{summary.status}</td>
                                                        <td>
                                                            {numberFormatter.format(
                                                                summary.objectCount,
                                                            )}
                                                        </td>
                                                        <td>
                                                            {numberFormatter.format(
                                                                summary.reviewCount,
                                                            )}
                                                        </td>
                                                        <td>
                                                            <ProgressTrack
                                                                role="progressbar"
                                                                aria-valuenow={activePercent}
                                                                aria-valuemin={0}
                                                                aria-valuemax={100}
                                                                aria-label={`${activePercent}% known active`}
                                                            >
                                                                <ProgressBar
                                                                    $percent={activePercent}
                                                                />
                                                            </ProgressTrack>
                                                            <span>{activePercent}%</span>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                    </tbody>
                                </Table>
                            </TableScroller>
                        )}
                    </Card>

                    <SpacedBlock>
                        <Card>
                            <CardHeader>
                                <CardTitle>Objects whose owner could not be found</CardTitle>
                                <ResultPagination
                                    page={currentGapPage}
                                    pageSize={25}
                                    total={unownedObjects.length}
                                    onChange={setGapPage}
                                />
                            </CardHeader>
                            {unownedObjects.length === 0 ? (
                                <EmptyState>
                                    The scan did not flag any missing owners for user-owned objects.
                                </EmptyState>
                            ) : (
                                <TableScroller>
                                    <Table>
                                        <thead>
                                            <tr>
                                                <th scope="col">Object</th>
                                                <th scope="col">App</th>
                                                <th scope="col">Type</th>
                                                <th scope="col">Status</th>
                                                <th scope="col">Review</th>
                                                <th scope="col">Investigate</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {unownedObjects
                                                .slice(
                                                    currentGapPage * 25,
                                                    currentGapPage * 25 + 25,
                                                )
                                                .map((contentObject) => (
                                                    <tr key={contentObject.objectId}>
                                                        <td>
                                                            <RowButton
                                                                type="button"
                                                                onClick={() =>
                                                                    navigateToView('candidates', {
                                                                        object: contentObject.objectId,
                                                                    })
                                                                }
                                                            >
                                                                {contentObject.name}
                                                            </RowButton>
                                                        </td>
                                                        <td>{contentObject.app}</td>
                                                        <td>
                                                            {reviewByObject.has(
                                                                contentObject.objectId,
                                                            ) ? (
                                                                <ReviewStageBadge
                                                                    stage={
                                                                        reviewByObject.get(
                                                                            contentObject.objectId,
                                                                        )!.stage
                                                                    }
                                                                />
                                                            ) : (
                                                                '—'
                                                            )}
                                                        </td>
                                                        <td>
                                                            <StyledButton
                                                                type="button"
                                                                onClick={() =>
                                                                    navigateToView('dependencies', {
                                                                        object: contentObject.objectId,
                                                                        scan: snapshot?.scan.scanId,
                                                                    })
                                                                }
                                                            >
                                                                Dependencies
                                                            </StyledButton>
                                                        </td>
                                                        <td>{contentObject.objectType}</td>
                                                        <td>
                                                            <StatusBadge
                                                                status={contentObject.healthStatus}
                                                            />
                                                        </td>
                                                    </tr>
                                                ))}
                                        </tbody>
                                    </Table>
                                </TableScroller>
                            )}
                        </Card>
                    </SpacedBlock>
                </div>

                {selected ? (
                    <div data-investigation-workspace>
                    <WorkspaceNavigation aria-label="Ownership navigation">
                        <StyledButton onClick={() => setSelectedOwner('')}>Back to ownership inventory</StyledButton>
                    </WorkspaceNavigation>
                    <DetailPanel aria-label={`Ownership details for ${selected.owner}`}>
                        <WorkspaceHeader><div>
                            <DetailTitle ref={detailTitle} tabIndex={-1}>{selected.owner}</DetailTitle>
                            <strong>Account status: {selected.status}</strong>
                        </div><StyledButton disabled={!selectedObjects.length} onClick={() => exportOwnershipWorksheet(selectedObjects, reviewByObject)}>Export this owner CSV</StyledButton></WorkspaceHeader>
                        <DetailSection>
                            <FactGrid>
                                <dt>Total objects</dt>
                                <dd>{numberFormatter.format(selected.objectCount)}</dd>
                                <dt>Known active</dt>
                                <dd>{numberFormatter.format(selected.activeCount)}</dd>
                                <dt>Needs review</dt>
                                <dd>{numberFormatter.format(selected.reviewCount)}</dd>
                                <dt>Without named owner</dt>
                                <dd>{numberFormatter.format(selected.unownedCount)}</dd>
                            </FactGrid>
                        </DetailSection>
                        <DetailSection>
                            <strong>What to check</strong>
                            <p>{ownerInterpretation(selected.owner, selected.status)}</p>
                        </DetailSection>
                        <DetailSection>
                            <strong>
                                Objects linked to this owner (
                                {numberFormatter.format(selectedObjects.length)})
                            </strong>
                            <ResultPagination
                                page={currentObjectPage}
                                pageSize={25}
                                total={selectedObjects.length}
                                onChange={setObjectPage}
                            />
                            {selectedObjects.length === 0 ? (
                                <p>The scan did not link any objects to this owner.</p>
                            ) : (
                                <TableScroller>
                                    <Table>
                                        <thead>
                                            <tr>
                                                <th scope="col">Object</th>
                                                <th scope="col">Status</th>
                                                <th scope="col">Review</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {selectedObjects
                                                .slice(
                                                    currentObjectPage * 25,
                                                    currentObjectPage * 25 + 25,
                                                )
                                                .map((contentObject) => (
                                                    <tr key={contentObject.objectId}>
                                                        <td>
                                                            <RowButton
                                                                type="button"
                                                                onClick={() =>
                                                                    navigateToView('dependencies', {
                                                                        object: contentObject.objectId,
                                                                        scan: snapshot?.scan.scanId,
                                                                    })
                                                                }
                                                            >
                                                                {contentObject.name}
                                                            </RowButton>
                                                        </td>
                                                        <td>
                                                            <StatusBadge
                                                                status={contentObject.healthStatus}
                                                            />
                                                        </td>
                                                        <td>
                                                            {reviewByObject.has(
                                                                contentObject.objectId,
                                                            ) ? (
                                                                <ReviewStageBadge
                                                                    stage={
                                                                        reviewByObject.get(
                                                                            contentObject.objectId,
                                                                        )!.stage
                                                                    }
                                                                />
                                                            ) : (
                                                                '—'
                                                            )}
                                                        </td>
                                                    </tr>
                                                ))}
                                        </tbody>
                                    </Table>
                                </TableScroller>
                            )}
                            {selectedObjects.length > 50 ? (
                                <p>
                                    Export the selected ownership CSV for all{' '}
                                    {numberFormatter.format(selectedObjects.length)} objects.
                                </p>
                            ) : null}
                        </DetailSection>
                    </DetailPanel>
                    </div>
                ) : null}
            </DetailLayout>
        </>
    );
}
