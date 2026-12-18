// Shared identity (Persona) view-model types + helpers.
//
// Single source of truth for the cross-platform Persona browser. Both the
// inline detail drawer on `/identities` (IdentitiesView) and the dedicated
// detail page (`/identities/:kind/:id`, IdentityDetailView) build their rows
// and load their detail payloads through here, so the two stay in lock-step.

import {
  identitiesApi,
  type IdentityDetail,
  type IdentityKind as ApiIdentityKind,
  type IdentitySummary,
  type RiskFinding,
} from '@/lib/api'

export type IdentityKind = 'person' | 'workload'

// A per-platform :Identity account linked to a Persona via HAS_IDENTITY.
export interface IdentityRefRow {
  id: string
  label: string
  display_name?: string
  upn?: string
}

export interface PermissionRow {
  id: string
  name: string
  api_name: string
  permission_type: string
  risk_level?: string
  risk_score?: number
  admin_consent_required?: boolean
  granted?: boolean
}

export interface RegistrationRow {
  app_id?: string
  display_name?: string
  publisher_domain?: string
  sign_in_audience?: string
  home_tenant_id?: string
}

export interface EntityDetails {
  owners: { id: string; display_name: string; upn?: string }[]
  permissions: PermissionRow[]
  secrets: { key_id: string; display_name?: string; start_datetime?: string; end_datetime?: string; hint?: string }[]
  certificates: { key_id: string; display_name?: string; start_datetime?: string; end_datetime?: string }[]
  linked_sps: { object_id: string; display_name: string; service_principal_type?: string; account_enabled?: boolean; source_tenant_id?: string; source_platform_id?: number; app_owner_organization_id?: string }[]
  registration?: RegistrationRow | null
}

export interface IdentityRow {
  data_blast_radius_level?: string | null
  risk_coverage?: string | null
  exposure_risk_level?: string | null
  inherited_risk_level?: string | null
  direct_risk_level?: string | null
  id: string
  display_name: string
  kind: IdentityKind
  risk_level: string
  risk_score: number
  identity_count: number
  identity_types: string[]
  platforms: string[]
  personas: IdentityRefRow[]
  // Raw Persona properties from Neo4j (thin: id/kind/risk_*).
  props: Record<string, any>
  searchHaystack: string
  findings?: RiskFinding[]
  details?: EntityDetails
}

// ── Row construction ────────────────────────────────────────────────────────
export function identityToPlatform(label: string): string {
  if (label.startsWith('EntraID')) return 'EntraID'
  if (label.startsWith('System')) return 'System'
  return label
}

export function rowFromSummary(s: IdentitySummary): IdentityRow {
  const personas: IdentityRefRow[] = (s.personas ?? []).map((p) => ({
    id: p.id,
    label: p.label,
    display_name: p.display_name ?? undefined,
    upn: p.upn ?? undefined,
  }))
  const identity_types = Array.from(new Set(personas.map((p) => p.label))).filter(Boolean)
  const platforms = Array.from(new Set(identity_types.map(identityToPlatform))).filter(Boolean)
  return {
    id: s.id,
    display_name: s.display_name || s.id,
    kind: s.kind as IdentityKind,
    direct_risk_level: s.direct_risk_level,
    inherited_risk_level: s.inherited_risk_level,
    exposure_risk_level: s.exposure_risk_level,
    risk_coverage: s.risk_coverage,
    data_blast_radius_level: s.data_blast_radius_level,
    risk_level: s.risk_level || '',
    risk_score: Number(s.risk_score ?? 0),
    identity_count: personas.length,
    identity_types,
    platforms,
    personas,
    props: (s.props ?? {}) as Record<string, any>,
    searchHaystack: '',
  }
}

// ── Detail payload ──────────────────────────────────────────────────────────
const EMPTY_DETAILS: EntityDetails = {
  owners: [],
  permissions: [],
  secrets: [],
  certificates: [],
  linked_sps: [],
  registration: null,
}

export async function loadDetails(kind: IdentityKind, id: string): Promise<EntityDetails> {
  try {
    const d: IdentityDetail = await identitiesApi.get(kind as ApiIdentityKind, id)
    return {
      owners: (d.owners ?? []).map((o) => ({
        id: o.id,
        display_name: o.display_name ?? '',
        upn: o.upn ?? undefined,
      })),
      permissions: (d.permissions ?? []).map((p) => ({
        id: p.id,
        name: p.name ?? '',
        api_name: p.api_name ?? '',
        permission_type: p.permission_type ?? '',
        risk_level: p.risk_level ?? undefined,
        risk_score: p.risk_score ?? undefined,
        admin_consent_required: p.admin_consent_required ?? undefined,
        granted: p.granted ?? undefined,
      })),
      secrets: (d.secrets ?? []).map((s) => ({
        key_id: s.key_id,
        display_name: s.display_name ?? undefined,
        start_datetime: s.start_datetime ?? undefined,
        end_datetime: s.end_datetime ?? undefined,
        hint: s.hint ?? undefined,
      })),
      certificates: (d.certificates ?? []).map((c) => ({
        key_id: c.key_id,
        display_name: c.display_name ?? undefined,
        start_datetime: c.start_datetime ?? undefined,
        end_datetime: c.end_datetime ?? undefined,
      })),
      linked_sps: (d.linked_sps ?? []).map((s) => ({
        object_id: s.object_id,
        display_name: s.display_name ?? '',
        service_principal_type: s.service_principal_type ?? undefined,
        account_enabled: s.account_enabled ?? undefined,
        source_tenant_id: s.source_tenant_id ?? undefined,
        source_platform_id: s.source_platform_id ?? undefined,
        app_owner_organization_id: s.app_owner_organization_id ?? undefined,
      })),
      registration: d.registration
        ? {
            app_id: d.registration.app_id ?? undefined,
            display_name: d.registration.display_name ?? undefined,
            publisher_domain: d.registration.publisher_domain ?? undefined,
            sign_in_audience: d.registration.sign_in_audience ?? undefined,
            home_tenant_id: d.registration.home_tenant_id ?? undefined,
          }
        : null,
    }
  } catch {
    return EMPTY_DETAILS
  }
}

// Permission split: granted (realized on the SP) vs requested (declared on the
// app registration). A requested permission that isn't granted is dormant.
export function grantedPermissions(row: IdentityRow | null): PermissionRow[] {
  return (row?.details?.permissions ?? []).filter((p) => p.granted === true)
}
export function requestedPermissions(row: IdentityRow | null): PermissionRow[] {
  return row?.details?.permissions ?? []
}

// ── Kind presentation ─────────────────────────────────────────────────────
export const KIND_LABELS: Record<string, { text: string; cls: string }> = {
  workload: { text: 'Workload', cls: 'bg-purple-500/15 text-purple-300' },
  person: { text: 'Person', cls: 'bg-slate-700 text-slate-300' },
}

export function kindLabel(kind: string): string {
  return KIND_LABELS[kind]?.text || kind
}

export function kindBadgeClass(kind: string): string {
  return KIND_LABELS[kind]?.cls || 'bg-slate-700 text-slate-300'
}

// ── Property table (kind-aware) ─────────────────────────────────────────────
// The Persona anchor is thin (id/kind/risk_*); app-definition properties live
// on the registration arm (rendered in its own section), not here.
const PROP_FIELDS: Record<IdentityKind, { key: string; label: string; kind?: 'bool' | 'date' }[]> = {
  workload: [
    { key: 'id', label: 'App ID' },
    { key: 'last_seen_at', label: 'Last seen', kind: 'date' },
  ],
  person: [
    { key: 'id', label: 'Identity key' },
    { key: 'created_at', label: 'First seen', kind: 'date' },
    { key: 'last_seen_at', label: 'Last seen', kind: 'date' },
  ],
}

export interface DisplayedProp {
  label: string
  value: string | boolean
  kind: string
}

export function displayedPropsFor(row: IdentityRow | null): DisplayedProp[] {
  if (!row) return []
  const fields = PROP_FIELDS[row.kind] ?? []
  return fields
    .map((f) => {
      const raw = row.props?.[f.key]
      if (raw === undefined || raw === null || raw === '') return null
      let value: string | boolean = raw
      if (f.kind === 'date') value = formatDateValue(raw)
      else if (f.kind === 'bool') value = Boolean(raw)
      else value = String(raw)
      return { label: f.label, value, kind: f.kind ?? 'text' }
    })
    .filter((x): x is DisplayedProp => x !== null)
}

export function formatDateValue(raw: any): string {
  // Neo4j DateTime values arrive as ISO strings here (the workbench formatter stringifies them).
  const d = new Date(String(raw))
  if (Number.isNaN(d.getTime())) return String(raw)
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}
