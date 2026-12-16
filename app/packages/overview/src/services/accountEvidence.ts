import type { ContentObject } from '../types';
import { roleNames } from './entitlements';
import { inventoryOwner } from './userUsage';

export interface DirectoryEvidence {
    assigned: string[] | null;
    locked: boolean | null;
    lastLogin: number | null;
}

export function accountEvidence(fields: Record<string, unknown> | undefined, readAt: number): DirectoryEvidence {
    const locked = fields?.['locked-out'];
    const login = fields?.last_successful_login;
    return {
        assigned: roleNames(fields?.roles),
        locked: typeof locked === 'boolean' ? locked : null,
        lastLogin: typeof login === 'number' && Number.isSafeInteger(login) && login > 0 && login <= readAt ? login : null,
    };
}

export type OwnedObject = Pick<ContentObject, 'objectId' | 'name' | 'app' | 'objectType' | 'scheduled' | 'enabled'>;

// Use the scan's ownership only; don't infer ownership from the actor on a job.
export function indexOwnership(objects: ContentObject[], apps: string[], scanId: string) {
    const owners = new Map<string, OwnedObject[]>();
    objects.forEach(({ owner, sharing, inventoryScanId, objectId, name, app, objectType, scheduled, enabled }) => {
        const account = inventoryOwner(owner);
        if (!account || inventoryScanId !== scanId || !apps.includes(app) ||
            (sharing !== 'app' && sharing !== 'global')) { return; }
        const list = owners.get(account) ?? [];
        list.push({ objectId, name, app, objectType, scheduled, enabled });
        owners.set(account, list);
    });
    return owners;
}
