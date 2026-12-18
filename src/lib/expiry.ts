// Shared credential-expiry presentation. Used by the Identities drawer and the
// Credentials inventory page so expiry colouring/labelling is consistent.

function parse(end?: string | null): number | null {
  if (!end) return null
  const t = new Date(end).getTime()
  return Number.isNaN(t) ? null : t
}

export function daysUntil(end?: string | null): number | null {
  const t = parse(end)
  if (t === null) return null
  return Math.round((t - Date.now()) / 86_400_000)
}

export function expiryLabel(end?: string | null): string {
  if (!end) return 'no expiry'
  const t = parse(end)
  if (t === null) return String(end)
  const d = Math.round((t - Date.now()) / 86_400_000)
  if (d < 0) return `expired ${-d}d ago`
  if (d < 30) return `expires in ${d}d`
  if (d < 365) return `expires in ${Math.round(d / 30)}mo`
  return `expires ${new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'short' })}`
}

export function expiryClass(end?: string | null): string {
  const d = daysUntil(end)
  if (d === null) return 'text-slate-500'
  if (d < 0) return 'text-red-400'
  if (d < 30) return 'text-amber-400'
  return 'text-slate-400'
}
