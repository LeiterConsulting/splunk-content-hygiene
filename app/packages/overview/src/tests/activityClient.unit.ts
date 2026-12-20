import { readActivity } from '../services/activityClient';
import { readEntries, readUsageCatalog, readUsageTelemetry, requireNamedUsageAccess } from '../services/userUsageClient';
import { object, snapshot } from './milestoneFixtures';
import { accountChoices } from '../services/activity';

jest.mock('../services/userUsageClient', () => ({
    readEntries: jest.fn(), requireNamedUsageAccess: jest.fn(), readUsageCatalog: jest.fn(), readUsageTelemetry: jest.fn(),
}));
const inventory = snapshot([object('rule', 'Report')]);
const load = jest.fn(async () => inventory);
const scope = (signal: AbortSignal) => readActivity(load, ['example'], inventory.scan.scanId, 30, signal);
beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(readEntries).mockReset();
    jest.mocked(readUsageCatalog).mockResolvedValue([]);
    jest.mocked(readUsageTelemetry).mockRejectedValue(new Error('unavailable'));
});

test('no directory or telemetry read before the caller and saved scope are verified', async () => {
    const { signal } = new AbortController();
    jest.mocked(requireNamedUsageAccess).mockRejectedValueOnce(new Error('denied'));
    await expect(scope(signal)).rejects.toThrow('denied');
    expect(load).not.toHaveBeenCalled();
    await expect(readActivity(load, ['example'], 'scan-other', 30, signal)).rejects.toThrow('inventory');
    expect(readEntries).not.toHaveBeenCalled();
    expect(readUsageTelemetry).not.toHaveBeenCalled();
});

test('a verified dashboard comparison is independent of other scan or job warnings and does not read twice', async () => {
    const updated = '2021-01-01T00:00:00Z';
    const view = { ...object('view', 'Dashboard'), updated };
    const source = snapshot([view]);
    Object.assign(source.scan, { status: 'partial', analysisStatus: 'partial', warningCount: 1,
        warnings: ['Owners: unavailable'], collectorCounts: { dashboards: 1 },
        collectorNativeCounts: { dashboards: 1 }, collectorTotals: { dashboards: 1 } });
    jest.mocked(readEntries).mockResolvedValue([]);
    jest.mocked(readUsageCatalog).mockImplementation(async kind => kind === 'dashboard_view' ?
        [{ app: view.app, name: view.name, owner: view.owner, sharing: 'app', updated }] : []);
    jest.mocked(readUsageTelemetry).mockImplementation(async (query, start, end) => {
        if (!query.includes('splunk_web_access')) { return { messages: [{ type: 'WARN' }], results: [] }; }
        const day = (Math.floor(end / 86400) - 1) * 86400;
        return { results: [
            { kind: 'coverage', stream: 'dashboard_view', first: start, last: end - 1, events: 2000,
                hours: Math.floor(end / 3600) - Math.ceil(start / 3600) },
            { kind: 'dashboard_requests', seen_app: view.app, content_name: view.name,
                account: 'fixture-account', day, hits: 4, first_seen: day, last_seen: day + 5 },
        ] };
    });
    const read = jest.fn(async () => source);
    const result = await readActivity(read, [view.app], source.scan.scanId, 30, new AbortController().signal);
    expect(result.scanLimited).toBe(true);
    expect(result.limited).toBe(true);
    expect(result.adoption).toMatchObject({ recent: { accounts: 1, dashboards: 1, requests: 4 } });
    expect(JSON.stringify(result.adoption)).not.toContain('fixture-account');
    expect(read).toHaveBeenCalledTimes(1);
    expect(readUsageTelemetry).toHaveBeenCalledTimes(2);
});

test('visible accounts without observations remain independent of scheduled ownership and role membership', async () => {
    const { signal } = new AbortController();
    jest.mocked(readEntries).mockImplementation(async endpoint => endpoint === 'authorization/roles' ?
        [{ name: 'reader', content: { imported_roles: [] } }, { name: 'analyst', content: { imported_roles: ['reader'] } }] :
        [{ name: 'quiet', content: {
        'locked-out': false, last_successful_login: 1700000000, roles: ['analyst'], email: 'unrelated',
    } }, { name: 'partial', content: {} }]);
    const result = await scope(signal);
    expect(readEntries).toHaveBeenCalledWith('authentication/users', {}, expect.any(Function),
        ['name', 'roles', 'locked-out', 'last_successful_login'], signal);
    expect([...result.directory.values()]).toEqual([
        { assigned: ['analyst'], lastLogin: 1700000000, locked: false },
        { assigned: null, lastLogin: null, locked: null },
    ]);
    expect(result.incompleteDirectory).toBe(true);
    expect(accountChoices(result).names).toEqual(['partial', 'quiet', 'reviewer']);
    expect(result.sources.every(source => source.coverage === 'unavailable')).toBe(true);
    expect(result.members.get('analyst')).toBe(1);
    expect(result.members.get('reader')).toBe(0);
    expect(readEntries).toHaveBeenCalledWith('authorization/roles', {}, expect.any(Function),
        ['name', 'imported_roles'], signal);
    expect(result.rows).toHaveLength(0);
    expect(readUsageTelemetry).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(jest.mocked(readUsageTelemetry).mock.calls)).not.toMatch(/quiet|analyst|reviewer/);
});

test('a missing directory does not remove saved owners or grant roles, and late results are discarded', async () => {
    const controller = new AbortController();
    jest.mocked(readEntries).mockImplementation(async endpoint => {
        if (endpoint === 'authentication/users') { throw new Error('denied'); }
        return [{ name: 'visible', content: { imported_roles: [] } }];
    });
    const result = await scope(controller.signal);
    expect(result.rolesReadAt).toBeNull();
    expect(result.members.has('visible')).toBe(true);
    expect(accountChoices(result).names).toEqual(['reviewer']);
    jest.mocked(readEntries).mockImplementationOnce(async () => { controller.abort(); return []; });
    await expect(scope(controller.signal)).rejects.toThrow('cancelled');
});

test('denied imports preserve direct roles and multi-app reads do not request imports', async () => {
    const { signal } = new AbortController();
    jest.mocked(readEntries).mockImplementation(async endpoint => {
        if (endpoint === 'authorization/roles') { throw new Error('denied'); }
        return [{ name: 'visible', content: { roles: ['direct-only'] } }];
    });
    const result = await scope(signal);
    expect(result.roleCatalog).toBeNull();
    expect(result.members.get('direct-only')).toBe(1);
    jest.mocked(readEntries).mockClear();
    const multi = snapshot([object('first'), { ...object('second'), app: 'second' }]);
    await readActivity(async () => multi, ['example', 'second'], multi.scan.scanId, 30, signal);
    expect(readEntries).toHaveBeenCalledTimes(1);
    expect(jest.mocked(readEntries).mock.calls[0][0]).toBe('authentication/users');
});
