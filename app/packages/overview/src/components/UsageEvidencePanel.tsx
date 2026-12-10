import React from 'react';
import { DefinitionList, EvidenceList, InlineNotice, SpacedBlock } from '../AppStyles';
import {
    usageCoverageLabel,
    usageSourceForObject,
    usageValidity,
    EVIDENCE_MAX_AGE_DAYS,
} from '../services/usage';
import { ContentObject, UsageEvidence } from '../types';

interface UsageEvidencePanelProps {
    contentObject: ContentObject;
}

function formatDateTime(value: string | null): string {
    if (!value) {
        return 'Not observed';
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime())
        ? value
        : new Intl.DateTimeFormat('en-US', {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
          }).format(parsed);
}

function formatCoverageBoundary(value: string | null): string {
    return value ? formatDateTime(value) : 'Unknown';
}

function usageNotice(usage: UsageEvidence): string {
    if (usage.observationCount > 0) {
        return `The logs show activity for this object (${usage.observationCount.toLocaleString()} recorded).`;
    }
    if (usage.coverage === 'complete') {
        return 'The logs cover the full period but show no activity for this object. Check with its owner; it may still be in use.';
    }
    return 'No activity was found, but the logs do not cover the full period. Usage is still unknown.';
}

export function UsageEvidencePanel({ contentObject }: UsageEvidencePanelProps): React.ReactElement {
    const supportedSource = usageSourceForObject(contentObject);
    const usage = contentObject.usageEvidence;
    const validity = usageValidity(contentObject);

    if (!supportedSource) {
        return (
            <>
                <strong>Usage evidence</strong>
                <p>
                    The app cannot measure activity directly for this type of object. Check what uses it and ask its owner.
                </p>
            </>
        );
    }

    if (!usage) {
        return (
            <>
                <strong>Usage evidence</strong>
                <p>
                    Activity has not been checked for this object. Open Settings to collect usage evidence.
                </p>
            </>
        );
    }

    return (
        <>
            <strong>Usage evidence</strong>
            <SpacedBlock>
                <InlineNotice>
                    {validity === 'current'
                        ? usageNotice(usage)
                        : `These results are no longer current. Collect usage evidence again after the object changes or when the check is more than ${EVIDENCE_MAX_AGE_DAYS} days old.`}
                </InlineNotice>
            </SpacedBlock>
            <DefinitionList>
                <dt>Evidence source</dt>
                <dd>{usage.sourceLabel}</dd>
                <dt>Days checked</dt>
                <dd>{usage.windowDays} days</dd>
                <dt>Coverage</dt>
                <dd>
                    {usageCoverageLabel(usage.coverage)} ·{' '}
                    {validity === 'current' ? 'Current' : 'Historical'}
                </dd>
                <dt>Last activity found</dt>
                <dd>{formatDateTime(usage.lastObserved)}</dd>
                <dt>Activity records</dt>
                <dd>{usage.observationCount.toLocaleString()}</dd>
                {usage.activityKind === 'saved_search_execution' ? (
                    <>
                        <dt>Completed/successful</dt>
                        <dd>{usage.successfulCount.toLocaleString()}</dd>
                        <dt>Failed</dt>
                        <dd>{usage.failedCount.toLocaleString()}</dd>
                        <dt>Skipped</dt>
                        <dd>{usage.skippedCount.toLocaleString()}</dd>
                    </>
                ) : null}
                <dt>Dates covered by the logs</dt>
                <dd>
                    {formatCoverageBoundary(usage.coverageStart)} through{' '}
                    {formatCoverageBoundary(usage.coverageEnd)}
                </dd>
            </DefinitionList>
            <EvidenceList>
                {usage.evidence.map((item) => (
                    <li key={item}>{item}</li>
                ))}
            </EvidenceList>
        </>
    );
}
