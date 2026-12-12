import { EVENT_ROLE_LIMIT, eventRoleQuery, parseEventRoles } from '../services/eventRoles';
import { object } from './milestoneFixtures';

const scope = object('Example report', 'Report');
const start = 1796000000;
const end = start + 1000;
const matched = { kind: 'roles', account: 'example-actor', role_set: 'power|user', jobs: '4', last_seen: String(start + 1) };

test('uses structured fields for the exact object, checks consensus by job and emits no job IDs or raw events', () => {
    const query = eventRoleQuery(scope, start);
    expect(query).toMatch(/^search index=_audit sourcetype=audittrailv2\n/);
    expect(query).toContain('ch_app="example" AND ch_name="Example report"');
    expect(query).toContain('actor.roles{}');
    expect(query).toContain('ch_valid=1 AND ch_sets=1 AND ch_actors=1');
    expect(query.split('\n').pop()).toBe('| fields kind account role_set jobs last_seen');
    expect(() => eventRoleQuery(object('Example', 'Dashboard'), start)).toThrow();
});

test('keeps distinct observed role sets for the same actor and accepts a withheld-count marker', () => {
    const parsed = parseEventRoles({ results: [matched, { ...matched, role_set: 'user', jobs: '2' },
        { kind: 'withheld', account: '-', role_set: '-', jobs: '1', last_seen: String(start + 3) }] }, start, end);
    expect(parsed.status).toBe('observed');
    expect(parsed.rows.map(row => row.roles)).toEqual([['power', 'user'], ['user']]);
    expect(parsed.withheldJobs).toBe(1);
});

test('fails closed when data is missing, conflicting, invalid, incomplete, or outside the observation window', () => {
    expect(parseEventRoles(null, start, end)).toMatchObject({ status: 'not_verified', rows: [] });
    expect(parseEventRoles({ results: [] }, start, end)).toMatchObject({ status: 'not_verified', rows: [] });
    [
        { results: [matched, { ...matched, role_set: 'user|power' }] },
        { results: [{ ...matched, role_set: 'power|' }] },
        { results: [{ ...matched, last_seen: end }] },
        { results: [matched], messages: [{ type: 'WARN' }] },
        { results: Array.from({ length: EVENT_ROLE_LIMIT + 1 }, () => matched) },
    ].forEach(data => expect(parseEventRoles(data, start, end)).toMatchObject({ status: 'not_verified', rows: [], limited: true }));
});
