// Shared risk-level → presentation helpers. Single source of truth so the
// Identities drawer, inventory tables, dashboard, and graph all colour risk the
// same way. (Previously these maps were duplicated inline in IdentitiesView.)

export const RISK_COLORS: Record<string, string> = {
  critical: '#ef4444',
  high: '#fb923c',
  medium: '#fbbf24',
  low: '#60a5fa',
  none: '#94a3b8',
  unknown: '#64748b',
  unassessed: '#64748b',
}

export type RiskBadgeVariant = 'risk-critical' | 'risk-high' | 'risk-medium' | 'risk-low' | 'muted'

export function riskVariant(level?: string | null): RiskBadgeVariant {
  if (level === 'critical') return 'risk-critical'
  if (level === 'high') return 'risk-high'
  if (level === 'medium') return 'risk-medium'
  if (level === 'low') return 'risk-low'
  return 'muted'
}

// Tailwind classes for an inline risk pill (used by AG Grid cell renderers).
export function riskPillClass(level?: string | null): string {
  return (
    {
      critical: 'bg-red-500/20 text-red-400',
      high: 'bg-orange-500/20 text-orange-300',
      medium: 'bg-amber-500/20 text-amber-300',
      low: 'bg-blue-500/20 text-blue-400',
    }[level ?? ''] ?? 'bg-slate-700 text-slate-400'
  )
}

// Tailwind background for a small risk dot (filter rails / legends).
export function riskDotClass(level?: string | null): string {
  return (
    {
      critical: 'bg-red-400',
      high: 'bg-orange-400',
      medium: 'bg-amber-400',
      low: 'bg-blue-400',
    }[level ?? ''] ?? 'bg-slate-500'
  )
}
