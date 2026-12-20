import { investigationClient as client } from '../services/investigationClient';
import { investigationLimit, Investigation, validInvestigation, templates } from '../services/investigations';
import { splunkRequest } from '../services/rest';

jest.mock('@splunk/splunk-utils/config', () => ({ username: 'viewer' }));
jest.mock('@splunk/splunk-utils/url', () => ({ createRESTURL: (path: string, ns?: { owner: string; app: string }) =>
    ns ? `/${ns.owner}/${ns.app}/${path}` : path }));
jest.mock('../services/rest', () => ({ splunkRequest: jest.fn() }));
const api = splunkRequest as jest.Mock;
const context = (username = 'viewer', roles = ['content_hygiene_viewer']) => ({ entry: [{ content: { username, roles } }] });
const id = 'inv1-0123456789abcdef0123456789abcdef';
const item: Investigation = { view: 'health', filter: 'repair', order: 'name', app: 'sample' };
const stored = { ...item, _user: 'viewer', _key: id, version: 1 };
const saved = { id, ...item };
const base = '/viewer/content_hygiene/storage/collections/data/ch_investigations';
beforeEach(() => { api.mockReset(); });

test('seven templates resolve to supported filters; unsafe scopes and mismatched controls are refused', () => {
    expect(templates).toHaveLength(7);
    templates.forEach(({ view, filter }) => {
        expect(validInvestigation({ view, filter, order: 'priority', app: 'sample' })).toBe(true);
    });
    [{ app: '../private' }, { order: 'role' }, { filter: 'all' }, { view: 'activity' },
        { view: 'governance', filter: 'open', app: '', order: 'priority' }].forEach(patch => {
        expect(validInvestigation({ ...item, ...patch } as Investigation)).toBe(false);
    });
});

test('list, open, edit and remove recheck the user and operate only in the signed-in namespace', async () => {
    const other = { ...item, filter: 'jobs' };
    api.mockResolvedValueOnce(context()).mockResolvedValueOnce([stored]);
    await expect(client.list()).resolves.toEqual([saved]);
    expect(api.mock.calls[1][0]).toContain(`${base}?shared=false&limit=${investigationLimit + 1}`);
    api.mockResolvedValueOnce(context()).mockResolvedValueOnce([stored]);
    await client.verify(saved, saved);
    api.mockResolvedValueOnce(context()).mockResolvedValueOnce([stored]).mockResolvedValueOnce({})
        .mockResolvedValueOnce([{ ...stored, ...other }]);
    await expect(client.save(other, saved)).resolves.toEqual([{ id, ...other }]);
    api.mockResolvedValueOnce(context()).mockResolvedValueOnce([{ ...stored, ...other }])
        .mockResolvedValueOnce(null).mockResolvedValueOnce([]);
    await expect(client.remove({ id, ...other })).resolves.toEqual([]);
    expect(api.mock.calls.filter(([, init]) => init.method).map(([url, init]) => [url, init.method]))
        .toEqual([[`${base}/${id}`, 'POST'], [`${base}/${id}`, 'DELETE']]);
});

test('save projects only approved choices and requires exact readback', async () => {
    api.mockResolvedValueOnce(context()).mockResolvedValueOnce([]).mockResolvedValueOnce({}).mockResolvedValueOnce([]);
    const input = { ...item, search: 'private query', role: 'not a filter', results: [{ account: 'example' }] };
    await expect(client.save(input)).rejects.toThrow();
    const [url, init] = api.mock.calls[2];
    expect(url).toBe(base);
    expect(JSON.parse(init.body)).toEqual({ ...item, version: 1, _key: expect.stringMatching(/^inv1-[a-f0-9]{32}$/) });
    expect(api).toHaveBeenCalledTimes(4);
});

test.each([context('other'), context('viewer', ['user']), context('nobody')])('changed session or lost role stops before collection access', async response => {
    api.mockResolvedValueOnce(response);
    await expect(client.verify(saved, saved)).rejects.toThrow();
    expect(api).toHaveBeenCalledTimes(1);
});

test.each([{ _user: 'nobody' }, { _key: '../other' }, { filter: 'not-supported' }, { version: 2 },
    { account: 'should never be here' }, { order: 'unexpected' }])('unexpected storage data never opens or writes', async patch => {
    api.mockResolvedValueOnce(context()).mockResolvedValueOnce([{ ...stored, ...patch }]);
    await expect(client.remove(saved)).rejects.toThrow();
    expect(api).toHaveBeenCalledTimes(2);
});

test('outdated edit, deleted record, duplicate key and uncertain save are not replayed', async () => {
    api.mockResolvedValueOnce(context()).mockResolvedValueOnce([{ ...stored, filter: 'jobs' }]);
    await expect(client.save(item, saved)).rejects.toThrow();
    api.mockResolvedValueOnce(context()).mockResolvedValueOnce([]);
    await expect(client.verify(saved, saved)).rejects.toThrow();
    api.mockResolvedValueOnce(context()).mockResolvedValueOnce([stored, stored]);
    await expect(client.list()).rejects.toThrow();
    api.mockResolvedValueOnce(context()).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('timeout'));
    await expect(client.save(item)).rejects.toThrow();
    expect(api.mock.calls.filter(([, init]) => init.method)).toHaveLength(1);
});
