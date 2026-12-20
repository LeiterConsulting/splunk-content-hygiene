import type { ReviewRelationshipEvidence, ObjectReviewEvidence } from '../types';
import { evidenceDigest } from '../services/reviewEvidence';
import { briefFixture } from './investigationBriefFixtures';
import { edge, object, now } from './milestoneFixtures';

export function link(id: string, relation = 'uses_macro', direction: 'inbound' | 'outbound' = 'inbound'): ReviewRelationshipEvidence {
    const endpoints = direction === 'inbound' ? [id, 'subject'] : ['subject', id];
    return { objectId: id, name: id, key: evidenceDigest([...endpoints, relation]), direction, relation,
        confidence: 'high', resolved: true, sourceLocation: 'Search clause 1',
        evidenceDigest: evidenceDigest([id, relation]), neighborDigest: evidenceDigest(id) };
}

export function decisionFixture(previous: ReviewRelationshipEvidence[] = [], latest = [link('other')]) {
    const { item, data, saved } = briefFixture();
    const setLinks = (evidence: ObjectReviewEvidence, rows: ReviewRelationshipEvidence[]) => ({
        ...evidence, relationships: rows, relationshipCount: rows.length, relationshipDigest: evidenceDigest(rows),
    });
    const capturedAt = new Date(now - 86400000).toISOString();
    saved.evidenceBaseline = { ...saved.evidenceBaseline!, capturedAt, evidence: {
        ...setLinks(saved.evidenceBaseline!.evidence, previous), scanId: 'scan-reviewed', observedAt: capturedAt,
    } };
    data.scan.completedAt = new Date(now).toISOString();
    item.healthStatus = 'active';
    item.reviewEvidence = setLinks(item.reviewEvidence!, latest);
    const others = [...new Set(latest.map(r => r.objectId))].filter(id => id !== item.objectId);
    data.objects.push(...others.map(id => ({ ...object(id, 'Report'), app: id === 'other' ? 'external' : 'example' })));
    data.edges = latest.map(r => ({ ...edge(r.objectId, item.objectId, r.relation), sourceLocation: r.sourceLocation }));
    data.scan.edgeCount = data.edges.length;
    data.scan.objectCount = data.objects.length;
    data.usage = null;
    const objects = new Map(data.objects.map(o => [o.objectId, o]));
    return { data, item, saved, objects, current: item.reviewEvidence, baseline: saved.evidenceBaseline.evidence };
}
