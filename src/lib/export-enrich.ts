// "Include connected items" export enrichers — one per table type. Each fetches
// the row's detail (same endpoints the drawers use) and flattens the critical
// connected data — permissions and their grant state, consents, owners,
// credentials and expiry, linked principals — into readable CSV columns.
// JSON/JSONL exports carry the full detail under `connected`.
import {
  appsApi,
  servicePrincipalsApi,
  usersApi,
  groupsApi,
  permissionsApi,
  entraCredentialsApi,
  type AppRegistrationDetail,
  type PermissionRef,
  type CredentialRef,
  type OwnerRef,
  type AppRegistrationSummary,
  type DelegatedGrantSummary,
} from './api'
import type { EntityKind } from './entities'
import type { ExportColumn, ExportEnricher } from './export'
import { loadDetails, type EntityDetails, type IdentityRow } from './identity'

const RISK_ORDER = ['critical', 'high', 'medium', 'low', 'none']
function highestRisk(levels: (string | null | undefined)[]): string {
  const present = new Set(levels.filter(Boolean).map((l) => String(l).toLowerCase()))
  return RISK_ORDER.find((l) => present.has(l)) ?? ''
}
const day = (iso?: string | null) => (iso ? iso.slice(0, 10) : '')

// ── Formatters (one line per connected item, joined with "; " in CSV) ──────
function fmtPermission(p: PermissionRef) {
  const risk = p.effective_risk_level || p.risk_level
  return `${p.api_name ?? '?'} · ${p.permission_name ?? p.permission_id} (${[p.permission_type, risk].filter(Boolean).join(', ')})`
}
function fmtOwner(o: OwnerRef) {
  return `${o.display_name || o.object_id}${o.user_principal_name ? ` <${o.user_principal_name}>` : ''} [${o.type}]`
}
function fmtCredential(c: CredentialRef) {
  const state = c.is_expired ? 'EXPIRED' : c.days_until_expiration != null ? `${c.days_until_expiration}d left` : 'no expiry info'
  return `${c.credential_type} "${c.display_name || c.key_id}" expires ${day(c.end_datetime) || '?'} (${state})`
}
function fmtGrant(g: DelegatedGrantSummary) {
  const who = g.consent_type === 'AllPrincipals' ? 'tenant-wide' : `user ${g.user_principal_name || g.user_display_name || g.user_id || '?'}`
  return `${g.api_name ?? '?'} · ${g.permission_name ?? g.permission_id} (${who}, ${g.effective_risk_level || g.capability_risk_level || 'unrated'})`
}
function fmtApp(a: AppRegistrationSummary) {
  return `${a.display_name || a.app_id} (${a.risk_level || 'unrated'})`
}

type Col<D> = ExportColumn<{ connected?: D }>
const col = <D>(header: string, value: (d: D) => unknown): Col<D> => ({
  header,
  value: (row) => {
    const d = row.connected as any
    return d && !d.error ? value(d) : d?.error ?? ''
  },
})

// ── App registrations ──────────────────────────────────────────────────────
const granted = (d: AppRegistrationDetail) => (d.permissions ?? []).filter((p) => p.admin_consent_granted)
const requestedOnly = (d: AppRegistrationDetail) => (d.permissions ?? []).filter((p) => !p.admin_consent_granted)

function appColumns(prefix = ''): Col<AppRegistrationDetail>[] {
  return [
    col(`${prefix}Granted permissions (count)`, (d) => granted(d).length),
    col(`${prefix}Granted permissions`, (d) => granted(d).map(fmtPermission)),
    col(`${prefix}Highest granted permission risk`, (d) => highestRisk(granted(d).map((p) => p.effective_risk_level || p.risk_level))),
    col(`${prefix}Requested, not granted (count)`, (d) => requestedOnly(d).length),
    col(`${prefix}Requested, not granted`, (d) => requestedOnly(d).map(fmtPermission)),
    col(`${prefix}Delegated consents (count)`, (d) => d.delegated_grants_total ?? d.delegated_grants?.length ?? 0),
    col(`${prefix}Delegated consents`, (d) => (d.delegated_grants ?? []).map(fmtGrant)),
    col(`${prefix}Owners (count)`, (d) => d.owners?.length ?? 0),
    col(`${prefix}Owners`, (d) => (d.owners ?? []).map(fmtOwner)),
    col(`${prefix}Credentials (count)`, (d) => d.credentials?.length ?? 0),
    col(`${prefix}Expired credentials`, (d) => (d.credentials ?? []).filter((c) => c.is_expired).length),
    col(`${prefix}Next credential expiry`, (d) =>
      day((d.credentials ?? []).filter((c) => !c.is_expired && c.end_datetime).map((c) => c.end_datetime!).sort()[0]),
    ),
    col(`${prefix}Credentials`, (d) => (d.credentials ?? []).map(fmtCredential)),
    col(`${prefix}Service principal`, (d) => (d.service_principal ? `${d.service_principal.object_id} (${d.service_principal.account_enabled === false ? 'disabled' : 'enabled'})` : 'none')),
    col(`${prefix}Sign-in audience`, (d) => d.sign_in_audience),
    col(`${prefix}Publisher domain`, (d) => d.publisher_domain),
  ]
}

const appsEnricher: ExportEnricher<{ app_id: string; source_platform_id?: number | null }, AppRegistrationDetail> = {
  label: 'Permissions (granted / requested), consents, owners, credentials',
  fetch: (row) => appsApi.get(row.app_id, row.source_platform_id),
  columns: appColumns(),
}

// ── Service principals: SP detail + its app registration's access ──────────
interface SpConnected {
  sp: Awaited<ReturnType<typeof servicePrincipalsApi.get>>
  app: AppRegistrationDetail | null
}
const spEnricher: ExportEnricher<{ source_platform_id?: number | null; object_id: string; app_id?: string | null }, SpConnected> = {
  label: 'App registration, granted permissions, consents, owners, credentials',
  fetch: async (row) => {
    const sp = await servicePrincipalsApi.get(row.object_id, row.source_platform_id)
    const appId = sp.app?.app_id || row.app_id
    // Third-party / Microsoft SPs have no registration in this tenant → 404 is expected.
    const app = sp.app && appId ? await appsApi.get(appId, row.source_platform_id).catch(() => null) : null
    return { sp, app }
  },
  columns: [
    col<SpConnected>('App registration', (d) => (d.sp.app ? fmtApp(d.sp.app) : 'none in collected tenants')),
    col<SpConnected>('Assignment required', (d) => d.sp.app_role_assignment_required),
    ...appColumns('App: ').map((c) => ({ header: c.header, value: (row: { connected?: SpConnected }) => (row.connected?.app ? c.value({ connected: row.connected.app }) : '') })),
  ],
}

// ── Users / groups: owned apps ─────────────────────────────────────────────
type OwnerDetail = { owned_apps_count?: number | null; owned_apps?: AppRegistrationSummary[] | null }
const ownedColumns: Col<OwnerDetail>[] = [
  col('Owned apps (count)', (d) => d.owned_apps_count ?? d.owned_apps?.length ?? 0),
  col('Owned apps', (d) => (d.owned_apps ?? []).map(fmtApp)),
  col('Highest owned app risk', (d) => highestRisk((d.owned_apps ?? []).map((a) => a.risk_level))),
]
const usersEnricher: ExportEnricher<{ source_platform_id?: number | null; object_id: string }, Awaited<ReturnType<typeof usersApi.get>>> = {
  label: 'User type, owned apps and their risk',
  fetch: (row) => usersApi.get(row.object_id, row.source_platform_id),
  columns: [col('User type', (d) => d.user_type), ...(ownedColumns as Col<any>[])],
}
const groupsEnricher: ExportEnricher<{ source_platform_id?: number | null; object_id: string }, Awaited<ReturnType<typeof groupsApi.get>>> = {
  label: 'Mail / security enabled, owned apps and their risk',
  fetch: (row) => groupsApi.get(row.object_id, row.source_platform_id),
  columns: [col('Mail enabled', (d) => d.mail_enabled), col('Security enabled', (d) => d.security_enabled), ...(ownedColumns as Col<any>[])],
}

// ── Credentials: owning app context ────────────────────────────────────────
interface CredConnected {
  cred: Awaited<ReturnType<typeof entraCredentialsApi.get>>
  app: AppRegistrationDetail | null
}
const credentialsEnricher: ExportEnricher<{ key_id: string; app_id?: string | null }, CredConnected> = {
  label: 'Thumbprint, owning app, its granted permissions and owners',
  fetch: async (row) => {
    const cred = await entraCredentialsApi.get(row.key_id)
    const appId = cred.app_id || row.app_id
    const app = appId ? await appsApi.get(appId).catch(() => null) : null
    return { cred, app }
  },
  columns: [
    col<CredConnected>('Start', (d) => day(d.cred.start_datetime)),
    col<CredConnected>('Thumbprint', (d) => d.cred.thumbprint),
    col<CredConnected>('Hint', (d) => d.cred.hint),
    col<CredConnected>('App risk', (d) => d.cred.app_risk_level),
    col<CredConnected>('App granted permissions', (d) => (d.app ? granted(d.app).map(fmtPermission) : '')),
    col<CredConnected>('App owners', (d) => (d.app?.owners ?? []).map(fmtOwner)),
    col<CredConnected>('App other credentials', (d) => (d.app?.credentials ?? []).filter((c) => c.key_id !== d.cred.key_id).map(fmtCredential)),
  ],
}

// ── Permissions: who uses them ─────────────────────────────────────────────
type PermDetail = Awaited<ReturnType<typeof permissionsApi.get>>
const permissionsEnricher: ExportEnricher<{ permission_id?: string | null; api_name?: string | null; permission_type?: string | null }, PermDetail> = {
  label: 'Description, apps using the permission and their risk',
  // The detail endpoint is keyed by "{api_name}:{permission_id}:{permission_type}".
  fetch: (row) =>
    row.permission_id && row.api_name && row.permission_type
      ? permissionsApi.get(`${row.api_name}:${row.permission_id}:${row.permission_type}`)
      : Promise.reject(new Error('no id')),
  columns: [
    col<PermDetail>('Admin consent required', (d) => d.admin_consent_required),
    col<PermDetail>('Description', (d) => d.description),
    col<PermDetail>('Apps using (count)', (d) => d.apps_using?.length ?? 0),
    col<PermDetail>('Apps using', (d) => (d.apps_using ?? []).map(fmtApp)),
  ],
}

/** Enricher per inventory tab (Inventory → InventoryTable). */
export const inventoryEnrichers: Partial<Record<EntityKind, ExportEnricher<any>>> = {
  apps: appsEnricher,
  'service-principals': spEnricher,
  users: usersEnricher,
  groups: groupsEnricher,
  credentials: credentialsEnricher,
  permissions: permissionsEnricher,
}

// ── Identities (Personas) ──────────────────────────────────────────────────
const pGranted = (d: EntityDetails) => d.permissions.filter((p) => p.granted)
const pRequested = (d: EntityDetails) => d.permissions.filter((p) => !p.granted)
const fmtPPerm = (p: EntityDetails['permissions'][number]) => `${p.api_name || '?'} · ${p.name || p.id} (${[p.permission_type, p.risk_level].filter(Boolean).join(', ')})`
const fmtSecret = (s: { display_name?: string; key_id: string; end_datetime?: string }, kind: string) => {
  const expired = s.end_datetime ? new Date(s.end_datetime).getTime() < Date.now() : false
  return `${kind} "${s.display_name || s.key_id}" expires ${day(s.end_datetime) || '?'}${expired ? ' (EXPIRED)' : ''}`
}

export const identityEnricher: ExportEnricher<IdentityRow, EntityDetails> = {
  label: 'Accounts / SPs, app registration, permissions (granted / requested), owners, secrets & certificates',
  fetch: (row) => loadDetails(row.kind, row.id),
  columns: [
    col<EntityDetails>('Accounts / service principals (count)', (d) => d.linked_sps.length),
    col<EntityDetails>('Accounts / service principals', (d) =>
      d.linked_sps.map((sp) => `${sp.display_name || sp.object_id} [${sp.object_id}] tenant ${sp.source_tenant_id ?? '?'}${sp.account_enabled === false ? ' (disabled)' : ''}`),
    ),
    col<EntityDetails>('App registration', (d) => (d.registration ? `${d.registration.display_name || ''} [${d.registration.app_id}]` : '')),
    col<EntityDetails>('Sign-in audience', (d) => d.registration?.sign_in_audience),
    col<EntityDetails>('Granted permissions (count)', (d) => pGranted(d).length),
    col<EntityDetails>('Granted permissions', (d) => pGranted(d).map(fmtPPerm)),
    col<EntityDetails>('Highest granted permission risk', (d) => highestRisk(pGranted(d).map((p) => p.risk_level))),
    col<EntityDetails>('Requested, not granted (count)', (d) => pRequested(d).length),
    col<EntityDetails>('Requested, not granted', (d) => pRequested(d).map(fmtPPerm)),
    col<EntityDetails>('Owners', (d) => d.owners.map((o) => `${o.display_name || o.id}${o.upn ? ` <${o.upn}>` : ''}`)),
    col<EntityDetails>('Secrets', (d) => d.secrets.map((s) => fmtSecret(s, 'Secret'))),
    col<EntityDetails>('Certificates', (d) => d.certificates.map((c) => fmtSecret(c, 'Certificate'))),
  ],
}
