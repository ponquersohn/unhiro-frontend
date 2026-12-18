import { can } from '@/composables/useAccess'
// Details read live from a connected source for one user. The backend says which
// sources exist, so a customer without Cyera (or Entra) is never offered it.
import { computed, ref, toValue, type MaybeRefOrGetter } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { liveDetailsApi } from '@/lib/api'

export interface LiveUser { objectId: string; platformId: number }

export function useLiveSources(user: MaybeRefOrGetter<LiveUser>) {
  const { data } = useQuery({
    queryKey: computed(() => ['live-sources', toValue(user).platformId, toValue(user).objectId]),
    queryFn: () => liveDetailsApi.sources(toValue(user).objectId, toValue(user).platformId),
    staleTime: 5 * 60_000,
    retry: false,
  })
  return computed(() => (data.value ?? []).filter(s => can((s.key === 'entra' ? 'entraid' : s.key) + '.live_details.view')))
}

/** Reads the source when mounted, so mount it only once the user asked. */
export function useLiveDetails(source: string, user: LiveUser) {
  const client = useQueryClient()
  const queryKey = ['live-details', source, user.platformId, user.objectId]
  const query = useQuery({
    queryKey,
    queryFn: () => liveDetailsApi.read(user.objectId, user.platformId, source),
    retry: false,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
  })
  const refreshing = ref(false)
  const refreshError = ref<unknown>(null)

  async function refresh() {
    if (!can('live_details.refresh')) return
    refreshing.value = true
    refreshError.value = null
    try {
      client.setQueryData(queryKey, await liveDetailsApi.read(user.objectId, user.platformId, source, true))
    } catch (error) {
      refreshError.value = error // the previous result stays visible
    } finally {
      refreshing.value = false
    }
  }

  const error = computed(() => {
    const e = (refreshError.value || query.error.value) as any
    return e ? (typeof e.response?.data?.detail === 'string' ? e.response.data.detail : 'Live details are unavailable') : ''
  })
  return { result: query.data, loading: computed(() => query.isFetching.value || refreshing.value), error, refresh, retry: query.refetch }
}
