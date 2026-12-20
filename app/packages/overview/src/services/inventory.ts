import { username, splunkdPath } from '@splunk/splunk-utils/config';
import { createFetchInit } from '@splunk/splunk-utils/fetch';
import { createRESTURL } from '@splunk/splunk-utils/url';
import { hourlyDetail, readHours } from './usageCoverage';
import { aggregateUsageQuery } from './aggregateUsage';
import { splunkRequest, SplunkRequestError as RestRequestError } from './rest';

import { AnalysisCompleteness, RawAnalysisSource, analyzeInventoryAsync } from './analysis';
import { attachReviewEvidence, configurationFingerprint } from './reviewEvidence';
import { evidenceDigest } from './evidenceDigest';
import { PrivateObjectCount } from './dependencyCoverage';
import { CatalogIssue, decodeEventType, decodeTagBindings, decodeSharedKnowledgeIdentity, MAX_TAG_BINDINGS_PER_STANZA } from './knowledgeCatalog';
import { decodeFieldLineage, FieldCatalog, fieldLineageFacts, readFieldLineageFacts, readFieldProvenance } from './fieldLineage';
import { checkPropsPrecedence, PROPS_READ_BYTES, PropsReadRequest, propsReadPlan } from './propsPrecedence';
import { compareCrossStanzaProps } from './crossStanzaProps';
import { readCallerContext } from './callerContextDiagnostics';
import { readUserUsage, readUsageCatalog, requireNamedUsageAccess } from './userUsageClient';
import { readActivity } from './activityClient';
import {
    CollectedUsageSource,
    DASHBOARD_ACCESS_SOURCE_ID,
    SEARCH_AUDIT_SOURCE_ID,
    UsageActivityAggregate,
    applyUsageEvidence,
    buildUsageEvidence,
    checkedSource,
    sourceCoverageForWindow,
} from './usage';
import {
    AppPage,
    ChangeSnapshot,
    ChangeSnapshotInfo,
    ConfidenceLevel,
    ContentFinding,
    ContentObject,
    DependencyEdge,
    FindingType,
    HealthStatus,
    InventoryClient,
    InventorySnapshot,
    OwnerSummary,
    ScanProgress,
    ScanStatus,
    ScanSummary,
    UsageActivityKind,
    UsageCoverage,
    UsageEvidence,
    UsageSourceSummary,
    UsageSummary,
    UsageWindowDays,
} from '../types';

const APP_ID = 'content_hygiene';
const BOUNDED_SCAN_LIMIT = 100;
const FULL_SCAN_PAGE_SIZE = 200;
const FULL_SCAN_MAX_PER_COLLECTOR = 10000;
const LOCK_KEY = 'inventory_scan_lock';
const LOCK_TTL_MS = 30 * 60 * 1000;
const BATCH_SIZE = 100;
const BATCH_CONCURRENCY = 4;
const SNAPSHOT_PAGE_SIZE = 1000;
// Captured review evidence can be much larger than summary records. Keep each
// detailed read bounded without weakening integrity checks or extending timeouts.
const DETAIL_SNAPSHOT_PAGE_SIZE = 100;
const MANIFEST_KEY = 'inventory_manifest_v2';
const SNAPSHOT_VERSION = 2;

type JsonRecord = Record<string, unknown>;

interface RestAcl {
    app?: string;
    owner?: string;
    sharing?: string;
    perms?: { read?: string[]; write?: string[] };
}

export interface SplunkRestEntry {
    name: string;
    updated?: string;
    acl?: RestAcl;
    content?: JsonRecord;
}

interface SplunkRestResponse {
    entry?: SplunkRestEntry[];
    paging?: {
        total?: number;
    };
}

interface SplunkSearchResponse {
    results?: JsonRecord[];
    messages?: Array<{ type?: string; text?: string }>;
}

interface CollectedEntries {
    entries: SplunkRestEntry[];
    total: number;
    complete: boolean;
}

type ScanMode = 'bounded' | 'full';

interface NamespaceOptions {
    app?: string;
    owner?: string;
}

interface ObjectCollectorDefinition {
    id: string;
    label: string;
    endpoint: string;
    namespace?: NamespaceOptions;
    objectType: string;
}

interface KvScanRecord extends JsonRecord {
    _key: string;
    scan_id: string;
    scan_type: ScanSummary['scanType'];
    status: ScanStatus;
    started_at: string;
    completed_at: string | null;
    object_count: number;
    edge_count: number;
    finding_count: number;
    warnings: string[];
    errors: string[];
    collector_counts: Record<string, number>;
    collector_totals: Record<string, number>;
    collector_native_counts?: Record<string, number>;
    analysis_status?: string;
    inventory_scan_id?: string;
    usage_window_days?: number;
    usage_window_start?: string;
    usage_window_end?: string;
    usage_coverage?: string;
    eligible_object_count?: number;
    fully_covered_object_count?: number;
    observed_object_count?: number;
    usage_sources?: JsonRecord[];
}

interface ScanLockRecord extends JsonRecord {
    _key: string;
    scan_id: string;
    acquired_at: string;
    expires_at: string;
    owner: string;
}

interface KvObjectRecord extends JsonRecord {
    _key: string;
    object_id: string;
    name: string;
    display_name: string;
    object_type: string;
    app: string;
    owner: string | null;
    sharing: string | null;
    enabled: boolean | null;
    scheduled: boolean | null;
    created: null;
    updated: string | null;
    last_used: string | null;
    inbound_references: number;
    outbound_references: number;
    health_status: HealthStatus;
    abandonment_confidence: number | null;
    removal_impact: number | null;
    protected: boolean;
    evidence: string[];
    suggested_action: string;
    source: JsonRecord;
    scan_id: string;
    analysis_warnings?: string[];
}

interface KvOwnerRecord extends JsonRecord {
    _key: string;
    owner: string;
    status: 'active' | 'disabled' | 'locked' | 'not_locked' | 'lock_unknown';
    roles: string[];
    object_count: number;
    active_count: number;
    review_count: number;
    unowned_count: number;
    source: JsonRecord;
    scan_id: string;
}

interface KvEdgeRecord extends JsonRecord {
    edge_id: string;
    source_id: string;
    target_id: string;
    relation: string;
    confidence: string;
    evidence: string;
    source_location: string | null;
    resolved: boolean;
    scan_id: string;
}

interface KvFindingRecord extends JsonRecord {
    finding_id: string;
    object_id: string;
    finding_type: string;
    abandonment_confidence: number | null;
    removal_impact: number | null;
    reasons: string[];
    suggested_action: string;
    created_at: string | null;
    scan_id: string;
}

interface KvUsageEvidenceRecord extends JsonRecord {
    _key: string;
    scan_id: string;
    usage_run_id: string;
    inventory_scan_id: string;
    object_id: string;
    source_id: string;
    source_label: string;
    activity_kind: string;
    window_days: number;
    window_start: string;
    window_end: string;
    coverage: string;
    coverage_start: string | null;
    coverage_end: string | null;
    covered_hours?: number | null;
    attribution?: string;
    last_successful?: string | null;
    source_event_count: number;
    observation_count: number;
    successful_count: number;
    failed_count: number;
    skipped_count: number;
    last_observed: string | null;
    evidence: string[];
}

interface UsageSourceDefinition {
    sourceId: string;
    label: string;
    activityKind: UsageActivityKind;
}

const objectCollectors: ObjectCollectorDefinition[] = [
    {
        id: 'apps',
        label: 'Installed apps',
        endpoint: 'apps/local',
        objectType: 'App',
    },
    {
        id: 'saved_searches',
        label: 'Saved searches, reports, and alerts',
        endpoint: 'saved/searches',
        namespace: { owner: '-', app: '-' },
        objectType: 'Saved Search',
    },
    {
        id: 'dashboards',
        label: 'Dashboards',
        endpoint: 'data/ui/views',
        namespace: { owner: '-', app: '-' },
        objectType: 'Dashboard',
    },
    {
        id: 'macros',
        label: 'Macros',
        endpoint: 'configs/conf-macros',
        namespace: { owner: '-', app: '-' },
        objectType: 'Macro',
    },
    { id: 'workflow_actions', label: 'Workflow actions', endpoint: 'data/ui/workflow-actions',
        namespace: { owner: '-', app: '-' }, objectType: 'Workflow Action' },
    { id: 'navigation', label: 'Navigation menus', endpoint: 'data/ui/nav',
        namespace: { owner: '-', app: '-' }, objectType: 'Navigation Menu' },
    {
        id: 'lookup_definitions',
        label: 'Lookup definitions',
        endpoint: 'data/transforms/lookups',
        namespace: { owner: '-', app: '-' },
        objectType: 'Lookup Definition',
    },
    {
        id: 'automatic_lookups',
        label: 'Automatic lookup rules (props)',
        endpoint: 'data/props/lookups',
        namespace: { owner: '-', app: '-' },
        objectType: 'Automatic Lookup',
    },
    {
        id: 'event_types',
        label: 'Event types',
        endpoint: 'saved/eventtypes',
        namespace: { owner: '-', app: '-' },
        objectType: 'Event Type',
    },
    {
        id: 'tag_bindings',
        label: 'Tag binding stanzas',
        endpoint: 'configs/conf-tags',
        namespace: { owner: '-', app: '-' },
        objectType: 'Tag Binding',
    },
    { id: 'field_extractions', label: 'Field extractions (props)', endpoint: 'data/props/extractions',
        namespace: { owner: '-', app: '-' }, objectType: 'Field Extraction' },
    { id: 'field_aliases', label: 'Field aliases (props)', endpoint: 'data/props/fieldaliases',
        namespace: { owner: '-', app: '-' }, objectType: 'Field Alias' },
    { id: 'calculated_fields', label: 'Calculated fields (props)', endpoint: 'data/props/calcfields',
        namespace: { owner: '-', app: '-' }, objectType: 'Calculated Field' },
    { id: 'field_transforms', label: 'Field transforms', endpoint: 'data/transforms/extractions',
        namespace: { owner: '-', app: '-' }, objectType: 'Field Transform' },
    {
        id: 'lookup_files',
        label: 'Lookup files',
        endpoint: 'data/lookup-table-files',
        namespace: { owner: '-', app: '-' },
        objectType: 'Lookup File',
    },
    {
        id: 'data_models',
        label: 'Data models',
        endpoint: 'datamodel/model',
        namespace: { owner: '-', app: '-' },
        objectType: 'Data Model',
    },
    {
        id: 'indexes',
        label: 'Indexes',
        endpoint: 'data/indexes',
        namespace: { owner: '-', app: '-' },
        objectType: 'Index',
    },
    {
        id: 'sourcetypes',
        label: 'Sourcetypes',
        endpoint: 'saved/sourcetypes',
        namespace: { owner: '-', app: '-' },
        objectType: 'Sourcetype',
    },
];

const usageSourceDefinitions: UsageSourceDefinition[] = [
    {
        sourceId: SEARCH_AUDIT_SOURCE_ID,
        label: 'Splunk search audit',
        activityKind: 'saved_search_execution',
    },
    {
        sourceId: DASHBOARD_ACCESS_SOURCE_ID,
        label: 'Splunk Web access log',
        activityKind: 'dashboard_view',
    },
];

function asRecord(value: unknown): JsonRecord {
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as JsonRecord) : {};
}

function stringValue(value: unknown, fallback = ''): string {
    return typeof value === 'string' ? value : fallback;
}

function booleanValue(value: unknown): boolean | null {
    if (typeof value === 'boolean') {
        return value;
    }
    if (value === '1' || value === 1 || value === 'true') {
        return true;
    }
    if (value === '0' || value === 0 || value === 'false') {
        return false;
    }
    return null;
}

function numberValue(value: unknown): number {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return value;
    }
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
}

function nullableScore(value: unknown): number | null {
    if (value === null || value === undefined || value === '') {
        return null;
    }
    const score = numberValue(value);
    return score >= 0 && score <= 100 ? score : null;
}

function stringArray(value: unknown): string[] {
    if (Array.isArray(value)) {
        return value.filter((item): item is string => typeof item === 'string');
    }
    return typeof value === 'string' && value.length > 0 ? [value] : [];
}

function normalizeTimestamp(value: unknown): string | null {
    if (typeof value !== 'string' || value.length === 0) {
        return null;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime()) || date.getUTCFullYear() <= 1970) {
        return null;
    }
    return date.toISOString();
}

function normalizeSearchTimestamp(value: unknown): string | null {
    if (typeof value === 'number' && Number.isFinite(value)) {
        return Math.abs(value) < 8640000000000 ? new Date(value * 1000).toISOString() : null;
    }
    if (typeof value === 'string' && value.trim().length > 0) {
        const numeric = Number(value);
        if (Number.isFinite(numeric)) {
            return Math.abs(numeric) < 8640000000000 ? new Date(numeric * 1000).toISOString() : null;
        }
    }
    return normalizeTimestamp(value);
}

function usageCoverage(value: unknown): UsageCoverage {
    return value === 'complete' || value === 'partial' || value === 'unavailable'
        ? value
        : 'unavailable';
}

function usageWindowDays(value: unknown): UsageWindowDays {
    return value === 30 || value === 90 || value === 180 ? value : 90;
}

function objectTypeKey(objectType: string): string {
    return ['Saved Search', 'Report', 'Alert'].includes(objectType)
        ? 'saved_search'
        : objectType
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '_');
}

export function canonicalObjectId(
    objectType: string,
    app: string,
    name: string,
    userNamespace: string | null = null,
): string {
    const base = `${objectTypeKey(objectType)}::${app.trim()}`;
    return userNamespace
        ? `${base}::user:${userNamespace.trim()}::${name.trim()}`
        : `${base}::${name.trim()}`;
}

export function stableRecordKey(value: string, prefix = 'obj'): string {
    const modulus = 4294967291;
    let first = 5381;
    let second = 52711;

    for (let index = 0; index < value.length; index += 1) {
        const code = value.charCodeAt(index);
        first = (first * 33 + code) % modulus;
        second = (second * 65599 + code) % modulus;
    }

    const firstHex = first.toString(16).padStart(8, '0');
    const secondHex = second.toString(16).padStart(8, '0');
    return `${prefix}_${firstHex}${secondHex}`;
}

function entryAcl(entry: SplunkRestEntry): RestAcl {
    const content = asRecord(entry.content);
    return entry.acl ?? (asRecord(content['eai:acl']) as RestAcl);
}

function isProtectedObject(
    collectorId: string,
    app: string,
    name: string,
    content: JsonRecord,
): boolean {
    const normalizedApp = app.toLowerCase();
    const normalizedName = name.toLowerCase();
    return (
        (collectorId === 'apps' &&
            (booleanValue(content.core) === true || normalizedApp === 'system')) ||
        (collectorId === 'indexes' &&
            (booleanValue(content.isInternal) === true || normalizedName.startsWith('_'))) ||
        normalizedApp === APP_ID ||
        normalizedApp === 'system' ||
        normalizedApp.startsWith('splunk_') ||
        normalizedApp.startsWith('splunk-')
    );
}

function enabledFromContent(content: JsonRecord): boolean | null {
    const disabled = booleanValue(content.disabled);
    return disabled === null ? null : !disabled;
}

function objectTypeForEntry(collector: ObjectCollectorDefinition, content: JsonRecord): string {
    if (collector.id !== 'saved_searches') {
        return collector.objectType;
    }
    const scheduled = booleanValue(content.is_scheduled) === true;
    const actions = stringValue(content.actions).trim();
    if (scheduled && actions.length > 0) {
        return 'Alert';
    }
    return scheduled ? 'Report' : 'Saved Search';
}

function scheduledFromContent(collectorId: string, content: JsonRecord): boolean | null {
    return collectorId === 'saved_searches' ? booleanValue(content.is_scheduled) : null;
}

export function normalizeObjectEntry(
    entry: SplunkRestEntry,
    collector: ObjectCollectorDefinition,
    scanId: string,
    collectedAt: string,
): KvObjectRecord {
    const content = asRecord(entry.content);
    const acl = entryAcl(entry);
    const app =
        collector.id === 'apps'
            ? entry.name
            : stringValue(acl.app, stringValue(content['eai:appName'], 'unknown'));
    const ownerValue = stringValue(acl.owner, stringValue(content['eai:userName'], ''));
    const owner =
        ownerValue.length === 0 || ownerValue === 'nobody' || ownerValue === 'system'
            ? null
            : ownerValue;
    const sharing = stringValue(acl.sharing) || null;
    const displayName =
        collector.id === 'apps'
            ? stringValue(content.label, entry.name)
            : stringValue(content.label, entry.name);
    const objectType = objectTypeForEntry(collector, content);
    const objectId = canonicalObjectId(
        objectType,
        app,
        entry.name,
        sharing === 'user' ? ownerValue || 'unknown' : null,
    );
    const protectedObject = isProtectedObject(collector.id, app, entry.name, content);
    const enabled = enabledFromContent(content);
    const scheduled = scheduledFromContent(collector.id, content);
    const evidence = [
        `Collected from the ${collector.label} REST endpoint`,
        enabled === false
            ? 'The source object is disabled'
            : 'No usage conclusion was inferred from configuration metadata',
    ];

    return {
        _key: stableRecordKey(`${scanId}::${objectId}`),
        object_id: objectId,
        name: entry.name,
        display_name: displayName,
        object_type: objectType,
        app,
        owner,
        sharing,
        enabled,
        scheduled,
        created: null,
        updated: normalizeTimestamp(entry.updated),
        last_used: null,
        inbound_references: 0,
        outbound_references: 0,
        health_status: protectedObject ? 'protected' : 'unknown',
        abandonment_confidence: null,
        removal_impact: null,
        protected: protectedObject,
        evidence,
        suggested_action: protectedObject
            ? 'Protected from cleanup review'
            : 'Collect usage and dependency evidence before review',
        configuration_fingerprint: configurationFingerprint(content, { ...acl }, collector.id),
        source: {
            collector: collector.id,
            endpoint: collector.endpoint,
            source_name: entry.name,
            collected_at: collectedAt,
        },
        scan_id: scanId,
    };
}

export interface NormalizedKnowledgeCatalog {
    records: KvObjectRecord[];
    sources: RawAnalysisSource[];
    complete: boolean;
    /** All supported shared inventory identities retained, independently of
     * unverified system inheritance, encoding and enabled-state semantics. */
    inventoryComplete: boolean;
    warnings: string[];
}
export const KNOWLEDGE_OBJECT_LIMIT = 10000;
export const FIELD_CATALOGS: FieldCatalog[] = ['field_extractions', 'field_aliases', 'calculated_fields', 'field_transforms'];

/** Strict shared identities, bounded transient sources and no raw source cache. */
export function normalizeInteractionEntries(
    entries: SplunkRestEntry[], collector: ObjectCollectorDefinition, scanId: string, collectedAt: string,
): NormalizedKnowledgeCatalog {
    if (!['workflow_actions', 'navigation'].includes(collector.id)) { throw new Error('Unsupported interaction catalog.'); }
    const expected = collector.id === 'navigation' ? 'Navigation Menu' : 'Workflow Action';
    if (collector.objectType !== expected) { throw new Error('Interaction catalog type mismatch.'); }
    const records = new Map<string, KvObjectRecord>(); const sourceById = new Map<string, RawAnalysisSource>();
    const duplicates = new Set<string>(); const warnings = new Set<string>(); let complete = true; let inventoryComplete = true;
    entries.slice(0, KNOWLEDGE_OBJECT_LIMIT).forEach(entry => {
        const decoded = decodeSharedKnowledgeIdentity(entry, collector.endpoint);
        decoded.issues.forEach(issue => { warnings.add(issue.message); if (issue.code !== 'private_excluded') { complete = false; }
            if (issue.code === 'identity_unavailable') { inventoryComplete = false; } });
        if (!decoded.records.length) { return; }
        const content = asRecord(entry.content);
        const record = normalizeObjectEntry(entry, collector, scanId, collectedAt);
        const state = typeof content.disabled === 'string' ? content.disabled.toLowerCase() : content.disabled;
        record.enabled = booleanValue(state) === null ? null : !booleanValue(state);
        if (record.enabled === null) { complete = false; warnings.add('Interaction enabled state is unavailable; current applicability is not inferred.'); }
        if (records.has(record.object_id) || duplicates.has(record.object_id)) {
            records.delete(record.object_id); sourceById.delete(record.object_id); duplicates.add(record.object_id);
            complete = false; inventoryComplete = false; warnings.add('Duplicate shared interaction identities were omitted instead of choosing a namespace winner.'); return;
        }
        const kind = collector.id === 'navigation' ? 'navigation' as const : 'workflow_action' as const;
        const sourceLocation = kind === 'navigation' ? 'eai:data' : 'workflow_actions.conf';
        const text = kind === 'navigation' ? stringValue(content['eai:data']) : JSON.stringify(Object.fromEntries(
            ['type', 'label', 'disabled', 'search.app', 'search.view', 'search.search_string', 'link.method', 'link.uri']
                .filter(key => content[key] !== undefined).map(key => [key, content[key]])));
        record.evidence.push('Configured interaction only. No menu item, link, workflow search, field token or remote destination is executed.');
        records.set(record.object_id, record);
        sourceById.set(record.object_id, { objectId: record.object_id, kind, text, sourceLocation, contextApp: record.app,
            ...(!text.trim() ? { failure: 'Native navigation source is unavailable; no menu dependencies are guessed.' } : {}) });
    });
    if (entries.length > KNOWLEDGE_OBJECT_LIMIT) { complete = false; inventoryComplete = false; warnings.add('Interaction normalization budget exhausted; additional definitions remain unverified.'); }
    return { records: [...records.values()], sources: [...sourceById.values()], complete, inventoryComplete, warnings: [...warnings] };
}

/** Native field definitions are fingerprinted transiently. Only compact facts
 * with fixed document keys are stored; customer SPL/PCRE is never cached. */
export function normalizeFieldEntries(
    entries: SplunkRestEntry[], collector: ObjectCollectorDefinition, scanId: string, collectedAt: string,
    requestedLimit = KNOWLEDGE_OBJECT_LIMIT,
): NormalizedKnowledgeCatalog {
    const catalog = FIELD_CATALOGS.find(id => id === collector.id);
    const expected = { field_extractions: 'Field Extraction', field_aliases: 'Field Alias',
        calculated_fields: 'Calculated Field', field_transforms: 'Field Transform' };
    if (!catalog || collector.objectType !== expected[catalog]) { throw new Error('Unsupported native field collector or object type.'); }
    const limit = Number.isSafeInteger(requestedLimit) ? Math.min(KNOWLEDGE_OBJECT_LIMIT, Math.max(1, requestedLimit)) : KNOWLEDGE_OBJECT_LIMIT;
    const records: KvObjectRecord[] = []; const sources: RawAnalysisSource[] = [];
    const issues: CatalogIssue[] = []; const seen = new Set<string>(); const collisions = new Set<string>();
    let identityIncomplete = false;
    entries.slice(0, limit).forEach(entry => {
        const decoded = decodeFieldLineage(entry, catalog); issues.push(...decoded.issues);
        if (!decoded.records.length && decoded.issues.some(issue => !['private_excluded', 'unsupported_visibility'].includes(issue.code))) { identityIncomplete = true; }
        decoded.records.forEach(definition => {
            const record = normalizeObjectEntry(entry, collector, scanId, collectedAt);
            record.enabled = definition.enabled;
            const facts = fieldLineageFacts(definition, decoded.issues);
            record.field_lineage = facts;
            record.analysis_warnings = facts.limitations;
            if (seen.has(record.object_id)) { collisions.add(record.object_id); }
            seen.add(record.object_id); records.push(record);
            sources.push({ objectId: record.object_id, kind: 'field_lineage', text: '',
                sourceLocation: facts.sourceLocation, fieldLineage: facts });
        });
    });
    if (entries.length > limit) {
        identityIncomplete = true;
        issues.push({ code: 'limit', message: `Field catalog reached its ${limit}-object budget; remaining definitions are unverified.`, sourceLocation: collector.endpoint });
    }
    if (collisions.size) { identityIncomplete = true; issues.push({ code: 'identity_unavailable',
        message: 'Duplicate shared field identities were omitted instead of selecting a winning definition.', sourceLocation: collector.endpoint }); }
    return { records: records.filter(record => !collisions.has(record.object_id)),
        sources: sources.filter(source => !collisions.has(source.objectId)),
        inventoryComplete: !identityIncomplete,
        complete: !issues.some(issue => issue.code !== 'private_excluded'),
        warnings: [...new Set(issues.filter(issue => issue.code !== 'private_excluded').map(issue => issue.message))] };
}

/** Native stanzas may produce multiple assignment objects. Keep their paging
 * counts separate from produced objects, and never cache raw source searches. */
export function normalizeKnowledgeEntries(
    entries: SplunkRestEntry[], collector: ObjectCollectorDefinition, scanId: string, collectedAt: string,
    requestedLimit = KNOWLEDGE_OBJECT_LIMIT,
): NormalizedKnowledgeCatalog {
    const expectedType = collector.id === 'event_types' ? 'Event Type' : 'Tag Binding';
    if (!['event_types', 'tag_bindings'].includes(collector.id) || collector.objectType !== expectedType) {
        throw new Error('Unsupported native knowledge collector or object type.');
    }
    const objectLimit = Number.isSafeInteger(requestedLimit) ? Math.min(KNOWLEDGE_OBJECT_LIMIT, Math.max(1, requestedLimit)) : KNOWLEDGE_OBJECT_LIMIT;
    const records: KvObjectRecord[] = [];
    const sources: RawAnalysisSource[] = [];
    const issues: CatalogIssue[] = [];
    const seen = new Set<string>();
    const collisions = new Set<string>();
    /* eslint-disable no-restricted-syntax -- Catalog expansion stops at a fixed per-family object budget. */
    for (const entry of entries) {
        if (records.length >= objectLimit) {
            issues.push({ code: 'limit', message: `Knowledge-object normalization reached its ${objectLimit}-object budget; additional native entries remain unverified.`, sourceLocation: collector.endpoint });
            break;
        }
        const decoded = collector.id === 'event_types'
            ? decodeEventType(entry, `eventtypes.conf[${JSON.stringify(entry.name)}].search`)
            : decodeTagBindings(entry, 'tags.conf');
        issues.push(...decoded.issues);
        for (const definition of decoded.records) {
            if (records.length >= objectLimit) {
                issues.push({ code: 'limit', message: `Knowledge-object normalization reached its ${objectLimit}-object budget; additional assignments remain unverified.`, sourceLocation: collector.endpoint });
                break;
            }
            let normalized: KvObjectRecord;
            let source: RawAnalysisSource;
            if ('search' in definition) {
                normalized = normalizeObjectEntry(entry, collector, scanId, collectedAt);
                source = { objectId: normalized.object_id, kind: 'event_type', text: definition.search, sourceLocation: definition.sourceLocation };
            } else {
                // Fixed document keys only: field names and tags stay values,
                // including dots, dollar signs and prototype-like tag names.
                const content = { native_stanza: definition.nativeName, tag: definition.tag, field: definition.field,
                    rawFieldValue: definition.rawFieldValue, literalFieldValue: definition.literalFieldValue,
                    configuredEnabled: definition.configuredEnabled, enabled: definition.enabled,
                    disabled: definition.enabled === null ? null : !definition.enabled,
                    label: `${definition.tag} · ${definition.field}=${definition.rawFieldValue}` };
                normalized = normalizeObjectEntry({ ...entry, acl: entryAcl(entry), name: definition.canonicalName, content }, collector, scanId, collectedAt);
                normalized.enabled = definition.enabled;
                normalized.source.source_name = definition.nativeName;
                source = { objectId: normalized.object_id, kind: 'tag_binding', text: JSON.stringify(content), sourceLocation: definition.sourceLocation };
            }
            if (decoded.issues.length) { normalized.analysis_warnings = [...new Set(decoded.issues.map(issue => issue.message))]; }
            if (seen.has(normalized.object_id)) { collisions.add(normalized.object_id); }
            seen.add(normalized.object_id);
            records.push(normalized); sources.push(source);
        }
    }
    /* eslint-enable no-restricted-syntax */
    if (collisions.size) { issues.push({ code: 'identity_unavailable',
        message: 'Duplicate shared identities were omitted rather than overwriting one namespace candidate with another.', sourceLocation: collector.endpoint }); }
    return { records: records.filter(record => !collisions.has(record.object_id)),
        sources: sources.filter(source => !collisions.has(source.objectId)),
        complete: !issues.some(issue => issue.code !== 'private_excluded'),
        inventoryComplete: !issues.some(issue => ['identity_unavailable', 'invalid_definition', 'invalid_binding', 'limit'].includes(issue.code)),
        warnings: [...new Set(issues.filter(issue => issue.code !== 'private_excluded').map(issue => issue.message))],
    };
}

function analysisSourceForEntry(
    entry: SplunkRestEntry,
    collector: ObjectCollectorDefinition,
    record: KvObjectRecord,
): RawAnalysisSource | null {
    const content = asRecord(entry.content);
    let text = '';
    let kind: RawAnalysisSource['kind'] = 'spl';
    let sourceLocation = 'configuration';

    if (collector.id === 'saved_searches') {
        text = stringValue(content.search);
        sourceLocation = 'search';
    } else if (collector.id === 'macros') {
        text = stringValue(content.definition);
        sourceLocation = 'definition';
    } else if (collector.id === 'dashboards') {
        text = stringValue(content['eai:data']);
        kind = 'dashboard';
        sourceLocation = 'eai:data';
    } else if (collector.id === 'lookup_definitions') {
        text = stringValue(content.filename);
        kind = 'lookup';
        sourceLocation = 'filename';
        if (!text.trim() && (content.collection || content.external_cmd || content.external_type)) {
            return { objectId: record.object_id, kind, text: '', sourceLocation,
                failure: 'KV or external lookup backend relationships are outside the supported file-reference coverage.', failureTargets: [] };
        }
    } else if (collector.id === 'data_models') {
        text = stringValue(content.description);
        kind = 'data_model';
        sourceLocation = 'description';
    } else if (collector.id === 'automatic_lookups') {
        text = JSON.stringify(Object.fromEntries(['stanza', 'attribute', 'transform', 'type', 'value', 'disabled']
            .filter((key) => content[key] !== undefined).map((key) => [key, content[key]])));
        kind = 'automatic_lookup';
        sourceLocation = 'props.conf';
    }

    const expectedFields: Record<string, string> = { saved_searches: 'search', macros: 'definition', dashboards: 'eai:data', data_models: 'description' };
    const expected = expectedFields[collector.id];
    if (expected && (typeof content[expected] !== 'string' ||
        (['dashboards', 'data_models'].includes(collector.id) && !text.trim()))) {
        return { objectId: record.object_id, kind, text: '', sourceLocation,
            failure: `The returned ${collector.label.toLowerCase()} definition is empty or unavailable; source coverage is unverified.` };
    }

    return text.trim()
        ? {
              objectId: record.object_id,
              kind,
              text,
              sourceLocation,
          }
        : null;
}

function normalizeOwnerEntry(
    entry: SplunkRestEntry,
    scanId: string,
    collectedAt: string,
): KvOwnerRecord {
    const content = asRecord(entry.content);
    const lockedOut = content['locked-out'];
    const roles = stringArray(content.roles);

    return {
        _key: stableRecordKey(`${scanId}::${entry.name}`, 'owner'),
        owner: entry.name,
        status: typeof lockedOut === 'boolean' ? lockStatus(lockedOut) : 'lock_unknown',
        roles,
        object_count: 0,
        active_count: 0,
        review_count: 0,
        unowned_count: 0,
        source: {
            collector: 'owners',
            endpoint: 'authentication/users',
            collected_at: collectedAt,
        },
        scan_id: scanId,
    };
}

function collectionUrl(collection: string, suffix = ''): string {
    return createRESTURL(`storage/collections/data/${collection}${suffix}`, {
        owner: 'nobody',
        app: APP_ID,
    });
}

function withQuery(url: string, query: Record<string, string | number>): string {
    const search = new URLSearchParams();
    Object.entries(query).forEach(([key, value]) => search.set(key, String(value)));
    return `${url}?${search.toString()}`;
}

let activeScanController: AbortController | null = null;
async function requestJson<T>(url: string, init: RequestInit = {}, statuses = [200]): Promise<T> {
    return splunkRequest<T>(
        url,
        { ...init, signal: init.signal ?? activeScanController?.signal },
        statuses,
    );
}

async function runOneshotSearch(search: string, start: number, end: number): Promise<SplunkSearchResponse> {
    const body = new URLSearchParams();
    body.set('search', search);
    body.set('earliest_time', String(start));
    body.set('latest_time', String(end));
    body.set('exec_mode', 'oneshot');
    body.set('output_mode', 'json');
    body.set('count', '0');
    body.set('max_time', '120');
    body.set('timeout', '130');
    try {
        return await splunkRequest<SplunkSearchResponse>(
            createRESTURL('search/jobs', {
                owner: username || '-',
                app: APP_ID,
            }),
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                },
                cache: 'no-store',
                body: body.toString(),
                signal: activeScanController?.signal,
            },
            [200, 201],
            140000,
        );
    } catch (error) {
        if (error instanceof Error && error.name === 'TimeoutError') {
            throw new Error(
                'The telemetry search exceeded the 140-second interactive safety limit.',
            );
        }
        throw error;
    }
}

async function collectUsageSource(
    definition: UsageSourceDefinition,
    windowStart: string,
    windowEnd: string,
): Promise<CollectedUsageSource> {
    const start = Date.parse(windowStart) / 1000;
    const end = Date.parse(windowEnd) / 1000;
    const response = await runOneshotSearch(aggregateUsageQuery(definition.activityKind, start, end), start, end);
    const rows = response.results ?? [];
    const spans = rows.filter(row => row.record_kind === 'coverage');
    const coverageRow = spans.length === 1 ? spans[0] : null;
    const activityRows = rows.filter(row => row.record_kind === 'activity');
    const sourceEventCount = numberValue(coverageRow?.events);
    const coveredHours = readHours(coverageRow?.hours);
    const coverageStart = normalizeSearchTimestamp(coverageRow?.first);
    const coverageEnd = normalizeSearchTimestamp(coverageRow?.last);
    const sourceWindowCoverage = sourceCoverageForWindow(
        sourceEventCount,
        coverageStart,
        coverageEnd,
        windowStart,
        windowEnd,
        coveredHours,
    );
    const activities: UsageActivityAggregate[] = activityRows
        .map((row) => ({
            app: stringValue(row.activity_app),
            name: stringValue(row.activity_name),
            user: null,
            observationCount: numberValue(row.observation_count),
            successfulCount: numberValue(row.successful_count),
            failedCount: numberValue(row.failed_count),
            skippedCount: numberValue(row.skipped_count),
            lastObserved: normalizeSearchTimestamp(row.last_observed),
            lastSuccessful: normalizeSearchTimestamp(row.last_success),
            conflict: numberValue(row.conflict) > 0 || [row.successful_count, row.failed_count, row.skipped_count]
                .some(value => readHours(value) === null),
        }))
        .filter(
            (activity) =>
                activity.app.length > 0 &&
                activity.name.length > 0 &&
                Number.isSafeInteger(activity.observationCount) && activity.observationCount > 0,
        );
    const truncated = activityRows.length >= 10000;
    const responseWarnings: string[] = [];
    if (rows.length !== activities.length + 1 || !coverageRow) {
        responseWarnings.push('Some usage results could not be verified.');
    }
    if (response.messages?.some(message => ['WARN', 'ERROR', 'FATAL'].includes(message.type ?? ''))) {
        responseWarnings.push('Splunk reported a warning or error while reading activity.');
    }
    const coverage: UsageCoverage =
        sourceWindowCoverage === 'complete' && (truncated || responseWarnings.length > 0)
            ? 'partial'
            : sourceWindowCoverage;
    const warnings = [
        coverage === 'unavailable'
            ? 'No source events were visible, so absence of object activity cannot be interpreted.'
            : null,
        coverage === 'partial'
            ? `${hourlyDetail(windowStart, windowEnd, coveredHours)}. The requested window could not be verified.`
            : null,
        truncated ? 'Activity aggregation reached the 10,000-row safety cap.' : null,
        ...responseWarnings,
    ].filter((value): value is string => Boolean(value));

    const signal = activeScanController?.signal;
    // Use the same account visibility boundary and bounded paging as named
    // reads. This projection contains only catalog metadata, never actors.
    const catalog = signal ? await requireNamedUsageAccess(signal)
        .then(() => readUsageCatalog(definition.activityKind, '-', signal)).catch(() => null) : null;
    if (signal?.aborted) { throw new Error('Usage check cancelled.'); }
    return {
        activities,
        catalog,
        summary: {
            sourceId: definition.sourceId,
            label: definition.label,
            activityKind: definition.activityKind,
            coverage,
            coverageStart,
            coverageEnd,
            sourceEventCount,
            coveredHours,
            activityRecordCount: activities.length,
            matchedObjectCount: 0,
            truncated,
            warning: warnings.length > 0 ? warnings.join(' ') : null,
        },
    };
}

async function collectEntries(
    collector: ObjectCollectorDefinition,
    mode: ScanMode,
): Promise<CollectedEntries> {
    const maximum = mode === 'bounded' ? BOUNDED_SCAN_LIMIT : FULL_SCAN_MAX_PER_COLLECTOR;
    const pageSize = mode === 'bounded' ? BOUNDED_SCAN_LIMIT : FULL_SCAN_PAGE_SIZE;
    const entries: SplunkRestEntry[] = [];
    const strictNative = ['event_types', 'tag_bindings', 'workflow_actions', 'navigation'].includes(collector.id) || FIELD_CATALOGS.includes(collector.id as FieldCatalog);
    const pages = new Set<string>();
    let expectedTotal: number | null = null;
    let total = 0;
    let offset = 0;

    /* eslint-disable no-await-in-loop -- collector pages are intentionally serial to cap search-head request load. */
    while (entries.length < maximum) {
        const count = Math.min(pageSize, maximum - entries.length);
        const url = withQuery(createRESTURL(collector.endpoint, collector.namespace), {
            count,
            offset,
            output_mode: 'json',
            ...(strictNative ? { sort_key: 'name', sort_dir: 'asc' } : {}),
        });
        // Inventory does not need sign-in timestamps. Only the explicit live
        // investigation requests that field, never a persisted owner scan.
        const response = collector.id === 'owners'
            ? await requestJson<SplunkRestResponse>(`${url}&f=name&f=roles&f=locked-out`, { cache: 'no-store' })
            : await requestJson<SplunkRestResponse>(url);
        const page = response.entry ?? [];
        if (strictNative) {
            if (!Array.isArray(response.entry) || !Number.isInteger(response.paging?.total) ||
                Number(response.paging?.total) < 0 || page.length > count) {
                throw new Error('Native knowledge catalog has no authoritative bounded entry list or paging total.');
            }
            if (expectedTotal !== null && response.paging!.total !== expectedTotal) {
                throw new Error('Native knowledge catalog paging total changed during collection; run a new scan.');
            }
            expectedTotal = response.paging!.total!;
            const key = JSON.stringify(page.map(entry => [entry.name, entryAcl(entry).app, entryAcl(entry).owner, entryAcl(entry).sharing]));
            if (page.length && pages.has(key)) { throw new Error('Native knowledge catalog repeated a page; collection is unverified.'); }
            pages.add(key);
        }
        total = numberValue(response.paging?.total ?? page.length);
        entries.push(...page);
        offset += page.length;
        if (page.length < count || entries.length >= total) {
            break;
        }
    }
    /* eslint-enable no-await-in-loop */

    return {
        entries,
        total,
        complete: strictNative ? entries.length === total : entries.length >= total,
    };
}

async function collectOwners(mode: ScanMode): Promise<CollectedEntries> {
    return collectEntries(
        {
            id: 'owners',
            label: 'Owners',
            endpoint: 'authentication/users',
            objectType: 'Owner',
        },
        mode,
    );
}

async function batchSave(collection: string, records: JsonRecord[]): Promise<void> {
    const batchCount = Math.ceil(records.length / BATCH_SIZE);
    const batches = Array.from({ length: batchCount }, (_, index) =>
        records.slice(index * BATCH_SIZE, (index + 1) * BATCH_SIZE),
    );
    /* eslint-disable no-await-in-loop -- batch groups cap concurrent KV writes to protect the search head. */
    for (let offset = 0; offset < batches.length; offset += BATCH_CONCURRENCY) {
        const group = batches.slice(offset, offset + BATCH_CONCURRENCY);
        await Promise.all(
            group.map((batch) =>
                requestJson<unknown>(
                    collectionUrl(collection, '/batch_save'),
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(batch),
                    },
                    [200, 201],
                ),
            ),
        );
    }
    /* eslint-enable no-await-in-loop */
}

async function createRecord(collection: string, record: JsonRecord): Promise<void> {
    await requestJson<unknown>(
        collectionUrl(collection),
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(record),
        },
        [200, 201],
    );
}

async function updateRecord(collection: string, key: string, record: JsonRecord): Promise<void> {
    if (!key || typeof key !== 'string') {
        throw new Error('Refusing to update a KV record without an explicit identity.');
    }
    // KV POST replaces the document. Preserve lifecycle/provenance fields when
    // applying a checkpoint; it is not a server-side partial merge.
    const previous = await getRecord<JsonRecord>(collection, key);
    if (!previous) {
        throw new Error(`The app-local ${collection} record is no longer available.`);
    }
    const merged = Object.fromEntries(
        Object.entries({ ...previous, ...record }).filter(
            ([name]) => name !== '_key' && name !== '_user',
        ),
    );
    await requestJson<unknown>(
        collectionUrl(collection, `/${encodeURIComponent(key)}`),
        {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(merged),
        },
        [200, 201],
    );
}

async function getRecord<T>(collection: string, key: string): Promise<T | null> {
    try {
        return await requestJson<T>(collectionUrl(collection, `/${encodeURIComponent(key)}`));
    } catch (error) {
        if (error instanceof RestRequestError && error.status === 404) {
            return null;
        }
        throw error;
    }
}

async function deleteRecord(collection: string, key: string): Promise<void> {
    await requestJson<unknown>(
        collectionUrl(collection, `/${encodeURIComponent(key)}`),
        { method: 'DELETE' },
        [200, 204],
    );
}

function createScanId(): string {
    const timestamp = new Date().toISOString().replace(/[-:.TZ]/g, '');
    const random = Math.random().toString(36).slice(2, 8);
    return `scan-${timestamp}-${random}`;
}

async function acquireScanLock(scanId: string): Promise<void> {
    const now = new Date();
    const lock: ScanLockRecord = {
        _key: LOCK_KEY,
        scan_id: scanId,
        acquired_at: now.toISOString(),
        expires_at: new Date(now.getTime() + LOCK_TTL_MS).toISOString(),
        owner: username || 'unknown',
    };

    try {
        await createRecord('ch_settings', lock);
        return;
    } catch (error) {
        if (!(error instanceof RestRequestError) || error.status !== 409) {
            throw error;
        }
    }

    const existing = await getRecord<ScanLockRecord>('ch_settings', LOCK_KEY);
    if (existing && new Date(existing.expires_at).getTime() > Date.now()) {
        throw new Error(`An inventory scan is already running (${existing.scan_id}).`);
    }

    if (existing) {
        const interrupted = await getRecord<KvScanRecord>('ch_scan_runs', existing.scan_id);
        if (interrupted?.status === 'running') {
            await updateRecord('ch_scan_runs', existing.scan_id, {
                status: 'failed',
                completed_at: new Date().toISOString(),
                errors: [
                    ...stringArray(interrupted.errors),
                    'The scan lock expired before the scan completed.',
                ],
            });
        }
        await deleteRecord('ch_settings', LOCK_KEY);
    }

    await createRecord('ch_settings', lock);
}

async function releaseScanLock(scanId: string): Promise<void> {
    const existing = await getRecord<ScanLockRecord>('ch_settings', LOCK_KEY);
    if (existing?.scan_id === scanId) {
        await deleteRecord('ch_settings', LOCK_KEY);
    }
}

async function assertScanLock(scanId: string): Promise<void> {
    const lock = await getRecord<ScanLockRecord>('ch_settings', LOCK_KEY);
    if (lock?.scan_id !== scanId || new Date(lock.expires_at).getTime() <= Date.now()) {
        throw new Error(
            'The collection lock is no longer owned by this scan. The previous baseline was preserved.',
        );
    }
}

function scanRecordToSummary(record: KvScanRecord): ScanSummary {
    const warnings = stringArray(record.warnings);
    const errors = stringArray(record.errors);
    const collectorCountsRecord = asRecord(record.collector_counts);
    const collectorTotalsRecord = asRecord(record.collector_totals);
    const collectorCounts = Object.entries(collectorCountsRecord).reduce<Record<string, number>>(
        (counts, [key, value]) => ({
            ...counts,
            [key]: numberValue(value),
        }),
        {},
    );
    const collectorTotals = Object.entries(collectorTotalsRecord).reduce<Record<string, number>>(
        (totals, [key, value]) => ({
            ...totals,
            [key]: numberValue(value),
        }),
        {},
    );

    return {
        scanId: record.scan_id,
        scanType: record.scan_type,
        status: record.status,
        startedAt: record.started_at,
        completedAt: record.completed_at,
        objectCount: numberValue(record.object_count),
        edgeCount: numberValue(record.edge_count),
        findingCount: numberValue(record.finding_count),
        candidateCount: null,
        warningCount: warnings.length,
        warnings,
        errors,
        collectorCounts,
        collectorTotals,
        collectorNativeCounts: Object.fromEntries(Object.entries(asRecord(record.collector_native_counts))
            .map(([key, value]) => [key, numberValue(value)])),
        collectorVersions: Object.fromEntries(Object.entries(asRecord(record.collector_versions))
            .filter((entry): entry is [string, string] => typeof entry[1] === 'string')),
        parserCounts: Object.fromEntries(Object.entries(asRecord(record.parser_counts))
            .filter((entry): entry is [string, number] => Number.isSafeInteger(entry[1]) && Number(entry[1]) >= 0)),
        analysisStatus:
            record.analysis_status === 'complete' ||
            record.analysis_status === 'partial' ||
            record.analysis_status === 'failed'
                ? record.analysis_status
                : 'pending',
        dataSource: 'live',
        snapshotVersion: numberValue(record.snapshot_version),
    };
}

function isHealthStatus(value: string): value is HealthStatus {
    return ['active', 'dormant', 'orphaned', 'broken', 'unowned', 'protected', 'unknown'].includes(
        value,
    );
}

function isConfidenceLevel(value: string): value is ConfidenceLevel {
    return ['high', 'medium', 'low', 'unknown'].includes(value);
}

function isFindingType(value: string): value is FindingType {
    return [
        'cleanup_candidate',
        'broken_reference',
        'unowned',
        'protected',
        'needs_review',
        'repair_required',
        'insufficient_evidence',
    ].includes(value);
}

function objectRecordToContentObject(record: KvObjectRecord): ContentObject {
    const healthStatus = stringValue(record.health_status, 'unknown');
    const fingerprint = record.configuration_fingerprint as ContentObject['configurationFingerprint'];
    return {
        objectId: stringValue(record.object_id),
        canonicalName: stringValue(record.name),
        name: stringValue(record.display_name, stringValue(record.name)),
        objectType: stringValue(record.object_type, 'Unknown'),
        app: stringValue(record.app, 'unknown'),
        owner: typeof record.owner === 'string' && record.owner.length > 0 ? record.owner : null,
        sharing: stringValue(record.sharing) || null,
        enabled: booleanValue(record.enabled),
        scheduled: booleanValue(record.scheduled),
        updated: normalizeTimestamp(record.updated),
        lastUsed: normalizeTimestamp(record.last_used),
        usageEvidence: null,
        inventoryScanId: record.scan_id,
        configurationFingerprint: fingerprint && !fingerprint.fields ? { ...fingerprint, fields: [] } : fingerprint,
        reviewEvidence: record.review_evidence as ContentObject['reviewEvidence'],
        fieldLineage: readFieldLineageFacts(record.field_lineage),
        callerContext: readCallerContext(record.caller_context),
        analysisWarnings: stringArray(record.analysis_warnings),
        healthStatus: isHealthStatus(healthStatus) ? healthStatus : 'unknown',
        abandonmentConfidence: nullableScore(record.abandonment_confidence),
        removalImpact: nullableScore(record.removal_impact),
        inboundReferences: numberValue(record.inbound_references),
        outboundReferences: numberValue(record.outbound_references),
        protected: Boolean(record.protected),
        evidence: stringArray(record.evidence),
        suggestedAction: stringValue(
            record.suggested_action,
            'Collect usage and dependency evidence before review',
        ),
    };
}

function edgeRecordToDependencyEdge(record: KvEdgeRecord): DependencyEdge {
    const confidence = stringValue(record.confidence, 'unknown');
    return {
        edgeId: stringValue(record.edge_id),
        sourceId: stringValue(record.source_id),
        targetId: stringValue(record.target_id),
        relation: stringValue(record.relation, 'unknown'),
        confidence: isConfidenceLevel(confidence) ? confidence : 'unknown',
        evidence: stringValue(record.evidence, 'No evidence text was recorded'),
        sourceLocation: stringValue(record.source_location) || null,
        resolved: Boolean(record.resolved),
        ...(record.field_provenance ? { fieldProvenance: readFieldProvenance(record.field_provenance) } : {}),
    };
}

function findingRecordToContentFinding(record: KvFindingRecord): ContentFinding {
    const findingType = stringValue(record.finding_type, 'insufficient_evidence');
    return {
        findingId: stringValue(record.finding_id),
        objectId: stringValue(record.object_id),
        findingType: isFindingType(findingType) ? findingType : 'insufficient_evidence',
        abandonmentConfidence: nullableScore(record.abandonment_confidence),
        removalImpact: nullableScore(record.removal_impact),
        reasons: stringArray(record.reasons),
        suggestedAction: stringValue(record.suggested_action, 'Review the recorded evidence'),
        createdAt: normalizeTimestamp(record.created_at),
    };
}

function isUsageActivityKind(value: string): value is UsageActivityKind {
    return value === 'saved_search_execution' || value === 'dashboard_view';
}

function usageEvidenceToRecord(objectId: string, usage: UsageEvidence): KvUsageEvidenceRecord {
    return {
        _key: stableRecordKey(`${usage.usageRunId}::${objectId}`, 'usage'),
        scan_id: usage.usageRunId,
        usage_run_id: usage.usageRunId,
        inventory_scan_id: usage.inventoryScanId,
        object_id: objectId,
        source_id: usage.sourceId,
        source_label: usage.sourceLabel,
        activity_kind: usage.activityKind,
        window_days: usage.windowDays,
        window_start: usage.windowStart,
        window_end: usage.windowEnd,
        coverage: usage.coverage,
        coverage_start: usage.coverageStart,
        coverage_end: usage.coverageEnd,
        covered_hours: usage.coveredHours ?? null,
        attribution: usage.attribution ?? 'unverified',
        last_successful: usage.lastSuccessful ?? null,
        source_event_count: usage.sourceEventCount,
        observation_count: usage.observationCount,
        successful_count: usage.successfulCount,
        failed_count: usage.failedCount,
        skipped_count: usage.skippedCount,
        last_observed: usage.lastObserved,
        evidence: usage.evidence,
    };
}

function usageRecordToEvidence(record: KvUsageEvidenceRecord): UsageEvidence {
    const activityKind = stringValue(record.activity_kind);
    return {
        usageRunId: stringValue(record.usage_run_id),
        inventoryScanId: stringValue(record.inventory_scan_id),
        sourceId: stringValue(record.source_id),
        sourceLabel: stringValue(record.source_label, 'Splunk telemetry'),
        activityKind: isUsageActivityKind(activityKind) ? activityKind : 'saved_search_execution',
        windowDays: usageWindowDays(numberValue(record.window_days)),
        windowStart: normalizeTimestamp(record.window_start) ?? new Date(0).toISOString(),
        windowEnd: normalizeTimestamp(record.window_end) ?? new Date(0).toISOString(),
        coverage: usageCoverage(record.coverage),
        coverageStart: normalizeTimestamp(record.coverage_start),
        coverageEnd: normalizeTimestamp(record.coverage_end),
        coveredHours: readHours(record.covered_hours),
        attribution: ['verified', 'conflict'].includes(record.attribution ?? '') &&
            [record.observation_count, record.successful_count, record.failed_count, record.skipped_count]
                .every(value => readHours(value) !== null)
            ? record.attribution as UsageEvidence['attribution'] : 'unverified',
        lastSuccessful: normalizeTimestamp(record.last_successful),
        sourceEventCount: numberValue(record.source_event_count),
        observationCount: numberValue(record.observation_count),
        successfulCount: numberValue(record.successful_count),
        failedCount: numberValue(record.failed_count),
        skippedCount: numberValue(record.skipped_count),
        lastObserved: normalizeTimestamp(record.last_observed),
        evidence: stringArray(record.evidence),
    };
}

function usageSourceSummaryFromRecord(value: unknown): UsageSourceSummary {
    const record = asRecord(value);
    const activityKind = stringValue(record.activityKind);
    return {
        sourceId: stringValue(record.sourceId),
        label: stringValue(record.label, 'Splunk telemetry'),
        activityKind: isUsageActivityKind(activityKind) ? activityKind : 'saved_search_execution',
        coverage: usageCoverage(record.coverage),
        coverageStart: normalizeTimestamp(record.coverageStart),
        coverageEnd: normalizeTimestamp(record.coverageEnd),
        coveredHours: readHours(record.coveredHours),
        sourceEventCount: numberValue(record.sourceEventCount),
        activityRecordCount: numberValue(record.activityRecordCount),
        matchedObjectCount: numberValue(record.matchedObjectCount),
        truncated: booleanValue(record.truncated) === true,
        warning: stringValue(record.warning) || null,
    };
}

function usageSummaryFromScanRecord(
    record: KvScanRecord,
    currentInventoryScanId: string,
): UsageSummary {
    const warnings = stringArray(record.warnings);
    const windowStart = normalizeTimestamp(record.usage_window_start) ?? record.started_at;
    const windowEnd = normalizeTimestamp(record.usage_window_end) ?? record.completed_at ?? record.started_at;
    const sources = Array.isArray(record.usage_sources) ? record.usage_sources
        .map(usageSourceSummaryFromRecord).map(source => checkedSource(source, windowStart, windowEnd)) : [];
    const legacy = asRecord(record.collector_versions).usage_classification !== '2.0.0' || !sources.length || sources.some(source => source.coveredHours == null && source.coverage !== 'unavailable');
    const savedCoverage = usageCoverage(record.usage_coverage);
    const coverage = savedCoverage === 'complete' && (legacy || combinedUsageCoverage(sources) !== 'complete')
        ? 'partial' : savedCoverage;
    if (legacy) { warnings.push('This check lacks hourly or object identity verification. Run a new usage check before assessing inactivity.'); }
    return {
        runId: record.scan_id,
        inventoryScanId: stringValue(record.inventory_scan_id),
        status: record.status === 'succeeded' && coverage === 'partial' ? 'partial' : record.status,
        startedAt: record.started_at,
        completedAt: record.completed_at,
        windowDays: usageWindowDays(numberValue(record.usage_window_days)),
        windowStart,
        windowEnd,
        coverage,
        eligibleObjectCount: numberValue(record.eligible_object_count),
        fullyCoveredObjectCount: legacy ? 0 : numberValue(record.fully_covered_object_count),
        observedObjectCount: numberValue(record.observed_object_count),
        warningCount: warnings.length,
        warnings,
        sources,
        matchesCurrentInventory: record.inventory_scan_id === currentInventoryScanId,
    };
}

function analyzedObjectToRecord(original: KvObjectRecord, analyzed: ContentObject): KvObjectRecord {
    return {
        ...original,
        inbound_references: analyzed.inboundReferences,
        outbound_references: analyzed.outboundReferences,
        health_status: analyzed.healthStatus,
        abandonment_confidence: analyzed.abandonmentConfidence,
        removal_impact: analyzed.removalImpact,
        evidence: analyzed.evidence,
        analysis_warnings: analyzed.analysisWarnings ?? [],
        suggested_action: analyzed.suggestedAction,
        ...(analyzed.fieldLineage ? { field_lineage: analyzed.fieldLineage } : {}),
        ...(analyzed.callerContext ? { caller_context: analyzed.callerContext } : {}),
    };
}

function dependencyEdgeToRecord(edge: DependencyEdge, scanId: string): KvEdgeRecord {
    return {
        _key: stableRecordKey(`${scanId}::${edge.edgeId}`, 'edge'),
        edge_id: edge.edgeId,
        source_id: edge.sourceId,
        target_id: edge.targetId,
        relation: edge.relation,
        confidence: edge.confidence,
        evidence: edge.evidence,
        source_location: edge.sourceLocation,
        resolved: edge.resolved,
        ...(edge.fieldProvenance ? { field_provenance: edge.fieldProvenance } : {}),
        scan_id: scanId,
    };
}

function contentFindingToRecord(finding: ContentFinding, scanId: string): KvFindingRecord {
    return {
        _key: stableRecordKey(`${scanId}::${finding.findingId}`, 'finding'),
        finding_id: finding.findingId,
        object_id: finding.objectId,
        finding_type: finding.findingType,
        abandonment_confidence: finding.abandonmentConfidence,
        removal_impact: finding.removalImpact,
        reasons: finding.reasons,
        suggested_action: finding.suggestedAction,
        created_at: finding.createdAt,
        scan_id: scanId,
    };
}

async function getCollectionRecords<T>(
    collection: string,
    scanId: string,
    fields?: string,
    pageSize = SNAPSHOT_PAGE_SIZE,
    maxRecords = Number.POSITIVE_INFINITY,
): Promise<T[]> {
    const records: T[] = [];
    let skip = 0;

    /* eslint-disable no-await-in-loop -- KV snapshots are paged serially to avoid unbounded browser memory and request bursts. */
    while (true) {
        const url = withQuery(collectionUrl(collection), {
            query: JSON.stringify({ scan_id: scanId }),
            limit: pageSize,
            sort: '_key:1',
            skip,
            ...(fields ? { fields } : {}),
        });
        const page = await requestJson<T[]>(url);
        if (records.length + page.length > maxRecords) {
            throw new Error('Cached evidence exceeds its verified comparison size.');
        }
        records.push(...page);
        if (page.length < pageSize) {
            break;
        }
        skip += page.length;
    }
    /* eslint-enable no-await-in-loop */

    return records;
}

function changeSnapshotInfo(record: KvScanRecord | null, allowPublishedQuickScan = false): ChangeSnapshotInfo | null {
    if (!record) { return null; }
    const { _key: storedKey } = record;
    if (storedKey !== record.scan_id || !/^scan-[A-Za-z0-9-]+$/.test(record.scan_id) ||
        record.snapshot_version !== SNAPSHOT_VERSION || record.evidence_retired === true ||
        (record.scan_type !== 'full' && !(allowPublishedQuickScan && record.scan_type === 'bounded')) ||
        !['succeeded', 'partial'].includes(record.status) ||
        !record.completed_at || !Number.isFinite(Date.parse(record.completed_at)) ||
        !Number.isSafeInteger(record.object_count) || record.object_count < 1 ||
        !Number.isSafeInteger(record.edge_count) || record.edge_count < 0) {
        return null;
    }
    return {
        scanId: record.scan_id,
        completedAt: new Date(record.completed_at).toISOString(),
        limited: record.status !== 'succeeded' || record.analysis_status !== 'complete',
        scopeDigest: typeof record.comparison_scope_digest === 'string' &&
            /^[a-f0-9]{64}$/.test(record.comparison_scope_digest) ? record.comparison_scope_digest : null,
        collectorVersions: scanRecordToSummary(record).collectorVersions ?? {},
    };
}

async function listChangeSnapshots(): Promise<ChangeSnapshotInfo[]> {
    const records = await requestJson<KvScanRecord[]>(withQuery(collectionUrl('ch_scan_runs'), {
        query: JSON.stringify({ scan_type: 'full', status: { $in: ['succeeded', 'partial'] },
            evidence_retired: { $ne: true }, snapshot_version: SNAPSHOT_VERSION }),
        sort: 'completed_at:-1,_key:1',
        limit: 20,
    }));
    return records.map(record => changeSnapshotInfo(record)).filter((info): info is ChangeSnapshotInfo => info !== null);
}

// Overview omits detailed review manifests. Read only the identities being
// reassessed, pinned to the displayed app and scan. Reject partial batches.
const readReviewEvidence: NonNullable<InventoryClient['readReviewEvidence']> = async (scanId, app, objectIds, signal) => {
    const result = new Map<string, ContentObject['reviewEvidence']>();
    const invalid = () => new Error('Could not verify all selected review evidence. Check the saved inventory in Review Library.');
    if (!/^scan-[A-Za-z0-9-]+$/.test(scanId) || !app.trim() || objectIds.length > 1000 ||
        objectIds.some(id => !id) || new Set(objectIds).size !== objectIds.length) { throw invalid(); }
    let offset = 0;
    while (offset < objectIds.length) {
        const batch = objectIds.slice(offset, offset + 25);
        const url = () => withQuery(collectionUrl('ch_objects'), {
            query: JSON.stringify({ scan_id: scanId, app, object_id: { $in: batch } }),
            fields: 'scan_id:1,app:1,object_id:1,review_evidence:1', limit: batch.length + 1,
        });
        while (batch.length > 1 && url().length > 6300) { batch.pop(); }
        if (url().length > 6300 || signal.aborted) { throw invalid(); }
        // eslint-disable-next-line no-await-in-loop -- Limit memory and concurrent KV reads.
        const page = await splunkRequest<KvObjectRecord[]>(url(), { signal, cache: 'no-store' }, [200], 20000, 4 * 1024 * 1024);
        if (!Array.isArray(page) || page.length !== batch.length) { throw invalid(); }
        page.forEach(row => {
            const evidence = row.review_evidence as ContentObject['reviewEvidence'];
            if (row.scan_id !== scanId || row.app !== app || !batch.includes(row.object_id) || result.has(row.object_id) ||
                (evidence && (evidence.scanId !== scanId || evidence.objectId !== row.object_id))) { throw invalid(); }
            result.set(row.object_id, evidence);
        });
        offset += batch.length;
    }
    return result;
};

async function getChangeSnapshot(scanId: string, app: string): Promise<ChangeSnapshot> {
    if (!/^scan-[A-Za-z0-9-]+$/.test(scanId) || !app.trim()) {
        throw new Error('Choose a retained snapshot and an app.');
    }
    const record = await getRecord<KvScanRecord>('ch_scan_runs', scanId);
    const info = changeSnapshotInfo(record);
    if (!record || !info || info.scanId !== scanId) {
        throw new Error('This snapshot is no longer available. Refresh the snapshot list.');
    }
    if (record.object_count > 60000 || record.edge_count > 150000) {
        throw new Error('This snapshot exceeds the comparison limit (60,000 objects or 150,000 links).');
    }
    const [objectRecords, edgeRecords] = await Promise.all([
        getCollectionRecords<KvObjectRecord>('ch_objects', scanId,
            'object_id:1,name:1,display_name:1,object_type:1,app:1,owner:1,sharing:1,enabled:1,scheduled:1,scan_id:1',
            SNAPSHOT_PAGE_SIZE, record.object_count),
        getCollectionRecords<KvEdgeRecord>('ch_edges', scanId,
            'edge_id:1,source_id:1,target_id:1,relation:1,confidence:1,resolved:1,source_location:1,scan_id:1',
            SNAPSHOT_PAGE_SIZE, record.edge_count),
    ]);
    const ids = new Set(objectRecords.map((item) => item.object_id));
    if (objectRecords.length !== record.object_count || ids.size !== objectRecords.length ||
        objectRecords.some((item) => !item.object_id || !item.app || item.scan_id !== scanId) ||
        edgeRecords.length !== record.edge_count ||
        new Set(edgeRecords.map((edge) => edge.edge_id)).size !== edgeRecords.length ||
        edgeRecords.some((edge) => !edge.edge_id || !edge.target_id || !edge.relation || edge.scan_id !== scanId ||
            !ids.has(edge.source_id) || (edge.resolved && !ids.has(edge.target_id)))) {
        throw new Error('The retained snapshot failed verification or expired. Refresh the snapshot list.');
    }
    const appIds = new Set(objectRecords.filter((item) => item.app === app).map((item) => item.object_id));
    // Load larger field/ACL digests only for the selected namespace.
    const appRecords: KvObjectRecord[] = [];
    let skip = 0;
    /* eslint-disable no-await-in-loop -- Stable paging bounds individual KV responses. */
    while (skip < appIds.size) {
        const page = await requestJson<KvObjectRecord[]>(withQuery(collectionUrl('ch_objects'), {
            query: JSON.stringify({ scan_id: scanId, app }),
            fields: 'object_id:1,app:1,scan_id:1,configuration_fingerprint:1',
            limit: DETAIL_SNAPSHOT_PAGE_SIZE, sort: '_key:1', skip,
        }));
        if (!page.length || skip + page.length > appIds.size) {
            throw new Error('Selected app evidence is incomplete. Refresh the snapshot list.');
        }
        appRecords.push(...page);
        skip += page.length;
    }
    /* eslint-enable no-await-in-loop */
    const appEvidence = new Map(appRecords.map((item) => [item.object_id, item.configuration_fingerprint]));
    if (appEvidence.size !== appIds.size || appRecords.some((item) =>
        item.app !== app || item.scan_id !== scanId || !appIds.has(item.object_id))) {
        throw new Error('Selected app evidence failed verification. Refresh the snapshot list.');
    }
    const retained = changeSnapshotInfo(await getRecord<KvScanRecord>('ch_scan_runs', scanId));
    if (!retained) { throw new Error('This snapshot expired during comparison. Refresh the snapshot list.'); }
    const edges = edgeRecords.filter((edge) => appIds.has(edge.source_id) || appIds.has(edge.target_id))
        .map(edgeRecordToDependencyEdge)
        .map(({ sourceId, targetId, relation, confidence, resolved, sourceLocation }) => ({
            sourceId, targetId, relation, confidence, resolved, sourceLocation,
        }));
    const relevant = new Set([...appIds, ...edges.map((edge) => edge.sourceId)]);
    return {
        info,
        objects: objectRecords.filter((item) => relevant.has(item.object_id)).map((item) => ({
            objectId: item.object_id, name: item.display_name || item.name, objectType: item.object_type,
            app: item.app, owner: item.owner || null, sharing: item.sharing || null,
            enabled: booleanValue(item.enabled), scheduled: booleanValue(item.scheduled),
            configurationFingerprint: appEvidence.get(item.object_id) as ContentObject['configurationFingerprint'],
        })),
        edges,
    };
}

interface InventoryManifest extends JsonRecord {
    _key: string;
    baseline_scan_id: string | null;
    latest_scan_id: string;
    published_at: string;
}

async function getLatestInventoryScanRecord(): Promise<KvScanRecord | null> {
    const manifest = await getRecord<InventoryManifest>('ch_settings', MANIFEST_KEY);
    if (!manifest) {
        return null;
    } // Legacy snapshots do not establish immutable provenance.
    return getRecord<KvScanRecord>(
        'ch_scan_runs',
        manifest.baseline_scan_id ?? manifest.latest_scan_id,
    );
}

async function verifySnapshot(record: KvScanRecord): Promise<void> {
    const [objects, edges, findings, owners] = await Promise.all([
        getCollectionRecords<KvObjectRecord>('ch_objects', record.scan_id, 'object_id:1'),
        getCollectionRecords<KvEdgeRecord>('ch_edges', record.scan_id, 'source_id:1,target_id:1,resolved:1'),
        getCollectionRecords<KvFindingRecord>('ch_findings', record.scan_id, 'object_id:1'),
        getCollectionRecords<KvOwnerRecord>('ch_owners', record.scan_id, 'owner:1'),
    ]);
    const identities = new Set(objects.map((item) => item.object_id));
    if (
        objects.length !== record.object_count ||
        identities.size !== objects.length ||
        edges.length !== record.edge_count ||
        findings.length !== record.finding_count ||
        owners.length !== (record.collector_counts.owners ?? 0) ||
        edges.some(
            (edge) =>
                !identities.has(edge.source_id) ||
                (edge.resolved && !identities.has(edge.target_id)),
        ) ||
        findings.some((item) => !identities.has(item.object_id))
    ) {
        throw new Error(
            'Inventory snapshot verification failed. The previous operational baseline was preserved.',
        );
    }
}

async function publishSnapshot(record: KvScanRecord, collectionComplete: boolean): Promise<void> {
    await verifySnapshot(record);
    await assertScanLock(record.scan_id);
    const previous = await getRecord<InventoryManifest>('ch_settings', MANIFEST_KEY);
    const manifest: InventoryManifest = {
        _key: MANIFEST_KEY,
        baseline_scan_id:
            record.scan_type === 'full' && collectionComplete
                ? record.scan_id
                : (previous?.baseline_scan_id ?? null),
        latest_scan_id: record.scan_id,
        published_at: new Date().toISOString(),
    };
    if (previous) {
        await updateRecord('ch_settings', MANIFEST_KEY, manifest);
    } else {
        await createRecord('ch_settings', manifest);
    }
}

async function retireSnapshots(): Promise<void> {
    const manifest = await getRecord<InventoryManifest>('ch_settings', MANIFEST_KEY);
    if (!manifest) {
        return;
    }
    const records = await requestJson<KvScanRecord[]>(
        withQuery(collectionUrl('ch_scan_runs'), {
            query: JSON.stringify({
                status: { $in: ['succeeded', 'partial', 'failed', 'cancelled'] },
                evidence_retired: { $ne: true },
            }),
            sort: 'started_at:-1',
            limit: 100,
        }),
    );
    const keep = new Set([manifest.latest_scan_id, manifest.baseline_scan_id]);
    records
        .filter((item) => item.scan_type === 'usage' && item.snapshot_version === SNAPSHOT_VERSION)
        .slice(0, 3)
        .forEach((item) => {
            keep.add(item.scan_id);
            keep.add(stringValue(item.inventory_scan_id));
        });
    records
        .filter(
            (item) =>
                ['full', 'bounded'].includes(item.scan_type) &&
                item.snapshot_version === SNAPSHOT_VERSION,
        )
        .slice(0, 3)
        .forEach((item) => keep.add(item.scan_id));
    const retired = records.filter((item) => {
        const { _key: storedKey } = item;
        return (
            typeof item.scan_id === 'string' &&
            /^scan-[A-Za-z0-9-]+$/.test(item.scan_id) &&
            item.scan_id === storedKey &&
            !keep.has(item.scan_id)
        );
    });
    // eslint-disable-next-line no-restricted-syntax -- Retire exact app-owned runs sequentially to bound KV load.
    for (const record of retired) {
        // Every deletion is constrained to an exact app-owned scan.
        // eslint-disable-next-line no-await-in-loop
        await Promise.all(
            ['ch_objects', 'ch_edges', 'ch_findings', 'ch_owners', 'ch_usage_evidence'].map(
                (collection) =>
                    requestJson(
                        `${collectionUrl(collection)}?${new URLSearchParams({ query: JSON.stringify({ scan_id: record.scan_id }) })}`,
                        { method: 'DELETE' },
                        [200, 204],
                    ),
            ),
        );
        // eslint-disable-next-line no-await-in-loop
        await updateRecord('ch_scan_runs', record.scan_id, { evidence_retired: true });
    }
}

async function getLatestUsageScanRecord(): Promise<KvScanRecord | null> {
    const url = withQuery(collectionUrl('ch_scan_runs'), {
        query: JSON.stringify({
            scan_type: 'usage',
            status: { $in: ['succeeded', 'partial', 'failed'] },
            evidence_retired: { $ne: true },
        }),
        sort: 'started_at:-1',
        limit: 1,
    });
    const records = await requestJson<KvScanRecord[]>(url);
    return records[0] ?? null;
}

function lockStatus(locked: boolean) { return locked ? 'locked' : 'not_locked'; }

function scanLock(status: KvOwnerRecord['status']): OwnerSummary['status'] {
    // Prior "active" included missing fields, so does not establish an unlocked account.
    if (status === 'disabled' || status === 'locked') { return 'locked'; }
    return status === 'not_locked' ? 'not_locked' : 'lock_unknown';
}

function summarizeOwners(ownerRecords: KvOwnerRecord[], objects: ContentObject[]): OwnerSummary[] {
    const ownerStatus = new Map<string, OwnerSummary['status']>(
        ownerRecords.map((record): [string, OwnerSummary['status']] => [
            stringValue(record.owner),
            scanLock(record.status),
        ]),
    );
    const summaries = new Map<string, OwnerSummary>();

    ownerStatus.forEach((status, owner) => {
        if (owner) {
            summaries.set(owner, {
                owner,
                status,
                objectCount: 0,
                activeCount: 0,
                reviewCount: 0,
                unownedCount: 0,
            });
        }
    });

    objects.forEach((contentObject) => {
        const sharedScope =
            !contentObject.owner &&
            (contentObject.sharing === 'app' || contentObject.sharing === 'global');
        const userScopedGap = !contentObject.owner && contentObject.sharing === 'user';
        let owner = contentObject.owner ?? 'Ownership metadata unavailable';
        let status: OwnerSummary['status'] = 'unknown';
        if (contentObject.owner) {
            status = ownerStatus.get(contentObject.owner) ?? 'not_returned';
        } else if (sharedScope) {
            owner = 'App/global scope';
            status = 'shared';
        } else if (userScopedGap) {
            owner = 'Unowned';
            status = 'unowned';
        }
        const existing: OwnerSummary = summaries.get(owner) ?? {
            owner,
            status,
            objectCount: 0,
            activeCount: 0,
            reviewCount: 0,
            unownedCount: 0,
        };
        existing.objectCount += 1;
        if (contentObject.healthStatus === 'active') {
            existing.activeCount += 1;
        }
        if (['dormant', 'orphaned', 'broken', 'unowned'].includes(contentObject.healthStatus)) {
            existing.reviewCount += 1;
        }
        if (userScopedGap) {
            existing.unownedCount += 1;
        }
        summaries.set(owner, existing);
    });

    return Array.from(summaries.values()).sort(
        (left, right) =>
            right.objectCount - left.objectCount || left.owner.localeCompare(right.owner),
    );
}

type SnapshotView = AppPage | 'unresolved-queue';

async function loadSnapshot(
    record: KvScanRecord,
    usageRecordOverride?: KvScanRecord,
    page?: SnapshotView,
    savedDependency?: { includeUsage: boolean },
): Promise<InventorySnapshot> {
    const queueOnly = page === 'unresolved-queue';
    const includeEdges = queueOnly || !page || ['dependency-explorer', 'in-use-content', 'review-library'].includes(page);
    const includeOwners = !page || page === 'ownership';
    const includeReviewEvidence = !page || ['cleanup-candidates', 'dependency-explorer', 'review-library', 'in-use-content'].includes(page);
    const includeCallerContext = !page || ['dependency-explorer', 'review-library'].includes(page);
    // Overview needs the two digests for exact-app retention, not the per-field hashes.
    const omitConfiguration = page === 'overview' ? 'configuration_fingerprint.fields:0' : 'configuration_fingerprint:0';
    const usageRecord = savedDependency?.includeUsage === false ? null : usageRecordOverride ?? (await getLatestUsageScanRecord());
    const [objectRecords, edgeRecords, findingRecords, ownerRecords, usageRecords] =
        await Promise.all([
            // A queue needs every endpoint and the unabridged edges (including
            // conflicts), but not Explorer's per-object context or review detail.
            getCollectionRecords<KvObjectRecord>('ch_objects', record.scan_id,
                queueOnly ? 'object_id:1,name:1,display_name:1,object_type:1,app:1,scan_id:1,health_status:1' :
                    `source:0,${omitConfiguration}${includeReviewEvidence ? '' : ',review_evidence:0'}${includeCallerContext ? '' : ',caller_context:0'}`,
                includeReviewEvidence ? DETAIL_SNAPSHOT_PAGE_SIZE : SNAPSHOT_PAGE_SIZE,
                savedDependency ? record.object_count : undefined),
            includeEdges
                ? getCollectionRecords<KvEdgeRecord>('ch_edges', record.scan_id, undefined, SNAPSHOT_PAGE_SIZE,
                    savedDependency ? record.edge_count : undefined)
                : Promise.resolve([]),
            getCollectionRecords<KvFindingRecord>('ch_findings', record.scan_id,
                queueOnly ? 'scan_id:1,object_id:1,finding_id:1,finding_type:1' : undefined, SNAPSHOT_PAGE_SIZE,
                savedDependency ? record.finding_count : undefined),
            includeOwners
                ? getCollectionRecords<KvOwnerRecord>('ch_owners', record.scan_id, 'source:0')
                : Promise.resolve([]),
            usageRecord
                ? getCollectionRecords<KvUsageEvidenceRecord>(
                      'ch_usage_evidence',
                      usageRecord.scan_id,
                  )
                : Promise.resolve([]),
        ]);
    const objectIds = new Set(objectRecords.map((item) => item.object_id));
    if (
        record.snapshot_version !== SNAPSHOT_VERSION ||
        objectRecords.length !== record.object_count ||
        (queueOnly && objectRecords.some(row => !row.object_id || !row.app || !row.object_type || !row.name)) ||
        (savedDependency && (objectRecords.some(row => row.scan_id !== record.scan_id) ||
            edgeRecords.some(row => row.scan_id !== record.scan_id) || findingRecords.some(row => row.scan_id !== record.scan_id))) ||
        objectIds.size !== objectRecords.length ||
        findingRecords.length !== record.finding_count ||
        (includeEdges &&
            (edgeRecords.length !== record.edge_count ||
                edgeRecords.some(
                    (edge) =>
                        !objectIds.has(edge.source_id) ||
                        (edge.resolved && !objectIds.has(edge.target_id)),
                ))) ||
        (includeOwners && ownerRecords.length !== (record.collector_counts.owners ?? 0))
    ) {
        throw new Error(
            'Cached inventory failed integrity verification. Run a complete scan to establish a verified baseline.',
        );
    }
    const baseObjects = objectRecords.map(objectRecordToContentObject);
    const baseFindings = findingRecords.map(findingRecordToContentFinding);
    const usage = usageRecord ? usageSummaryFromScanRecord(usageRecord, record.scan_id) : null;
    const applied = applyUsageEvidence(
        baseObjects,
        baseFindings,
        usageRecords.map(stored => {
            const evidence = usageRecordToEvidence(stored);
            const source = usage?.sources.find(row => row.sourceId === evidence.sourceId);
            if (asRecord(usageRecord?.collector_versions).usage_classification !== '2.0.0') {
                evidence.attribution = 'unverified';
            } else if (!usage || !source || usage.status === 'failed' ||
                evidence.usageRunId !== usage.runId || evidence.inventoryScanId !== usage.inventoryScanId ||
                evidence.windowStart !== usage.windowStart || evidence.windowEnd !== usage.windowEnd ||
                evidence.windowDays !== usage.windowDays || evidence.activityKind !== source.activityKind ||
                evidence.coveredHours !== source.coveredHours ||
                (evidence.coverage === 'complete' && source.coverage !== 'complete')) {
                evidence.attribution = 'conflict';
            }
            return { objectId: stringValue(stored.object_id), usage: evidence };
        }),
        record.scan_id,
    );
    const scan = scanRecordToSummary(record);
    scan.candidateCount = applied.findings.filter((finding) =>
        [
            'cleanup_candidate',
            'broken_reference',
            'unowned',
            'needs_review',
            'repair_required',
        ].includes(finding.findingType),
    ).length;

    return {
        scan,
        usage,
        objects: applied.objects,
        edges: edgeRecords.map(edgeRecordToDependencyEdge),
        findings: applied.findings,
        owners: summarizeOwners(ownerRecords, applied.objects),
    };
}

async function getLatestSnapshot(page?: SnapshotView, exactDependencyScanId?: string): Promise<InventorySnapshot | null> {
    const manifest = await getRecord<InventoryManifest>('ch_settings', MANIFEST_KEY);
    if (!manifest && !exactDependencyScanId) {
        return null;
    }
    const baseline = manifest?.baseline_scan_id ?? manifest?.latest_scan_id;
    const scanId = exactDependencyScanId ?? baseline;
    if (!scanId) { return null; }
    const record = await getRecord<KvScanRecord>('ch_scan_runs', scanId);
    if (exactDependencyScanId) {
        // A published quick scan can be the only available baseline. It can be
        // reopened exactly, but it is not an eligible historical comparison.
        const info = changeSnapshotInfo(record, scanId === baseline && page !== 'unresolved-queue');
        if (!record || info?.scanId !== scanId || !Number.isSafeInteger(record.finding_count) || record.finding_count < 0) {
            throw new Error('This saved scan is no longer available for dependency investigations. Open Explorer without the saved-scan link to view the latest inventory.');
        }
        if (record.object_count > 60000 || record.edge_count > 150000 || record.finding_count > 150000) {
            throw new Error('This saved scan exceeds the dependency investigation limit. The latest inventory has not been substituted.');
        }
        if (scanId !== baseline || page === 'unresolved-queue') {
            return loadSnapshot(record, undefined, page, { includeUsage: false });
        }
    }
    if (!record) {
        throw new Error(
            'The published inventory manifest refers to an unavailable scan. Run a complete scan to rebuild it.',
        );
    }
    const snapshot = await loadSnapshot(record, undefined, page, exactDependencyScanId ? { includeUsage: true } : undefined);
    snapshot.scan.retainedBaseline = manifest?.latest_scan_id !== record.scan_id;
    if (snapshot.scan.retainedBaseline) {
        const check = manifest ? await getRecord<KvScanRecord>('ch_scan_runs', manifest.latest_scan_id) : null;
        snapshot.latestCheck = check ? scanRecordToSummary(check) : null;
    }
    return snapshot;
}

async function getSavedDependencySnapshot(scanId: string, purpose: 'explorer' | 'queue' = 'explorer'): Promise<InventorySnapshot> {
    if (!/^scan-[A-Za-z0-9-]+$/.test(scanId)) { throw new Error('The saved scan identity is invalid.'); }
    const snapshot = await getLatestSnapshot(purpose === 'queue' ? 'unresolved-queue' : 'dependency-explorer', scanId);
    if (!snapshot) { throw new Error('The saved scan is unavailable.'); }
    return snapshot;
}

async function runInventoryScan(
    mode: ScanMode,
    onProgress?: (progress: ScanProgress) => void,
): Promise<InventorySnapshot> {
    if (!splunkdPath) {
        throw new Error('A Splunk Web session is required to run inventory.');
    }

    const scanId = createScanId();
    const startedAt = new Date().toISOString();
    const totalCollectors = objectCollectors.length + 2;
    const collectorCounts: Record<string, number> = {};
    const collectorTotals: Record<string, number> = {};
    const collectorNativeCounts: Record<string, number> = {};
    const completeness: AnalysisCompleteness = {
        apps: false,
        dashboards: false,
        macros: false,
        lookup_definitions: false,
        lookup_files: false,
        saved_searches: false,
        data_models: false,
        indexes: false,
        sourcetypes: false,
        automatic_lookups: false,
        event_types: false,
        tag_bindings: false,
        field_extractions: false,
        field_aliases: false,
        calculated_fields: false,
        field_transforms: false,
    };
    const warnings: string[] = [];
    const errors: string[] = [];
    const allObjectRecords: KvObjectRecord[] = [];
    const analysisSources: RawAnalysisSource[] = [];
    const privateCounts = new Map<string, PrivateObjectCount>();
    const privateTargets: Array<{ collector: string; app: string; name: string }> = [];
    const privateTargetGaps = new Map<string, { collector: string; app: string }>();
    const privateTagTargetCount = { value: 0 };
    const collectorCoverage: Record<string, boolean> = {};
    let completedCollectors = 0;
    let objectCount = 0;
    let edgeCount = 0;
    let findingCount = 0;
    let analysisStatus: ScanSummary['analysisStatus'] = 'pending';
    let scanRecordCreated = false;
    let didPublish = false;
    let collectionComplete = true;
    let scanningRoles: string[] = [];
    let scanningPrincipal = username || 'unknown';
    let identityKnown = false;

    await acquireScanLock(scanId);
    activeScanController = new AbortController();

    const runningRecord: KvScanRecord = {
        _key: scanId,
        scan_id: scanId,
        scan_type: mode,
        status: 'running',
        started_at: startedAt,
        completed_at: null,
        object_count: 0,
        edge_count: 0,
        finding_count: 0,
        warnings: [],
        errors: [],
        collector_counts: {},
        collector_totals: {},
        collector_versions: {
            rest_inventory: '0.2.0',
            dependency_analysis: '1.11.1',
            interaction_dependencies: '1.0.1',
            knowledge_catalogs: '1.0.0',
            field_lineage: '1.4.0',
            props_precedence: '1.0.0',
            props_cross_stanza: '1.0.0',
            props_patterns: '1.0.0',
            props_domains: '1.0.0',
            props_callers: '1.0.0',
            caller_context_diagnostics: '1.0.0',
            classification: '1.0.0',
            review_evidence: '1.0.0',
        },
        scan_limit_per_collector:
            mode === 'bounded' ? BOUNDED_SCAN_LIMIT : FULL_SCAN_MAX_PER_COLLECTOR,
        scan_mode: mode,
        initiated_by: username || 'unknown',
        analysis_status: 'pending',
        snapshot_version: SNAPSHOT_VERSION,
        audience: 'hygiene_roles',
    };

    try {
        await createRecord('ch_scan_runs', runningRecord);
        scanRecordCreated = true;
        try {
            const context = await requestJson<SplunkRestResponse>(withQuery(createRESTURL('authentication/current-context'), { output_mode: 'json' }));
            const content = asRecord(context.entry?.[0]?.content);
            scanningPrincipal = stringValue(content.username, scanningPrincipal);
            scanningRoles = stringArray(content.roles);
            identityKnown = scanningPrincipal !== 'unknown' && scanningRoles.length > 0;
        } catch {
            warnings.push('Scanning identity/roles could not be verified; review coverage remains unverified.');
        }

        /* eslint-disable no-restricted-syntax, no-await-in-loop -- REST collectors run serially to cap search-head load and persist independent checkpoints. */
        for (const collector of objectCollectors) {
            onProgress?.({
                completedCollectors,
                totalCollectors,
                stage: `Collecting ${collector.label.toLowerCase()}`,
            });

            try {
                const collected = await collectEntries(collector, mode);
                collectorCoverage[collector.id] = collected.complete;
                const collectedAt = new Date().toISOString();
                const eligibleEntries = collected.entries.filter(
                    (entry) => entryAcl(entry).sharing !== 'user',
                );
                const excluded = collected.entries.length - eligibleEntries.length;
                collected.entries.filter((entry) => entryAcl(entry).sharing === 'user').forEach((entry) => {
                    const app = stringValue(entryAcl(entry).app).trim() || 'unknown';
                    const key = `${collector.id}\0${app}`;
                    const current = privateCounts.get(key) ?? { collector: collector.id, app, count: 0 };
                    current.count += 1; privateCounts.set(key, current);
                    if (app === 'unknown') { privateTargetGaps.set(key, { collector: collector.id, app }); }
                    if (collector.id === 'tag_bindings') {
                        const content = asRecord(entry.content);
                        const keys = Object.keys(content);
                        const tagKeys = keys.filter(tag => !tag.startsWith('eai:') && tag !== 'disabled');
                        const reservedAmbiguity = keys.some(tag => (tag.startsWith('eai:') || tag === 'disabled') &&
                            (content[tag] === 'enabled' || content[tag] === 'disabled'));
                        if (tagKeys.length > MAX_TAG_BINDINGS_PER_STANZA || app === 'unknown' || reservedAmbiguity) { privateTargetGaps.set(key, { collector: collector.id, app }); }
                        tagKeys.slice(0, MAX_TAG_BINDINGS_PER_STANZA).forEach(tag => {
                            if (privateTagTargetCount.value >= KNOWLEDGE_OBJECT_LIMIT) { privateTargetGaps.set(key, { collector: collector.id, app }); return; }
                            privateTargets.push({ collector: collector.id, app, name: JSON.stringify([entry.name, tag]) });
                            privateTagTargetCount.value += 1;
                        });
                    } else { privateTargets.push({ collector: collector.id, app, name: entry.name }); }
                });
                if (excluded) {
                    warnings.push(
                        `${collector.label}: ${excluded} private object(s) excluded from the shared hygiene inventory.`,
                    );
                }
                let knowledge: NormalizedKnowledgeCatalog | null = null;
                if (FIELD_CATALOGS.includes(collector.id as FieldCatalog)) {
                    knowledge = normalizeFieldEntries(eligibleEntries, collector, scanId, collectedAt);
                } else if (['event_types', 'tag_bindings'].includes(collector.id)) {
                    knowledge = normalizeKnowledgeEntries(eligibleEntries, collector, scanId, collectedAt);
                } else if (['workflow_actions', 'navigation'].includes(collector.id)) {
                    knowledge = normalizeInteractionEntries(eligibleEntries, collector, scanId, collectedAt);
                }
                const records = knowledge?.records ?? eligibleEntries.map((entry) => normalizeObjectEntry(entry, collector, scanId, collectedAt));
                if (knowledge) {
                    analysisSources.push(...knowledge.sources);
                    warnings.push(...knowledge.warnings.map(message => `${collector.label}: ${message}`));
                    collectorCoverage[collector.id] = collected.complete && knowledge.complete;
                    if (!knowledge.inventoryComplete) { collectionComplete = false; }
                }
                await batchSave('ch_objects', records);
                allObjectRecords.push(...records);
                if (!knowledge) { eligibleEntries.forEach((entry, index) => {
                    const source = analysisSourceForEntry(entry, collector, records[index]);
                    if (source) {
                        analysisSources.push(source);
                    }
                }); }
                collectorCounts[collector.id] = records.length;
                collectorTotals[collector.id] = collected.total;
                collectorNativeCounts[collector.id] = collected.entries.length;
                if (collector.id in completeness) {
                    completeness[collector.id as keyof AnalysisCompleteness] = collectorCoverage[collector.id];
                }
                if (!collected.complete) {
                    collectionComplete = false;
                    const scanLabel = mode === 'bounded' ? 'bounded live scan' : 'full scan';
                    warnings.push(knowledge
                        ? `${collector.label}: ${scanLabel} read ${collected.entries.length.toLocaleString()} of ${collected.total.toLocaleString()} visible native entries and produced ${records.length.toLocaleString()} supported shared objects.`
                        : `${collector.label}: ${scanLabel} cached ${records.length.toLocaleString()} of ${collected.total.toLocaleString()} visible records.`);
                }
                objectCount += records.length;
            } catch (error) {
                collectorCoverage[collector.id] = false;
                collectionComplete = false;
                if (activeScanController?.signal.aborted) {
                    throw error;
                }
                const message = error instanceof Error ? error.message : 'Unknown collector error';
                warnings.push(`${collector.label}: ${message}`);
                collectorCounts[collector.id] = 0;
                collectorTotals[collector.id] = 0;
                collectorNativeCounts[collector.id] = 0;
            }

            completedCollectors += 1;
            await updateRecord('ch_scan_runs', scanId, {
                object_count: objectCount,
                warnings,
                collector_counts: collectorCounts,
                collector_totals: collectorTotals,
                collector_native_counts: collectorNativeCounts,
                completed_collectors: completedCollectors,
                total_collectors: totalCollectors,
            });
        }
        /* eslint-enable no-restricted-syntax, no-await-in-loop */

        onProgress?.({
            completedCollectors,
            totalCollectors,
            stage: 'Collecting owners',
        });
        try {
            const collected = await collectOwners(mode);
            const collectedAt = new Date().toISOString();
            const ownerRecords = collected.entries.map((entry) =>
                normalizeOwnerEntry(entry, scanId, collectedAt),
            );
            await batchSave('ch_owners', ownerRecords);
            collectorCounts.owners = ownerRecords.length;
            collectorTotals.owners = collected.total;
            collectorNativeCounts.owners = collected.entries.length;
            if (!collected.complete) {
                collectionComplete = false;
                const scanLabel = mode === 'bounded' ? 'bounded live scan' : 'full scan';
                warnings.push(
                    `Owners: ${scanLabel} cached ${ownerRecords.length.toLocaleString()} of ${collected.total.toLocaleString()} visible records.`,
                );
            }
        } catch (error) {
            collectionComplete = false;
            const message = error instanceof Error ? error.message : 'Unknown collector error';
            warnings.push(`Owners: ${message}`);
            collectorCounts.owners = 0;
            collectorTotals.owners = 0;
        }
        completedCollectors += 1;

        onProgress?.({
            completedCollectors,
            totalCollectors,
            stage: 'Extracting dependencies and classifying evidence',
        });
        try {
            const assertionCompleteness: AnalysisCompleteness = {
                ...completeness,
                // The visible sourcetype catalog is useful inventory, but an
                // absent entry does not prove a configured/inactive
                // sourcetype does not exist.
                sourcetypes: false,
            };
            const analysis = await analyzeInventoryAsync(
                allObjectRecords.map(objectRecordToContentObject),
                analysisSources,
                assertionCompleteness,
                { privateObjects: [...privateCounts.values()], privateTargets, privateTargetGaps: [...privateTargetGaps.values()] },
            );
            onProgress?.({ completedCollectors, totalCollectors, stage: 'Cross-checking shared props bindings and inheritance (bounded native reads)' });
            const contexts = await checkPropsPrecedence(analysis.objects, analysis.edges, async (request: PropsReadRequest) => {
                const plan = propsReadPlan(request);
                const url = new URL(createRESTURL(plan.path, { owner: 'nobody', app: request.app }), window.location.origin);
                url.search = plan.query.toString();
                try {
                    const data = await splunkRequest(url.toString(), { method: 'GET', signal: request.signal }, [200], 8000, PROPS_READ_BYTES);
                    return { status: 200, data };
                } catch (error) { return { status: error instanceof RestRequestError ? error.status : 0, data: null }; }
            }, { ...(mode === 'bounded' ? { maxContexts: 32, maxMilliseconds: 15000 } : {}), signal: activeScanController?.signal });
            onProgress?.({ completedCollectors, totalCollectors, stage: 'Comparing captured supported props order (conditional, bounded)' });
            const crossStanza = await compareCrossStanzaProps(contexts.objects, contexts.edges, analysis.propsEventScopes, {
                catalogsComplete: [completeness.field_extractions, completeness.field_aliases, completeness.calculated_fields, completeness.automatic_lookups].every(value => value === true),
                signal: activeScanController?.signal,
            });
            analysis.objects = crossStanza.objects; analysis.edges = crossStanza.edges;
            Object.assign(analysis.parserCounts, contexts.counts);
            Object.assign(analysis.parserCounts, crossStanza.counts);
            if (contexts.counts.props_context_unverified) {
                warnings.push(`Shared props context: ${contexts.counts.props_context_unverified} observation(s) remain unverified. Inspect context reasons; runtime/file/full cross-stanza precedence is not inferred.`);
            }
            if (crossStanza.counts.props_cross_stanza_unverified || crossStanza.counts.props_cross_stanza_truncated_edges || crossStanza.counts.props_cross_stanza_truncated_objects) {
                warnings.push(`Cross-stanza props: ${crossStanza.counts.props_cross_stanza_unverified} comparison(s) remain unverified. Inspect the captured conjunctive context and limits; no effective winner or removal safety is inferred.`);
            }
            if (analysis.parserWarnings.length) {
                const affectedCount = analysis.objects.filter(
                    (item) => item.analysisWarnings?.length,
                ).length;
                warnings.push(
                    `Dependency parsing: ${affectedCount} object(s) have ${analysis.parserWarnings.length} declared limitations. Use the Dependency Explorer parser-gaps group to inspect source diagnostics. Unsupported or dynamic sources are not treated as complete.`,
                );
            }
            const completeAnalysis =
                collectionComplete &&
                Object.values(completeness).every(Boolean) &&
                analysis.parserWarnings.length === 0;
            const evidenceObjects = await attachReviewEvidence(analysis.objects, analysis.edges, {
                scanId, observedAt: new Date().toISOString(), principal: scanningPrincipal,
                roles: scanningRoles, mode,
                collectionComplete, analysisComplete: completeAnalysis,
                collectors: { ...collectorCoverage },
                coverageContext: { gaps: analysis.coverageGaps, privateObjects: [...privateCounts.values()],
                    collectors: collectorCoverage, identityKnown },
            });
            const analyzedById = new Map(
                evidenceObjects.map((contentObject) => [contentObject.objectId, contentObject]),
            );
            const analyzedRecords = allObjectRecords.map((record) => {
                const analyzed = analyzedById.get(record.object_id);
                return analyzed ? {
                    ...analyzedObjectToRecord(record, analyzed),
                    review_evidence: analyzed.reviewEvidence,
                } : record;
            });
            const edgeRecords = analysis.edges.map((edge) => dependencyEdgeToRecord(edge, scanId));
            const findingRecords = analysis.findings.map((findingValue) =>
                contentFindingToRecord(findingValue, scanId),
            );
            await Promise.all([
                batchSave('ch_objects', analyzedRecords),
                batchSave('ch_edges', edgeRecords),
                batchSave('ch_findings', findingRecords),
            ]);
            edgeCount = edgeRecords.length;
            findingCount = findingRecords.length;
            analysisStatus = completeAnalysis ? 'complete' : 'partial';
            await updateRecord('ch_scan_runs', scanId, {
                edge_count: edgeCount,
                finding_count: findingCount,
                analysis_status: analysisStatus,
                parser_counts: analysis.parserCounts,
            });
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Unknown analysis error';
            warnings.push(`Dependency analysis: ${message}`);
            analysisStatus = 'failed';
        }
        completedCollectors += 1;

        let status: ScanStatus = 'succeeded';
        if (analysisStatus === 'failed') {
            throw new Error(
                'Dependency persistence failed; the previous snapshot remains the operational baseline.',
            );
        }
        if (objectCount === 0) {
            status = 'failed';
        } else if (warnings.length > 0) {
            status = 'partial';
        }
        if (objectCount === 0) {
            errors.push('No collector completed successfully.');
        }

        const completedAt = new Date().toISOString();
        const completedRecord: KvScanRecord = {
            ...runningRecord,
            status,
            completed_at: completedAt,
            object_count: objectCount,
            edge_count: edgeCount,
            finding_count: findingCount,
            warnings,
            errors,
            collector_counts: collectorCounts,
            collector_totals: collectorTotals,
            collector_native_counts: collectorNativeCounts,
            completed_collectors: completedCollectors,
            total_collectors: totalCollectors,
            duration_ms: Date.now() - new Date(startedAt).getTime(),
            analysis_status: analysisStatus,
            // No new REST reads, identities, grants, or credentials are stored.
            ...(identityKnown ? { comparison_scope_digest: evidenceDigest({
                principal: scanningPrincipal, roles: [...scanningRoles].sort(), mode,
                collectors: collectorCoverage,
            }) } : {}),
        };
        await updateRecord('ch_scan_runs', scanId, completedRecord);
        if (status !== 'failed') {
            await publishSnapshot(completedRecord, collectionComplete);
            didPublish = true;
            await retireSnapshots().catch(() => undefined);
        }
        onProgress?.({
            completedCollectors,
            totalCollectors,
            stage: 'Loading live inventory',
        });
        const published = await getLatestSnapshot();
        if (!published) {
            throw new Error('No verified snapshot was published.');
        }
        return published;
    } catch (error) {
        const cancelled = activeScanController?.signal.aborted;
        activeScanController = null;
        if (scanRecordCreated && !didPublish) {
            const message = error instanceof Error ? error.message : 'Unknown scan failure';
            await updateRecord('ch_scan_runs', scanId, {
                status: cancelled ? 'cancelled' : 'failed',
                completed_at: new Date().toISOString(),
                object_count: objectCount,
                warnings,
                errors: [...errors, message],
                collector_counts: collectorCounts,
                collector_totals: collectorTotals,
            }).catch(() => undefined);
        }
        throw error;
    } finally {
        activeScanController = null;
        await releaseScanLock(scanId).catch(() => undefined);
    }
}

function unavailableUsageSource(
    definition: UsageSourceDefinition,
    message: string,
): CollectedUsageSource {
    return {
        activities: [],
        catalog: null,
        summary: {
            sourceId: definition.sourceId,
            label: definition.label,
            activityKind: definition.activityKind,
            coverage: 'unavailable',
            coverageStart: null,
            coverageEnd: null,
            sourceEventCount: 0,
            activityRecordCount: 0,
            matchedObjectCount: 0,
            truncated: false,
            warning: message,
        },
    };
}

function combinedUsageCoverage(sources: UsageSourceSummary[]): UsageCoverage {
    const coverages = sources.map(({ coverage }) => coverage);
    if (coverages.every((coverage) => coverage === 'complete')) {
        return 'complete';
    }
    if (coverages.every((coverage) => coverage === 'unavailable')) {
        return 'unavailable';
    }
    return 'partial';
}

function usageScanStatus(coverage: UsageCoverage): ScanStatus {
    if (coverage === 'complete') {
        return 'succeeded';
    }
    return coverage === 'unavailable' ? 'failed' : 'partial';
}

function usageAnalysisStatus(coverage: UsageCoverage): ScanSummary['analysisStatus'] {
    if (coverage === 'complete') {
        return 'complete';
    }
    return coverage === 'unavailable' ? 'failed' : 'partial';
}

async function runUsageScan(
    windowDays: UsageWindowDays,
    onProgress?: (progress: ScanProgress) => void,
): Promise<InventorySnapshot> {
    if (!splunkdPath) {
        throw new Error('A Splunk Web session is required to collect usage evidence.');
    }
    const inventoryRecord = await getLatestInventoryScanRecord();
    if (!inventoryRecord) {
        throw new Error(
            'Run a bounded or complete live inventory scan before collecting usage evidence.',
        );
    }

    const inventorySnapshot = await loadSnapshot(inventoryRecord, undefined, 'cleanup-candidates');
    const scanId = createScanId();
    const startedAt = new Date().toISOString();
    const windowEnd = new Date(Math.floor(Date.parse(startedAt) / 1000) * 1000).toISOString();
    const windowStart = new Date(
        new Date(windowEnd).getTime() - windowDays * 86400000,
    ).toISOString();
    const totalCollectors = usageSourceDefinitions.length + 1;
    const collectorCounts: Record<string, number> = {};
    const collectorTotals: Record<string, number> = {};
    const collectedSources: CollectedUsageSource[] = [];
    let completedCollectors = 0;
    let scanRecordCreated = false;

    await acquireScanLock(scanId);

    activeScanController = new AbortController();

    const runningRecord: KvScanRecord = {
        _key: scanId,
        scan_id: scanId,
        scan_type: 'usage',
        snapshot_version: SNAPSHOT_VERSION,
        status: 'running',
        started_at: startedAt,
        completed_at: null,
        object_count: 0,
        edge_count: 0,
        finding_count: 0,
        warnings: [],
        errors: [],
        collector_counts: {},
        collector_totals: {},
        analysis_status: 'pending',
        inventory_scan_id: inventoryRecord.scan_id,
        usage_window_days: windowDays,
        usage_window_start: windowStart,
        usage_window_end: windowEnd,
        usage_coverage: 'unavailable',
        collector_versions: {
            usage_evidence: '1.0.0',
            usage_classification: '2.0.0',
        },
        initiated_by: username || 'unknown',
    };

    try {
        await createRecord('ch_scan_runs', runningRecord);
        scanRecordCreated = true;

        /* eslint-disable no-restricted-syntax, no-await-in-loop -- usage searches run serially to keep search-head load bounded. */
        for (const definition of usageSourceDefinitions) {
            onProgress?.({
                completedCollectors,
                totalCollectors,
                stage: `Collecting ${definition.label.toLowerCase()}`,
            });
            let collected: CollectedUsageSource;
            try {
                collected = await collectUsageSource(
                    definition,
                    windowStart,
                    windowEnd,
                );
            } catch (error) {
                if (activeScanController?.signal.aborted) {
                    throw error;
                }
                collected = unavailableUsageSource(
                    definition,
                    'The telemetry search could not be verified. Check access, search limits and source availability.',
                );
            }
            collectedSources.push(collected);
            collectorCounts[definition.sourceId] = collected.summary.activityRecordCount;
            collectorTotals[definition.sourceId] = collected.summary.sourceEventCount;
            completedCollectors += 1;
            await updateRecord('ch_scan_runs', scanId, {
                collector_counts: collectorCounts,
                collector_totals: collectorTotals,
                completed_collectors: completedCollectors,
                total_collectors: totalCollectors,
            });
        }
        /* eslint-enable no-restricted-syntax, no-await-in-loop */

        onProgress?.({
            completedCollectors,
            totalCollectors,
            stage: 'Matching usage evidence to inventory objects',
        });
        const built = buildUsageEvidence(
            inventorySnapshot.objects,
            scanId,
            inventoryRecord.scan_id,
            windowDays,
            windowStart,
            windowEnd,
            collectedSources,
        );
        const usageRecords = built.records.map(({ objectId, usage }) =>
            usageEvidenceToRecord(objectId, usage),
        );
        await batchSave('ch_usage_evidence', usageRecords);
        completedCollectors += 1;

        const sourceCoverage = combinedUsageCoverage(built.sources);
        const coverage = sourceCoverage === 'complete' && built.records.some(row => row.usage.coverage !== 'complete')
            ? 'partial' : sourceCoverage;
        const status = usageScanStatus(coverage);
        const completedAt = new Date().toISOString();
        const completedRecord: KvScanRecord = {
            ...runningRecord,
            status,
            completed_at: completedAt,
            object_count: usageRecords.length,
            warnings: built.warnings,
            errors:
                coverage === 'unavailable'
                    ? ['No configured telemetry source established a usable observation window.']
                    : [],
            collector_counts: collectorCounts,
            collector_totals: collectorTotals,
            analysis_status: usageAnalysisStatus(coverage),
            completed_collectors: completedCollectors,
            total_collectors: totalCollectors,
            duration_ms: Date.now() - new Date(startedAt).getTime(),
            usage_coverage: coverage,
            eligible_object_count: usageRecords.length,
            fully_covered_object_count: usageRecords.filter(
                (record) => record.coverage === 'complete',
            ).length,
            observed_object_count: usageRecords.filter((record) => record.observation_count > 0)
                .length,
            usage_sources: built.sources.map((source) => ({ ...source })),
        };
        await assertScanLock(scanId);
        await updateRecord('ch_scan_runs', scanId, completedRecord);
        await retireSnapshots().catch(() => undefined);
        onProgress?.({
            completedCollectors,
            totalCollectors,
            stage: 'Loading usage-enriched inventory',
        });
        const snapshot = await getLatestSnapshot();
        if (!snapshot) {
            throw new Error('The inventory baseline is no longer available.');
        }
        return snapshot;
    } catch (error) {
        const cancelled = activeScanController?.signal.aborted;
        activeScanController = null;
        if (scanRecordCreated) {
            const message =
                error instanceof Error ? error.message : 'Unknown usage collection failure';
            await updateRecord('ch_scan_runs', scanId, {
                status: cancelled ? 'cancelled' : 'failed',
                completed_at: new Date().toISOString(),
                errors: [message],
                collector_counts: collectorCounts,
                collector_totals: collectorTotals,
                analysis_status: 'failed',
            }).catch(() => undefined);
        }
        throw error;
    } finally {
        activeScanController = null;
        await releaseScanLock(scanId).catch(() => undefined);
    }
}

async function runBoundedScan(
    onProgress?: (progress: ScanProgress) => void,
): Promise<InventorySnapshot> {
    return runInventoryScan('bounded', onProgress);
}

async function runFullScan(
    onProgress?: (progress: ScanProgress) => void,
): Promise<InventorySnapshot> {
    return runInventoryScan('full', onProgress);
}

export const splunkInventoryClient: InventoryClient = {
    isAvailable: () => Boolean(splunkdPath),
    getLatestSnapshot,
    getSavedDependencySnapshot,
    listChangeSnapshots,
    getChangeSnapshot,
    readReviewEvidence,
    readUserUsage: (app, scanId, days, signal) => readUserUsage(getLatestSnapshot, app, scanId, days, signal),
    readActivity: (apps, scanId, days, signal) => readActivity(getLatestSnapshot, apps, scanId, days, signal),
    readRoleImpact: (report, selected, signal) => import('./roleImpactClient').then(module =>
        module.readRoleImpact(getLatestSnapshot, report, selected, signal)),
    readContinuity: (scope, signal) => import('./continuityClient').then(module =>
        module.readContinuity(getSavedDependencySnapshot, scope, signal)),
    readObjectUsage: (scope, days, signal) => import('./objectUsageClient').then(module => module.readObjectUsage(scope, days, signal)),
    readEntitlements: (scope, days, signal) => import('./entitlementsClient').then(module => module.readEntitlements(scope, days, signal)),
    readDownstreamUsage: (scope, days, signal) => import('./downstreamUsageClient').then(module => module.readDownstreamUsage(scope, days, signal)),
    runBoundedScan,
    runFullScan,
    runUsageScan,
    cancelScan: () => activeScanController?.abort(),
};
