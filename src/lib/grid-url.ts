import { computed } from 'vue'
import { useRoute, useRouter, type LocationQuery, type LocationQueryRaw } from 'vue-router'
import type { SortModelItem } from 'ag-grid-community'

// A table's search, column filters and sort kept in the address bar, so a
// filtered table can be shared as a link: ?q=<search>&filter=<AG Grid filter
// model as JSON>&sort=<column>:<asc|desc>.
export const GRID_KEYS = ['q', 'filter', 'sort'] as const

const text = (query: LocationQuery, key: string) => (typeof query[key] === 'string' ? (query[key] as string) : '')

export const urlSearch = (query: LocationQuery) => text(query, 'q')

export function urlFilter(query: LocationQuery): Record<string, any> | null {
  try {
    const model = JSON.parse(text(query, 'filter') || 'null')
    return model && typeof model === 'object' && !Array.isArray(model) && Object.keys(model).length ? model : null
  } catch {
    return null
  }
}

export function urlSort(query: LocationQuery): SortModelItem[] {
  const [colId, sort] = text(query, 'sort').split(':')
  return colId && (sort === 'asc' || sort === 'desc') ? [{ colId, sort }] : []
}

export function sortText(model: SortModelItem[]) {
  const first = model[0]
  return first ? `${first.colId}:${first.sort}` : ''
}

export function filterText(model: Record<string, any> | null | undefined) {
  return model && Object.keys(model).length ? JSON.stringify(model) : ''
}

/** The query without a table's state: for links that open a different table. */
export function withoutGridState(query: LocationQuery): LocationQueryRaw {
  const rest: LocationQueryRaw = { ...query }
  for (const key of GRID_KEYS) delete rest[key]
  return rest
}

/** A page option kept in the address bar as ?<key>=; the default leaves it out. */
export function useQueryParam<T extends string>(key: string, fallback: T, allowed?: readonly T[]) {
  const route = useRoute()
  const router = useRouter()
  return computed<T>({
    get: () => {
      const value = text(route.query, key) as T
      return value && (!allowed || allowed.includes(value)) ? value : fallback
    },
    set: (value) => void router.replace({ query: { ...route.query, [key]: value === fallback ? undefined : value } }),
  })
}
