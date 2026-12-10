import type { DependencyEdge } from '../types';

/** A dollar marker cannot be part of a literal Splunk index name. A one-sided
 * marker may be a template fragment or malformed input; neither is a binding. */
export const hasIndexVariableMarker = (value: string): boolean => value.includes('$');
export const unknownIndexSelection = 'Index selection isn’t statically known';

/** Recognize the specific legacy receipt without changing it or assuming a
 * variable is configured. The target is not a valid literal index name. */
export function isSavedVariableIndexReference({ targetId, evidence }: Pick<DependencyEdge, 'targetId' | 'evidence'>): boolean {
    const match = /^missing::index::[^:]+::(.+)$/.exec(targetId);
    return Boolean(match && hasIndexVariableMarker(match[1]) && evidence.startsWith(`SPL searches index ${match[1]};`));
}

export const savedVariableIndexNote = `${unknownIndexSelection}. The saved scan looked for the variable text as a literal name; that does not establish a missing index.`;
