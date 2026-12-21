import { RISK_COLORS } from '@/lib/risk'

export const catalog = [
  [
    'identity-landscape',
    'Identity Landscape',
    'Follow identities from type through overall risk to data blast radius.',
  ],
  ['risk-anatomy', 'Risk Anatomy', 'Compare direct and inherited risk to identify overlapping privileges.'],
  ['data-blast-radius', 'Data Blast Radius', 'Find concentrations of elevated risk and data exposure.'],
  [
    'credential-health',
    'Credential Health',
    'Plan certificate and client secret renewals over the next 90 days.',
  ],
  [
    'executive-overview',
    'Executive Overview',
    'Review elevated risk, data exposure and identities facing credential expiry.',
  ],
  [
    'key-vault-access',
    'Key Vault Access',
    'Find applications and people that can control key vaults or read their secrets, through which paths, and how widely.',
  ],
]
export type Group = Record<string, string> & { n: number }
export type Report = {
  groups: Group[]
  metrics: Record<string, number>
  findings: string[]
  generated: string
}
export type Selection = Record<string, string>
export const labels: Selection = {
  kind: 'Type',
  risk: 'Overall risk',
  direct: 'Direct',
  inherited: 'Inherited',
  radius: 'Blast radius',
  coverage: 'Coverage',
  exposure: 'Exposure',
  expiring: 'Expiry ≤90 days',
  day: 'UTC date',
  horizon: 'Expiry bucket',
  level: 'Strongest access',
  reach: 'Widest scope',
  via: 'Granted',
  status: 'Status',
  can: 'Can, on any vault',
}
export const levels = ['unknown', 'none', 'low', 'medium', 'high', 'critical']
// Key vault access, strongest first, and grant scope, widest first.
export const vaultLevels = ['control', 'change', 'read secrets', 'list secrets', 'use keys']
export const vaultReach = ['management group', 'subscription', 'resource group', 'vault']
const order = [...levels, ...vaultLevels, ...vaultReach]
export function values(groups: Group[], key: string) {
  return [...new Set(groups.map((g) => g[key]))].sort(
    (a, b) => order.indexOf(a) - order.indexOf(b) || a.localeCompare(b),
  )
}
export function count(groups: Group[], filter: Selection) {
  return groups.reduce((sum, g) => sum + (Object.entries(filter).every(([k, v]) => g[k] === v) ? g.n : 0), 0)
}
export const color = (key: string) =>
  (
    ({
      ...RISK_COLORS,
      person: '#7996ff',
      workload: '#bc89ff',
      control: RISK_COLORS.critical,
      change: RISK_COLORS.high,
      'read secrets': RISK_COLORS.medium,
      'list secrets': RISK_COLORS.low,
    }) as Selection
  )[key] || '#68bafa'
