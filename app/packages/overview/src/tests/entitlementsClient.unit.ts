import { readEntitlements } from '../services/entitlementsClient';
import { readEntries, readUsageCatalog, readUsageTelemetry, requireNamedUsageAccess } from '../services/userUsageClient';
import { object } from './milestoneFixtures';

jest.mock('../services/userUsageClient', () => ({
    readEntries: jest.fn(), requireNamedUsageAccess: jest.fn(), readUsageCatalog: jest.fn(),
    readUsageTelemetry: jest.fn(), readPermissions: (entry: { read: string[] }) => entry.read,
}));
const scope = { object: object('Fixture dashboard', 'Dashboard'), scanId: 'scan-fixture', scanCompletedAt: null };
const record = { name: scope.object.canonicalName, app: 'example', owner: 'reviewer', sharing: 'app', readRoles: ['reader'] };
beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(readUsageCatalog).mockResolvedValue([record]);
});
test('checks caller and identity before requesting any names', async () => {
    const { signal } = new AbortController();
    await expect(readEntitlements({ ...scope, scanId: 'scan-other' }, 30, signal)).rejects.toThrow('Unsupported');
    expect(requireNamedUsageAccess).not.toHaveBeenCalled();
    jest.mocked(requireNamedUsageAccess).mockRejectedValueOnce(new Error('denied'));
    await expect(readEntitlements(scope, 30, signal)).rejects.toThrow('denied');
    expect(readUsageCatalog).not.toHaveBeenCalled();
    jest.mocked(readUsageCatalog).mockResolvedValueOnce([record, { ...record, sharing: 'user' }]);
    await expect(readEntitlements(scope, 30, signal)).rejects.toThrow('exact shared');
    expect(readEntries).not.toHaveBeenCalled();
    expect(readUsageTelemetry).not.toHaveBeenCalled();
});
test('uses bounded catalog fields, keeps current read paths when the activity search fails, and honors cancellation', async () => {
    const controller = new AbortController();
    const { signal } = controller;
    jest.mocked(readEntries).mockImplementation(async endpoint => {
        if (endpoint === 'authentication/users') {
            return [{ name: 'fixture-reader', content: { roles: ['staff'], 'locked-out': false } }];
        }
        if (endpoint === 'authorization/roles') {
            return [{ name: 'staff', content: { imported_roles: ['reader'], capabilities: [] } },
                { name: 'reader', content: { imported_roles: [], capabilities: [] } }];
        }
        return [{ name: 'example', read: ['*'], content: { disabled: false } }];
    });
    jest.mocked(readUsageTelemetry).mockRejectedValue(new Error('source unavailable'));
    const result = await readEntitlements(scope, 90, signal);
    expect(result).toMatchObject({ windowDays: 90, activity: 'unavailable', rows: [{ account: 'fixture-reader', match: true,
        object: { path: ['staff', 'reader'] }, app: { kind: 'everyone' } }] });
    expect(readEntries).toHaveBeenCalledWith('authentication/users', {}, expect.any(Function), ['name', 'roles', 'locked-out'], signal);
    expect(readUsageTelemetry).toHaveBeenCalledWith(expect.not.stringContaining('fixture-reader'), result.start, result.end, signal);
    jest.mocked(readUsageTelemetry).mockImplementationOnce(async () => { controller.abort(); return { results: [] }; });
    await expect(readEntitlements(scope, 180, signal)).rejects.toThrow('cancelled');
});
