import type { ChangeSnapshotInfo, InventoryClient, InventorySnapshot } from '../types';
import { edge, object, snapshot } from './milestoneFixtures';

export const oldScan: ChangeSnapshotInfo = { scanId: 'scan-before', completedAt: '2026-11-10T12:00:00Z', limited: false,
    scopeDigest: 'a'.repeat(64), collectorVersions: { dependency_analysis: '1.11.1' } };
export const newScan = { ...oldScan, scanId: 'scan-after', completedAt: '2026-11-11T12:00:00Z' };
export function recorded(info: ChangeSnapshotInfo, missing: Record<string, string[]>) {
    const rows = Object.entries(missing);
    const data = snapshot(rows.map(([id]) => ({ ...object(id), inventoryScanId: info.scanId })),
        rows.flatMap(([id, targets]) => targets.map(t => ({
            ...edge(id, `missing::macro::example::${t}`), resolved: false,
            evidence: 'Argument; no matching target was found in the complete collector result',
        }))));
    data.usage = null;
    data.findings = rows.filter(([, targets]) => targets.length).map(([id]) => ({
        findingId: `repair::${id}`, objectId: id, findingType: 'repair_required', abandonmentConfidence: null,
        removalImpact: null, reasons: [], suggestedAction: 'Check', createdAt: null,
    }));
    data.scan = { ...data.scan, scanId: info.scanId, completedAt: info.completedAt, findingCount: data.findings.length,
        collectorVersions: info.collectorVersions, status: info.limited ? 'partial' : 'succeeded' };
    return data;
}

export function clientFor(before: InventorySnapshot, after: InventorySnapshot, scans = [newScan, oldScan]) {
    const client = { isAvailable: () => true, getLatestSnapshot: jest.fn(), runBoundedScan: jest.fn(),
        runFullScan: jest.fn(), runUsageScan: jest.fn(), listChangeSnapshots: jest.fn(async () => scans),
        getSavedDependencySnapshot: jest.fn(async (id: string) => id === before.scan.scanId ? before : after) };
    return client satisfies InventoryClient;
}
