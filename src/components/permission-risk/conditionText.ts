// Human-readable one-liner for a statement condition (list view / tooltips).
import type { ConditionNode } from '@/lib/api'

const OPS: Record<string, string> = {
  eq: '=', ne: '≠', in: 'in', not_in: 'not in', contains: 'contains', intersects: 'has any of',
  exists: 'is set', not_exists: 'is not set', gt: '>', gte: '≥', lt: '<', lte: '≤', glob: 'matches',
}

function value(v: unknown): string {
  if (Array.isArray(v)) return v.length > 3 ? `[${v.slice(0, 3).join(', ')}, +${v.length - 3}]` : `[${v.join(', ')}]`
  return typeof v === 'string' ? v : JSON.stringify(v)
}

export function conditionText(node: ConditionNode | null | undefined, top = true): string {
  if (!node || !Object.keys(node).length) return 'always'
  const n = node as any
  if ('not' in n) return `NOT (${conditionText(n.not, false)})`
  if ('all' in n || 'any' in n) {
    const items: ConditionNode[] = n.all ?? n.any
    if (!items.length) return 'all' in n ? 'always' : 'never'
    const text = items.map((c) => conditionText(c, false)).join('all' in n ? ' AND ' : ' OR ')
    return top || items.length === 1 ? text : `(${text})`
  }
  return `${n.fact} ${OPS[n.op] ?? n.op}${n.op === 'exists' || n.op === 'not_exists' ? '' : ` ${value(n.value)}`}`
}
