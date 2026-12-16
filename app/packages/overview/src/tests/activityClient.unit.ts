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

test('visible accounts without observations remain independent of scheduled ownership and role membership', async () => {
    const { signal } = new AbortController();
    jest.mocked(readEntries).mockResolvedValue([{ name: 'quiet', content: {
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
    expect(result.members.size).toBe(0);
    expect(result.rows).toHaveLength(0);
    expect(readUsageTelemetry).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(jest.mocked(readUsageTelemetry).mock.calls)).not.toMatch(/quiet|analyst|reviewer/);
});

test('a missing directory does not remove saved owners or grant roles, and late results are discarded', async () => {
    const controller = new AbortController();
    jest.mocked(readEntries).mockRejectedValueOnce(new Error('denied'));
    const result = await scope(controller.signal);
    expect(result.rolesReadAt).toBeNull();
    expect(accountChoices(result).names).toEqual(['reviewer']);
    jest.mocked(readEntries).mockImplementationOnce(async () => { controller.abort(); return []; });
    await expect(scope(controller.signal)).rejects.toThrow('cancelled');
});
