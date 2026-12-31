import { Box, User, Users, KeyRound, ShieldCheck, Globe, Fingerprint, Link2, Layers, Workflow, Network, Cloud } from 'lucide-vue-next'

export type EntityKind = 'azure_devops' | 'azure' | 'apps' | 'service-principals' | 'users' | 'groups' | 'permissions' | 'credentials' | 'personas' | 'delegations' | 'roles' | 'tenants' | 'objects' | 'rules' | 'directory' | 'aws'
export interface EntityRef {
  element_id?: string
  kind: EntityKind
  id: string
  name: string
  type_label?: string
  platform_id?: number | null
  risk_level?: string | null
  subtitle?: string | null
  properties?: Record<string, any>
  labels?: string[]
}
export const entityKinds: Record<EntityKind, { label: string; plural: string; icon: any; color: string }> = {
  azure_devops: { label: 'Azure DevOps object', plural: 'Azure DevOps objects', icon: Workflow, color: 'text-sky-300' },
  azure: { label: 'Azure resource', plural: 'Azure resources', icon: Globe, color: 'text-blue-300' },
  apps: { label: 'App registration', plural: 'App registrations', icon: Box, color: 'text-violet-300' },
  'service-principals': { label: 'Service principal', plural: 'Service principals', icon: Workflow, color: 'text-cyan-300' },
  users: { label: 'User', plural: 'Users', icon: User, color: 'text-blue-300' },
  groups: { label: 'Group', plural: 'Groups', icon: Users, color: 'text-teal-300' },
  permissions: { label: 'Permission', plural: 'Permissions', icon: ShieldCheck, color: 'text-amber-300' },
  credentials: { label: 'Credential', plural: 'Credentials', icon: KeyRound, color: 'text-rose-300' },
  personas: { label: 'Identity', plural: 'Identities', icon: Fingerprint, color: 'text-indigo-300' },
  delegations: { label: 'Delegated consent', plural: 'Delegated consents', icon: Link2, color: 'text-sky-300' },
  roles: { label: 'Role assignment', plural: 'Role assignments', icon: ShieldCheck, color: 'text-orange-300' },
  tenants: { label: 'Tenant', plural: 'Tenants', icon: Globe, color: 'text-emerald-300' },
  rules: { label: 'Risk rule', plural: 'Risk rules', icon: ShieldCheck, color: 'text-amber-300' },
  directory: { label: 'Active Directory object', plural: 'Active Directory objects', icon: Network, color: 'text-sky-300' },
  aws: { label: 'AWS object', plural: 'AWS objects', icon: Cloud, color: 'text-orange-300' },
  objects: { label: 'Object', plural: 'Objects', icon: Layers, color: 'text-slate-300' },
}
export function entityHref(kind: EntityKind, id: string, platformId?: number | null): string {
  return `/entities/${kind}/${encodeURIComponent(id)}${platformId != null ? `?platform_id=${platformId}` : ''}`
}
/** Router location of the graph explorer seeded at an entity. */
export function exploreLocation(kind: EntityKind, id: string, platformId?: number | null) {
  const query: Record<string, string> = { kind, id }
  if (platformId != null) query.platform_id = String(platformId)
  return { path: '/explore', query }
}
export function entityFromGraph(labels: string[] | string, props: Record<string, any>, fallbackId?: string): EntityRef | null {
  const list = Array.isArray(labels) ? labels : [labels]
  const map: Record<string, EntityKind> = { ADOObject: 'azure_devops', AzureObject: 'azure', Persona: 'personas', EntraIDAppRegistration: 'apps', EntraIDServicePrincipal: 'service-principals', EntraIDUser: 'users', EntraIDGroup: 'groups', EntraIDAppRole: 'permissions', EntraIDOAuthScope: 'permissions', EntraIDClientSecret: 'credentials', EntraIDCertificate: 'credentials', EntraIDDelegatedGrant: 'delegations', EntraIDDirectoryRoleAssignment: 'roles', EntraIDTenant: 'tenants', ADObject: 'directory', AWSObject: 'aws' }
  const kind = list.map(l => map[l]).find(Boolean)
  if (!kind) return null
  let id = kind === 'azure' || kind === 'azure_devops' ? props.uid : kind === 'apps' ? props.app_id || props.application_object_id : kind === 'permissions' ? props.permission_id : kind === 'credentials' ? props.key_id : kind === 'personas' ? props.id : kind === 'delegations' ? props.grant_id : kind === 'roles' ? props.assignment_id : kind === 'tenants' ? props.tenant_id : props.object_id
  id = id || fallbackId
  if (!id) return null
  if (kind === 'roles') id += `~${props.user_id || ''}`
  return { kind, id: String(id), name: props.display_name || props.name || props.permission_name || props.role_name || props.user_principal_name || String(id), platform_id: props.source_platform_id, properties: props }
}
export function humanize(value: string) { return value.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) }
export function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return 'Not collected'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (Array.isArray(value)) return value.map(displayValue).join(' · ') || 'None'
  if (typeof value === 'object') return JSON.stringify(value, null, 2)
  return String(value)
}
