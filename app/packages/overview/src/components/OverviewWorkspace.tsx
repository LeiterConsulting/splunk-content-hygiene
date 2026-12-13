import React, { useLayoutEffect, useRef, useState } from 'react';
import styled from 'styled-components';
import { variables } from '@splunk/themes';
import {
    ButtonRow, CardBody, CardHeader, CompositionControls, CompositionRow, EmptyState, FilterBar,
    HeaderRow, MetricCard, Page, ReviewStagePill, ScanBanner, SourceBadge, Title, TwoColumnGrid,
} from '../AppStyles';

const Canvas = styled(Page)`
    overflow-wrap: anywhere;
    [data-test='label'] {
        white-space: normal;
        overflow-wrap: anywhere;
    }
    ${HeaderRow} > *,
    ${ButtonRow} > *,
    ${ScanBanner} > * {
        max-width: 100%;
        min-width: 0;
    }
    &[data-overview-width] {
        ${TwoColumnGrid},
        ${CompositionRow} {
            grid-template-columns: minmax(0, 1fr);
        }
        ${CompositionControls} {
            grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
        }
        ${ScanBanner} {
            flex-direction: column;
            align-items: stretch;
        }
    }
    &[data-overview-width='compact'] {
        padding: ${variables.spacingSmall};
        ${ScanBanner},
        ${FilterBar},
        ${CardHeader},
        ${CardBody},
        ${EmptyState},
        ${MetricCard} {
            padding: ${variables.spacingXSmall};
        }
        ${Title} {
            font-size: ${variables.fontSizeLarge};
        }
        ${SourceBadge},
        ${ReviewStagePill} {
            max-width: 100%;
            box-sizing: border-box;
            border-radius: ${variables.borderRadius};
            white-space: normal;
        }
        [data-test='paginator'] {
            flex-wrap: wrap;
            margin-left: 0;
        }
        [data-test='paginator'] [data-test='label'] {
            flex-basis: 100%;
        }
        button[role='combobox'] {
            padding-inline: ${variables.spacingXSmall};
        }
    }
`;

// Modern Splunk can change the app canvas by expanding its sidebar without a
// viewport resize. Only change layout at breakpoints, never remount controls.
function layout(width: number) {
    if (width <= 0 || width >= 820) { return undefined; }
    return width < 300 ? 'compact' : 'stacked';
}

export function OverviewWorkspace({ children }: { children: React.ReactNode }): React.ReactElement {
    const ref = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState<ReturnType<typeof layout>>();
    useLayoutEffect(() => {
        const canvas = ref.current;
        if (!canvas) { return undefined; }
        const measure = () => setWidth(layout(canvas.clientWidth));
        measure();
        if (typeof ResizeObserver === 'undefined') {
            window.addEventListener('resize', measure);
            return () => window.removeEventListener('resize', measure);
        }
        const observer = new ResizeObserver(measure);
        observer.observe(canvas);
        return () => observer.disconnect();
    }, []);
    return <Canvas ref={ref} data-overview-width={width}>{children}</Canvas>;
}
