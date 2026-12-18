<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { http } from '@/lib/api'
import type { ColDef } from 'ag-grid-community'
import DataGrid from '@/components/ui/DataGrid.vue'
const tabs = ['Users', 'Roles', 'Capabilities', 'Audit Log']
const tab = ref('Users'), search = ref(''), offset = ref(0), outcome = ref('')
watch(tab, () => { offset.value = 0; search.value = ''; outcome.value = '' })
watch(outcome, () => offset.value = 0)
const { data, isLoading, isError, refetch } = useQuery({
  queryKey: ['access', tab, offset, outcome],
  queryFn: async () => (await http.get<Record<string, unknown>[]>(tab.value === 'Audit Log' ? '/audit' : '/access/' + tab.value.toLowerCase(), {params: {offset: offset.value, outcome: outcome.value}})).data
})
const rows = computed(() => (data.value ?? []).filter(r => JSON.stringify(r).toLowerCase().includes(search.value.toLowerCase())))
const columns = computed(() => Object.keys(data.value?.[0] ?? {}).filter(k => k !== 'details'))
const columnDefs = computed<ColDef<Record<string, unknown>>[]>(() => columns.value.map(key => ({
  field: key,
  headerName: key.split('_').join(' '),
  minWidth: 140,
  valueFormatter: ({ value }) => Array.isArray(value) ? value.join(', ') : value && typeof value === 'object' ? JSON.stringify(value) : String(value ?? '—'),
})))
</script>
<template>
  <section class="flex h-full min-h-0 flex-col gap-4 text-sm">
    <div class="flex flex-wrap gap-3 items-center border-b border-slate-700/60">
      <button v-for="name in tabs" :key="name" type="button" class="tab-link" :class="tab === name && 'tab-link-active'" :aria-current="tab === name ? 'page' : undefined" @click="tab = name">{{ name }}</button>
    </div>
    <div class="flex flex-wrap items-center gap-3">
      <input v-model="search" class="input-base max-w-sm" aria-label="Search access records" placeholder="Search this page">
      <select v-if="tab === 'Audit Log'" v-model="outcome" class="input-base !w-auto" aria-label="Audit outcome"><option value="">All outcomes</option><option>success</option><option>denied</option><option>failure</option></select>
      <span class="ml-auto text-xs text-slate-400">{{ rows.length }} records{{ tab === 'Audit Log' ? ' on this page' : '' }}</span>
    </div>
    <div v-if="isError" class="empty-state" role="alert">Unable to load records. <button class="toolbar-action ml-2" @click="refetch()">Retry</button></div>
    <div v-else class="card !p-3 flex-1 min-h-[350px]">
      <DataGrid :column-defs="columnDefs" :row-data="rows" :loading="isLoading" :pagination="tab !== 'Audit Log'" :floating-filters="false" :exportable="false" hide-toolbar />
    </div>
    <div v-if="tab === 'Audit Log'" class="flex items-center justify-between text-xs text-slate-400"><span>Page {{ offset / 100 + 1 }}</span><div class="flex gap-2"><button class="toolbar-action" :disabled="!offset" @click="offset -= 100">Previous</button><button class="toolbar-action" :disabled="data?.length !== 100" @click="offset += 100">Next</button></div></div>
  </section>
</template>
