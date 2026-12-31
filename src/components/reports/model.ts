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
  [
    'kubernetes-access',
    'Kubernetes Access',
    'Find applications and people that are cluster admin on AKS or can become one, through which paths, and how widely.',
  ],
  [
    'storage-access',
    'Storage Access',
    'Find applications and people that can control storage accounts, get their keys or read their data, and through which paths.',
  ],
]
export type Group = Record<string, string> & { n: number }
export type Report = {
  groups: Group[]
  metrics: Record<string, number>
  findings: string[]
  generated: string
  scopes?: Record<string, string>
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
  grant_scope: 'Assigned at',
  status: 'Status',
  can: 'Can, anywhere',
  family: 'Access family',
  certainty: 'Certainty',
}
export const levels = ['unknown', 'none', 'low', 'medium', 'high', 'critical']
const wide = ['management group', 'subscription', 'resource group']
/** What differs between the access reports; the server has the matching definitions. */
export type Access = {
  noun: string
  plural: string
  /** Row field with the number of resources, any access. */
  total: string
  /** Access levels, strongest first: name, row field, column title. */
  levels: [string, string, string][]
  /** Levels that get a column; the paths panel shows them all. */
  columns: string[]
  /** Grant scope, widest first. */
  reach: string[]
  note: string
}
export const access: Record<string, Access> = {
  'key-vault-access': {
    noun: 'vault',
    plural: 'vaults',
    total: 'vaults',
    levels: [
      ['control', 'control_vaults', 'Controls'],
      ['change', 'change_vaults', 'Changes in'],
      ['read secrets', 'read_vaults', 'Reads secrets in'],
      ['decrypt', 'decrypt_vaults', 'Decrypts in'],
      ['list secrets', 'list_vaults', 'Lists secrets in'],
      ['use keys', 'use_vaults', 'Uses keys in'],
    ],
    columns: ['read_vaults', 'change_vaults', 'control_vaults'],
    reach: [...wide, 'vault'],
    note: "Control includes managing access and signing with a key. The secret and decryption counts show those specific permissions.",
  },
  'kubernetes-access': {
    noun: 'cluster',
    plural: 'clusters',
    total: 'clusters',
    levels: [
      ['cluster admin', 'admin_clusters', 'Cluster admin on'],
      ['take control', 'control_clusters', 'Can take control of'],
      ['change workloads', 'change_clusters', 'Changes workloads in'],
      ['read secrets', 'read_clusters', 'Reads secrets in'],
      ['read workloads', 'view_clusters', 'Reads workloads in'],
      ['connect', 'connect_clusters', 'Can connect to'],
    ],
    columns: ['admin_clusters', 'control_clusters', 'connect_clusters'],
    reach: [...wide, 'cluster', 'namespace'],
    note: "Take control means it can change the cluster's settings or access, and so make itself admin. Connect means it can sign in; what it may do then depends on roles defined inside the cluster, which are not collected.",
  },
  'storage-access': {
    noun: 'account',
    plural: 'accounts',
    total: 'accounts',
    levels: [
      ['control', 'control_accounts', 'Controls'],
      ['account keys', 'key_accounts', 'Gets keys of'],
      ['change data', 'change_accounts', 'Changes data in'],
      ['manage account', 'manage_accounts', 'Changes settings in'],
      ['read data', 'read_accounts', 'Reads data in'],
    ],
    columns: ['read_accounts', 'change_accounts', 'key_accounts', 'control_accounts'],
    reach: [...wide, 'storage account', 'container or share'],
    note: "Control includes managing access and obtaining usable account keys. The key count shows that subset. Data columns show direct or inherited data permissions.",
  },
}
const order = [
  ...levels,
  ...['cluster admin', 'take control', 'change workloads', 'control', 'account keys', 'change data', 'read data'],
  ...['change', 'read secrets', 'list secrets', 'use keys', 'read workloads', 'connect'],
  ...wide,
  ...['vault', 'cluster', 'namespace', 'storage account', 'container or share'],
]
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
      group: '#2dd4bf',
      workload: '#bc89ff',
      control: RISK_COLORS.critical,
      change: RISK_COLORS.high,
      'cluster admin': RISK_COLORS.critical,
      'take control': RISK_COLORS.high,
      'change workloads': RISK_COLORS.medium,
      'account keys': RISK_COLORS.high,
      'change data': RISK_COLORS.medium,
      'read data': RISK_COLORS.low,
      'read secrets': RISK_COLORS.medium,
      'list secrets': RISK_COLORS.low,
    }) as Selection
  )[key] || '#68bafa'
