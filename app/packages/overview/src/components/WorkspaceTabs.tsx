import React, { Children, isValidElement, useId, useState } from 'react';
import TabBar from '@splunk/react-ui/TabBar';
import { StyledButton, WorkspacePanel } from '../AppStyles';

interface PanelProps {
    panelId: string;
    label: React.ReactNode;
    count?: number;
    inset?: boolean;
    secondary?: boolean;
    children?: React.ReactNode;
}

function Panel(_props: PanelProps): null { return null; }

/** Native tab navigation with persistent panels: inspecting evidence never resets a draft. */
export function WorkspaceTabs({ children, activePanelId, defaultActivePanelId, onChange, afterTabs }: {
    children: React.ReactNode;
    activePanelId?: string;
    defaultActivePanelId?: string;
    onChange?: (event: React.MouseEvent<HTMLButtonElement> | React.FocusEvent<HTMLButtonElement>, data: { activePanelId?: string }) => void;
    afterTabs?: React.ReactNode;
}): React.ReactElement {
    const id = useId();
    const panels = Children.toArray(children).filter(isValidElement) as React.ReactElement<PanelProps>[];
    const [localId, setLocalId] = useState(defaultActivePanelId ?? panels[0]?.props.panelId);
    const [showMore, setShowMore] = useState(false);
    const active = activePanelId ?? localId;
    const hasSecondary = panels.some((panel) => panel.props.secondary);
    const secondaryActive = panels.some((panel) => panel.props.secondary && panel.props.panelId === active);
    const showingSecondary = showMore || secondaryActive;
    return <>
        <TabBar activeTabId={active} onChange={(event, data) => {
            setLocalId(data.selectedTabId ?? active);
            onChange?.(event, { activePanelId: data.selectedTabId });
        }}>
            {panels.filter((panel) => !panel.props.secondary || showingSecondary).map((panel) => <TabBar.Tab key={panel.props.panelId} tabId={panel.props.panelId}
                id={`${id}-${panel.props.panelId}-tab`} ariaControls={`${id}-${panel.props.panelId}`}
                label={panel.props.label} count={panel.props.count} />)}
        </TabBar>
        {hasSecondary && !secondaryActive ? <StyledButton appearance="subtle" aria-expanded={showingSecondary}
            onClick={() => setShowMore((value) => !value)}>
            {showingSecondary ? 'Hide additional views' : 'Show additional views'}
        </StyledButton> : null}
        {afterTabs}
        {panels.map((panel) => <WorkspacePanel key={panel.props.panelId} id={`${id}-${panel.props.panelId}`}
            role="tabpanel" aria-labelledby={panel.props.secondary && !showingSecondary ? undefined : `${id}-${panel.props.panelId}-tab`} hidden={panel.props.panelId !== active}
            style={panel.props.inset === false ? { padding: 0 } : undefined}>
            {panel.props.children}
        </WorkspacePanel>)}
    </>;
}
WorkspaceTabs.Panel = Panel;
