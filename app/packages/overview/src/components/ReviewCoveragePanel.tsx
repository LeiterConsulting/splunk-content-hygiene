import React from 'react';
import { RowButton, SmallText, StatusPill, Table, TableScroller } from '../AppStyles';
import { EvidenceCoverageDimension, ReviewCoverage } from '../types';

const areas = [
    ['configuration', 'Object settings'], ['access', 'Access permissions'],
    ['outbound', 'What this object uses'], ['inbound', 'What might use this object'],
] as const;

function CoverageBadge({ area }: { area?: EvidenceCoverageDimension }): React.ReactElement {
    if (!area) { return <span>Not recorded</span>; }
    const labels = { complete: 'Checked within scan limits', partial: 'Partly checked', unavailable: 'Could not check' };
    return <StatusPill $status={area.status === 'complete' ? 'active' : 'unknown'}>
        {labels[area.status]}
    </StatusPill>;
}

export function ReviewCoveragePanel({ current, baseline, onDrillTo, canDrillTo }: {
    current?: ReviewCoverage;
    baseline?: ReviewCoverage;
    onDrillTo: (id: string) => void;
    canDrillTo: (id: string) => boolean;
}): React.ReactElement {
    return <section aria-label="Object-specific evidence coverage">
        <strong>What the scan could check</strong>
        <SmallText>
            The scan checks shared objects and links it can read. It does not see every use at runtime or approve removal.
        </SmallText>
        {!current ? <SmallText>Run a full inventory scan to check this object with the current app version.</SmallText> : null}
        <TableScroller><Table><thead><tr><th scope="col">Evidence area</th><th scope="col">At review</th><th scope="col">Now / investigate</th></tr></thead>
            <tbody>{areas.map(([key, label]) => {
                const area = current?.[key];
                return <tr key={key}><td>{label}</td><td><CoverageBadge area={baseline?.[key]} /></td><td>
                    <CoverageBadge area={area} />
                    {area?.reasons.length ? <ul>{area.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul> : null}
                    {area?.sourceObjectIds.map((id) => <div key={id}><RowButton type="button" disabled={!canDrillTo(id)}
                        aria-label={`Inspect possible reference source ${id}`} onClick={() => onDrillTo(id)}>
                        Inspect possible source: {id}
                    </RowButton></div>)}
                    {area && area.sourceCount > area.sourceObjectIds.length ? <SmallText>
                        {area.sourceCount} possible sources need checking. Shows up to five visible examples, never private objects.
                    </SmallText> : null}
                </td></tr>;
            })}</tbody></Table></TableScroller>
        <SmallText>
            An unclear link only counts against objects it could point to. Shared objects may have users in other apps. Filters do not change these checks.
        </SmallText>
    </section>;
}
