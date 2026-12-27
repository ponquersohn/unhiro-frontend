// Source-platform (tenant) selection shared by every Inventory tab.
//
// The selection lives in the URL (`?platform=<id>`) so it survives tab
// switches, reloads and shared links; absent = all Entra sources or the first enabled Azure source.
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { http, type PaginatedResponse, type Platform } from '@/lib/api'

export const entraOverviewKey = (platformId?: number) => ['entra-overview', platformId ?? 'all'] as const

/** Platforms whose native objects appear in Inventory (EntraID tenants). */
export function useInventoryPlatforms() {
  const { data, isLoading } = useQuery({
    queryKey: ['inventory-sources'],
    queryFn: () => http.get<PaginatedResponse<Platform>>('/inventory/sources').then(r => r.data),
  })
  const platforms = computed<Platform[]>(() => (data.value?.items ?? []).filter((p) => p.platform_type === 'entraid'))
  const byId = computed(() => new Map((data.value?.items ?? []).map((p) => [p.id, p])))
  const directoryPlatforms = computed(() => (data.value?.items ?? []).filter((p) => p.platform_type === 'active_directory'))
  const nameOf = (id: number | null | undefined) => {
    if (id == null) return ''
    const p = byId.value.get(id)
    return p ? p.display_name || p.name : `#${id}`
  }
  const azurePlatforms = computed(() => (data.value?.items ?? []).filter(p => p.platform_type === 'azure' && p.enabled))
  return { platforms, azurePlatforms, directoryPlatforms, isLoading, byId, nameOf }
}

/** Selected source platform id (undefined = all), backed by `?platform=`. */
export function useInventorySource() {
  const route = useRoute()
  const router = useRouter()
  return computed<number | undefined>({
    get: () => {
      const v = Number(route.query.platform)
      return Number.isInteger(v) && v > 0 ? v : undefined
    },
    set: (v) => {
      router.replace({ query: { ...route.query, platform: v ? String(v) : undefined } })
    },
  })
}

export const azureSections = {
  overview: 'Overview',
  subscriptions: 'Subscriptions',
  'resource-groups': 'Resource Groups',
  resources: 'Resources',
  'key-vaults': 'Key Vaults',
  'role-assignments': 'Role Assignments',
  'role-definitions': 'Role Definitions',
  coverage: 'Coverage',
}

export const directorySections: Record<string, string> = {
  overview: 'Overview',
  user: 'Users',
  group: 'Groups',
  computer: 'Computers',
  service_account: 'Managed Service Accounts',
  ou: 'Organizational Units',
  gpo: 'Group Policies',
  certificate_template: 'Certificate Templates',
  certificate_authority: 'Certificate Authorities',
  domain: 'Domains',
}

export function useDirectorySection() {
  const route = useRoute()
  return computed(() => {
    const key = String(route.query.section || '')
    return Object.prototype.hasOwnProperty.call(directorySections, key) ? key : 'overview'
  })
}

export function useAzureSection() {
  const route = useRoute()
  return computed(() => {
    const key = String(route.query.section || '')
    return Object.prototype.hasOwnProperty.call(azureSections, key) ? key : 'overview'
  })
}

export function useAzureSource() {
  const { azurePlatforms, isLoading } = useInventoryPlatforms()
  const route = useRoute()
  const current = computed(() => azurePlatforms.value.find(p => p.id === Number(route.query.platform ?? route.query.source)) ?? azurePlatforms.value[0])
  return { azurePlatforms, current, isLoading }
}
