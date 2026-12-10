import { ChangeSnapshot, ChangeSnapshotObject } from '../types';
import { compareSnapshots } from '../services/snapshotChanges';
import { configurationFingerprint } from '../services/reviewEvidence';

export function changeFixture(): [ChangeSnapshot, ChangeSnapshot] {
    const make = (name: string, app = 'selected'): ChangeSnapshotObject => ({
        name, app, objectId: `macro::${app}::${name}`, objectType: 'Macro',
        owner: 'reviewer', sharing: 'global', enabled: true, scheduled: null,
        configurationFingerprint: configurationFingerprint({ definition: name }, {
            app, owner: 'reviewer', sharing: 'global', perms: { read: ['*'], write: ['admin'] },
        }),
    });
    const target = make('Target');
    const peer = make('Peer', 'consumer-app');
    const other = make('Other', 'unrelated-app');
    const later = {
        ...target, sharing: 'app',
        configurationFingerprint: configurationFingerprint({ definition: 'changed' }, {
            app: 'selected', owner: 'reviewer', sharing: 'app', perms: { read: ['*'], write: ['admin'] },
        }),
    };
    const before: ChangeSnapshot = {
        info: { scanId: 'scan-earlier', completedAt: '2026-11-01T12:00:00.000Z', limited: false,
            scopeDigest: 'matching', collectorVersions: { dependency_analysis: '1' } },
        objects: [target, peer, other, make('Disappearing')],
        edges: [{ sourceId: peer.objectId, targetId: target.objectId, relation: 'uses_macro',
            confidence: 'high', resolved: true, sourceLocation: 'Search clause 1' }],
    };
    return [before, {
        info: { ...before.info, scanId: 'scan-later', completedAt: '2026-11-02T12:00:00.000Z' },
        objects: [later, peer, { ...other, enabled: false }, make('Appearing')],
        edges: [],
    }];
}

test('compares the exact namespace and reports captured but lost cross-app references', () => {
    const [a, b] = changeFixture();
    const initial = JSON.stringify([a, b]);
    const { rows } = compareSnapshots('selected', a, b);
    expect(rows.map((row) => row.kind)).toEqual(['changed', 'no_longer_observed', 'newly_observed']);
    expect(rows[0]).toMatchObject({
        object: { name: 'Target', app: 'selected' },
        definitionFields: ['definition'], accessChanged: true, linksChanged: true, linkDeltaCount: 1,
        consumers: [{ consumer: { name: 'Peer', app: 'consumer-app' }, observedIn: 'earlier', potential: false }],
    });
    expect(rows[0].noLongerObservedLinks[0]).toMatch(/Peer.*Target/);
    expect(rows[1].nextCheck).toMatch(/does not prove it was created, deleted/);
    expect(JSON.stringify([a, b])).toBe(initial);
});

test('limits overclaims when collector versions, identity or capture coverage differ', () => {
    const [a, b] = changeFixture();
    b.info = { ...b.info, collectorVersions: { dependency_analysis: '2' }, scopeDigest: null, limited: true };
    const result = compareSnapshots('selected', a, b);
    expect(result.rows[0]).toMatchObject({ accessChanged: true, linksChanged: false, definitionFields: [] });
    expect(result.limitations).toEqual(expect.arrayContaining([
        expect.stringContaining('different or unknown checks'),
        expect.stringContaining('access and scope matched'),
        expect.stringContaining('scan was incomplete'),
    ]));
    expect(() => compareSnapshots('selected', b, a)).toThrow('time order');
    expect(() => compareSnapshots('selected', a, a)).toThrow('time order');
});

test('separates missing ACL evidence from observed edits', () => {
    const [a, b] = changeFixture();
    b.objects[0] = { ...a.objects[0], configurationFingerprint: { ...a.objects[0].configurationFingerprint!,
        accessComplete: false, accessDigest: 'different' } };
    b.edges = a.edges;
    const row = compareSnapshots('selected', a, b).rows.find((item) => item.object.name === 'Target');
    expect(row).toMatchObject({ kind: 'not_comparable', accessChanged: false, consumerCount: 1 });
});
