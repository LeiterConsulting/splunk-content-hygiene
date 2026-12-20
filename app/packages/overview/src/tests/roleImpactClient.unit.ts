import { readRoleImpact } from '../services/roleImpactClient';
import { buildActivity } from '../services/activity';
import { readEntries, readUsageCatalog, readUsageTelemetry, requireNamedUsageAccess } from '../services/userUsageClient';
import { object, snapshot } from './milestoneFixtures';

jest.mock('../services/userUsageClient', () => ({
    readEntries: jest.fn(), requireNamedUsageAccess: jest.fn(), readUsageCatalog: jest.fn(),
    readUsageTelemetry: jest.fn(), readPermissions: () => ['*'],
}));
const snapshotData = snapshot([object('view', 'Dashboard')]);
const report = buildActivity(['example'], 'scan-fixture', 30, Date.parse('2026-07-27T00:00:00Z') / 1000, snapshotData.objects,
    snapshotData.scan.completedAt, [], null, false, [{ name: 'reader', imports: [] }]);
const load = jest.fn(async () => snapshotData);
beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(readUsageCatalog).mockResolvedValue([]);
    jest.mocked(readEntries).mockImplementation(async endpoint => {
        if (endpoint === 'authentication/users') { return [{ name: 'sample', content: { roles: ['reader'], 'locked-out': false } }]; }
        if (endpoint === 'authorization/roles') { return [{ name: 'reader', content: { imported_roles: [], capabilities: [] } }]; }
        return [{ name: 'example', content: { disabled: false } }];
    });
});
test('requires one app, visible selection, existing access and an unchanged scan before reading grants', async () => {
    const { signal } = new AbortController();
    await expect(readRoleImpact(load, { ...report, apps: ['example', 'other'] }, 'reader', signal)).rejects.toThrow('scope');
    await expect(readRoleImpact(load, report, 'other', signal)).rejects.toThrow('scope');
    expect(requireNamedUsageAccess).not.toHaveBeenCalled();
    jest.mocked(requireNamedUsageAccess).mockRejectedValueOnce(new Error('denied'));
    await expect(readRoleImpact(load, report, 'reader', signal)).rejects.toThrow('denied');
    expect(load).not.toHaveBeenCalled();
    await expect(readRoleImpact(load, { ...report, scanId: 'scan-moved' }, 'reader', signal)).rejects.toThrow('inventory');
    expect(readEntries).not.toHaveBeenCalled();
    expect(readUsageCatalog).not.toHaveBeenCalled();
});

test('bounded catalog reads only, no activity search, no selected role in request, cancellation honored', async () => {
    const controller = new AbortController();
    const { signal } = controller;
    const result = await readRoleImpact(load, report, 'reader', signal);
    expect(result).toMatchObject({ members: 1, direct: 1, pairs: [{ status: 'unknown' }] });
    expect(readEntries).toHaveBeenCalledTimes(3);
    expect(readUsageCatalog).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(jest.mocked(readEntries).mock.calls)).not.toContain('reader');
    expect(readUsageTelemetry).not.toHaveBeenCalled();
    jest.mocked(readEntries).mockImplementationOnce(async () => { controller.abort(); return []; });
    await expect(readRoleImpact(load, report, 'reader', signal)).rejects.toThrow('cancelled');
});
