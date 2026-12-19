<template>
  <div class="space-y-4">
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div v-for="kpi in kpis" :key="kpi.label" class="card p-4">
        <p class="text-xs text-slate-400">{{ kpi.label }}</p>
        <p class="mt-1 text-2xl font-semibold tabular-nums" :class="kpi.alert ? 'text-red-400' : 'text-slate-100'">{{ kpi.value }}</p>
      </div>
    </div>

    <div v-if="error" class="empty-state" role="alert">{{ apiError(error) }} <button class="toolbar-action ml-2" @click="refetch()">Retry</button></div>
    <div v-else class="card overflow-x-auto">
      <table class="table-base">
        <thead><tr><th>Worker</th><th>Status</th><th>Running now</th><th>Parallel tasks</th><th>Queues</th><th>Runs finished</th><th>Up since</th></tr></thead>
        <tbody>
          <tr v-for="worker in data?.items" :key="worker.worker_id">
            <td class="min-w-[200px]"><p class="font-mono text-xs text-slate-100">{{ worker.name ?? worker.hostname }}</p><p class="text-xs text-slate-500">{{ worker.hostname }} · process {{ worker.pid ?? '—' }}</p></td>
            <td class="whitespace-nowrap"><AppBadge :variant="worker.status === 'online' ? 'success' : 'danger'">{{ worker.status === 'online' ? 'Online' : 'Offline' }}</AppBadge><p class="mt-1 text-xs text-slate-500">Seen {{ formatRelative(worker.last_heartbeat) }}</p></td>
            <td class="min-w-[220px]">
              <RouterLink v-for="run in worker.running" :key="run.id" :to="{ name: 'settings-tasks', query: { run: run.id } }" class="block text-xs text-brand-400 hover:underline">
                {{ run.platform_name }} · {{ taskLabel(run.task_definition_name) }} <span class="text-slate-400 tabular-nums">{{ Math.round(run.progress ?? 0) }}%</span>
              </RouterLink>
              <span v-if="!worker.running.length" class="text-xs text-slate-500">Nothing</span>
            </td>
            <td class="tabular-nums">{{ worker.concurrency }}</td>
            <td class="font-mono text-xs text-slate-400">{{ worker.queues.join(', ') }}</td>
            <td class="whitespace-nowrap text-xs tabular-nums text-slate-300">{{ worker.total_tasks_executed }}<span v-if="worker.total_tasks_failed" class="text-red-400"> · {{ worker.total_tasks_failed }} failed</span></td>
            <td class="whitespace-nowrap text-xs text-slate-300">{{ formatDate(worker.registered_at) }}</td>
          </tr>
        </tbody>
      </table>
      <AppSpinner v-if="isLoading" />
      <p v-else-if="!data?.items.length" class="p-10 text-center text-sm text-slate-400">No workers are connected, so tasks stay queued. Start a worker to run them.</p>
    </div>
    <p class="text-xs text-slate-500">A worker that shuts down leaves this list. One that stops responding shows as offline for a while, then it is removed and its unfinished runs are marked as failed.</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { workersApi } from '@/lib/api'
import { apiError } from '@/lib/rules'
import { useCatalog } from '@/lib/tasks'
import { formatDate, formatRelative } from '@/lib/utils'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'

const { taskLabel } = useCatalog()
const { data, isLoading, error, refetch } = useQuery({
  queryKey: ['workers'],
  queryFn: () => workersApi.list({ page_size: 100 }),
  refetchInterval: 5000,
})
const { data: stats } = useQuery({ queryKey: ['worker-stats'], queryFn: workersApi.stats, refetchInterval: 5000 })

const online = computed(() => data.value?.items.filter((w) => w.status === 'online') ?? [])
const queued = computed(() => stats.value?.by_status.QUEUED ?? 0)
const kpis = computed(() => [
  { label: 'Online workers', value: online.value.length, alert: !!data.value && !online.value.length },
  { label: 'Parallel tasks, all workers', value: online.value.reduce((sum, w) => sum + w.concurrency, 0) },
  { label: 'Running', value: stats.value?.by_status.STARTED ?? 0 },
  { label: 'Waiting in the queue', value: queued.value },
])
</script>
