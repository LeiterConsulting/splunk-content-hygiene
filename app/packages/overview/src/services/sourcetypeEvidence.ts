import type { DependencyEdge } from '../types';

export const sourcetypeNotVerified = 'Sourcetype not verified in this scan';
const literalTarget = /^missing::sourcetype::[A-Za-z0-9][A-Za-z0-9._-]{0,255}::(.{1,1024})$/;
const unsupportedSelector = /[$*?{}]/;
const nonAuthoritativeCatalog = 'target inventory is incomplete or non-authoritative, so absence cannot be asserted';

export interface SourcetypeEvidence {
    status: 'catalog_not_authoritative';
    field: 'sourcetype';
    value: string;
    sourceLocation: string;
    summary: string;
}

/** Only the literal value and source location survive in these saved records.
 * Do not reconstruct SPL syntax, infer matches, or assert catalog absence. */
export function sourcetypeEvidence(edge: DependencyEdge, conflicting: boolean): SourcetypeEvidence | null {
    if (edge.resolved || conflicting || edge.relation !== 'searches' || !edge.sourceLocation?.trim() || edge.fieldProvenance) { return null; }
    const match = literalTarget.exec(edge.targetId);
    if (!match) { return null; }
    const [, value] = match;
    if (unsupportedSelector.test(value) || [...value].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) { return null; }
    if (edge.evidence !== `SPL searches sourcetype ${value}; ${nonAuthoritativeCatalog}`) { return null; }
    return { status: 'catalog_not_authoritative', field: 'sourcetype', value, sourceLocation: edge.sourceLocation,
        summary: 'The saved catalog cannot establish whether this sourcetype exists. This is not a missing-target finding or evidence that the search ran.' };
}
