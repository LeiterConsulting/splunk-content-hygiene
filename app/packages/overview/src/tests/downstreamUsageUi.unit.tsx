import React from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SplunkThemeProvider } from '@splunk/themes';
import { RemovalImpactPanel } from '../components/RemovalImpactPanel';
import { buildDependencyIndex } from '../services/dependencyGraph';
import { analyzeRemovalImpact } from '../services/removalImpact';
import type { DownstreamReport } from '../services/downstreamUsage';
import { edge, object, snapshot } from './milestoneFixtures';

const root = object('Root macro');
const dash = object('Dashboard example', 'Dashboard');
const search = object('Report example', 'Report');
const objects = [root, dash, search];
const edges = [edge(dash.objectId, root.objectId), edge(search.objectId, root.objectId, 'may_use_lookup')];
const index = buildDependencyIndex(objects, edges);
const scope = { object: root, scanId: 'scan-fixture', scanCompletedAt: null };
const analysis = analyzeRemovalImpact(root, objects, edges, [], snapshot(objects, edges).scan);
const week = Date.parse('2026-12-07T00:00:00Z') / 1000;
const report: DownstreamReport = { scanId: scope.scanId, days: 30, start: week - 29 * 86400, end: week + 86400, limited: false, sources: [],
    rows: [{ objectId: dash.objectId, status: 'read', weeks: [{ week, kind: 'dashboard_requests', count: 4 }] },
        { objectId: search.objectId, status: 'read', weeks: [{ week, kind: 'scheduled_jobs', count: 7 }] }] };

test.each(['light', 'dark'] as const)('loads exact downstream paths and resets results on close in %s', async colorScheme => {
    const user = userEvent.setup(); const read = jest.fn().mockResolvedValue(report); const open = jest.fn();
    render(<SplunkThemeProvider family="enterprise" colorScheme={colorScheme}>
        <RemovalImpactPanel selected={root} index={index} analysis={analysis} depth={3} onDepthChange={jest.fn()} onDrillTo={open}
            objectUsageScope={scope} readDownstreamUsage={read} />
    </SplunkThemeProvider>);
    await user.click(screen.getByRole('button', { name: 'Observed downstream usage' }));
    expect(read).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('button', { name: 'Load downstream activity' }));
    const paths = await screen.findByRole('region', { name: 'Dependents and saved paths' });
    expect(within(paths).getByText('Dashboard example → Root macro')).toBeInTheDocument();
    expect(within(paths).getByText(/Potential or unverified path/)).toBeInTheDocument();
    const trend = screen.getByRole('region', { name: 'Downstream weekly activity' });
    const latest = within(trend).getByRole('row', { name: /2026-12-07/ });
    expect(within(latest).getByText('4')).toBeInTheDocument();
    expect(within(latest).getByText('7')).toBeInTheDocument();
    await user.click(within(paths).getByRole('button', { name: dash.name }));
    expect(within(latest).queryByText('7')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Open dependent in Explorer' }));
    expect(open).toHaveBeenCalledWith(dash.objectId);
    expect(read).toHaveBeenCalledWith({ scanId: scope.scanId, scanCompletedAt: null, candidates: [dash, search] }, 30, expect.any(AbortSignal));
    act(() => window.dispatchEvent(new Event('pagehide')));
    expect(screen.queryByRole('region', { name: 'Downstream weekly activity' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Observed downstream usage' }));
    expect(screen.queryByRole('button', { name: 'Load downstream activity' })).not.toBeInTheDocument();
}, 20000);
