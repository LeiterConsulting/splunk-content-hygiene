import { buildDependencyIndex } from '../services/dependencyGraph';
import { objectDependencyEvidence, savedNavigationTarget, unresolvedReferenceNote } from '../services/objectDependencyEvidence';
import { analyzeRemovalImpact } from '../services/removalImpact';
import { analyzeInventory, AnalysisCompleteness } from '../services/analysis';
import { edge, now, object, review, snapshot } from './milestoneFixtures';

const menu = object('navigation_menu::example::default', 'Navigation Menu');
const unresolved = { ...edge(menu.objectId, 'missing::dashboard::example::reports', 'navigates_to'),
    evidence: 'Declared navigates to: view reports in exact app example. This is a configured interaction, not observed execution or activity.; namespace visibility or multiple candidates prevent deterministic resolution',
    sourceLocation: 'nav.collection.view@name', resolved: false, confidence: 'unknown' as const };
const view = (id: string, app: string, sharing = 'app', canonicalName = 'reports') => ({
    ...object(id, 'Dashboard'), app, sharing, canonicalName, name: `Display ${id}`,
});

test.each([
    ['both matches in the requested app', [view('a', 'example'), view('b', 'example', 'global')], 'multiple_in_app', 2, 0],
    ['one captured exact-app match', [view('a', 'example')], 'one_in_app_unverified', 1, 0],
    ['same name exported from a different app', [view('a', 'search', 'global')], 'exported_elsewhere', 0, 1],
    ['case mismatch, private and unrelated app-local entries', [view('a', 'example', 'app', 'Reports'), view('b', 'example', 'user'), view('c', 'other')], 'none_captured', 0, 0],
] as const)('reports %s without claiming a binding', (_label, views, status, inAppCount, exportedElsewhereCount) => {
    const index = buildDependencyIndex([menu, ...views], [unresolved]);
    const evidence = savedNavigationTarget(unresolved, index);
    expect(evidence).toMatchObject({ status, requestedApp: 'example', requestedView: 'reports', inAppCount, exportedElsewhereCount });
    expect(evidence?.matches).toHaveLength(inAppCount + exportedElsewhereCount);
    expect(unresolvedReferenceNote(unresolved, index)).toBe(evidence?.summary);
    expect(unresolved.resolved).toBe(false);
});

test('matches canonical names, prioritizes the requested app and bounds unique examples across exported apps', () => {
    const views = [view('local', 'example', 'global'), ...Array.from({ length: 12 }, (_, i) => view(`export-${i}`, `app-${String(i).padStart(2, '0')}`, 'global'))];
    const one = savedNavigationTarget(unresolved, buildDependencyIndex([menu, ...views, views[1]], [unresolved]));
    const two = savedNavigationTarget(unresolved, buildDependencyIndex([menu, ...[...views].reverse()], [unresolved]));
    expect(one).toEqual(two);
    expect(one).toMatchObject({ inAppCount: 1, exportedElsewhereCount: 12, omittedCount: 8 });
    expect(one?.matches).toHaveLength(5);
    expect(one?.matches[0]).toMatchObject({ id: 'local', location: 'requested_app' });
});

test('conflicts and links without exact-app provenance never get candidate examples', () => {
    const exported = view('external', 'search', 'global');
    const conflict = { ...unresolved, evidence: 'Another stored record' };
    expect(savedNavigationTarget(unresolved, buildDependencyIndex([menu, exported], [unresolved, conflict]))).toBeNull();
    expect(savedNavigationTarget(conflict, buildDependencyIndex([menu, exported], [conflict]))).toBeNull();
    const otherSource = { ...menu, objectType: 'Workflow Action' };
    expect(savedNavigationTarget(unresolved, buildDependencyIndex([otherSource, exported], [unresolved]))).toBeNull();
    const resolved = { ...unresolved, resolved: true };
    expect(savedNavigationTarget(resolved, buildDependencyIndex([menu, exported], [resolved]))).toBeNull();
});

test('uses original exact-app navigation records without changing graph traversal, impact or the saved review', () => {
    const exported = view('external', 'search', 'global');
    const scan = snapshot([menu, exported], [unresolved]); const reviews = [review(menu.objectId)];
    const before = JSON.stringify([scan, reviews]);
    const impact = analyzeRemovalImpact(menu, scan.objects, scan.edges, reviews, scan.scan, 3, now);
    const index = buildDependencyIndex(scan.objects, scan.edges);
    const evidence = objectDependencyEvidence(menu, index, scan.scan, now);
    expect(evidence.directions[1]).toMatchObject({ counts: { configured: 0, unresolved: 1 }, unresolvedExamples: [
        expect.objectContaining({ evidence: unresolved.evidence, navigationTarget: expect.objectContaining({ status: 'exported_elsewhere' }) }),
    ] });
    expect(index.inbound.get(exported.objectId)).toBeUndefined();
    expect(analyzeRemovalImpact(menu, scan.objects, scan.edges, reviews, scan.scan, 3, now)).toEqual(impact);
    expect(JSON.stringify([scan, reviews])).toBe(before);
    const complete = { dashboards: true } as AnalysisCompleteness;
    const generated = analyzeInventory([menu, exported], [{ objectId: menu.objectId, kind: 'navigation', text: '<nav><view name="reports" /></nav>',
        sourceLocation: 'nav', contextApp: 'example' }], complete);
    const link = generated.edges.find(row => row.relation === 'navigates_to')!;
    expect(link.resolved).toBe(false);
    expect(savedNavigationTarget(link, buildDependencyIndex(generated.objects, generated.edges))?.status).toBe('exported_elsewhere');
});
