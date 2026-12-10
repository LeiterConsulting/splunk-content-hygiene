import { useEffect } from 'react';

const KEY = 'contentHygieneInvestigationV1';

/** View settings only, scoped to this browser history entry. Never store scan results,
 * evidence, or review drafts. A fresh navigation gets a fresh workspace. */
export function readInvestigationHistory<T>(view: string): Partial<T> {
    const entry = window.history.state?.[KEY]?.[view];
    return entry?.location === window.location.href ? entry.value : {};
}

export function useInvestigationHistory<T>(view: string, value: T | null): void {
    useEffect(() => {
        if (value === null) { return; }
        const location = window.location.href;
        const { state } = window.history;
        const entries = state?.[KEY];
        const prior = entries?.[view];
        if (prior?.location === location && JSON.stringify(prior.value) === JSON.stringify(value)) { return; }
        try {
            window.history.replaceState({ ...state, [KEY]: { ...entries, [view]: { location, value } } }, '', location);
        } catch {
            // Navigation still works in browsers which restrict history state writes.
        }
    }, [view, value]);
}
