import React, { useState } from 'react';
import { RowButton, SmallText, StackedContent } from '../AppStyles';
import { riskLabels, type AssessedReview, type DecisionRisk } from '../services/decisionRisk';
import { ResultPagination } from './ResultPagination';

export function RiskSummary({ risk }: { risk: DecisionRisk }) {
    const first = risk.callers[0];
    return <>
        <strong>{riskLabels[risk.kind]}</strong>
        {first ? <SmallText>{first.name} · {first.app}{risk.callers.length > 1 ? ` (+${risk.callers.length - 1} more)` : ''}</SmallText> : null}
        <SmallText>{risk.reason}</SmallText>
    </>;
}

export function RiskEvidence({ comparison, canDrillTo, onDrillTo }: {
    comparison: AssessedReview; canDrillTo: (id: string) => boolean; onDrillTo: (id: string) => void;
}) {
    const [page, setPage] = useState(0);
    const { risk, baseline, current } = comparison;
    if (!risk) { return null; }
    const { callers } = risk;
    const selected = Math.min(page, Math.max(0, Math.ceil(callers.length / 5) - 1));
    return <section aria-label="Decision risk" style={{ overflowWrap: 'anywhere' }}>
        <strong>Confirmed eligible · {riskLabels[risk.kind]}</strong>
        <p>{risk.reason}</p>
        <SmallText>Baseline scan: {baseline?.evidence.observedAt || 'Not captured'} · Compared scan: {current?.observedAt || 'Unavailable'}</SmallText>
        <SmallText>Compared with the last captured review evidence, not the date the stage was set. A reference does not prove execution or authorize removal.</SmallText>
        {callers.length > 0 ? <StackedContent>
            {callers.length > 5 ? <ResultPagination page={selected} pageSize={5} total={callers.length} onChange={setPage} /> : null}
            {callers.slice(selected * 5, (selected + 1) * 5).map(caller => <div key={caller.id}>
                <strong>{riskLabels[caller.kind]} · {caller.app}</strong>
                <SmallText>{caller.type} · {caller.relation.replace(/_/g, ' ')} · {caller.location || 'Location not recorded'}</SmallText>
                <RowButton disabled={!canDrillTo(caller.id)} onClick={() => onDrillTo(caller.id)}>Inspect {caller.name}</RowButton>
            </div>)}
        </StackedContent> : null}
    </section>;
}
