import { ChangeSnapshot, ChangeSnapshotInfo, ChangeSnapshotObject } from '../types';
import { isPotentialRelation } from '../utils/dependencySemantics';

type Edge = ChangeSnapshot['edges'][number];
type Identity = Omit<ChangeSnapshotObject, 'configurationFingerprint'>;
type Phase = 'earlier' | 'later' | 'both';

export interface ConsumerWitness {
    consumer: Identity;
    relation: string;
    sourceLocation: string | null;
    confidence: Edge['confidence'];
    potential: boolean;
    observedIn: Phase;
}

export interface SnapshotChange {
    object: Identity;
    earlier: Identity | null;
    later: Identity | null;
    kind: 'changed' | 'newly_observed' | 'no_longer_observed' | 'not_comparable';
    definitionFields: string[];
    accessChanged: boolean;
    stateChanged: boolean;
    linksChanged: boolean;
    addedLinks: string[];
    noLongerObservedLinks: string[];
    linkDeltaCount: number;
    limitations: string[];
    consumerCount: number;
    consumers: ConsumerWitness[];
    nextCheck: string;
}

const WITNESS_LIMIT = 25;
const CONTAINMENT = 'belongs_to';

function identity({
    objectId, name, objectType, app, owner, sharing, enabled, scheduled,
}: ChangeSnapshotObject): Identity {
    return { objectId, name, objectType, app, owner, sharing, enabled, scheduled };
}

function edgeKey(edge: Edge): string {
    return JSON.stringify([edge.sourceId, edge.targetId, edge.relation,
        edge.confidence, edge.resolved, edge.sourceLocation]);
}

function edgesByObject(snapshot: ChangeSnapshot, scope: Set<string>): {
    adjacency: Map<string, Set<string>>;
    incoming: Map<string, Map<string, Edge>>;
} {
    const adjacency = new Map<string, Set<string>>();
    const incoming = new Map<string, Map<string, Edge>>();
    snapshot.edges.forEach((edge) => {
        if (edge.relation === CONTAINMENT) { return; }
        const key = edgeKey(edge);
        const add = (id: string): void => {
            if (!scope.has(id)) { return; }
            const existing = adjacency.get(id) ?? new Set<string>();
            existing.add(key);
            adjacency.set(id, existing);
        };
        add(edge.sourceId);
        add(edge.targetId);
        if (edge.resolved && edge.sourceId !== edge.targetId && scope.has(edge.targetId)) {
            const existing = incoming.get(edge.targetId) ?? new Map<string, Edge>();
            existing.set(key, edge);
            incoming.set(edge.targetId, existing);
        }
    });
    return { adjacency, incoming };
}

function sameSet(a: Set<string> | undefined, b: Set<string> | undefined): boolean {
    return (a?.size ?? 0) === (b?.size ?? 0) && [...(a ?? [])].every((value) => b?.has(value));
}

function consumerEvidence(
    oldLinks: Map<string, Edge> | undefined,
    newLinks: Map<string, Edge> | undefined,
    before: Map<string, ChangeSnapshotObject>,
    after: Map<string, ChangeSnapshotObject>,
    app: string,
): Pick<SnapshotChange, 'consumers' | 'consumerCount'> {
    const witnesses = new Map<string, ConsumerWitness>();
    const add = (edge: Edge, phase: Exclude<Phase, 'both'>): void => {
        const source = (phase === 'earlier' ? before : after).get(edge.sourceId);
        if (!source) { return; }
        const key = edgeKey(edge);
        const previous = witnesses.get(key);
        witnesses.set(key, {
            consumer: identity(source), relation: edge.relation, confidence: edge.confidence,
            sourceLocation: edge.sourceLocation, potential: isPotentialRelation(edge.relation),
            observedIn: previous && previous.observedIn !== phase ? 'both' : phase,
        });
    };
    oldLinks?.forEach((edge) => add(edge, 'earlier'));
    newLinks?.forEach((edge) => add(edge, 'later'));
    const all = [...witnesses.values()];
    return {
        consumerCount: new Set(all.map((witness) => witness.consumer.objectId)).size,
        consumers: all.sort((a, b) => Number(a.consumer.app === app) - Number(b.consumer.app === app) ||
            Number(a.potential) - Number(b.potential) || a.consumer.name.localeCompare(b.consumer.name) ||
            a.consumer.objectId.localeCompare(b.consumer.objectId)).slice(0, WITNESS_LIMIT),
    };
}

export function sameChangeCollectorVersions(before: ChangeSnapshotInfo, after: ChangeSnapshotInfo): boolean {
    const a = before.collectorVersions;
    const b = after.collectorVersions;
    const keys = Object.keys(a);
    return keys.length > 0 && keys.length === Object.keys(b).length &&
        keys.every((key) => a[key] === b[key]);
}

export function compareSnapshots(app: string, earlier: ChangeSnapshot, later: ChangeSnapshot): {
    rows: SnapshotChange[];
    limitations: string[];
    matchingCount: number;
} {
    if (earlier.info.scanId === later.info.scanId || earlier.info.completedAt >= later.info.completedAt) {
        throw new Error('Choose two different snapshots in time order.');
    }
    const before = new Map(earlier.objects.map((object) => [object.objectId, object]));
    const after = new Map(later.objects.map((object) => [object.objectId, object]));
    const scope = new Set([...before.values(), ...after.values()]
        .filter((item) => item.app === app && item.objectType !== 'App')
        .map((item) => item.objectId));
    const versionsMatch = sameChangeCollectorVersions(earlier.info, later.info);
    const scopeMatches = earlier.info.scopeDigest !== null && earlier.info.scopeDigest === later.info.scopeDigest;
    const limitations = [
        'This compares shared objects and direct links found by the scans. It may miss private objects, external users, and links built at runtime.',
        ...(!versionsMatch ? ['The scans used different or unknown checks. Settings and links may not be comparable.'] : []),
        ...(!scopeMatches ? ['The scans may have seen different objects. We cannot verify that their access and scope matched.'] :
            ['The scans recorded the same account, roles, and sources. What that account can see may still have changed.']),
        ...(earlier.info.limited || later.info.limited ? ['At least one scan was incomplete. Missing objects or links may still exist.'] : []),
    ];
    const oldEdges = edgesByObject(earlier, scope);
    const newEdges = edgesByObject(later, scope);
    let matchingCount = 0;
    const rows: SnapshotChange[] = [];
    scope.forEach((id) => {
        const previous = before.get(id);
        const current = after.get(id);
        const item = current ?? previous;
        if (!item) { return; }
        const localLimits: string[] = [];
        const definitionFields: string[] = [];
        let accessChanged = false;
        let stateChanged = false;
        let linksChanged = false;
        let kind: SnapshotChange['kind'] = current ? 'newly_observed' : 'no_longer_observed';
        if (previous && current) {
            const a = previous.configurationFingerprint;
            const b = current.configurationFingerprint;
            if (versionsMatch && a?.digest && b?.digest && a.version === b.version &&
                Array.isArray(a.fields) && Array.isArray(b.fields)) {
                if (a.digest !== b.digest) {
                    const oldFields = new Map(a.fields.map((field) => [field.name, field.digest]));
                    const newFields = new Map(b.fields.map((field) => [field.name, field.digest]));
                    definitionFields.push(...[...new Set([...oldFields.keys(), ...newFields.keys()])]
                        .filter((name) => oldFields.get(name) !== newFields.get(name)).sort());
                    if (!definitionFields.length) { definitionFields.push('Returned configuration fingerprint'); }
                }
                if (a.accessComplete && b.accessComplete) {
                    accessChanged = a.accessDigest !== b.accessDigest;
                } else {
                    localLimits.push('One or both scans could not read all access permissions.');
                }
            } else {
                localLimits.push('The scans do not have comparable settings for this object.');
            }
            accessChanged = accessChanged || (previous.owner !== null && current.owner !== null && previous.owner !== current.owner) ||
                (previous.sharing !== null && current.sharing !== null && previous.sharing !== current.sharing);
            stateChanged = previous.objectType !== current.objectType ||
                (previous.enabled !== null && current.enabled !== null && previous.enabled !== current.enabled) ||
                (previous.scheduled !== null && current.scheduled !== null && previous.scheduled !== current.scheduled);
            linksChanged = versionsMatch && !sameSet(oldEdges.adjacency.get(id), newEdges.adjacency.get(id));
            if (definitionFields.length || accessChanged || stateChanged || linksChanged) {
                kind = 'changed';
            } else if (localLimits.length || !versionsMatch) {
                kind = 'not_comparable';
            } else {
                matchingCount += 1;
                return;
            }
        }
        const oldLinks = oldEdges.adjacency.get(id);
        const newLinks = newEdges.adjacency.get(id);
        const added = linksChanged ? [...(newLinks ?? [])].filter((key) => !oldLinks?.has(key)).sort() : [];
        const lost = linksChanged ? [...(oldLinks ?? [])].filter((key) => !newLinks?.has(key)).sort() : [];
        const linkLabel = (key: string): string => {
            const [source, target, relation, confidence, resolved, location] = JSON.parse(key) as
                [string, string, string, string, boolean, string | null];
            const label = (objectId: string): string => {
                const peer = after.get(objectId) ?? before.get(objectId);
                return peer ? `${peer.name} (${peer.app})` : objectId;
            };
            return `${label(source)} → ${label(target)} · ${relation.replace(/_/g, ' ')} · ${confidence} confidence · ${resolved ? 'Resolved' : 'Unresolved'}${location ? ` · ${location}` : ''}`;
        };
        const consumers = consumerEvidence(oldEdges.incoming.get(id), newEdges.incoming.get(id), before, after, app);
        let nextCheck = 'Check the collection and analysis limits before relying on this comparison.';
        if (!previous || !current) {
            nextCheck = 'Look up the object in Splunk and check who can see it. A missing result does not prove it was created, deleted, or renamed.';
        } else if (accessChanged) {
            nextCheck = 'Check that objects in each affected app can still access this one.';
        } else if (linksChanged || definitionFields.length || stateChanged) {
            nextCheck = 'Open the recorded links, then check how the affected objects behave in Splunk.';
        }
        rows.push({
            object: identity(item), earlier: previous ? identity(previous) : null, later: current ? identity(current) : null,
            kind, definitionFields, accessChanged, stateChanged, linksChanged, limitations: localLimits,
            addedLinks: added.slice(0, WITNESS_LIMIT).map(linkLabel),
            noLongerObservedLinks: lost.slice(0, WITNESS_LIMIT).map(linkLabel),
            linkDeltaCount: added.length + lost.length,
            ...consumers,
            nextCheck,
        });
    });
    const priority = (row: SnapshotChange): number => (
        (row.kind === 'not_comparable' ? -100 : 0) + (row.accessChanged ? 8 : 0) +
        (row.linksChanged ? 4 : 0) + (row.consumerCount ? 2 : 0) + (row.kind === 'no_longer_observed' ? 1 : 0)
    );
    rows.sort((a, b) => priority(b) - priority(a) || b.consumerCount - a.consumerCount ||
        a.object.name.localeCompare(b.object.name) || a.object.objectId.localeCompare(b.object.objectId));
    return { rows, limitations, matchingCount };
}
