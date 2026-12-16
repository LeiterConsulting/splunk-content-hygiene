import { readContinuity } from '../services/continuityClient';
import { readUsageCatalog, readUsageTelemetry, requireNamedUsageAccess } from '../services/userUsageClient';
import { edge, object, snapshot } from './milestoneFixtures';

jest.mock('../services/userUsageClient', () => ({
    requireNamedUsageAccess: jest.fn(), readUsageCatalog: jest.fn(), readUsageTelemetry: jest.fn(),
}));
const end = Date.parse('2026-10-25T12:00:00Z') / 1000;
const updated = new Date((end - 60 * 86400) * 1000).toISOString();
const scope = { scanId: 'scan-fixture', account: 'retiring-fixture', app: 'example', days: 90 as const, end };
const data = snapshot([{ ...object('task', 'Report'), owner: scope.account, updated },
    { ...object('view', 'Dashboard'), updated }], [edge('view', 'task')]);
const load = jest.fn(async () => data);
beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Date, 'now').mockReturnValue(end * 1000);
    jest.mocked(readUsageCatalog).mockImplementation(async kind => {
        const dashboard = kind === 'dashboard_view';
        return [{ name: dashboard ? 'view' : 'task', sharing: 'app', updated, app: scope.app,
            owner: dashboard ? 'reviewer' : scope.account, scheduled: !dashboard, disabled: false }];
    });
    jest.mocked(readUsageTelemetry).mockRejectedValue(new Error('unavailable'));
});
afterEach(() => jest.restoreAllMocks());
test('rejects invalid scopes, insufficient rights and wrong scans before catalog or telemetry reads', async () => {
    const { signal } = new AbortController();
    await expect(readContinuity(load, { ...scope, app: 'a|b' }, signal)).rejects.toThrow();
    await expect(readContinuity(load, { ...scope, account: 'nobody' }, signal)).rejects.toThrow();
    await expect(readContinuity(load, { ...scope, end: end + 1000 }, signal)).rejects.toThrow();
    expect(requireNamedUsageAccess).not.toHaveBeenCalled();
    jest.mocked(requireNamedUsageAccess).mockRejectedValueOnce(new Error('denied'));
    await expect(readContinuity(load, scope, signal)).rejects.toThrow('denied');
    expect(load).not.toHaveBeenCalled();
    await expect(readContinuity(load, { ...scope, scanId: 'scan-other' }, signal)).rejects.toThrow('inventory');
    expect(readUsageCatalog).not.toHaveBeenCalled();
    expect(readUsageTelemetry).not.toHaveBeenCalled();
});
test('uses exact saved graph and fixed account-free aggregates, never presents a failed read as inactivity', async () => {
    const { signal } = new AbortController();
    const result = await readContinuity(load, scope, signal);
    expect(load).toHaveBeenCalledWith(scope.scanId);
    expect(readUsageCatalog).toHaveBeenCalledWith('saved_search_execution', scope.app, signal, true);
    expect(readUsageTelemetry).toHaveBeenCalledTimes(2);
    jest.mocked(readUsageTelemetry).mock.calls.forEach(([query, from, to, abort]) => {
        expect([from, to, abort]).toEqual([end - scope.days * 86400, end, signal]);
        expect(query).not.toContain(scope.account);
        expect(query).toMatch(/\| fields slot kind week hits stream first last$/);
    });
    expect(result).toMatchObject({ activityLimited: true, activeDependents: 0,
        rows: [{ schedule: 'enabled', scheduleActivity: { status: 'source_unavailable' } }] });
});
test('cancellation and catalog gaps cannot trigger speculative searches', async () => {
    const controller = new AbortController();
    jest.mocked(readUsageCatalog).mockRejectedValue(new Error('no visibility'));
    const report = await readContinuity(load, scope, controller.signal);
    expect(report).toMatchObject({ checked: 0, missingCatalogs: 2, rows: [{ schedule: 'unknown' }] });
    await expect(readContinuity(async () => { controller.abort(); return data; }, scope, controller.signal)).rejects.toThrow();
    expect(readUsageTelemetry).not.toHaveBeenCalled();
});
