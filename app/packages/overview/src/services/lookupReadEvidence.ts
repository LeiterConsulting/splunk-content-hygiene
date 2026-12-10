import type { ContentObject, DependencyEdge } from '../types';

const EXAMPLE_LIMIT = 5;
const savedTarget = /^missing::(lookup_file|lookup)::([A-Za-z0-9][A-Za-z0-9._-]{0,255})::(.{1,1024})$/;
const csvName = /\.csv(?:\.gz)?$/i;
const unsupportedName = /[$*?{}]/;
const savedReasons = new Set([
    'namespace visibility or multiple candidates prevent deterministic resolution',
    'no matching target was found in the complete collector result',
    'target inventory is incomplete or non-authoritative, so absence cannot be asserted',
]);

type LookupKind = 'files' | 'definitions';
type Location = 'requested_app' | 'exported_elsewhere' | 'other_app_local';
interface LookupEntry {
    id: string;
    name: string;
    app: string;
    sharing: 'app' | 'global';
}
export interface LookupReadGroup {
    applicable: boolean;
    requestedAppCount: number;
    exportedElsewhereCount: number;
    otherAppLocalCount: number;
    matches: Array<LookupEntry & { location: Location }>;
    omittedCount: number;
}
export interface LookupReadEvidence {
    requestedName: string;
    requestedApp: string;
    status: 'multiple_in_scope' | 'one_in_scope_unverified' | 'other_app_only' | 'none_captured';
    files: LookupReadGroup;
    definitions: LookupReadGroup;
    summary: string;
}

interface LookupBucket {
    local: Map<string, LookupEntry[]>;
    exported: Map<string, LookupEntry[]>;
    localCount: number;
    exportedCount: number;
}
export type LookupReadIndex = Record<LookupKind, ReadonlyMap<string, LookupBucket>>;

export function buildLookupReadIndex(objects: Iterable<ContentObject>): LookupReadIndex {
    const index = { files: new Map<string, LookupBucket>(), definitions: new Map<string, LookupBucket>() };
    const entries = Array.from(objects).filter(item =>
        (item.objectType === 'Lookup File' || item.objectType === 'Lookup Definition') &&
        (item.sharing === 'app' || item.sharing === 'global'));
    entries.sort((a, b) => a.app.localeCompare(b.app) || a.objectId.localeCompare(b.objectId)).forEach(item => {
        const kind = item.objectType === 'Lookup File' ? 'files' : 'definitions';
        const bucket = index[kind].get(item.canonicalName) ?? { local: new Map(), exported: new Map(), localCount: 0, exportedCount: 0 };
        index[kind].set(item.canonicalName, bucket);
        const sharing = item.sharing === 'global' ? 'global' : 'app';
        const scoped = sharing === 'global' ? bucket.exported : bucket.local;
        const matches = scoped.get(item.app) ?? [];
        matches.push({ id: item.objectId, name: item.name, app: item.app, sharing });
        scoped.set(item.app, matches);
        if (sharing === 'global') { bucket.exportedCount += 1; } else { bucket.localCount += 1; }
    });
    return index;
}

function group(applicable: boolean, bucket: LookupBucket | undefined, app: string): LookupReadGroup {
    const local = bucket?.local.get(app) ?? [];
    const exported = bucket?.exported.get(app) ?? [];
    const requestedAppCount = local.length + exported.length;
    const exportedElsewhereCount = (bucket?.exportedCount ?? 0) - exported.length;
    const otherAppLocalCount = (bucket?.localCount ?? 0) - local.length;
    const matches: LookupReadGroup['matches'] = [];
    const append = (rows: LookupEntry[], location: Location) => {
        rows.slice(0, EXAMPLE_LIMIT - matches.length).forEach(row => matches.push({ ...row, location }));
    };
    const appendOthers = (byApp: Map<string, LookupEntry[]>, location: Location) => {
        // Each contributing bucket supplies at least one result; skip at most one app.
        const apps = byApp.entries();
        while (matches.length < EXAMPLE_LIMIT) {
            const next = apps.next();
            if (next.done) { break; }
            const [other, rows] = next.value;
            if (other !== app) { append(rows, location); }
        }
    };
    append(local, 'requested_app');
    append(exported, 'requested_app');
    if (bucket) {
        appendOthers(bucket.exported, 'exported_elsewhere');
        appendOthers(bucket.local, 'other_app_local');
    }
    return { applicable, requestedAppCount, exportedElsewhereCount, otherAppLocalCount, matches,
        omittedCount: requestedAppCount + exportedElsewhereCount + otherAppLocalCount - matches.length };
}

export function lookupReadEvidence(edge: DependencyEdge, index: LookupReadIndex, conflicting: boolean): LookupReadEvidence | null {
    if (edge.resolved || conflicting || edge.relation !== 'reads' || !edge.sourceLocation || edge.fieldProvenance) { return null; }
    const target = savedTarget.exec(edge.targetId);
    if (!target) { return null; }
    const [, kind, requestedApp, requestedName] = target;
    const csv = kind === 'lookup_file';
    if (unsupportedName.test(requestedName) || [...requestedName].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) ||
        csvName.test(requestedName) !== csv) { return null; }
    // The persisted parser provenance distinguishes literal SPL reads from
    // automatic bindings and other relationship types with a similar target ID.
    const prefix = `SPL reads ${csv ? 'lookup file' : 'lookup'} ${requestedName}; `;
    if (!edge.evidence.startsWith(prefix) || !savedReasons.has(edge.evidence.slice(prefix.length))) { return null; }
    const files = group(csv, csv ? index.files.get(requestedName) : undefined, requestedApp);
    const definitions = group(true, index.definitions.get(requestedName), requestedApp);
    const fileScope = files.requestedAppCount + files.exportedElsewhereCount;
    const definitionScope = definitions.requestedAppCount + definitions.exportedElsewhereCount;
    const inScope = fileScope + definitionScope;
    if (inScope > 1) {
        return { requestedName, requestedApp, files, definitions, status: 'multiple_in_scope', summary: fileScope && definitionScope
            ? 'The saved scan captured both a lookup file and a lookup definition with this name in the requested app or exported from another app. It did not verify which one the read uses.'
            : 'The saved scan captured multiple matches in the requested app or exported from other apps. It did not verify which one the read uses.' };
    }
    if (inScope === 1) {
        return { requestedName, requestedApp, files, definitions, status: 'one_in_scope_unverified',
            summary: 'The saved scan captured one match in the requested app or exported from another app, but did not verify the binding.' };
    }
    if (files.otherAppLocalCount + definitions.otherAppLocalCount > 0) {
        return { requestedName, requestedApp, files, definitions, status: 'other_app_only',
            summary: 'Matching entries were captured only as app-local objects in other apps. They do not verify a binding in the requested app.' };
    }
    return { requestedName, requestedApp, files, definitions, status: 'none_captured',
        summary: 'No matching shared lookup was captured. This does not prove the lookup is missing.' };
}
