import axios from 'axios'
import type { ExpandResponse, GraphElements, GroupInfo, GroupPage, SeedRef, SeedResponse } from '@/lib/graph/types'
import type { EntityRef } from '@/lib/entities'

export const http = axios.create({
  baseURL: '/api/v1',
  headers: { 'Content-Type': 'application/json' },
})

// ─── Shared types ────────────────────────────────────────────────────────────

export interface PaginatedResponse<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  total_pages: number
}

// ─── Platforms ───────────────────────────────────────────────────────────────

export interface Platform {
  id: number
  name: string
  display_name: string
  platform_type: 'entraid' | 'system' | string
  enabled: boolean
  config: Record<string, unknown>
  credential_assignment_mode: string
  created_at?: string
  updated_at?: string
  /** /inventory/sources only: last successful collection and the latest run's state. */
  last_success_at?: string | null
  last_state?: string | null
}

export interface CatalogTask {
  task_type: string
  label: string
  description: string
  estimated_duration_seconds: number
}

/** UI hints the backend puts on a setting (see `config_schema` in schemas/platforms.py). */
export interface SettingHints {
  labels?: Record<string, string>
  section?: string
  required?: boolean
  /** Fixed once the platform exists. */
  immutable?: boolean
  /** Derived by the server; never shown. */
  hidden?: boolean
  /** Shown only while other settings have these values. */
  when?: Record<string, unknown>
  /** The value is the id of a platform of this type. */
  platform_type?: string
}

export interface SettingSchema {
  type?: string
  title?: string
  description?: string
  default?: unknown
  enum?: string[]
  minimum?: number
  maximum?: number
  anyOf?: { type: string }[]
  ui?: SettingHints
}

export interface CatalogPlatform {
  platform_type: string
  display_name: string
  description: string
  /** What its credential must be allowed to do. */
  access: { name: string; purpose: string; required: boolean }[]
  access_note: string
  /** Setup guide, in Markdown. */
  guide: string
  available_tasks: CatalogTask[]
  config_schema: { properties?: Record<string, SettingSchema> }
}
export type PlatformCatalog = Record<string, CatalogPlatform>

export interface CreatePlatformRequest {
  platform_type: string
  display_name: string
  enabled?: boolean
  credential_id?: number | null
  credential_assignment_mode?: string
  config?: Record<string, unknown>
}

export const platformsApi = {
  list: (params?: { platform_type?: string; enabled_only?: boolean; page?: number; page_size?: number }) =>
    http.get<PaginatedResponse<Platform>>('/settings/platforms', { params }).then((r) => r.data),

  get: (id: number) =>
    http.get<Platform>(`/settings/platforms/${id}`).then((r) => r.data),

  create: (data: CreatePlatformRequest) =>
    http.post<Platform>('/settings/platforms', data).then((r) => r.data),

  update: (id: number, data: Partial<CreatePlatformRequest>) =>
    http.put<Platform>(`/settings/platforms/${id}`, data).then((r) => r.data),

  remove: (id: number) =>
    http.delete(`/settings/platforms/${id}`),

  catalog: () =>
    http.get<PlatformCatalog>('/settings/platform-catalog').then((r) => r.data),
}

// ─── Tasks ────────────────────────────────────────────────────────────────────

export interface Task {
  id: number
  platform_id: number
  task_definition_name: string
  enabled: boolean
  schedule?: string | null
  next_run_at?: string | null
  desired_running?: boolean
  lease_expires_at?: string | null
  credential_id?: number | null
  config?: Record<string, unknown>
  created_at?: string
  updated_at?: string
  /** Latest runs, newest first. Only in lists. */
  recent_runs?: RunSummary[]
}

export type RunState = 'QUEUED' | 'STARTED' | 'SUCCESS' | 'FAILURE' | 'CANCELLED' | 'TIMEOUT' | 'SKIPPED'

export interface RunSummary {
  id: number
  task_id: number
  state: RunState
  worker_id?: string | null
  created_at: string
  started_at?: string | null
  completed_at?: string | null
  scheduled_for?: string | null
  trigger: 'manual' | 'schedule' | 'connection_test'
  stage?: string | null
  progress?: number | null
  message?: string | null
  error?: string | null
}

export interface Run extends RunSummary {
  task_definition_name: string
  platform_id: number
  platform_name: string
}

export interface RunDetail extends Run {
  effect?: string | null
  report?: Record<string, unknown> | null
  stage_seconds?: Record<string, number> | null
  stage_started_at?: string | null
  stack_trace?: string | null
}

export interface LogLine {
  id: number
  level: string
  message: string
  source?: string | null
  created_at: string
}

export interface FoundLogLine extends LogLine {
  execution_id: number
  task_definition_name: string
  platform_id: number
  platform_name: string
}

export interface RunFilter {
  state?: string
  task_id?: number
  platform_id?: number
  search?: string
  hours?: number
}

export interface LogFilter {
  level?: string
  search?: string
  platform_id?: number
  hours?: number
}

export const runsApi = {
  list: (params: RunFilter & { offset?: number; limit?: number }) =>
    http.get<Run[]>('/settings/executions', { params }).then((r) => ({ items: r.data, total: Number(r.headers['x-total-count'] ?? r.data.length) })),

  summary: () =>
    http.get<{ running: number; queued: number; succeeded_24h: number; failed_24h: number }>('/settings/executions/summary').then((r) => r.data),

  get: (id: number) =>
    http.get<RunDetail>(`/settings/executions/${id}`).then((r) => r.data),

  /** Lines after `cursor`, oldest first. */
  logs: (id: number, params: { cursor?: number; level?: string; search?: string; limit?: number } = {}) =>
    http.get<LogLine[]>(`/settings/executions/${id}/logs`, { params }).then((r) => r.data),

  /** Lines of every run, newest first. */
  searchLogs: (params: LogFilter & { before?: number; limit?: number }) =>
    http.get<FoundLogLine[]>('/settings/execution-logs', { params }).then((r) => r.data),

  schedulePreview: (schedule: string) =>
    http.get<{ next: string[] }>('/settings/schedule-preview', { params: { schedule } }).then((r) => r.data.next),
}

export interface TaskExecution {
  execution_id: number
  task_id: number
  celery_task_id: string
  state: string
  created_at: string
  message: string
}

export const tasksApi = {
  list: (params?: { platform_id?: number; enabled_only?: boolean; page?: number; page_size?: number }) =>
    http.get<PaginatedResponse<Task>>('/settings/tasks', { params }).then((r) => r.data),

  get: (id: number) =>
    http.get<Task>(`/settings/tasks/${id}`).then((r) => r.data),

  create: (data: Omit<Task, 'id' | 'created_at' | 'updated_at'>) =>
    http.post<Task>('/settings/tasks', { task: data }).then((r) => r.data),

  update: (id: number, data: Partial<Task>) =>
    http.put<Task>(`/settings/tasks/${id}`, { task: data }).then((r) => r.data),

  remove: (id: number) =>
    http.delete(`/settings/tasks/${id}`),

  start: (id: number) =>
    http.post<TaskExecution>(`/settings/tasks/${id}/start`).then((r) => r.data),

  cancel: (id: number) =>
    http.post<TaskExecution>(`/settings/tasks/${id}/cancel`).then((r) => r.data),
}

// ─── Workers ──────────────────────────────────────────────────────────────────

export interface Worker {
  worker_id: string
  /** Node name, which runs store as their worker. */
  name?: string | null
  hostname: string
  pid?: number | null
  queues: string[]
  /** UNHIRO_WORKER_GROUP: the parallelism set on the Workers page applies to the whole group. */
  worker_group?: string | null
  concurrency: number
  status: 'online' | 'offline' | 'draining'
  last_heartbeat: string
  total_tasks_executed: number
  total_tasks_failed: number
  registered_at: string
  running: { id: number; task_id: number; task_definition_name: string; platform_name: string; started_at?: string | null; progress?: number | null }[]
  /** Slots running a task now, risk evaluations included. */
  busy: number
  free: number
  /** This worker starts the scheduled runs now; the scheduler runs beside the slots and takes none. */
  runs_scheduler: boolean
  /** Parallelism set on the Workers page for the worker's group; the pool moves towards it within seconds. */
  wanted_concurrency?: number | null
}

export interface WorkerStats {
  by_status: Record<string, number>
  total_tasks: number
  active_workers: number
}

export const workersApi = {
  list: (params?: { status?: string; page?: number; page_size?: number }) =>
    http.get<PaginatedResponse<Worker>>('/settings/workers', { params }).then((r) => r.data),

  stats: () =>
    http.get<WorkerStats>('/settings/workers/stats').then((r) => r.data),

  setConcurrency: (name: string, concurrency: number) =>
    http.put<Worker>('/settings/workers/concurrency', { name, concurrency }).then((r) => r.data),
}

// ─── Credentials ─────────────────────────────────────────────────────────────

export interface Credential {
  id?: number
  name: string
  description?: string | null
  enabled: boolean
  credential_type: 'client_secret' | 'msi' | 'username_password' | 'certificate' | 'token' | string
  tenant_id?: string
  client_id?: string
  client_secret?: string
  username?: string
  password?: string
  thumbprint?: string
  subject?: string
  token_type?: string
  access_key_id?: string
  secret_access_key?: string
  session_token?: string
  token?: string
  created_at?: string
  updated_at?: string
}

export const credentialsApi = {
  list: (params?: { enabled_only?: boolean; page?: number; page_size?: number }) =>
    http.get<PaginatedResponse<Credential>>('/settings/credentials', { params }).then((r) => r.data),

  create: (data: Credential) =>
    http.post<Credential>('/settings/credentials', { credential: data }).then((r) => r.data),

  update: (id: number, data: Partial<Credential>) =>
    http.put<Credential>(`/settings/credentials/${id}`, { credential: data }).then((r) => r.data),

  remove: (id: number) =>
    http.delete(`/settings/credentials/${id}`),
}

// ─── Workbench ───────────────────────────────────────────────────────────────

export interface QueryResponse {
  success: boolean
  columns: string[]
  rows: unknown[][]
  row_count: number
  execution_time_ms: number
  query: string
  error?: string | null
  // Nodes, relationships and paths in the rows, as graph elements (null when none).
  graph?: GraphElements | null
}

export interface SavedQuery {
  id: number
  name: string
  description?: string | null
  query: string
  category: string
  is_example: boolean
  created_at: string
  updated_at: string
}

export const workbenchApi = {
  execute: (query: string, parameters?: Record<string, unknown>) =>
    http.post<QueryResponse>('/workbench/execute', { query, parameters }).then((r) => r.data),

  listQueries: (params?: { category?: string; is_example?: boolean }) =>
    http.get<{ queries: SavedQuery[] }>('/workbench/queries', { params }).then((r) => r.data),

  createQuery: (data: Pick<SavedQuery, 'name' | 'description' | 'query' | 'category'>) =>
    http.post<SavedQuery>('/workbench/queries', data).then((r) => r.data),

  updateQuery: (id: number, data: Partial<Pick<SavedQuery, 'name' | 'description' | 'query' | 'category'>>) =>
    http.put<SavedQuery>(`/workbench/queries/${id}`, data).then((r) => r.data),

  deleteQuery: (id: number) =>
    http.delete(`/workbench/queries/${id}`),
}

// ─── Identities (cross-platform read-only browser) ──────────────────────────

// A Persona's kind in the federated model. A `person` rolls up a human's
// accounts; a `workload` rolls up an app's service principals + its registration.
export type IdentityKind = 'person' | 'workload'

// A per-platform :Identity account linked to a Persona via HAS_IDENTITY.
export interface IdentityRef {
  id: string
  label: string // native label, e.g. "EntraIDServicePrincipal" | "EntraIDUser"
  display_name?: string | null
  upn?: string | null
}

export interface IdentitySummary {
  data_blast_radius_level?: string | null
  direct_risk_level?: string | null
  inherited_risk_level?: string | null
  exposure_risk_level?: string | null
  risk_coverage?: string | null
  id: string
  display_name: string
  kind: IdentityKind
  risk_level: string
  risk_score: number
  // The Persona's HAS_IDENTITY children (per-platform accounts).
  personas: IdentityRef[]
  props: Record<string, unknown>
}

export interface IdentityListResponse {
  items: IdentitySummary[]
  skip: number
  limit: number
}

export interface IdentityDetail {
  owners: { id: string; display_name?: string | null; upn?: string | null }[]
  permissions: {
    id: string
    name?: string | null
    api_name?: string | null
    permission_type?: string | null
    risk_level?: string | null
    risk_score?: number | null
    admin_consent_required?: boolean | null
    // Requested-vs-granted split: true = granted (consented) on the SP,
    // false = requested on the AppRegistration but not yet granted (dormant).
    granted?: boolean | null
  }[]
  secrets: {
    key_id: string
    display_name?: string | null
    start_datetime?: string | null
    end_datetime?: string | null
    hint?: string | null
  }[]
  certificates: {
    key_id: string
    display_name?: string | null
    start_datetime?: string | null
    end_datetime?: string | null
  }[]
  linked_sps: {
    object_id: string
    display_name?: string | null
    service_principal_type?: string | null
    account_enabled?: boolean | null
    source_tenant_id?: string | null
    source_platform_id?: number | null
    app_owner_organization_id?: string | null
  }[]
  // The app-definition arm (workload Personas only; null for persons / SP-only).
  registration?: {
    application_object_id?: string | null
    app_id?: string | null
    display_name?: string | null
    publisher_domain?: string | null
    sign_in_audience?: string | null
    description?: string | null
    redirect_uris?: string[] | null
    created_datetime?: string | null
    home_tenant_id?: string | null
  } | null
}

export interface IdentityListParams {
  direct_risk_level?: string | null
  inherited_risk_level?: string | null
  exposure_risk_level?: string | null
  risk_coverage?: string | null
  data_blast_radius_level?: string | null
  kinds?: IdentityKind[] | null
  risk_levels?: string[] | null
  search?: string | null
  // AG Grid column filters (independent of the left rail).
  name?: string | null
  kind?: string | null
  risk_level?: string | null
  score_min?: number | null
  score_max?: number | null
  // AG Grid column-header sort.
  sort_by?: 'display_name' | 'kind' | 'risk_level' | 'risk_score' | 'direct_risk_level' | 'inherited_risk_level' | 'exposure_risk_level' | 'risk_coverage' | 'data_blast_radius_level' | null
  sort_dir?: 'asc' | 'desc' | null
  skip?: number
  limit?: number
}

function toCsv(values?: string[] | null): string | undefined {
  return values && values.length ? values.join(',') : undefined
}

export const identitiesApi = {
  list: (params: IdentityListParams = {}) =>
    http
      .get<IdentityListResponse>('/identities', {
        params: {
          kinds: toCsv(params.kinds ?? null),
          risk_levels: toCsv(params.risk_levels ?? null),
          search: params.search || undefined,
          name: params.name || undefined,
          kind: params.kind || undefined,
          direct_risk_level: params.direct_risk_level || undefined,
          inherited_risk_level: params.inherited_risk_level || undefined,
          exposure_risk_level: params.exposure_risk_level || undefined,
          risk_coverage: params.risk_coverage || undefined,
          data_blast_radius_level: params.data_blast_radius_level || undefined,
          risk_level: params.risk_level || undefined,
          score_min: params.score_min ?? undefined,
          score_max: params.score_max ?? undefined,
          sort_by: params.sort_by || undefined,
          sort_dir: params.sort_dir || undefined,
          skip: params.skip,
          limit: params.limit,
        },
      })
      .then((r) => r.data),

  get: (kind: IdentityKind, id: string) =>
    http
      .get<IdentityDetail>(`/identities/${kind}/${encodeURIComponent(id)}`)
      .then((r) => r.data),
}

// ─── Dashboard aggregates ────────────────────────────────────────────────────

export interface DashboardCountRow {
  label: string
  count: number
}

export const entraOverviewApi = {
  get: (platformId?: number, refresh = false) =>
    http.get('/entraid/overview', { params: { platform_id: platformId, refresh: refresh || undefined } }).then((r) => r.data),
}

export const dashboardApi = {
  identitiesByPlatform: () =>
    http.get<DashboardCountRow[]>('/dashboard/identities-by-platform').then((r) => r.data),

  // Counts of native node types (the endpoint groups by native label, excluding
  // the generic spine/mixin/scope labels). Endpoint path is unchanged.
  nodesByType: () =>
    http.get<DashboardCountRow[]>('/dashboard/personas-by-type').then((r) => r.data),
}

// ─── Risk rules ──────────────────────────────────────────────────────────────

export type RiskLevel = 'critical' | 'high' | 'medium' | 'low'

export interface RiskRule {
  evaluation_stage: string
  risk_category: string
  id: string
  name: string
  display_name: string
  description: string | null
  remediation: string | null
  platform_type: string | null
  entity_type: string
  condition_type: string
  condition_query: string
  condition_params: Record<string, unknown>
  risk_level: RiskLevel | string
  score: number
  tags_applied: string[]
  requires_rule_ids: string[]
  enabled: boolean
  builtin: boolean
  /** A built-in rule that differs from the version Unhiro ships. */
  modified: boolean
}

export interface RiskRuleCreateRequest {
  evaluation_stage?: string
  risk_category?: string
  name: string
  display_name: string
  description?: string | null
  remediation?: string | null
  platform_type?: string | null
  entity_type: string
  condition_query: string
  condition_params?: Record<string, unknown>
  risk_level: string
  score: number
  tags_applied?: string[]
  requires_rule_ids?: string[]
  enabled?: boolean
}

export interface RiskRuleTestResult {
  rule_id: string
  matches: number
  sample: { name: string; entity: EntityRef | null; reason: string }[]
}

/** The rule page: reach and history of one rule. */
export interface RuleInsights {
  rule: RiskRule
  updated_at: string
  affected: number
  population: { total: number; name: string } | null
  platforms: { platform_id: number; name: string; count: number }[]
  /** `label` is null for Azure resource types; name those with `resourceType()`. */
  types: { key: string; label: string | null; count: number }[]
  prerequisites: { id: string; name: string }[]
  /** False when every match would show an empty reason. */
  has_reasons: boolean
  history: { run_id: string; started_at: string; matches: number }[]
  /** Why the matches do not reflect the rule as it is configured now. */
  pending: 'disabled' | 'severity' | 'not_evaluated' | null
}

export interface RuleMatch {
  id: string
  name: string
  entity: EntityRef
  type: string
  type_label: string | null
  platform: string | null
  risk_level: string | null
  reason: string
  stale: boolean
  evaluated_at: string
}

export interface RuleMatchDetail {
  entity: EntityRef
  evidence: Record<string, any>
  evaluated_at: string
  other_findings: { id: string; name: string; risk_level: string }[]
}

// ── Permission risk statements ─────────────────────────────────────────────
// matcher + condition over per-grant facts → level. Evaluated per grant edge;
// all matching statements fire, highest wins (see backend app/services/permission_risk).
export type ConditionNode =
  | { all: ConditionNode[] }
  | { any: ConditionNode[] }
  | { not: ConditionNode }
  | { fact: string; op: string; value?: unknown }
  | Record<string, never>

export interface PermissionFact {
  name: string
  type: 'string' | 'bool' | 'number' | 'list'
  description: string
  allowed_values?: string[] | null
  kinds?: string[] | null
}

export interface PermissionFactCatalog {
  platform_type: string
  facts: PermissionFact[]
  operators: Record<string, string[]>
  levels: string[]
}

export interface PermissionStatement {
  id: string
  name: string
  display_name: string
  reason?: string | null
  platform_type?: string | null
  platform_id?: number | null
  api_app_id?: string | null
  permission_id?: string | null
  permission_name_pattern?: string | null
  permission_type?: string | null
  condition: ConditionNode
  risk_level: string
  score?: number | null
  enabled: boolean
  builtin: boolean
  updated_at?: string | null
  matched_by?: 'permission' | 'name' | 'pattern' | 'api' | 'global'
}

export type PermissionStatementInput = Omit<PermissionStatement, 'id' | 'name' | 'builtin' | 'updated_at' | 'matched_by'> & { name?: string }

export interface StatementSaveResult {
  statement?: PermissionStatement
  evaluation_queued?: boolean
  evaluation_run_id?: string
  evaluation_message?: string
}

export interface StatementPreview {
  permission_count: number
  edges: Record<string, number>
  change_counts: { kind: string; before: string; after: string; count: number }[]
  changes: { kind: string; before?: string | null; after: string; permission_name?: string; sp_id?: string; reasons: string[] }[]
  apps: { sp_id: string; app_id?: string; name?: string; platform_id?: number; app_risk_level?: string | null; grant_level_before: string; grant_level_after: string }[]
  apps_total?: number
}

export interface StatementExplainGroup {
  kind: 'requested' | 'application' | 'delegated'
  level: string
  score?: number | null
  reasons: string[]
  count: number
  stored_level?: string | null
  facts: Record<string, Record<string, unknown>>
  statements: { id: string; name: string; risk_level: string; reason: string; matched_by: string; fired: boolean }[]
}

export const permissionRiskApi = {
  facts: (platformType = 'entraid') =>
    http.get<PermissionFactCatalog>('/risk/permission-facts', { params: { platform_type: platformType } }).then((r) => r.data),
  list: (params: { permission_id?: string; builtin?: boolean; search?: string } = {}) =>
    http.get<{ items: PermissionStatement[]; total: number; permission?: Record<string, string> | null }>('/risk/permission-statements', { params }).then((r) => r.data),
  create: (data: PermissionStatementInput) =>
    http.post<StatementSaveResult>('/risk/permission-statements', data).then((r) => r.data),
  update: (id: string, data: Partial<PermissionStatementInput> & { clear?: string[] }) =>
    http.put<StatementSaveResult>(`/risk/permission-statements/${id}`, data).then((r) => r.data),
  remove: (id: string) =>
    http.delete<StatementSaveResult>(`/risk/permission-statements/${id}`).then((r) => r.data),
  duplicate: (id: string) =>
    http.post<StatementSaveResult>(`/risk/permission-statements/${id}/duplicate`).then((r) => r.data),
  preview: (statement: PermissionStatementInput, replacesId?: string | null, remove = false) =>
    http.post<StatementPreview>('/risk/permission-statements/preview', { statement, replaces_id: replacesId ?? null, delete: remove }, { timeout: 300000 }).then((r) => r.data),
  explain: (permissionId: string, appId: string, platformId?: number | null) =>
    http.post<{ results: StatementExplainGroup[] }>('/risk/permission-statements/explain', { permission_id: permissionId, app_id: appId, platform_id: platformId ?? null }, { timeout: 300000 }).then((r) => r.data),
}

export const riskRulesApi = {
  list: (params?: {
    platform_type?: string
    entity_type?: string
    enabled?: boolean
    page?: number
    page_size?: number
  }) =>
    http.get<PaginatedResponse<RiskRule>>('/risk/rules', { params }).then((r) => r.data),
  // The API returns at most 100 a page.
  listAll: async () => {
    const result = await riskRulesApi.list({ page: 1, page_size: 100 })
    for (let page = 2; page <= result.total_pages; page++) {
      result.items.push(...(await riskRulesApi.list({ page, page_size: 100 })).items)
    }
    return result
  },

  get: (id: string) =>
    http.get<RiskRule>(`/risk/rules/${id}`).then((r) => r.data),

  create: (data: RiskRuleCreateRequest) =>
    http.post<RiskRule>('/risk/rules', data).then((r) => r.data),

  update: (id: string, data: Partial<RiskRuleCreateRequest>) =>
    http.put<RiskRule>(`/risk/rules/${id}`, data).then((r) => r.data),

  remove: (id: string) =>
    http.delete(`/risk/rules/${id}`),

  insights: (id: string) =>
    http.get<RuleInsights>(`/risk/rules/${encodeURIComponent(id)}/insights`).then((r) => r.data),

  matches: (id: string, params: InventoryListParams & { type?: string } = {}) =>
    http.get<PaginatedResponse<RuleMatch>>(`/risk/rules/${encodeURIComponent(id)}/matches`, { params }).then((r) => r.data),

  match: (id: string, findingId: string) =>
    http.get<RuleMatchDetail>(`/risk/rules/${encodeURIComponent(id)}/matches/${findingId}`).then((r) => r.data),

  evaluate: () => http.post('/risk/evaluate', { scope: 'full' }),

  cancelRun: (id: string) => http.post(`/risk/runs/${id}/cancel`),
  runs: () => http.get<PaginatedResponse<{
    id: string
    started_at: string
    status: string
    scope: string
    findings_created: number
    entities_scored: number
    statistics: { stage?: string; findings_removed?: number; elapsed_ms?: number; rules?: Record<string, { order: number; findings: number; ms: number }> }
  }>>('/risk/runs', { params: { page_size: 20 } }).then(r => r.data.items),

  /** `draft` holds unsaved changes to try. */
  test: (id: string, draft?: { platform_type?: string; entity_type?: string; condition_query?: string; condition_params?: Record<string, unknown> }) =>
    http.post<RiskRuleTestResult>(`/risk/rules/${id}/test`, draft ?? {}).then((r) => r.data),

  restore: (id: string) =>
    http.post<RiskRule>(`/risk/rules/${id}/restore`).then((r) => r.data),
}

// ─── Risk findings & summary ─────────────────────────────────────────────────

export interface RiskFinding {
  id: string
  rule_name: string
  rule_display?: string
  risk_category?: 'privilege' | 'hygiene' | 'security' | 'requested' | 'inherited' | 'exposure'
  risk_level: string
  score: number
  evidence: Record<string, unknown> | null
  evaluated_at: string | null
  entity_id: string
  entity_label: string
}

export interface RiskTopEntity {
  name: string
  entity_label: string
  entity_id: string
  risk_level: string
  finding_count: number
}

export interface RiskTopRule {
  rule_name: string
  rule_display: string
  risk_level: string
  entity_count: number
}

export interface RiskSummary {
  counts_by_level: Record<string, number>
  top_risky_entities: RiskTopEntity[]
  top_firing_rules: RiskTopRule[]
}

export const riskApi = {
  summary: () =>
    http.get<RiskSummary>('/risk/summary').then((r) => r.data),

  listFindings: (params?: { rule_name?: string; risk_level?: string; limit?: number }) =>
    http.get<RiskFinding[]>('/risk/findings', { params }).then((r) => r.data),

  entityFindings: (entityId: string) =>
    http.get<RiskFinding[]>(`/risk/entities/${encodeURIComponent(entityId)}/findings`).then((r) => r.data),

  evaluate: (scope: 'full' | 'incremental' = 'full') =>
    http.post<{ id: string; status: string }>('/risk/evaluate', { scope }).then((r) => r.data),

  run: (id: string) =>
    http.get<{ id: string; status: string; error_message?: string | null; completed_at?: string | null }>(`/risk/runs/${id}`).then((r) => r.data),
}

// ─── Health ───────────────────────────────────────────────────────────────────

export const healthApi = {
  check: () =>
    http.get<{ status: string }>('/health').then((r) => r.data),
}

// ─── EntraID inventory (native per-platform objects) ─────────────────────────
// These browse the native subgraph below the waterline, distinct from the
// cross-platform Persona browser (identitiesApi). Backed by /entraid/* endpoints.

export interface DelegatedGrantSummary {
  grant_id: string
  consent_type: 'Principal' | 'AllPrincipals'
  user_id?: string | null
  user_display_name?: string | null
  user_principal_name?: string | null
  resource_id: string
  api_name?: string | null
  permission_id: string
  permission_name?: string | null
  capability_risk_level?: string | null
  effective_risk_level: string
  risk_reason?: string | null
  role_names: string[]
  collected_at?: string | null
  roles_complete?: boolean | null
}

export interface AppRegistrationSummary {
  unhiro_tags?: string[]
  direct_risk_level?: string | null
  inherited_risk_level?: string | null
  exposure_risk_level?: string | null
  risk_coverage?: string | null
  app_id: string
  object_id: string
  display_name?: string | null
  risk_score?: number | null
  risk_level?: string | null
  permission_count?: number | null
  owner_count?: number | null
  has_service_principal?: boolean | null
  active_credential_count?: number | null
  expired_credential_count?: number | null
  admin_consent_granted?: boolean | null
  last_seen_at?: string | null
  source_tenant_id?: string | null
  hygiene_risk_level?: string | null
  hygiene_risk_score?: number | null
  hygiene_finding_count?: number | null
  unclassified_permission_count?: number | null
  source_platform_id?: number | null
}

export interface PermissionRef {
  permission_id?: string | null
  api_name?: string | null
  permission_name?: string | null
  permission_type?: string | null
  description?: string | null
  risk_score?: number | null
  risk_level?: string | null
  effective_risk_level?: string | null
  admin_consent_required?: boolean | null
  admin_consent_granted?: boolean | null
  app_count?: number | null
  tenant_count?: number | null
  // App-local: why this grant has its effective level (matched risk statements).
  risk_reasons?: string[] | null
  requested_risk_level?: string | null
  api_app_id?: string | null
  // Grants/requests of this permission that no risk statement matches.
  unclassified_edge_count?: number | null
}

export interface OwnerRef {
  object_id: string
  display_name?: string | null
  type: string // "User" | "Group"
  user_principal_name?: string | null
  mail?: string | null
}

export interface CredentialRef {
  key_id: string
  credential_type: string // "Certificate" | "ClientSecret"
  display_name?: string | null
  start_datetime?: string | null
  end_datetime?: string | null
  days_until_expiration?: number | null
  is_expired?: boolean | null
  app_id?: string | null
  app_display_name?: string | null
  app_risk_level?: string | null
  source_platform_id?: number | null
}

export interface ServicePrincipalSummary {
  unhiro_tags?: string[]
  direct_risk_level?: string | null
  inherited_risk_level?: string | null
  exposure_risk_level?: string | null
  risk_coverage?: string | null
  risk_level?: string | null
  object_id: string
  app_id?: string | null
  display_name?: string | null
  account_enabled?: boolean | null
  service_principal_type?: string | null
  app_role_assignment_required?: boolean | null
  source_platform_id?: number | null
  origin?: string | null
  identity_risk_level?: string | null
  app_permission_count?: number
  delegated_permission_count?: number
  azure_access_count?: number
}

/** An additional Entra attribute, named as Graph names it. */
export interface EntraAttribute {
  name: string
  value: unknown
}

export interface AppRegistrationDetail extends AppRegistrationSummary {
  attributes?: EntraAttribute[]
  created_datetime?: string | null
  publisher_domain?: string | null
  sign_in_audience?: string | null
  description?: string | null
  permissions?: PermissionRef[] | null
  owners?: OwnerRef[] | null
  credentials?: CredentialRef[] | null
  service_principal?: ServicePrincipalSummary | null
  delegated_grants?: DelegatedGrantSummary[]
  delegated_grants_total?: number
}

export interface ServicePrincipalDetail extends ServicePrincipalSummary {
  attributes?: EntraAttribute[]
  created_at?: string | null
  updated_at?: string | null
  last_seen_at?: string | null
  app?: AppRegistrationSummary | null
  app_owner_organization_id?: string | null
  identity_id?: string | null
  findings: { name?: string | null; risk_level?: string | null; category?: string | null; from_app: boolean }[]
  top_permissions: { name?: string | null; api_name?: string | null; risk_level?: string | null; grant_type: string }[]
  owners: { object_id: string; display_name?: string | null; user: boolean; account_enabled?: boolean | null }[]
  owner_count: number
  used_by_count: number
  credential_count: number
  expired_credential_count: number
}

export interface UserSummary {
  unhiro_tags?: string[]
  direct_risk_level?: string | null
  inherited_risk_level?: string | null
  exposure_risk_level?: string | null
  risk_coverage?: string | null
  risk_level?: string | null
  object_id: string
  user_principal_name?: string | null
  display_name?: string | null
  mail?: string | null
  source_platform_id?: number | null
  user_type?: string | null
  account_enabled?: boolean | null
  department?: string | null
  job_title?: string | null
  created_datetime?: string | null
  last_password_change_datetime?: string | null
  on_premises_sync_enabled?: boolean | null
  data_blast_radius_level?: string | null
}

export interface UserDetail extends UserSummary {
  attributes?: EntraAttribute[]
  data_blast_radius_reasons?: string[] | null
  data_blast_radius_evaluated_at?: string | null
  group_count?: number
  directory_role_count?: number
  azure_assignment_count?: number
  created_at?: string | null
  last_seen_at?: string | null
  owned_apps_count?: number | null
  owned_apps?: AppRegistrationSummary[] | null
}

export interface GroupSummary {
  unhiro_tags?: string[]
  direct_risk_level?: string | null
  inherited_risk_level?: string | null
  exposure_risk_level?: string | null
  risk_coverage?: string | null
  risk_level?: string | null
  object_id: string
  display_name?: string | null
  mail?: string | null
  source_platform_id?: number | null
}

export interface GroupDetail extends GroupSummary {
  attributes?: EntraAttribute[]
  mail_enabled?: boolean | null
  security_enabled?: boolean | null
  created_at?: string | null
  last_seen_at?: string | null
  owned_apps_count?: number | null
  owned_apps?: AppRegistrationSummary[] | null
}

export interface CredentialDetail extends CredentialRef {
  thumbprint?: string | null
  hint?: string | null
  created_at?: string | null
  updated_at?: string | null
  last_seen_at?: string | null
  app_object_id?: string | null
  app_risk_score?: number | null
}

// Shared list-query params for the inventory endpoints (paginated + filtered).
export interface InventoryListParams {
  filter_model?: string
  page?: number
  page_size?: number
  search?: string
  risk_level?: string
  sort?: string
  sort_order?: 'asc' | 'desc'
  // Source platform (tenant) filter; omitted = all platforms.
  platform_id?: number
}

export const appsApi = {
  list: (params: InventoryListParams & { has_owners?: boolean; has_expired_credentials?: boolean } = {}) =>
    http.get<PaginatedResponse<AppRegistrationSummary>>('/entraid/apps', { params }).then((r) => r.data),
  get: (appId: string, platform_id?: number | null) =>
    http.get<AppRegistrationDetail>(`/entraid/apps/${encodeURIComponent(appId)}`, { params: { platform_id } }).then((r) => r.data),
}

export const servicePrincipalsApi = {
  list: (params: InventoryListParams & { type?: string } = {}) =>
    http.get<PaginatedResponse<ServicePrincipalSummary>>('/entraid/service-principals', { params }).then((r) => r.data),
  get: (objectId: string, platform_id?: number | null) =>
    http.get<ServicePrincipalDetail>(`/entraid/service-principals/${encodeURIComponent(objectId)}`, { params: { platform_id } }).then((r) => r.data),
}

export const usersApi = {
  list: (params: InventoryListParams = {}) =>
    http.get<PaginatedResponse<UserSummary>>('/entraid/users', { params }).then((r) => r.data),
  get: (objectId: string, platform_id?: number | null) =>
    http.get<UserDetail>(`/entraid/users/${encodeURIComponent(objectId)}`, { params: { platform_id } }).then((r) => r.data),
}

/** Any Active Directory object; which properties it has depends on `object_type`. */
export interface DevOpsCoverage { project: string; coverage: string; warnings: string[]; collected_at: string }
export interface DevOpsObject extends Record<string, unknown> {
  uid: string
  source_platform_id: number
  display_name: string
}
export interface DevOpsOverview {
  counts: Record<string, number>
  coverage: DevOpsCoverage[]
  risk: Record<string, Record<string, number>>
  findings: { rule_id: string; rule: string; risk_level: string; objects: number }[]
}
export const devOpsApi = {
  overview: (platform_id?: number) =>
    http.get<DevOpsOverview>('/azure-devops/overview', { params: { platform_id } }).then(r => r.data),
  async list({ page = 1, page_size = 100, ...params }: InventoryListParams & { kind: string }): Promise<PaginatedResponse<DevOpsObject>> {
    const { data } = await http.get<{ items: { properties: DevOpsObject }[]; total: number }>('/azure-devops/inventory', {
      params: { ...params, limit: page_size, offset: (page - 1) * page_size },
    })
    return { items: data.items.map(item => item.properties), total: data.total, page, page_size, total_pages: Math.ceil(data.total / page_size) }
  },
}

export interface DirectoryObject extends Record<string, unknown> {
  object_id: string
  object_type: string
  display_name?: string | null
  source_platform_id: number
}
interface Bucket { value: string; total: number }
export interface DirectoryOverview {
  generated_at: string
  domains: { platform_id: number; name: string; collected: string }[]
  users: Record<'total' | 'enabled' | 'spn' | 'no_preauth' | 'never_expires' | 'no_password' | 'stale' | 'employee_id', number>
  computers: Record<'total' | 'enabled' | 'controllers' | 'laps' | 'stale' | 'unconstrained', number>
  groups: { total: number; scopes: Bucket[] }
  systems: Bucket[]
  admins: Bucket[]
  people: Record<string, number>
  objects: Record<string, number>
  risk: Record<string, Record<string, number>>
  findings: { rule_id: string; rule: string; risk_level: string; objects: number }[]
}
export const activeDirectoryApi = {
  list: (params: InventoryListParams & { type: string }) =>
    http.get<PaginatedResponse<DirectoryObject>>('/active-directory/objects', { params }).then((r) => r.data),
  overview: (platformId?: number, refresh = false) =>
    http.get<DirectoryOverview>('/active-directory/overview', { params: { platform_id: platformId, refresh: refresh || undefined } }).then((r) => r.data),
}

/** Any AWS object; which properties it has depends on `object_type`. */
export interface AwsObject extends Record<string, unknown> {
  object_id: string
  object_type: string
  name: string
  arn: string
  account_id?: string | null
  account_name?: string | null
  source_platform_id: number
}
export interface AwsType {
  key: string; title: string; singular: string; icon: string; regional: boolean
  columns: { field: string; title: string; kind: 'text' | 'date' | 'number' | 'boolean' }[]
  capabilities: { key: string; title: string; action: string }[]
}
export interface AwsScope { id: string; name: string; kind: 'account' | 'ou'; path: string | null }
export interface AwsOverview {
  generated_at: string
  accounts: Record<'total' | 'limits_unknown' | 'left', number>
  users: Record<'total' | 'admins' | 'console' | 'no_mfa' | 'read_secrets' | 'can_escalate', number>
  roles: Record<'total' | 'admins' | 'service_linked' | 'sso' | 'outside' | 'read_secrets' | 'can_escalate', number>
  keys: Record<'total' | 'active' | 'old', number>
  objects: Record<string, number>
  resources: Bucket[]
  risk: Record<string, Record<string, number>>
  findings: { rule_id: string; rule: string; risk_level: string; objects: number }[]
}
export type AwsResult = 'allowed' | 'potential' | 'unknown' | 'denied'
export interface AwsReason {
  layer: string; effect: 'Allow' | 'Deny'; answer: string
  policy_id: string | null; policy_name: string | null; sid: string | null; statement: number | null
  conditions: { operator?: string; key: string; values?: unknown; answer: string }[]
}
export interface AwsDecision { result: AwsResult; action: string; resource: string; reasons: AwsReason[]; needs: AwsDecision[] }
export interface AwsStep { arn: string; object_id: string; name: string }
export interface AwsEntry extends AwsDecision, AwsStep {
  object_type: string; account_id: string; region?: string | null; role_kind?: string | null; is_admin?: boolean | null
  via: AwsStep[]; capability?: string; title?: string
}
export interface AwsOpening {
  arn: string; name: string; principal_kind: string; external_account_id?: string; account_name?: string | null
  same_organization?: boolean; unconditional?: boolean; conditions: Record<string, unknown>[]; role?: AwsStep
}
export interface AwsWhoCan {
  view: 'who_can'; capability: string; title: string; entries: AwsEntry[]; total: number; limited: boolean
  openings: AwsOpening[]; trusted: AwsOpening[]; limits_known: boolean
}
export interface AwsReach {
  view: 'reach_of'; resources: AwsEntry[]; resources_total: number; roles: AwsEntry[]; roles_total: number; limits_known: boolean
}
export interface AwsCoverage {
  state: string | null; updated_at: string | null; accounts: number; totals: Record<string, number>
  problems: { state: string; dataset: string; missing: string | null; parts: number; refused: number; account_count: number; accounts: string[]; regions: string[] }[]
}
export interface AwsSetup { role_name: string; external_id: string; steps: { title: string; text: string; code: string; language: string; file?: string }[] }
export interface AwsProbe {
  identity: string; account_id: string; in_organization: boolean; limits_known: boolean; accounts: number; problem: string | null
  sample: { account_id: string; name: string | null; ok: boolean; checked: boolean; missing: string[]; problem: string | null; reads_contents: string[] }[]
}
export const awsApi = {
  types: () => http.get<AwsType[]>('/aws/types').then((r) => r.data),
  scopes: (platform_id?: number) => http.get<AwsScope[]>('/aws/scopes', { params: { platform_id } }).then((r) => r.data),
  list: (params: InventoryListParams & { type: string; scope?: string }) =>
    http.get<PaginatedResponse<AwsObject>>('/aws/objects', { params }).then((r) => r.data),
  overview: (platformId?: number, refresh = false) =>
    http.get<AwsOverview>('/aws/overview', { params: { platform_id: platformId, refresh: refresh || undefined } }).then((r) => r.data),
  access: (id: string, platform_id: number, capability?: string) =>
    http.get<AwsWhoCan | AwsReach>(`/aws/objects/${encodeURIComponent(id)}/access`, { params: { platform_id, capability } }).then((r) => r.data),
  coverage: (platform_id: number) => http.get<AwsCoverage>('/aws/coverage', { params: { platform_id } }).then((r) => r.data),
  setup: (data: { accounts: unknown; role_name: unknown; external_id?: unknown }) => http.post<AwsSetup>('/aws/setup', data).then((r) => r.data),
  test: (data: { config: Record<string, unknown>; credential?: Credential; credential_id?: number | null }) =>
    http.post<AwsProbe>('/aws/test-connection', data, { timeout: 90000 }).then((r) => r.data),
}

// Details read from the source on request; the backend keeps them for an hour.
export interface LiveDetails<T> { fetched_at: string; cached: boolean; data: T }
export interface EntraLiveDetails {
  account_enabled?: boolean | null
  employee_id?: string | null
  employee_type?: string | null
  company_name?: string | null
  office_location?: string | null
  country?: string | null
  usage_location?: string | null
  on_premises_domain_name?: string | null
  on_premises_last_sync_datetime?: string | null
  password_policies?: string | null
  manager?: { object_id: string; display_name?: string | null; user_principal_name?: string | null } | null
  licenses: string[]
}
export interface CyeraLiveDetails {
  found: boolean
  records?: number
  trust_level?: string | null
  stale?: boolean | null
  stores_total?: number
  stores_read?: number
  stores?: { uid: string; name?: string | null; type?: string | null; records: number; owner: boolean; identities?: number | null }[]
}
export interface LiveSourceInfo { key: string; label: string; description: string }

export const liveDetailsApi = {
  sources: (objectId: string, platform_id: number) =>
    http.get<LiveSourceInfo[]>(`/live-details/users/${encodeURIComponent(objectId)}`, { params: { platform_id } }).then((r) => r.data),
  read: (objectId: string, platform_id: number, source: string, refresh = false) =>
    http
      .get<LiveDetails<any>>(`/live-details/users/${encodeURIComponent(objectId)}/${encodeURIComponent(source)}`, {
        params: { platform_id, refresh: refresh || undefined },
        timeout: 180_000,
      })
      .then((r) => r.data),
}

export const groupsApi = {
  list: (params: InventoryListParams = {}) =>
    http.get<PaginatedResponse<GroupSummary>>('/entraid/groups', { params }).then((r) => r.data),
  get: (objectId: string, platform_id?: number | null) =>
    http.get<GroupDetail>(`/entraid/groups/${encodeURIComponent(objectId)}`, { params: { platform_id } }).then((r) => r.data),
}

export const permissionsApi = {
  list: (params: InventoryListParams & { permission_type?: string; api_name?: string; unclassified?: boolean } = {}) =>
    http.get<PaginatedResponse<PermissionRef>>('/entraid/permissions', { params }).then((r) => r.data),
  get: (permissionId: string) =>
    http.get<PermissionRef & { apps_using?: AppRegistrationSummary[] }>(
      `/entraid/permissions/${encodeURIComponent(permissionId)}`,
    ).then((r) => r.data),
}

// `entraCredentialsApi` to avoid colliding with the settings `credentialsApi`.
export const entraCredentialsApi = {
  list: (params: InventoryListParams & {
    credential_type?: 'Certificate' | 'ClientSecret'
    expiration_status?: 'expired' | 'expiring_soon' | 'active' | 'all'
    days_threshold?: number
    app_id?: string
  } = {}) =>
    http.get<PaginatedResponse<CredentialRef>>('/entraid/credentials', { params }).then((r) => r.data),
  get: (keyId: string) =>
    http.get<CredentialDetail>(`/entraid/credentials/${encodeURIComponent(keyId)}`).then((r) => r.data),
}

// ─── Graph explorer ──────────────────────────────────────────────────────────

export const graphApi = {
  seed: (ref: SeedRef) =>
    http.get<SeedResponse>('/graph/seed', { params: { kind: ref.kind, id: ref.id, platform_id: ref.platform_id ?? undefined } }).then((r) => r.data),
  expand: (node: string, params: { relation?: string; outgoing?: boolean; family?: string; exclude_kind?: string; exclude_native?: string; certainty?: string } = {}) =>
    http.get<ExpandResponse>('/graph/expand', { params: { node, ...params } }).then((r) => r.data),
  group: (group: GroupInfo, params: { family?: string; exclude_kind?: string; exclude_native?: string; certainty?: string; offset?: number; limit?: number; search?: string } = {}) =>
    http.get<GroupPage>('/graph/group', {
      params: { anchor: group.anchor, relation: group.relation, outgoing: group.outgoing, kind: group.kind, key: group.key ?? undefined, ...params },
    }).then((r) => r.data),
}

// ── Tags ─────────────────────────────────────────────────────────────────────

export type TagKind = 'users' | 'groups' | 'service-principals' | 'apps' | 'azure' | 'directory' | 'aws' | 'azure_devops' | 'personas'
export interface TagCondition { attribute: string; operator: string; value?: unknown }
export interface TagRule {
  id: string
  name: string
  display_name: string
  description: string | null
  entity_kind: TagKind
  condition_type: 'match' | 'cypher'
  conditions: TagCondition[]
  condition_query: string | null
  tag_template: string
  enabled: boolean
  builtin: boolean
  customized_fields: string[]
  updated_at: string | null
}
export type TagRuleInput = Pick<TagRule, 'display_name' | 'description' | 'entity_kind' | 'condition_type' | 'conditions' | 'condition_query' | 'tag_template' | 'enabled'>
export interface TagSource { type: 'manual' | 'rule'; rule?: string; display_name?: string }
export interface EntityTag { tag: string; sources: TagSource[] }
export interface TagCount { tag: string; kind: TagKind; count: number }
export interface TagPreview { entities: number; distinct_tags: number; tags: { tag: string; count: number }[]; sample: { platform_id: number | null; entity_id: string; tags: string[] }[] }
export interface TagCatalog { kinds: { kind: TagKind; name: string; label: string; id_field: string }[]; operators: { operator: string; name: string }[] }

export const tagsApi = {
  list: () => http.get<{ items: TagCount[] }>('/tags').then((r) => r.data.items),
  catalog: () => http.get<TagCatalog>('/tags/catalog').then((r) => r.data),
  attributes: (kind: TagKind) => http.get<{ items: string[] }>('/tags/attributes', { params: { kind } }).then((r) => r.data.items),
  rules: () => http.get<{ items: TagRule[] }>('/tags/rules').then((r) => r.data.items),
  create: (data: TagRuleInput) => http.post<TagRule>('/tags/rules', data).then((r) => r.data),
  update: (id: string, data: Partial<TagRuleInput>) => http.put<TagRule>(`/tags/rules/${id}`, data).then((r) => r.data),
  restore: (id: string) => http.post<TagRule>(`/tags/rules/${id}/restore`).then((r) => r.data),
  remove: (id: string) => http.delete(`/tags/rules/${id}`),
  preview: (data: TagRuleInput) => http.post<TagPreview>('/tags/rules/preview', data).then((r) => r.data),
  apply: () => http.post('/tags/apply'),
  entity: (kind: TagKind, id: string, platform_id?: number | null) =>
    http.get<{ items: EntityTag[] }>('/tags/entity', { params: { kind, id, platform_id: platform_id ?? undefined } }).then((r) => r.data.items),
  change: (kind: TagKind, id: string, platform_id: number | null | undefined, change: { add?: string[]; remove?: string[] }) =>
    http.post<{ items: EntityTag[] }>('/tags/entity', { kind, id, platform_id: platform_id ?? null, ...change }).then((r) => r.data.items),
}
