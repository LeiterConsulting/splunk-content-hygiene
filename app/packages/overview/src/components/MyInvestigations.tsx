import React, { useEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { variables } from '@splunk/themes';
import { ButtonRow, Card, CardBody, CardHeader, CardTitle, FilterField, InlineNotice, Select, SmallText, StyledButton } from '../AppStyles';
import {
    filtersFor, Investigation, InvestigationClient, investigationLimit, investigationTitle, InvestigationView,
    ordersFor, sameInvestigation, SavedInvestigation, templates, validInvestigation, viewLabels,
} from '../services/investigations';
import { Filters } from './InvestigationPerspective';

const Shelf = styled(Card)`
    margin-bottom: ${variables.spacingMedium};
    ${CardHeader} { padding: ${variables.spacingSmall} ${variables.spacingMedium}; }
    ${CardTitle} { font-size: ${variables.fontSizeLarge}; }
    ${CardHeader} > * { min-width: 0; }
    button {
        height: auto;
        min-height: 32px;
    }
`;

const Item = styled.div`
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: ${variables.spacingSmall};
    border-bottom: 1px solid ${variables.borderColorWeak};
    padding-block: ${variables.spacingSmall};
    > * { min-width: 0; }
`;

const unavailable = 'Could not verify private investigations. Reload Overview and check your access before trying again.';
const limitMessage = `You can keep up to ${investigationLimit} investigations. Remove one before saving another.`;

export function SaveInvestigation({ client, value, query }: {
    client: InvestigationClient; value: Investigation; query?: string;
}) {
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const save = async () => {
        setBusy(true);
        try {
            const rows = await client.list();
            if (rows.some(r => sameInvestigation(r, value))) { setMessage('Already in My Investigations.'); }
            else if (rows.length >= investigationLimit) { setMessage(limitMessage); }
            else {
                await client.save(value);
                setMessage('Saved to My Investigations on Overview. Only your view settings were saved.');
            }
        } catch { setMessage(unavailable); }
        finally { setBusy(false); }
    };
    const blocked = Boolean(query?.trim()) || !validInvestigation(value);
    return <div>
        <StyledButton type="button" disabled={busy || blocked} onClick={save}>
            {busy ? 'Saving…' : 'Save investigation'}
        </StyledButton>
        {blocked ? <SmallText>{query?.trim() ? 'Clear the object search to save. Search text stays private.' :
            'This app scope cannot be saved.'}</SmallText> : null}
        {message ? <SmallText role="status">{message}</SmallText> : null}
    </div>;
}

interface Editor {
    mode: 'template' | 'edit' | 'copy' | 'remove';
    draft: Investigation;
    prior?: SavedInvestigation;
}

function describe(value: Investigation) {
    return [investigationTitle(value), value.app || 'All apps', viewLabels[value.view],
        ordersFor(value.view).find(([key]) => key === value.order)![1]].join(' · ');
}

export function MyInvestigations({ client, apps, open }: {
    client: InvestigationClient; apps: string[]; open: (value: Investigation) => void;
}) {
    const [expanded, setExpanded] = useState(false);
    const [rows, setRows] = useState<SavedInvestigation[]>();
    const [edit, setEdit] = useState<Editor>();
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);
    const [template, setTemplate] = useState(0);
    const alive = useRef(false);
    const heading = useRef<HTMLHeadingElement>(null);
    const trigger = useRef<HTMLDivElement>(null);
    const point = useRef<HTMLElement | null>(null);
    useEffect(() => {
        alive.current = true;
        return () => { alive.current = false; };
    }, []);
    const editing = Boolean(edit);
    useEffect(() => {
        if (editing) { heading.current?.focus(); }
        else if (point.current) {
            const target = point.current.isConnected ? point.current : trigger.current?.querySelector('button');
            target?.focus();
            point.current = null;
        }
    }, [editing]);
    const act = async (fn: () => Promise<void>) => {
        if (busy) { return; }
        setBusy(true); setMessage('');
        try { await fn(); }
        catch { if (alive.current) { setMessage(unavailable); } }
        finally { if (alive.current) { setBusy(false); } }
    };
    const toggle = () => {
        if (expanded) { setExpanded(false); setEdit(undefined); setMessage(''); setRows(undefined); return; }
        setExpanded(true);
        act(async () => { const next = await client.list(); if (alive.current) { setRows(next); } });
    };
    const begin = (item: Editor) => {
        point.current = document.activeElement as HTMLElement;
        setEdit(item); setMessage('');
    };
    const launch = (value: Investigation, saved?: SavedInvestigation) => act(async () => {
        await client.verify(value, saved);
        if (alive.current) {
            const { app, view, filter, order } = value;
            open({ app, view, filter, order });
        }
    });
    const apply = () => act(async () => {
        if (!edit) { return; }
        const next = edit.mode === 'remove' && edit.prior ? await client.remove(edit.prior)
            : await client.save(edit.draft, edit.mode === 'edit' ? edit.prior : undefined);
        if (alive.current) {
            setRows(next); setEdit(undefined);
            setMessage(edit.mode === 'remove' ? 'Investigation removed. Reviews and scans are unchanged.' : 'Investigation saved.');
        }
    });
    const draft = edit?.draft;
    const change = (patch: Partial<Investigation>) => {
        if (edit) { setEdit({ ...edit, draft: { ...edit.draft, ...patch } }); setMessage(''); }
    };
    const missing = (value: Investigation) => Boolean(value.app && !apps.includes(value.app));
    const duplicate = draft && rows?.some(row => sameInvestigation(row, draft) &&
        !(edit?.mode === 'edit' && row.id === edit.prior?.id));
    const full = rows && rows.length >= investigationLimit;
    const chosen = templates[template];
    const mode = edit?.mode;
    const title = { edit: 'Edit investigation', copy: 'Duplicate investigation', remove: 'Remove investigation?', template: 'Use template' };
    return <Shelf aria-label="My Investigations">
        <CardHeader>
            <CardTitle>My Investigations</CardTitle>
            <div ref={trigger}>
                <StyledButton type="button" aria-expanded={expanded} disabled={busy} onClick={toggle}>
                    {expanded ? 'Close investigations' : 'Saved views & templates'}
                </StyledButton>
            </div>
        </CardHeader>
        {expanded ? <CardBody>
            <SmallText>Private view settings only. Opening a view reloads saved evidence. No scan or activity search runs.</SmallText>
            {busy || message ? <SmallText role="status">{busy ? 'Checking your investigations…' : message}</SmallText> : null}
            {edit && mode && draft ? <>
                <h3 ref={heading} tabIndex={-1}>{title[mode]}</h3>
                {mode === 'remove' ? <>
                    <p>{describe(draft)}</p>
                    <SmallText>Only this saved view will be removed. Your scans, decisions and Splunk content stay unchanged.</SmallText>
                    <ButtonRow>
                        <StyledButton type="button" disabled={busy} onClick={apply}>Remove investigation</StyledButton>
                        <StyledButton type="button" disabled={busy} onClick={() => setEdit(undefined)}>Cancel</StyledButton>
                    </ButtonRow>
                </> : <>
                    <Filters aria-label="Investigation settings" onSubmit={e => e.preventDefault()}>
                        <FilterField>View<Select value={draft.view} disabled={busy} onChange={event => {
                            const view = event.currentTarget.value as InvestigationView;
                            change({ view, filter: filtersFor(view)[0][0], order: 'priority' });
                        }}>
                            {Object.entries(viewLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                        </Select></FilterField>
                        <FilterField>App<Select value={draft.app} disabled={busy} onChange={event => change({ app: event.currentTarget.value })}>
                            <option value="">{draft.view === 'governance' ? 'Choose an app' : 'All apps'}</option>
                            {missing(draft) ? <option value={draft.app}>Unavailable app</option> : null}
                            {apps.map(app => <option key={app} value={app}>{app}</option>)}
                        </Select></FilterField>
                        <FilterField>Show<Select value={draft.filter} disabled={busy} onChange={event => change({ filter: event.currentTarget.value })}>
                            {filtersFor(draft.view).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                        </Select></FilterField>
                        {draft.view !== 'governance' ? <FilterField>Sort results<Select value={draft.order} disabled={busy}
                            onChange={event => change({ order: event.currentTarget.value as Investigation['order'] })}>
                            {ordersFor(draft.view).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                        </Select></FilterField> : null}
                    </Filters>
                    {!validInvestigation(draft) || missing(draft) ? <SmallText role="status">Choose an available app to continue.</SmallText> : null}
                    {duplicate ? <SmallText role="status">Already saved. Change a setting to make a different investigation.</SmallText> : null}
                    <ButtonRow>
                        {mode === 'template' ? <StyledButton type="button" $primary
                            disabled={busy || missing(draft) || !validInvestigation(draft)}
                            onClick={() => launch(draft)}>Open investigation</StyledButton> : null}
                        <StyledButton type="button" $primary={mode !== 'template'}
                            disabled={!rows || busy || missing(draft) || !validInvestigation(draft) || duplicate || (full && mode !== 'edit')}
                            onClick={apply}>{mode === 'edit' ? 'Save changes' : 'Save investigation'}</StyledButton>
                        <StyledButton type="button" disabled={busy} onClick={() => { setEdit(undefined); setMessage(''); }}>Cancel</StyledButton>
                    </ButtonRow>
                </>}
            </> : <>
                <Filters aria-label="Start from a template" onSubmit={e => e.preventDefault()}>
                    <FilterField>Template<Select value={String(template)} onChange={event => setTemplate(Number(event.currentTarget.value))}>
                        {templates.map((item, index) => <option key={item.title} value={String(index)}>{item.title}</option>)}
                    </Select></FilterField>
                    <StyledButton type="button" disabled={busy} onClick={() => begin({ mode: 'template',
                        draft: { view: chosen.view, filter: chosen.filter, order: 'priority', app: '' } })}>Use template</StyledButton>
                </Filters>
                {rows?.length === 0 ? <SmallText>No saved views yet. Use a template or save your filters from an investigation.</SmallText> : null}
                {full ? <InlineNotice>{limitMessage}</InlineNotice> : null}
                {rows?.map(row => <Item role="group" aria-label={describe(row)} key={row.id}>
                    <div>
                        <strong>{investigationTitle(row)} · {row.app || 'All apps'}</strong>
                        <SmallText>{viewLabels[row.view]} · {ordersFor(row.view).find(([key]) => key === row.order)![1]}</SmallText>
                        {missing(row) ? <SmallText>App unavailable in this inventory. Edit the scope or check access.</SmallText> : null}
                    </div>
                    <ButtonRow>
                        <StyledButton type="button" disabled={busy || missing(row)} onClick={() => launch(row, row)}>Open</StyledButton>
                        {(['edit', 'copy', 'remove'] as const).map(action => <StyledButton type="button" key={action}
                            disabled={busy || (action === 'copy' && full)} onClick={() => begin({ mode: action, draft: row, prior: row })}>
                            {{ edit: 'Edit', copy: 'Duplicate', remove: 'Remove' }[action]}
                        </StyledButton>)}
                    </ButtonRow>
                </Item>)}
            </>}
        </CardBody> : null}
    </Shelf>;
}
