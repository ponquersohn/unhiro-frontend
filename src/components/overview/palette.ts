// Overview palette. SERIES is the validated categorical order (dataviz check:
// dark surface #1e293b, adjacent CVD ΔE >= 10.7, all >= 3:1). Assign in order,
// never cycled; colour follows the entity, not its rank.
export const SERIES = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#9887ef'] as const

// Ordered scale (e.g. management group -> resource): one hue, light -> dark,
// darkest step still >= 2:1 on the dark card.
export const ORDINAL = ['#9dc8f7', '#519ced', '#2370cd', '#1757ac'] as const

// Severity is status, not identity: always paired with a label or icon.
import { RISK_COLORS } from '@/lib/risk'

export const SEVERITY = RISK_COLORS

export const SEVERITY_ORDER = ['critical', 'high', 'medium', 'low', 'none', 'unknown', 'unassessed']

export const MUTED = '#475569'

export function compact(n: number | null | undefined): string {
  if (n == null) return '—'
  if (Math.abs(n) < 10_000) return n.toLocaleString('en-US')
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
}

export function full(n: number | null | undefined): string {
  return n == null ? '—' : n.toLocaleString('en-US')
}

export function pct(part: number, whole: number): string {
  if (!whole) return '0%'
  const p = (part / whole) * 100
  if (p > 0 && p < 1) return '<1%'
  if (p < 100 && p > 99) return '>99%'
  return Math.round(p) + '%'
}
