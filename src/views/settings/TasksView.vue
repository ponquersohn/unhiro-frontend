<template>
  <div class="space-y-4">
    <div v-if="summary" class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <button v-for="kpi in kpis" :key="kpi.label" type="button" class="card p-4 text-left hover:border-slate-500 transition-colors" @click="go({ view: 'runs', state: kpi.state, hours: kpi.hours })">
        <span class="block text-xs text-slate-400">{{ kpi.label }}</span>
        <span class="block mt-1 text-2xl font-semibold tabular-nums" :class="kpi.value && kpi.alert ? 'text-red-400' : 'text-slate-100'">{{ kpi.value }}</span>
      </button>
    </div>

    <div v-if="schedulerIdle" class="flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200" role="status">
      <span class="mr-auto">{{ scheduler!.desired_running ? 'The scheduler is waiting for a worker to start. Scheduled tasks start once one is online.' : 'The scheduler is stopped, so scheduled tasks do not start on their own.' }}</span>
      <AppButton v-if="!scheduler!.desired_running && can('tasks.execute')" size="sm" :loading="busy === scheduler!.id" @click="act(scheduler!, 'start')">Start scheduler</AppButton>
    </div>
    <div v-if="stuck" class="flex flex-wrap items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200" role="status">
      <span class="mr-auto">{{ stuck }}</span>
      <RouterLink :to="{ name: 'settings-workers' }" class="text-brand-400 hover:underline">Workers</RouterLink>
    </div>
    <p v-if="actionError" class="text-sm text-red-400" role="alert">{{ actionError }}</p>

    <div class="flex flex-wrap items-center gap-3 border-b border-slate-700/60">
      <button v-for="tab in tabs" :key="tab.key" type="button" class="tab-link -mb-px" :class="view === tab.key && 'tab-link-active'" :aria-current="view === tab.key ? 'page' : undefined" @click="go({ view: tab.key })">{{ tab.label }}</button>
      <select :value="platformId ?? ''" class="input-base !w-48 !py-1.5 mb-2 ml-auto" aria-label="Platform" @change="go({ platform: ($event.target as HTMLSelectElement).value || undefined })">
        <option value="">All platforms</option>
        <option v-for="p in platforms?.items" :key="p.id" :value="p.id">{{ p.display_name }}</option>
      </select>
    </div>

    <template v-if="view === 'tasks'">
      <div v-if="error" class="empty-state" role="alert">{{ apiError(error) }} <button class="toolbar-action ml-2" @click="refetch()">Retry</button></div>
      <div v-else class="card overflow-x-auto">
        <table class="table-base">
          <thead><tr><th>Task</th><th>Last run</th><th>Recent runs</th><th>Schedule</th><th>Next run</th><th><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>
            <tr v-for="task in shown" :key="task.id">
              <td class="min-w-[220px]">
                <p class="font-medium text-slate-100">{{ taskLabel(task.task_definition_name) }} <AppBadge v-if="!task.enabled" variant="muted" size="sm" class="ml-1">Disabled</AppBadge></p>
                <p class="text-xs text-slate-400">{{ platformName(task.platform_id) }}<span v-if="!platform(task.platform_id)?.enabled && platform(task.platform_id)"> · platform disabled</span></p>
              </td>
              <template v-if="isScheduler(task)">
                <td colspan="4"><AppBadge :variant="schedulerRunning(task) && task.desired_running ? 'success' : task.desired_running ? 'warning' : 'muted'">{{ !task.desired_running ? 'Stopped' : schedulerRunning(task) ? 'Running' : 'Waiting for a worker' }}</AppBadge><span class="ml-3 text-xs text-slate-400">{{ taskDescription(task.task_definition_name) }}</span></td>
              </template>
              <template v-else>
                <td class="min-w-[220px] max-w-sm">
                  <button v-if="last(task)" type="button" class="text-left w-full" @click="open(last(task)!.id)">
                    <span class="flex items-center gap-2"><RunStateBadge :state="last(task)!.state" /><span class="text-xs text-slate-400 whitespace-nowrap">{{ formatRelative(last(task)!.completed_at ?? last(task)!.created_at) }} · {{ runDuration(last(task)!, now.getTime()) }}</span></span>
                    <span v-if="last(task)!.state === 'STARTED'" class="block mt-1.5">
                      <span class="block h-1 rounded-full bg-surface overflow-hidden"><span class="block h-full bg-brand-500 transition-all" :style="{ width: `${last(task)!.progress ?? 0}%` }" /></span>
                      <span class="block mt-1 text-xs text-slate-400 truncate">{{ last(task)!.message }}</span>
                    </span>
                    <span v-else-if="last(task)!.error" class="block mt-1 text-xs text-red-300 truncate" :title="last(task)!.error!">{{ last(task)!.error }}</span>
                  </button>
                  <span v-else class="text-xs text-slate-500">—</span>
                </td>
                <td><RunStrip :runs="task.recent_runs" @open="open" /></td>
                <td class="text-xs text-slate-300 whitespace-nowrap" :title="task.schedule ?? undefined">{{ describeSchedule(task.schedule) }}</td>
                <td class="text-xs text-slate-300 whitespace-nowrap">{{ task.next_run_at && task.enabled ? formatDate(task.next_run_at) : '—' }}</td>
              </template>
              <td>
                <div class="flex items-center justify-end gap-1">
                  <template v-if="can('tasks.execute')">
                    <button v-if="stoppable(task)" type="button" class="icon-action" :disabled="busy === task.id" :title="isScheduler(task) ? 'Stop scheduler' : 'Cancel run'" :aria-label="isScheduler(task) ? 'Stop scheduler' : 'Cancel run'" @click="act(task, 'cancel')"><SquareIcon class="w-4 h-4" /></button>
                    <button v-else type="button" class="icon-action" :disabled="busy === task.id || !task.enabled || !platform(task.platform_id)?.enabled" :title="isScheduler(task) ? 'Start scheduler' : 'Run now'" :aria-label="isScheduler(task) ? 'Start scheduler' : 'Run now'" @click="act(task, 'start')"><PlayIcon class="w-4 h-4" /></button>
                  </template>
                  <template v-if="!isScheduler(task)">
                    <button type="button" class="icon-action" title="All runs" aria-label="All runs" @click="go({ view: 'runs', task: task.id })"><HistoryIcon class="w-4 h-4" /></button>
                    <button v-if="can('tasks.manage')" type="button" class="icon-action" title="Edit task" aria-label="Edit task" @click="editing = task"><PencilIcon class="w-4 h-4" /></button>
                  </template>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <AppSpinner v-if="isLoading" />
        <p v-else-if="!shown.length" class="p-10 text-center text-sm text-slate-400">No tasks yet. Adding a platform creates its tasks.</p>
      </div>
    </template>
    <RunsPanel v-else-if="view === 'runs'" :filter="filter" :task-name="filteredTask" @update:filter="setFilter" @open="open" />
    <LogsPanel v-else :platform-id="platformId" @open="open" />

    <RunDialog :run-id="runId" @close="go({ run: undefined })" @open="open" />
    <TaskDialog :task="editing" :platform-name="editing ? platformName(editing.platform_id) : ''" :shared="!!editing && platform(editing.platform_id)?.credential_assignment_mode === 'basic'" @close="editing = null" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useNow } from '@vueuse/core'
import { HistoryIcon, PencilIcon, PlayIcon, SquareIcon } from 'lucide-vue-next'
import { platformsApi, runsApi, tasksApi, workersApi, type RunFilter, type Task } from '@/lib/api'
import { apiError } from '@/lib/rules'
import { describeSchedule, isActive, isScheduler, runDuration, schedulerRunning, useCatalog } from '@/lib/tasks'
import { formatDate, formatRelative } from '@/lib/utils'
import { can } from '@/composables/useAccess'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import LogsPanel from '@/components/tasks/LogsPanel.vue'
import RunDialog from '@/components/tasks/RunDialog.vue'
import RunsPanel from '@/components/tasks/RunsPanel.vue'
import RunStateBadge from '@/components/tasks/RunStateBadge.vue'
import RunStrip from '@/components/tasks/RunStrip.vue'
import TaskDialog from '@/components/tasks/TaskDialog.vue'

// View, filters and the open run are in the URL, so a failed run can be shared as a link.
const route = useRoute(), router = useRouter(), qc = useQueryClient()
const { taskLabel, taskDescription } = useCatalog()
const now = useNow({ interval: 1000 })

const tabs = computed(() => [
  { key: 'tasks', label: 'Tasks' },
  ...(can('executions.view') ? [{ key: 'runs', label: 'Runs' }] : []),
  ...(can('executions.logs.view') ? [{ key: 'logs', label: 'Logs' }] : []),
])
const text = (key: string) => (typeof route.query[key] === 'string' ? (route.query[key] as string) : '')
const number = (key: string) => Number(text(key)) || undefined
const view = computed(() => tabs.value.find((t) => t.key === text('view'))?.key ?? 'tasks')
const platformId = computed(() => number('platform'))
const runId = computed(() => number('run') ?? null)
const filter = computed<RunFilter>(() => ({ state: text('state'), hours: number('hours'), task_id: number('task'), platform_id: platformId.value }))

function go(query: LocationQueryRaw) {
  // Filters belong to the runs list; opening it again starts clean.
  const keep = query.view ? { platform: route.query.platform } : route.query
  router.push({ query: { ...keep, ...query } })
}
const open = (id: number) => go({ run: id })
const setFilter = (f: RunFilter) => go({ state: f.state || undefined, hours: f.hours, task: f.task_id })

const { data: tasks, isLoading, error, refetch } = useQuery({
  queryKey: ['tasks'],
  queryFn: () => tasksApi.list({ page_size: 100 }),
  refetchInterval: (query) => (query.state.data?.items.some((t) => isActive(t.recent_runs?.[0])) ? 3000 : 15_000),
})
const { data: platforms } = useQuery({ queryKey: ['platforms'], queryFn: () => platformsApi.list({ page_size: 100 }) })
const { data: summary } = useQuery({ queryKey: ['runs', 'summary'], queryFn: runsApi.summary, refetchInterval: 5000, enabled: can('executions.view') })

const shown = computed(() => (tasks.value?.items ?? []).filter((t) => !platformId.value || t.platform_id === platformId.value))
const platform = (id: number) => platforms.value?.items.find((p) => p.id === id)
// The system platform can be hidden from the platform list.
const platformName = (id: number) => platform(id)?.display_name ?? 'System'
const last = (task: Task) => task.recent_runs?.[0]
const filteredTask = computed(() => {
  const task = tasks.value?.items.find((t) => t.id === filter.value.task_id)
  return task ? `${taskLabel(task.task_definition_name)} · ${platformName(task.platform_id)}` : `Task ${filter.value.task_id}`
})
const scheduler = computed(() => tasks.value?.items.find(isScheduler))
const schedulerIdle = computed(() =>
  scheduler.value && tasks.value!.items.some((t) => t.enabled && t.schedule) && !(scheduler.value.desired_running && schedulerRunning(scheduler.value)))

const { data: workers } = useQuery({
  queryKey: ['workers'],
  queryFn: () => workersApi.list({ page_size: 100 }),
  refetchInterval: 5000,
  enabled: can('workers.view'),
})
// Queued runs and nowhere to run them: say so, rather than leave them looking stuck.
const stuck = computed(() => {
  const queued = summary.value?.queued ?? 0
  if (!queued || !workers.value) return ''
  const online = workers.value.items.filter((w) => w.status === 'online')
  const runs = queued === 1 ? '1 run is queued' : `${queued} runs are queued`
  if (!online.length) return `${runs}, but no worker is online.`
  if (online.every((w) => !w.free)) return `${runs} and every worker slot is busy. They start when a slot frees up.`
  return ''
})

const kpis = computed(() => [
  { label: 'Running', value: summary.value!.running, state: 'STARTED' },
  { label: 'Queued', value: summary.value!.queued, state: 'QUEUED' },
  { label: 'Succeeded, last 24 hours', value: summary.value!.succeeded_24h, state: 'SUCCESS', hours: 24 },
  { label: 'Failed, last 24 hours', value: summary.value!.failed_24h, state: 'FAILURE,TIMEOUT', hours: 24, alert: true },
])

const editing = ref<Task | null>(null)
const busy = ref<number | null>(null), actionError = ref('')
const stoppable = (task: Task) => (isScheduler(task) ? !!task.desired_running : isActive(last(task)))
async function act(task: Task, action: 'start' | 'cancel') {
  busy.value = task.id
  actionError.value = ''
  try {
    await tasksApi[action](task.id)
  } catch (e) {
    actionError.value = apiError(e)
  } finally {
    busy.value = null
    qc.invalidateQueries({ queryKey: ['tasks'] })
    qc.invalidateQueries({ queryKey: ['runs'] })
  }
}
</script>
