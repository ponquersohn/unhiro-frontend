<template>
  <div class="space-y-4 h-full flex flex-col min-h-0">
    <div class="flex items-center gap-3 shrink-0">
      <span class="text-sm text-slate-400">{{ workers?.total ?? 0 }} workers registered</span>
      <AppBadge variant="success" class="ml-1">
        {{ stats?.active_workers ?? 0 }} online
      </AppBadge>
      <div class="flex-1" />
      <AppButton variant="secondary" size="sm" @click="refetchAll">
        <RefreshCwIcon class="w-3.5 h-3.5" />
        Refresh
      </AppButton>
    </div>

    <!-- Stats strip -->
    <div class="grid grid-cols-2 md:grid-cols-4 gap-3 shrink-0">
      <div v-for="(count, status) in stats?.by_status" :key="status" class="card p-3 text-center">
        <p class="text-xl font-semibold text-slate-100">{{ count }}</p>
        <p class="text-xs text-slate-500 mt-0.5">{{ status }}</p>
      </div>
    </div>

    <div class="card !p-0 flex-1 min-h-[400px] overflow-hidden">
      <DataGrid
        export-name="workers"
        :column-defs="columnDefs"
        :row-data="workers?.items ?? []"
        :loading="workersLoading"
        :get-row-id="getRowId"
        search-placeholder="Search workers…"
        empty-message='<span style="color:#64748b">No workers connected</span>'
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { h, defineComponent, type PropType } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { RefreshCwIcon } from 'lucide-vue-next'
import type { ColDef } from 'ag-grid-community'
import { workersApi, type Worker } from '@/lib/api'
import { formatRelative } from '@/lib/utils'
import AppButton from '@/components/ui/AppButton.vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import DataGrid from '@/components/ui/DataGrid.vue'

const qc = useQueryClient()

const { data: workers, isLoading: workersLoading } = useQuery({
  queryKey: ['workers'],
  queryFn: () => workersApi.list({ page_size: 100 }),
  refetchInterval: 15_000,
})

const { data: stats } = useQuery({
  queryKey: ['worker-stats'],
  queryFn: workersApi.stats,
  refetchInterval: 10_000,
})

function refetchAll() {
  qc.invalidateQueries({ queryKey: ['workers'] })
  qc.invalidateQueries({ queryKey: ['worker-stats'] })
}

const getRowId = (p: { data: Worker }) => p.data.worker_id

const HostnameCell = defineComponent({
  props: { params: { type: Object as PropType<{ data?: Worker }>, required: true } },
  setup(props) {
    return () => {
      const w = props.params.data
      if (!w) return null
      return h('div', { class: 'flex flex-col leading-tight py-1' }, [
        h('span', { class: 'text-sm font-medium font-mono text-slate-200 truncate' }, w.hostname),
        w.pid ? h('span', { class: 'text-xs text-slate-500' }, `pid ${w.pid}`) : null,
      ])
    }
  },
})

const StatusCell = defineComponent({
  props: { params: { type: Object as PropType<{ value?: string }>, required: true } },
  setup(props) {
    return () => {
      const v = props.params.value || ''
      const variant: Record<string, string> = {
        online: 'bg-green-500/20 text-green-400',
        draining: 'bg-amber-500/20 text-amber-400',
        offline: 'bg-red-500/20 text-red-400',
      }
      return h(
        'span',
        {
          class: ['inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium', variant[v] || 'bg-slate-700 text-slate-400'],
        },
        v,
      )
    }
  },
})

const TasksCell = defineComponent({
  props: { params: { type: Object as PropType<{ data?: Worker }>, required: true } },
  setup(props) {
    return () => {
      const w = props.params.data
      if (!w) return null
      return h('div', { class: 'text-xs flex items-center gap-1' }, [
        h('span', { class: 'text-green-400 font-mono' }, String(w.total_tasks_executed)),
        h('span', { class: 'text-slate-600' }, '/'),
        h('span', { class: 'text-red-400 font-mono' }, String(w.total_tasks_failed)),
      ])
    }
  },
})

const columnDefs: ColDef<Worker>[] = [
  { headerName: 'Hostname', field: 'hostname', minWidth: 220, flex: 2, cellRenderer: HostnameCell },
  { headerName: 'Status', field: 'status', width: 130, cellRenderer: StatusCell, filter: 'agTextColumnFilter' },
  {
    headerName: 'Queues',
    field: 'queues',
    minWidth: 180,
    flex: 1,
    valueFormatter: (p) => (Array.isArray(p.value) ? p.value.join(', ') : ''),
    cellClass: 'text-xs text-slate-400 font-mono',
  },
  { headerName: 'Concurrency', field: 'concurrency', width: 130, filter: 'agNumberColumnFilter', cellClass: 'text-xs text-slate-400' },
  { headerName: 'Tasks (ok / fail)', width: 160, cellRenderer: TasksCell, sortable: false, filter: false },
  {
    headerName: 'Last heartbeat',
    field: 'last_heartbeat',
    width: 180,
    valueFormatter: (p) => (p.value ? formatRelative(p.value) : ''),
    cellClass: 'text-xs text-slate-500',
  },
]
</script>
