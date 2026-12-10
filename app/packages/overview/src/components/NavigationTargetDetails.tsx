import React from 'react';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import { EvidenceList, RowButton, SmallText } from '../AppStyles';
import type { NavigationTargetEvidence } from '../services/navigationTargetEvidence';

export function NavigationTargetDetails({ evidence, onInspect }: {
    evidence: NavigationTargetEvidence;
    onInspect?: (id: string) => void;
}): React.ReactElement {
    return <div style={{ overflowWrap: 'anywhere' }}>
        <SmallText><strong>Requested view:</strong> {evidence.requestedView} · <strong>App:</strong> {evidence.requestedApp}</SmallText>
        <SmallText>{evidence.summary}</SmallText>
        {evidence.matches.length > 0 ? <CollapsiblePanel appearance="subtle" title="Show captured view matches" renderChildrenWhenCollapsed={false}>
            <SmallText>{evidence.inAppCount} in the requested app · {evidence.exportedElsewhereCount} exported elsewhere. These are saved catalog entries, not verified route targets.</SmallText>
            <EvidenceList>{evidence.matches.map(match => <li key={match.id}>
                {onInspect ? <RowButton type="button" onClick={() => onInspect(match.id)} aria-label={`Inspect captured view ${match.name} in ${match.app}`}>
                    {match.name}</RowButton> : match.name} · {match.app} · {match.location === 'requested_app' ? 'Requested app' : 'Exported from another app'}
            </li>)}</EvidenceList>
            {evidence.omittedCount > 0 ? <SmallText>{evidence.omittedCount} more matches not shown.</SmallText> : null}
        </CollapsiblePanel> : null}
    </div>;
}
