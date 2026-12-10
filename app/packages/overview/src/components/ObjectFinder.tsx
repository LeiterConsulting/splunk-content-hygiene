import React, { useDeferredValue, useId, useMemo } from 'react';
import Search from '@splunk/react-ui/Search';
import styled from 'styled-components';
import { variables } from '@splunk/themes';
import { SmallText } from '../AppStyles';
import { ContentObject } from '../types';

export function normalizeObjectQuery(value: string): string {
    return value.trim().toLowerCase().replace(/[\s_-]+/g, ' ');
}

const MAX_RESULTS = 40;
type SearchEntry = { object: ContentObject; name: string; canonical: string; app: string; type: string };
const FinderField = styled.div`
    flex: 2 1 280px;
    min-width: 0;
    max-width: 100%;
    > label {
        display: block;
        margin-bottom: ${variables.spacingXSmall};
        color: ${variables.contentColorDefault};
    }
`;

function rank(item: SearchEntry, query: string): number {
    if (!query) { return 0; }
    if (item.name === query || item.canonical === query || (item.type === 'app' && item.app === query)) { return 0; }
    if (item.name.startsWith(query) || item.canonical.startsWith(query)) { return 1; }
    if (item.name.includes(query) || item.canonical.includes(query)) { return 2; }
    if (item.app.includes(query) || item.type.includes(query)) { return 3; }
    return -1;
}

export function ObjectFinder({ label, objects, query, onQuery, onPick, disabled = false, current, scopeHelp }: {
    label: string;
    objects: ContentObject[];
    query: string;
    onQuery: (query: string) => void;
    onPick: (object: ContentObject) => void;
    disabled?: boolean;
    current?: ContentObject;
    scopeHelp?: string;
}): React.ReactElement {
    const id = useId();
    const normalized = normalizeObjectQuery(query);
    const deferred = useDeferredValue(normalized);
    const search = useMemo(() => objects.map(object => ({ object, name: normalizeObjectQuery(object.name),
        canonical: normalizeObjectQuery(object.canonicalName), app: normalizeObjectQuery(object.app),
        type: normalizeObjectQuery(object.objectType) })), [objects]);
    const matches = useMemo(() => search.map(item => ({ item, rank: rank(item, deferred) }))
        .filter(item => item.rank >= 0)
        .sort((a, b) => a.rank - b.rank || a.item.object.name.localeCompare(b.item.object.name) ||
            a.item.object.objectId.localeCompare(b.item.object.objectId)), [search, deferred]);
    const options = normalized === deferred ? matches.slice(0, MAX_RESULTS) : [];
    const byValue = new Map(options.map(({ item }) => [item.object.objectId, item.object]));
    const noMatch = Boolean(normalized && normalized === deferred && !matches.length);
    return <FinderField>
        <label id={`${id}-label`} htmlFor={id}>{label}</label>
        <Search inputRef={(input) => input?.setAttribute('id', id)} labelledBy={`${id}-label`} describedBy={`${id}-help`}
            disabled={disabled} placeholder="Name, app, or type" value={query}
            noOptionsMessage={noMatch ? 'No matching objects' : 'No objects in this scope'}
            isLoadingOptions={normalized !== deferred}
            footerMessage={options.length && matches.length > MAX_RESULTS ? `Showing ${MAX_RESULTS} of ${matches.length}. Type more to narrow the list.` : undefined}
            onChange={(event, { value }) => {
                // Text edits are not selections, even if someone pastes an object ID.
                const picked = event.type === 'change' ? undefined : byValue.get(value);
                if (picked) { onPick(picked); } else { onQuery(value); }
            }}>
            {options.map(({ item: { object } }) => <Search.Option key={object.objectId} value={object.objectId}
                label={object.name} description={`${object.objectType} · ${object.app}${object.sharing === 'user' && object.owner ? ` · ${object.owner}` : ''}`}
                descriptionPosition="bottom" truncate={false} />)}
        </Search>
        <SmallText id={`${id}-help`} aria-live="polite" style={{ overflowWrap: 'anywhere' }}>
            {noMatch ? 'No matching objects. ' : ''}{current ? `Viewing ${current.name}. Choose a result to switch objects.` : scopeHelp}
        </SmallText>
    </FinderField>;
}
