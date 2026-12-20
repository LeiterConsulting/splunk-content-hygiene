/* eslint-disable no-underscore-dangle -- Native KV metadata is checked and never copied into the view. */
import { username } from '@splunk/splunk-utils/config';
import { createRESTURL } from '@splunk/splunk-utils/url';
import { splunkRequest } from './rest';
import { Investigation, InvestigationClient, investigationLimit, sameInvestigation, SavedInvestigation, validInvestigation } from './investigations';

const failure = () => new Error('Private investigations could not be verified.');
const roles = ['admin', 'sc_admin', 'content_hygiene_operator', 'content_hygiene_reviewer', 'content_hygiene_viewer'];
const keyPattern = /^inv1-[a-f0-9]{32}$/;

async function collection() {
    const response = await splunkRequest<{ entry: { content: { username: string; roles: string[] } }[] }>(
        `${createRESTURL('authentication/current-context')}?output_mode=json`, { cache: 'no-store' });
    const caller = response.entry[0].content;
    if (!username || username !== caller.username || /^(?:nobody|-|\.\.?)$|[/\\]/i.test(username) ||
        Array.from(username).some(character => character.charCodeAt(0) < 32) ||
        !Array.isArray(caller.roles) || !caller.roles.some(role => roles.includes(role))) { throw failure(); }
    return createRESTURL('storage/collections/data/ch_investigations', { app: 'content_hygiene', owner: username });
}

async function read(url: string): Promise<SavedInvestigation[]> {
    const rows = await splunkRequest<Array<Investigation & { _key: string; _user: string; version: number }>>(
        `${url}?shared=false&limit=${investigationLimit + 1}&sort=_key:1`, { cache: 'no-store' }, [200], 15000, 65536);
    if (!Array.isArray(rows) || rows.length > investigationLimit) { throw failure(); }
    const seen = new Set<string>();
    return rows.map(row => {
        if (!row || row._user !== username || row.version !== 1 || typeof row._key !== 'string' || !keyPattern.test(row._key) ||
            Object.keys(row).sort().join(',') !== '_key,_user,app,filter,order,version,view' ||
            seen.has(row._key) || !validInvestigation(row)) { throw failure(); }
        seen.add(row._key);
        return { id: row._key, view: row.view, app: row.app, filter: row.filter, order: row.order };
    });
}
async function checked(previous?: SavedInvestigation) {
    const url = await collection();
    const rows = await read(url);
    if (previous && !rows.some(r => r.id === previous.id && sameInvestigation(r, previous))) { throw failure(); }
    return { url, rows };
}
export const investigationClient: InvestigationClient = {
    list: async () => read(await collection()),
    async verify(value, previous) {
        if (!validInvestigation(value)) { throw failure(); }
        if (previous) {
            if (!sameInvestigation(value, previous)) { throw failure(); }
            await checked(previous);
        } else { await collection(); }
    },
    async save(value, previous) {
        if (!validInvestigation(value)) { throw failure(); }
        const { url, rows } = await checked(previous);
        if ((!previous && rows.length >= investigationLimit) ||
            rows.some(r => r.id !== previous?.id && sameInvestigation(r, value))) { throw failure(); }
        const id = previous?.id ?? `inv1-${Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),
            byte => byte.toString(16).padStart(2, '0')).join('')}`;
        const { view, app, filter, order } = value;
        await splunkRequest(previous ? `${url}/${id}` : url, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ _key: id, version: 1, view, app, filter, order }),
        }, [200, 201]);
        const updated = await read(url);
        if (!updated.some(r => r.id === id && sameInvestigation(r, value))) { throw failure(); }
        return updated;
    },
    async remove(previous) {
        const { url } = await checked(previous);
        await splunkRequest(`${url}/${previous.id}`, { method: 'DELETE' }, [200, 204]);
        const updated = await read(url);
        if (updated.some(r => r.id === previous.id)) { throw failure(); }
        return updated;
    },
};
