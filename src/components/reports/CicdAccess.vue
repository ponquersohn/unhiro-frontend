<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { refDebounced } from '@vueuse/core'
import EntityLink from '@/components/entity/EntityLink.vue'
import { http, type DevOpsCoverage } from '@/lib/api'
import type { EntityRef } from '@/lib/entities'
import { useInventorySource, useInventoryPlatforms } from '@/lib/inventory-source'

interface Path {
  resource: EntityRef
  pipeline?: EntityRef
  workload?: EntityRef
  target?: EntityRef
  grant: { role?: string; capability?: string; scope?: string; confidence?: string }
  confidence: string
}
interface Page { items: Path[]; coverage: DevOpsCoverage[]; more: boolean }
const platform = useInventorySource()
const { devOpsPlatforms } = useInventoryPlatforms()
const search = ref('')
const term = refDebounced(search, 250)
const gate = ref('')
const offset = ref(0)
const limit = 50
watch([platform, term, gate], () => { offset.value = 0 })
const params = computed(() => ({
  platform_id: platform.value, offset: offset.value, limit, search: term.value,
  gate: gate.value,
}))
const { data, isLoading, error, refetch } = useQuery({
  queryKey: ['devops-access', params],
  queryFn: async ({ signal }) => (await http.get<Page>('/azure-devops/access', { params: params.value, signal })).data,
})
</script>

<template>
  <div class="space-y-4 pb-6">
    <header class="space-y-2">
      <RouterLink class="text-sm text-brand-400" to="/reports">← Reports</RouterLink>
      <h1 class="page-title">CI/CD Access</h1>
      <p class="page-subtitle">These paths show pipeline authorizations. A run may still require approval or other checks. Azure permissions reflect the linked workload.</p>
    </header>
    <div class="flex flex-wrap gap-3 items-center">
      <input v-model="search" class="input-base !w-auto grow" type="search" aria-label="Search Azure DevOps" placeholder="Search by project or name…" />
      <select v-model="platform" class="input-base !w-auto" aria-label="Source">
        <option :value="undefined">All sources</option>
        <option v-for="p in devOpsPlatforms" :key="p.id" :value="p.id">{{ p.display_name }}</option>
      </select>
      <select v-model="gate" class="input-base !w-auto" aria-label="Resource checks">
        <option value="">All checks</option>
        <option v-for="name in ['Approval', 'Checks', 'None', 'Unknown']" :key="name">{{ name }}</option>
      </select>
    </div>
    <p v-if="isLoading" class="text-slate-400">Loading Azure DevOps…</p>
    <p v-else-if="error" class="text-amber-300">Data unavailable. <button class="underline" @click="refetch()">Retry</button></p>
    <template v-else-if="data">
      <div v-for="row in data.coverage" :key="row.project + row.collected_at" class="text-xs"
        :class="row.warnings.length ? 'text-amber-300' : 'text-slate-400'">
        {{ row.project }} · {{ row.coverage }} · {{ new Date(row.collected_at).toLocaleString() }}
        <span v-if="row.warnings.length"> — Missing data · {{ row.warnings.join(' / ') }}</span>
      </div>
      <div v-if="!data.items.length" class="empty-state">No matching records in the collected data.</div>
      <div v-else class="card overflow-auto !p-0">
        <table class="w-full text-sm">
          <thead><tr><th>Project / pipeline</th><th>Resource</th><th>Checks</th><th>Entra workload</th><th>Azure access</th><th>Confidence</th></tr></thead>
          <tbody><tr v-for="(row, i) in data.items" :key="i">
            <td><small>{{ row.resource.properties?.project }}</small><EntityLink v-if="row.pipeline" :entity="row.pipeline" /><span v-else>No authorization observed</span></td>
            <td><small>{{ row.resource.type_label }}{{ row.resource.properties?.open_access ? ' · All pipelines' : '' }}</small><EntityLink :entity="row.resource" /></td>
            <td>{{ row.resource.properties?.gate }}<small>{{ row.resource.properties?.checks?.join(', ') }}</small></td>
            <td><EntityLink v-if="row.workload" :entity="row.workload" /><span v-else>{{ row.resource.properties?.object_type === 'connection' ? 'Unresolved' : '—' }}</span></td>
            <td><EntityLink v-if="row.target" :entity="row.target" /><small>{{ row.grant.role }} {{ row.grant.capability }}</small><small class="break-all">{{ row.grant.scope }}</small>
              <span v-if="row.resource.properties?.access_partial" class="text-amber-300">Partial access data</span></td>
            <td>{{ row.confidence }}</td>
          </tr></tbody>
        </table>
      </div>
      <footer v-if="data.items.length || offset" class="flex items-center justify-end gap-3 text-xs">
        <button class="toolbar-action" :disabled="!offset" @click="offset -= limit">Previous</button>
        {{ offset + 1 }}–{{ offset + data.items.length }}
        <button class="toolbar-action" :disabled="!data.more" @click="offset += limit">Next</button>
      </footer>
    </template>
  </div>
</template>

<style scoped>
td, th { padding: .8rem 1rem; text-align: left; vertical-align: top; max-width: 24rem; }
th, small { color: #94a3b8; font-size: .75rem; }
small { display: block; }
tr + tr, tbody { border-top: 1px solid #33415580; }
tbody tr:hover { background: #64748b10; }
</style>
