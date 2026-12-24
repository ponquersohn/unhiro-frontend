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
        <thead><tr><th>Worker</th><th>Status</th><th>Slots</th><th>Running now</th><th>Parallel tasks</th><th>Queues</th><th>Runs finished</th><th>Up since</th></tr></thead>
        <tbody>
          <tr v-for="worker in data?.items" :key="worker.worker_id">
            <td class="min-w-[200px]"><p class="font-mono text-xs text-slate-100">{{ worker.name ?? worker.hostname }}</p><p class="text-xs text-slate-500">{{ worker.hostname }} · process {{ worker.pid ?? '—' }}</p><p v-if="worker.worker_group" class="text-xs text-slate-500">Group {{ worker.worker_group }}</p></td>
            <td class="whitespace-nowrap"><AppBadge :variant="worker.status === 'online' ? 'success' : 'danger'">{{ worker.status === 'online' ? 'Online' : 'Offline' }}</AppBadge><p class="mt-1 text-xs text-slate-500">Seen {{ formatRelative(worker.last_heartbeat) }}</p></td>
            <td class="min-w-[130px]">
              <div class="flex gap-1" :aria-label="`${worker.free} of ${worker.concurrency} slots free`">
                <span v-for="n in worker.concurrency" :key="n" class="h-2.5 w-4 rounded-sm" :class="n <= worker.busy ? 'bg-brand-500' : 'bg-slate-700'" />
              </div>
              <p class="mt-1 text-xs tabular-nums" :class="worker.status === 'online' && !worker.free ? 'text-amber-400' : 'text-slate-400'">{{ worker.free }} of {{ worker.concurrency }} free</p>
            </td>
            <td class="min-w-[220px]">
              <RouterLink v-for="run in worker.running" :key="run.id" :to="{ name: 'settings-tasks', query: { run: run.id } }" class="block text-xs text-brand-400 hover:underline">
                {{ run.platform_name }} · {{ taskLabel(run.task_definition_name) }} <span class="text-slate-400 tabular-nums">{{ Math.round(run.progress ?? 0) }}%</span>
              </RouterLink>
              <p v-if="worker.runs_scheduler" class="text-xs text-slate-300" title="This worker starts the scheduled runs. The scheduler runs beside the slots and takes none.">Scheduler (no slot)</p>
              <p v-if="other(worker)" class="text-xs text-slate-300">{{ other(worker) === 1 ? 'Risk evaluation or other work' : `${other(worker)} × risk evaluation or other work` }}</p>
              <span v-if="!worker.busy && !worker.runs_scheduler" class="text-xs text-slate-500">Nothing</span>
            </td>
            <td class="whitespace-nowrap">
              <form v-if="can('workers.manage') && worker.status === 'online' && worker.name" class="flex items-center gap-1.5" @submit.prevent="save(worker)">
                <input v-model.number="wanted[worker.worker_id]" type="number" min="1" max="32" class="input-base !w-16 !py-1 tabular-nums" :aria-label="`Parallel tasks for group ${worker.worker_group ?? 'default'}`" :title="`Applies to every worker in group ${worker.worker_group ?? 'default'}, including replacements`" />
                <AppButton type="submit" size="sm" variant="secondary" :disabled="!changed(worker)" :loading="saving === worker.worker_id" @click="save(worker)">Set</AppButton>
              </form>
              <span v-else class="tabular-nums">{{ worker.concurrency }}</span>
              <p v-if="worker.wanted_concurrency && worker.wanted_concurrency !== worker.concurrency" class="mt-1 text-xs text-amber-400">
                Changing to {{ worker.wanted_concurrency }}{{ worker.wanted_concurrency < worker.concurrency ? ' as tasks finish' : '' }}
              </p>
            </td>
            <td class="font-mono text-xs text-slate-400">{{ worker.queues.join(', ') }}</td>
            <td class="whitespace-nowrap text-xs tabular-nums text-slate-300">{{ worker.total_tasks_executed }}<span v-if="worker.total_tasks_failed" class="text-red-400"> · {{ worker.total_tasks_failed }} failed</span></td>
            <td class="whitespace-nowrap text-xs text-slate-300">{{ formatDate(worker.registered_at) }}</td>
          </tr>
        </tbody>
      </table>
      <AppSpinner v-if="isLoading" />
      <p v-else-if="!data?.items.length" class="p-10 text-center text-sm text-slate-400">No workers are connected, so tasks stay queued. Start a worker to run them.</p>
    </div>
    <p v-if="saveError" class="text-xs text-red-400" role="alert">{{ saveError }}</p>
    <p class="text-xs text-slate-500">
      Each slot runs one task. Every pull is followed by a link run and a risk evaluation, which need a slot too. The scheduler takes no slot.
      A new number of parallel tasks applies within seconds to every worker in the same group (<code>UNHIRO_WORKER_GROUP</code>) and stays when a worker is restarted or replaced; when lowered, running tasks are never stopped.
      Without it, a worker starts with <code>UNHIRO_WORKER_CONCURRENCY</code> slots, or one per CPU.
      More slots need more memory: two large pulls at once can need several gigabytes.
    </p>
    <p class="text-xs text-slate-500">A worker that shuts down leaves this list. One that stops responding shows as offline for a while, then it is removed and its unfinished runs are marked as failed.</p>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { workersApi, type Worker } from '@/lib/api'
import { apiError } from '@/lib/rules'
import { useCatalog } from '@/lib/tasks'
import { can } from '@/composables/useAccess'
import { formatDate, formatRelative } from '@/lib/utils'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'

const { taskLabel } = useCatalog()
const qc = useQueryClient()
const { data, isLoading, error, refetch } = useQuery({
  queryKey: ['workers'],
  queryFn: () => workersApi.list({ page_size: 100 }),
  refetchInterval: 5000,
})
const { data: stats } = useQuery({ queryKey: ['worker-stats'], queryFn: workersApi.stats, refetchInterval: 5000 })

// What is typed stays while the list refreshes every five seconds.
const wanted = reactive<Record<string, number>>({})
const edited = new Set<string>()
watch(data, (page) => {
  for (const w of page?.items ?? []) {
    if (!edited.has(w.worker_id)) wanted[w.worker_id] = w.wanted_concurrency ?? w.concurrency
  }
}, { immediate: true })
watch(wanted, () => {
  for (const w of data.value?.items ?? []) {
    if (wanted[w.worker_id] !== (w.wanted_concurrency ?? w.concurrency)) edited.add(w.worker_id)
  }
})

const changed = (w: Worker) => {
  const n = wanted[w.worker_id]
  return Number.isInteger(n) && n >= 1 && n <= 32 && n !== (w.wanted_concurrency ?? w.concurrency)
}
const other = (w: Worker) => Math.max(w.busy - w.running.length, 0)

const saving = ref<string | null>(null)
const saveError = ref('')
async function save(w: Worker) {
  if (!changed(w) || !w.name || saving.value) return
  saving.value = w.worker_id
  saveError.value = ''
  try {
    await workersApi.setConcurrency(w.name, wanted[w.worker_id])
    edited.delete(w.worker_id)
    await qc.invalidateQueries({ queryKey: ['workers'] })
  } catch (err) {
    saveError.value = apiError(err)
  } finally {
    saving.value = null
  }
}

const online = computed(() => data.value?.items.filter((w) => w.status === 'online') ?? [])
const queued = computed(() => stats.value?.by_status.QUEUED ?? 0)
const free = computed(() => online.value.reduce((sum, w) => sum + w.free, 0))
const kpis = computed(() => [
  { label: 'Online workers', value: online.value.length, alert: !!data.value && !online.value.length },
  { label: 'Free slots, all workers', value: `${free.value} of ${online.value.reduce((sum, w) => sum + w.concurrency, 0)}`, alert: !!data.value && !free.value && queued.value > 0 },
  { label: 'Running', value: stats.value?.by_status.STARTED ?? 0 },
  { label: 'Waiting in the queue', value: queued.value },
])
</script>
