import React from 'react';
import CollapsiblePanel from '@splunk/react-ui/CollapsiblePanel';
import { EvidenceList, RowButton, SmallText } from '../AppStyles';
import type { LookupReadEvidence, LookupReadGroup } from '../services/lookupReadEvidence';

const locationLabels = {
    requested_app: 'Requested app',
    exported_elsewhere: 'Exported from another app',
    other_app_local: 'Local to another app',
};

function LookupMatches({ label, group, onInspect }: {
    label: 'Lookup files' | 'Lookup definitions';
    group: LookupReadGroup;
    onInspect?: (id: string) => void;
}): React.ReactElement {
    const total = group.requestedAppCount + group.exportedElsewhereCount + group.otherAppLocalCount;
    const kind = label === 'Lookup files' ? 'lookup file' : 'lookup definition';
    return <section aria-label={label}>
        <SmallText><strong>{label} ({total})</strong></SmallText>
        {!group.applicable ? <SmallText>The recorded name is a lookup definition name, not a CSV filename.</SmallText> : null}
        {group.applicable && total === 0 ? <SmallText>No shared entries of this type were captured for this name.</SmallText> : null}
        {total > 0 ? <>
                <SmallText>{group.requestedAppCount} in the requested app · {group.exportedElsewhereCount} exported elsewhere · {group.otherAppLocalCount} local to other apps</SmallText>
                <EvidenceList>{group.matches.map(match => <li key={match.id}>
                    {onInspect ? <RowButton type="button" onClick={() => onInspect(match.id)} aria-label={`Inspect captured ${kind} ${match.name} in ${match.app}`}>
                        {match.name}</RowButton> : match.name} · {match.app} · {locationLabels[match.location]}
                </li>)}</EvidenceList>
                {group.omittedCount > 0 ? <SmallText>{group.omittedCount} more not shown.</SmallText> : null}
            </> : null}
    </section>;
}

export function LookupReadDetails({ evidence, onInspect }: {
    evidence: LookupReadEvidence;
    onInspect?: (id: string) => void;
}): React.ReactElement {
    return <div style={{ overflowWrap: 'anywhere' }}>
        <SmallText><strong>Requested lookup:</strong> {evidence.requestedName} · <strong>App:</strong> {evidence.requestedApp}</SmallText>
        <SmallText>{evidence.summary}</SmallText>
        {evidence.status !== 'none_captured' ? <CollapsiblePanel appearance="subtle" title="Show captured lookup matches" renderChildrenWhenCollapsed={false}>
            <SmallText>These are saved catalog entries, not confirmed dependencies.</SmallText>
            <LookupMatches label="Lookup files" group={evidence.files} onInspect={onInspect} />
            <LookupMatches label="Lookup definitions" group={evidence.definitions} onInspect={onInspect} />
        </CollapsiblePanel> : null}
    </div>;
}
