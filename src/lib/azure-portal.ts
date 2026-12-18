// Deep links into the Azure portal (Entra ID blades) for objects collected
// from an Entra ID platform. Returns null when the object has no portal page
// (e.g. a permission/scope) or when the identifiers needed are missing.
import type { EntityKind } from './entities'

const PORTAL = 'https://portal.azure.com'

type Props = Record<string, any> | null | undefined

function base(tenantId?: string | null) {
  // `portal.azure.com/<tenant>#view/...` switches the portal into that
  // directory, which matters when the viewer has access to several tenants.
  return tenantId ? `${PORTAL}/${encodeURIComponent(tenantId)}#view` : `${PORTAL}/#view`
}

const enc = (v: unknown) => encodeURIComponent(String(v))

export function appRegistrationPortalUrl(appId?: string | null, tenantId?: string | null, blade = 'Overview') {
  if (!appId) return null
  return `${base(tenantId)}/Microsoft_AAD_RegisteredApps/ApplicationMenuBlade/~/${blade}/appId/${enc(appId)}`
}

export function enterpriseAppPortalUrl(objectId?: string | null, appId?: string | null, tenantId?: string | null) {
  if (!objectId) return null
  return `${base(tenantId)}/Microsoft_AAD_IAM/ManagedAppMenuBlade/~/Overview/objectId/${enc(objectId)}${appId ? `/appId/${enc(appId)}` : ''}`
}

export function userPortalUrl(objectId?: string | null, tenantId?: string | null) {
  if (!objectId) return null
  return `${base(tenantId)}/Microsoft_AAD_UsersAndTenants/UserProfileMenuBlade/~/overview/userId/${enc(objectId)}`
}

export function groupPortalUrl(objectId?: string | null, tenantId?: string | null) {
  if (!objectId) return null
  return `${base(tenantId)}/Microsoft_AAD_IAM/GroupDetailsMenuBlade/~/Overview/groupId/${enc(objectId)}`
}

function tenantOf(p: Props): string | null {
  return p?.source_tenant_id || p?.tenant_id || p?.home_tenant_id || null
}

/** Portal URL for an entity, given its kind and whatever properties we have for it. */
export function azurePortalUrl(kind: EntityKind, props: Props, id?: string | null): string | null {
  const p = props ?? {}
  const tenant = tenantOf(p)
  switch (kind) {
    case 'apps':
      return appRegistrationPortalUrl(p.app_id || id, tenant)
    case 'service-principals':
      return enterpriseAppPortalUrl(p.object_id || id, p.app_id, tenant)
    case 'users':
      return userPortalUrl(p.object_id || id, tenant)
    case 'groups':
      return groupPortalUrl(p.object_id || id, tenant)
    case 'credentials':
      // Secrets/certs have no page of their own; open the owning app's
      // "Certificates & secrets" blade.
      return appRegistrationPortalUrl(p.app_id, tenant, 'Credentials')
    case 'tenants':
      return p.tenant_id || id ? `${PORTAL}/${enc(p.tenant_id || id)}#view/Microsoft_AAD_IAM/ActiveDirectoryMenuBlade/~/Overview` : null
    default:
      return null
  }
}

/** Portal URL for a Persona: the app registration (workloads) or the user account (people). */
export function personaPortalUrl(row: {
  kind: string
  personas?: { id: string; label: string }[]
  details?: {
    registration?: { app_id?: string | null; home_tenant_id?: string | null } | null
    linked_sps?: { object_id: string; source_tenant_id?: string | null }[]
  } | null
}): string | null {
  const reg = row.details?.registration
  const first = row.details?.linked_sps?.[0]
  if (row.kind === 'workload') {
    if (reg?.app_id) return appRegistrationPortalUrl(reg.app_id, reg.home_tenant_id)
    if (first) return enterpriseAppPortalUrl(first.object_id, null, first.source_tenant_id)
    const sp = row.personas?.find((p) => p.label === 'EntraIDServicePrincipal')
    return sp ? enterpriseAppPortalUrl(sp.id) : null
  }
  if (first) return userPortalUrl(first.object_id, first.source_tenant_id)
  const user = row.personas?.find((p) => p.label === 'EntraIDUser')
  return user ? userPortalUrl(user.id) : null
}

/** Portal URL for one per-tenant account under a Persona (SP for workloads, user for people). */
export function accountPortalUrl(kind: string, account: { object_id: string; source_tenant_id?: string | null }, appId?: string | null) {
  return kind === 'person'
    ? userPortalUrl(account.object_id, account.source_tenant_id)
    : enterpriseAppPortalUrl(account.object_id, appId, account.source_tenant_id)
}
