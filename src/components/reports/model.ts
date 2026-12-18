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
}
export const levels = ['unknown', 'none', 'low', 'medium', 'high', 'critical']
export function values(groups: Group[], key: string) {
  return [...new Set(groups.map((g) => g[key]))].sort(
    (a, b) => levels.indexOf(a) - levels.indexOf(b) || a.localeCompare(b),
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
    }) as Selection
  )[key] || '#68bafa'
