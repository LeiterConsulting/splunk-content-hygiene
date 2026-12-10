import React from 'react';
import { SmallText } from '../AppStyles';
import { sourcetypeNotVerified } from '../services/sourcetypeEvidence';
import type { SourcetypeEvidence } from '../services/sourcetypeEvidence';

export function SourcetypeDetails({ evidence }: { evidence: SourcetypeEvidence }): React.ReactElement {
    return <div style={{ overflowWrap: 'anywhere' }}>
        <SmallText><strong>{sourcetypeNotVerified}</strong></SmallText>
        <SmallText><strong>Recorded selector:</strong> <code>{evidence.field}</code> · <strong>Value:</strong> <code>{evidence.value}</code></SmallText>
        <SmallText><strong>Source location:</strong> {evidence.sourceLocation}</SmallText>
        <SmallText>{evidence.summary}</SmallText>
    </div>;
}
