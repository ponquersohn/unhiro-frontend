<template>
  <div class="h-full min-h-0 flex flex-col gap-3">
    <div v-if="error" class="text-xs text-amber-300" role="alert">
      Coverage unavailable. <button class="underline" @click="refetch()">Retry</button>
    </div>
    <div v-else-if="coverage.length" class="shrink-0 flex flex-wrap items-center gap-x-5 gap-y-2 max-h-24 overflow-auto text-xs">
      <span v-for="row in coverage" :key="row.project + row.collected_at"
        :class="row.warnings.length ? 'text-amber-300' : 'text-slate-400'">
        {{ row.project }} · {{ row.coverage }} · collected {{ formatRelative(row.collected_at) }}
        <span v-if="row.warnings.length"> — Missing data · {{ row.warnings.join(' / ') }}</span>
      </span>
      <button v-if="section === 'overview'" class="ml-auto inline-flex items-center gap-1.5 text-brand-400 disabled:opacity-50"
        :disabled="isFetching" @click="refetch()">
        <RefreshCw class="w-3.5 h-3.5" :class="{ 'animate-spin': isFetching }" /> Refresh
      </button>
    </div>
    <template v-if="section === 'overview'">
      <AppSpinner v-if="isLoading" />
      <DevOpsOverview v-else-if="data" :data="data" />
    </template>
    <InventoryTable
      v-else
      :key="section"
      class="flex-1"
      entity-kind="azure_devops"
      :column-defs="columns"
      :row-id="r => r.uid"
      :fetch-page="p => devOpsApi.list({ ...p, kind: section })"
      :fetch-detail="r => entityApi.detail('azure_devops', r.uid, r.source_platform_id)"
      :detail-title="r => r.display_name"
      search-placeholder="Search by name, project or ID…"
    >
      <template #toolbar>
        <RouterLink class="toolbar-action" :to="{ path: '/reports/cicd-access', query: { platform } }">CI/CD Access ↗</RouterLink>
      </template>
      <template #detail="{ detail }">
        <InventoryPreview :detail="detail" :fields="fields" :label="label" />
      </template>
    </InventoryTable>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { RefreshCw } from 'lucide-vue-next'
import type { ColDef } from 'ag-grid-community'
import { devOpsApi, type DevOpsObject } from '@/lib/api'
import { displayValue } from '@/lib/entities'
import { entityApi } from '@/lib/entity-api'
import { useDevOpsSection, useInventorySource } from '@/lib/inventory-source'
import { formatRelative } from '@/lib/utils'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import InventoryPreview from './InventoryPreview.vue'
import DevOpsOverview from './DevOpsOverview.vue'
import InventoryTable from './InventoryTable.vue'
import { RiskCell } from './detail-parts'

const platform = useInventorySource()
const section = useDevOpsSection()
const { data, isLoading, isFetching, error, refetch } = useQuery({
  queryKey: ['devops-overview', platform],
  queryFn: () => devOpsApi.overview(platform.value),
  staleTime: 60_000,
})
const coverage = computed(() => (data.value?.coverage ?? []).filter(row => section.value === 'overview' || row.warnings.length))

const labels: Record<string, string> = {
  native_id: 'Azure DevOps ID', subject_kind: 'Account type', open_access: 'All pipelines',
  authorized_count: 'Authorized pipelines', gate: 'Resource checks', collected_at: 'Collected',
  default_branch: 'Default branch', protected: 'Protected branch', job_scope: 'Job scope',
}
const label = (key: string) => labels[key] ?? key.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase())
type Column = ColDef<DevOpsObject>
const col = (field: string, width = 160, extra: Column = {}): Column =>
  ({ field, headerName: label(field), width, minWidth: Math.min(width, 155), cellClass: 'text-slate-400', ...extra })
const flag = (field: string, width = 125) => col(field, width, {
  context: { boolean: true }, valueFormatter: p => p.value == null ? '' : displayValue(p.value),
})
const number = (field: string, width = 145) => col(field, width, { filter: 'agNumberColumnFilter' })
const access = [col('gate'), flag('open_access', 145), number('authorized_count', 190)]
const byType: Record<string, Column[]> = {
  organization: [],
  project: [col('visibility')],
  identity: [col('subject_kind'), col('origin')],
  group: [col('origin')],
  repository: [col('default_branch', 210), flag('protected', 165), flag('disabled')],
  policy: [flag('enabled'), flag('blocking')],
  pipeline: [col('queue_status'), col('job_scope', 195)],
  connection: [col('type'), col('scheme'), flag('ready'), ...access, col('authentication_type', 210, { hide: true })],
  variables: [number('variable_count'), number('secret_count'), ...access],
  environment: access,
  pool: [flag('hosted'), ...access, col('pool_name', 180, { hide: true })],
}
const columns = computed<Column[]>(() => [
  { headerName: 'Name', field: 'display_name', flex: 1, minWidth: 220 },
  { headerName: 'Overall risk', field: 'risk_level', width: 130, minWidth: 130, cellRenderer: RiskCell },
  ...(['organization', 'project'].includes(section.value) ? [] : [col('project', 190)]),
  ...byType[section.value],
  col('coverage', 135),
  col('native_id', 300, { hide: true }),
  col('collected_at', 200, { hide: true, valueFormatter: p => p.value ? new Date(p.value).toLocaleString() : '' }),
])
const fields = (props: Record<string, unknown>) =>
  [...columns.value.slice(2).map(c => String(c.field)), 'checks', 'warnings']
    .filter(key => props[key] != null && String(props[key]) !== '')
    .map(key => [key, displayValue(props[key])] as const)
</script>
