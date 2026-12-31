<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { refDebounced } from '@vueuse/core'
import { http } from '@/lib/api'
import { accessFamilies, accessCertainties, type ReachPage } from '@/lib/reach'
import { entityHref, type EntityRef } from '@/lib/entities'
import EntityLink from '@/components/entity/EntityLink.vue'
import ReachEntries from '@/components/entity/ReachEntries.vue'

type Report = { items: (ReachPage & { target: EntityRef })[]; more: boolean; kinds: Record<string, string[]> }
const route = useRoute()
const router = useRouter()
const types: Record<string, string> = {
  'key-vault-access': 'Key vaults', 'storage-access': 'Storage accounts', 'kubernetes-access': 'Kubernetes clusters',
  secret: 'AWS secrets', 'kms-key': 'AWS KMS keys',
}
const page = ref(0)
const limit = 10
const search = ref(String(route.query.search ?? ''))
const term = refDebounced(search, 300)
const scope = ref(String(route.query.scope ?? ''))
const grantScope = refDebounced(scope, 300)
const options = computed(() => ({
  provider: { '': 'All platforms', azure: 'Azure', aws: 'AWS' },
  resource_type: { '': 'All resource types', ...types },
  family: { '': 'All access', ...Object.fromEntries(accessFamilies.map(f => [f, f])) },
  certainty: { '': 'All certainty levels', ...Object.fromEntries(accessCertainties.map(c => [c, c])) },
}))
function pick(key: string, value: string) {
  void router.replace({ query: { ...route.query, [key]: value || undefined } })
}
watch(term, value => pick('search', value))
watch(grantScope, value => pick('scope', value))
watch(() => route.query, () => { page.value = 0 })
const params = computed(() => ({ ...route.query, offset: page.value * limit, limit }))
const { data, isLoading, error, refetch } = useQuery({
  queryKey: ['access-report', params],
  queryFn: async ({ signal }) => (await http.get<Report>('/reports/access/targets', { params: params.value, signal })).data,
})
const exporting = ref('')
const errorMessage = ref('')
async function download(what: string) {
  exporting.value = what
  errorMessage.value = ''
  try {
    const response = await http.get<Blob>('/reports/access/download', {
      params: { ...route.query, what }, responseType: 'blob',
    })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(response.data)
    link.download = `access-${what}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  } catch {
    errorMessage.value = 'Export failed. Try again.'
  } finally {
    exporting.value = ''
  }
}
</script>
<template>
  <div class="space-y-4">
    <header class="flex flex-wrap gap-2 items-center">
      <div class="mr-auto">
        <RouterLink to="/reports" class="text-xs text-indigo-300">Unhiro reports</RouterLink>
        <h1 class="text-xl font-semibold">Access</h1>
      </div>
      <RouterLink v-if="['key-vault-access', 'storage-access'].includes(String(route.query.resource_type))"
        :to="{ path: '/reports/' + route.query.resource_type, query: { family: route.query.family, certainty: route.query.certainty } }"
        class="toolbar-action">View by principal</RouterLink>
      <button v-for="what in ['principals', 'paths']" :key="what" class="toolbar-action" :disabled="!!exporting" @click="download(what)">
        {{ exporting === what ? 'Exporting…' : 'Export ' + what + ' CSV' }}
      </button>
    </header>
    <div class="flex gap-2 flex-wrap text-xs">
      <input v-model="search" aria-label="Search resources" class="input-base !w-auto grow" placeholder="Resource name or ID…" />
      <input v-model="scope" aria-label="Grant scope" class="input-base !w-auto" placeholder="Grant scope…" />
      <select v-for="(choices,key) in options" :key="key" class="input-base !w-auto" :aria-label="key"
        :value="route.query[key] || ''" @change="pick(key, ($event.target as HTMLSelectElement).value)">
        <option v-for="(label,value) in choices" :key="value" :value="value">{{ label }}</option>
      </select>
      <select class="input-base !w-auto" aria-label="Capability" :value="route.query.relationship_kind || ''"
        @change="pick('relationship_kind', ($event.target as HTMLSelectElement).value)">
        <option value="">All capabilities</option>
        <option v-for="(labels,kind) in data?.kinds" :key="kind" :value="kind">{{ labels[0] }}</option>
      </select>
    </div>
    <p v-if="errorMessage" class="text-amber-300">{{ errorMessage }}</p>
    <p v-if="isLoading">Checking access…</p>
    <p v-else-if="error">Report unavailable. <button class="underline" @click="refetch()">Retry</button></p>
    <template v-else-if="data">
      <nav class="flex items-center gap-3 text-xs">
        <button class="toolbar-action" :disabled="!page" @click="page--">Previous</button>
        Page {{ page + 1 }}
        <button class="toolbar-action" :disabled="!data.more" @click="page++">Next</button>
      </nav>
      <p v-if="!data.items.length">No matching resources.</p>
      <section v-for="row in data.items" :key="row.target.element_id" class="card px-4 py-3">
        <div class="flex flex-wrap gap-3 items-center text-sm">
          <EntityLink :entity="row.target" icon />
          <span class="text-xs text-slate-400">{{ row.target.type_label }} · {{ row.total }}{{ row.truncated ? '+' : '' }} relationships</span>
        </div>
        <ReachEntries :page="row" />
        <p v-if="row.total > row.items.length" class="text-xs text-amber-300">First {{ row.items.length }} shown.
          <RouterLink class="underline" :to="entityHref(row.target.kind, row.target.id, row.target.platform_id) + '#incoming'">View all access</RouterLink>
        </p>
      </section>
    </template>
  </div>
</template>
