import { candidateIndex } from '../services/candidateIndex';
import { matchesFocus, perspectiveRows, sortPerspectiveRows } from '../services/perspectives';
import { assessUsage } from '../services/usage';
import { object, snapshot, usage, now } from './milestoneFixtures';

const report = { ...object('daily', 'Report'), usageEvidence: usage() };
const failed = { ...report, objectId: 'attempt', usageEvidence: usage({ successfulCount: 0, lastSuccessful: null }) };
const quiet = { ...report, objectId: 'quiet', usageEvidence: usage({ observationCount: 0, successfulCount: 0,
    failedCount: 0, skippedCount: 0, lastObserved: null, lastSuccessful: null }) };

test('health separates repair, ownership, attempts, mixed outcomes and analysis limits', () => {
    const broken = { ...object('broken'), healthStatus: 'broken' as const, analysisWarnings: ['Gap'] };
    const limited = { ...object('limited'), analysisWarnings: ['Gap'] };
    const data = snapshot([report, failed, quiet, broken, limited, { ...object('gap'), owner: null, sharing: 'user' },
        { ...object('shared'), owner: null, sharing: 'global' }]);
    const before = JSON.stringify(data);
    const rows = sortPerspectiveRows(perspectiveRows(data, 'health', now), 'priority');
    const ids = (key: string) => rows.filter(r => matchesFocus(r, key)).map(r => r.object.objectId);
    expect(ids('priority')).toEqual(['broken', 'gap', 'attempt', 'daily']);
    expect(ids('jobs')).toEqual(['attempt', 'daily']);
    expect(ids('limits')).toEqual(['broken', 'limited']);
    expect(ids('owner')).toEqual(['gap']);
    expect(rows.find(row => row.object === report)?.activity).toEqual(assessUsage(report, data.scan.scanId, now));
    expect(JSON.stringify(data)).toBe(before);
});

test('optimization matches Candidates and cannot turn unknown, attempted or stale usage into a zero', () => {
    const hidden = { ...quiet, objectId: 'shadow', usageEvidence: { ...quiet.usageEvidence, attribution: 'conflict' as const } };
    const data = snapshot([report, quiet, hidden, failed, object('macro'), { ...object('protected'), protected: true, healthStatus: 'protected' }]);
    const rows = perspectiveRows(data, 'optimization', now);
    expect(rows.map(r => r.object)).toEqual(candidateIndex(data.objects, data.findings).candidates);
    expect(rows.filter(r => matchesFocus(r, 'zero')).map(r => r.object)).toEqual([quiet]);
    expect(rows.filter(r => matchesFocus(r, 'limited')).map(r => r.object)).toEqual([hidden, data.objects[4]]);
    expect(perspectiveRows(data, 'optimization', now + 8 * 86400000).filter(r => matchesFocus(r, 'zero'))).toHaveLength(0);
    expect(perspectiveRows(data, 'impact', now)).toHaveLength(6);
});
