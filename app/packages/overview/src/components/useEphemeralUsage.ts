import { useEffect, type RefObject } from 'react';

/** A back/forward cache entry can keep a page alive without unmounting React. */
export function useEphemeralUsage(request: RefObject<AbortController>, reset: () => void): void {
    useEffect(() => {
        // Abort the latest request at teardown, not the one active at mount.
        const abortPending = (): void => request.current?.abort();
        const onRestore = (event: PageTransitionEvent): void => {
            if (event.persisted) { reset(); }
        };
        window.addEventListener('pagehide', reset);
        window.addEventListener('pageshow', onRestore);
        return () => {
            window.removeEventListener('pagehide', reset);
            window.removeEventListener('pageshow', onRestore);
            abortPending();
        };
    }, [request, reset]);
}
