import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { entityKinds } from '@/lib/entities'

const maxComparisons = 6

export function graphComparisons(compare: unknown): string[] {
  const values = Array.isArray(compare) ? compare : [compare]
  return [...new Set(values.filter((value): value is string =>
    typeof value === 'string' && value.length > 0 && value.length <= 200,
  ))].slice(0, maxComparisons)
}

export function addGraphIdentities(route: RouteLocationNormalizedLoaded, ids: string[]) {
  const { kind, id } = route.query
  if (route.name === 'explore' && typeof kind === 'string' && kind in entityKinds && typeof id === 'string' && id.length) {
    const others = ids.filter(value => kind !== 'personas' || value !== id)
    return {
      name: 'explore',
      query: { ...route.query, compare: graphComparisons([...graphComparisons(route.query.compare), ...others]) },
    }
  }
  const [first, ...others] = ids
  return { name: 'explore', query: { kind: 'personas', id: first, compare: graphComparisons(others) } }
}
