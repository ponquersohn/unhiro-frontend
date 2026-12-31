// Plain-language names for risk rule settings, shared by the rule list, page and editor.
import type { RiskRule } from '@/lib/api'
import { plural, resourceType } from '@/lib/azure-names'

const PLATFORM: Record<string, string> = { azure_devops: 'Azure DevOps', azure: 'Azure', entraid: 'Entra ID', active_directory: 'Active Directory', aws: 'AWS' }
const TARGET: Record<string, string> = {
  app_registration: 'app registrations',
  application: 'app registrations',
  service_principal: 'service principals',
  user: 'users',
  group: 'groups',
  computer: 'computers',
  domain: 'domains',
  object: 'objects',
  account: 'accounts',
  role: 'roles',
  access_key: 'access keys',
  secret: 'secrets',
  certificate_template: 'certificate templates',
  resource: 'resources',
  identity: 'users, groups and service principals',
  persona: 'identities',
  principal: 'identities',
}
export const CATEGORY: Record<string, string> = {
  privilege: 'Privilege',
  hygiene: 'Hygiene',
  security: 'Security',
  inherited: 'Inherited risk',
  exposure: 'Exposure',
}
export const STAGE: Record<string, string> = {
  direct: 'Looks at each object on its own.',
  relationship: 'Runs after the direct rules and uses what they found.',
  summary: 'Runs last and rolls up the findings of linked accounts and apps.',
}

/** "Key vaults in Azure", "Identities on all platforms". */
export function ruleScope(rule: RiskRule, population?: string): string {
  const what = population || TARGET[rule.entity_type] || rule.entity_type.replace(/_/g, ' ')
  const where = rule.platform_type ? `in ${PLATFORM[rule.platform_type] ?? rule.platform_type}` : 'on all platforms'
  return `${what.charAt(0).toUpperCase()}${what.slice(1)} ${where}`
}

const PARAM: Record<string, string> = {
  members: 'Members that make a group large',
  levels: 'Nested groups that make a chain long',
  days: 'Days',
  level: 'Permission risk level',
  minimum_severity: 'Minimum risk of the target',
  require_confirmation: 'Confirmed access only',
  capabilities: 'Capabilities',
}
export const paramLabel = (key: string) => PARAM[key] ?? key.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

/** Parameters the query really reads; built-ins may carry shared ones they ignore. */
export function usedParams(rule: RiskRule): [string, unknown][] {
  const names = queryParams(rule.condition_query)
  return Object.entries(rule.condition_params ?? {}).filter(([key]) => names.includes(key))
}

/** Names of the `$parameters` in a query that the rule has to supply. */
export const queryParams = (query: string): string[] =>
  [...new Set([...query.matchAll(/\$(\w+)/g)].map((m) => m[1]))].filter((name) => name !== 'prerequisite_entity_ids')

/** Display name of a matched object's type. */
export function matchType(type: { key: string; label: string | null }, many = false): string {
  const name = type.label ?? (type.key ? resourceType(type.key).name : 'Other')
  if (!many) return name
  return name === 'Person' ? 'People' : plural(name)
}

export function apiError(err: unknown): string {
  const e = err as { response?: { data?: { detail?: unknown } }; message?: string }
  const detail = e?.response?.data?.detail
  if (Array.isArray(detail)) return detail.map((d) => d.msg).join('. ')
  return typeof detail === 'string' ? detail : e?.message ?? 'Request failed'
}
