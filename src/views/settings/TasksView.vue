<template>
  <div class="space-y-4 h-full flex flex-col min-h-0">
    <div class="flex items-center gap-3 shrink-0">
      <span class="text-sm text-slate-400">{{ tasks?.total ?? 0 }} tasks</span>
      <div class="flex-1" />
      <select v-model="platformFilter" class="input-base w-48">
        <option value="">All platforms</option>
        <option v-for="p in platforms?.items" :key="p.id" :value="p.id">{{ p.display_name }}</option>
      </select>
    </div>

    <div class="card !p-0 flex-1 min-h-[400px] overflow-hidden">
      <DataGrid
        export-name="tasks"
        :column-defs="columnDefs"
        :row-data="tasks?.items ?? []"
        :loading="isLoading"
        :get-row-id="getRowId"
        search-placeholder="Search tasks…"
        empty-message='<span style="color:#64748b">No tasks configured</span>'
      />
    </div>
    <div v-if="selectedTask" class="card p-4 space-y-4">
      <div class="flex items-center justify-between"><h2 class="section-heading">{{ titleCase(selectedTask.task_definition_name) }}</h2><button class="icon-action" type="button" aria-label="Close task details" @click="selectedTask = null">×</button></div>
      <div v-if="!isScheduler(selectedTask)" class="flex flex-wrap items-end gap-2"><label class="control-label flex-1 min-w-[180px]">UTC cron<input v-model="scheduleDraft" class="input-base mt-1" placeholder="0 6 * * *" /></label><button class="btn-primary" @click="saveSchedule">Save schedule</button></div>
      <p v-if="scheduleError" class="text-red-400 text-sm">{{ scheduleError }}</p>
      <p class="text-xs text-slate-400">Next run: {{ selectedTask.next_run_at ? new Date(selectedTask.next_run_at).toLocaleString() : 'None' }}</p>
      <p v-if="isScheduler(selectedTask)" class="text-xs text-slate-400">Scheduler: {{ selectedTask.desired_running ? (selectedTask.lease_expires_at && new Date(selectedTask.lease_expires_at) > new Date() ? 'running' : 'waiting for a worker') : 'stopped' }}</p>
      <div class="flex items-center gap-2"><h3 class="section-heading mr-auto">Execution history</h3><span class="text-xs text-slate-400">Page {{ historyPage }}</span><button class="toolbar-action" :disabled="historyPage <= 1" @click="historyPage--">Previous</button><button class="toolbar-action" :disabled="!history || historyPage * 20 >= history.total" @click="historyPage++">Next</button></div>
      <div class="max-h-44 overflow-y-auto divide-y divide-slate-700/50"><div v-for="run in history?.items ?? []" :key="run.id" class="py-2 text-xs text-slate-300">#{{ run.id }} · {{ run.state }} · {{ new Date(run.created_at).toLocaleString() }} <span v-if="run.scheduled_for">· scheduled {{ new Date(run.scheduled_for).toLocaleString() }}</span></div></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, h, defineComponent, type PropType } from 'vue'
import { useQuery, useMutation, useQueryClient } from '@tanstack/vue-query'
import { PlayIcon, PauseIcon, Trash2Icon } from 'lucide-vue-next'
import type { ColDef } from 'ag-grid-community'
import { tasksApi, platformsApi, type Task } from '@/lib/api'
import { titleCase } from '@/lib/utils'
import DataGrid from '@/components/ui/DataGrid.vue'

const qc = useQueryClient()
const platformFilter = ref<number | ''>('')
const runningTask = ref<number | null>(null)
const selectedTask = ref<Task | null>(null)
const scheduleDraft = ref('')
const scheduleError = ref('')
const historyPage = ref(1)
const isScheduler = (t: Task) => t.task_definition_name.endsWith('.SchedulerTask')
const { data: history } = useQuery({ queryKey: computed(() => ['task-history', selectedTask.value?.id, historyPage.value]), queryFn: () => tasksApi.history(selectedTask.value!.id, historyPage.value), enabled: computed(() => !!selectedTask.value) })
function selectTask(t: Task) { selectedTask.value = t; scheduleDraft.value = t.schedule ?? ''; historyPage.value = 1; scheduleError.value = '' }
async function saveSchedule() {
  if (!selectedTask.value) return
  try { const updated = await tasksApi.update(selectedTask.value.id, { ...selectedTask.value, schedule: scheduleDraft.value.trim() || null }); selectedTask.value = updated; scheduleError.value = ''; qc.invalidateQueries({ queryKey: ['tasks'] }) }
  catch (error: any) { scheduleError.value = error?.response?.data?.detail ?? 'Could not save schedule' }
}

const { data: tasks, isLoading } = useQuery({
  queryKey: computed(() => ['tasks', platformFilter.value]),
  queryFn: () => tasksApi.list({ platform_id: platformFilter.value || undefined, page_size: 100 }),
})

const { data: platforms } = useQuery({
  queryKey: ['platforms'],
  queryFn: () => platformsApi.list({ page_size: 100 }),
})

function platformName(id: number) {
  return platforms.value?.items.find((p) => p.id === id)?.display_name ?? `#${id}`
}

async function startTask(id: number) {
  runningTask.value = id
  try {
    await tasksApi.start(id)
    qc.invalidateQueries({ queryKey: ['tasks'] })
    qc.invalidateQueries({ queryKey: ['worker-stats'] })
  } finally {
    runningTask.value = null
  }
}

const { mutate: doToggle } = useMutation({
  mutationFn: (t: Task) => tasksApi.update(t.id, { ...t, enabled: !t.enabled }),
  onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
})

const { mutate: doDelete } = useMutation({
  mutationFn: (id: number) => tasksApi.remove(id),
  onSuccess: () => qc.invalidateQueries({ queryKey: ['tasks'] }),
})

const getRowId = (p: { data: Task }) => String(p.data.id)

const TaskNameCell = defineComponent({
  props: { params: { type: Object as PropType<{ data?: Task }>, required: true } },
  setup(props) {
    return () => {
      const t = props.params.data
      if (!t) return null
      return h('div', { class: 'flex flex-col leading-tight py-1' }, [
        h('span', { class: 'text-sm font-medium text-slate-200 truncate' }, titleCase(t.task_definition_name)),
        h('span', { class: 'text-xs text-slate-500 font-mono truncate' }, t.task_definition_name),
      ])
    }
  },
})

const ScheduleCell = defineComponent({
  props: { params: { type: Object as PropType<{ value?: string | null }>, required: true } },
  setup(props) {
    return () => {
      const v = props.params.value
      if (!v) return h('span', { class: 'text-xs text-slate-600' }, 'manual')
      return h('span', { class: 'font-mono text-xs text-slate-300' }, v)
    }
  },
})

const StatusCell = defineComponent({
  props: { params: { type: Object as PropType<{ value?: boolean }>, required: true } },
  setup(props) {
    return () => {
      const ok = !!props.params.value
      return h(
        'span',
        {
          class: [
            'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
            ok ? 'bg-green-500/20 text-green-400' : 'bg-slate-800 text-slate-500',
          ],
        },
        ok ? 'enabled' : 'disabled',
      )
    }
  },
})

const ActionsCell = defineComponent({
  props: { params: { type: Object as PropType<{ data?: Task }>, required: true } },
  setup(props) {
    return () => {
      const t = props.params.data
      if (!t) return null
      const btn = (icon: any, color: string, onClick: () => void, disabled = false) =>
        h(
          'button',
          {
            class: [
              'inline-flex items-center justify-center w-7 h-7 rounded hover:bg-surface-100',
              color,
              disabled ? 'opacity-40 cursor-not-allowed' : '',
            ],
            disabled,
            onClick: (e: Event) => {
              e.stopPropagation()
              if (!disabled) onClick()
            },
          },
          h(icon, { class: 'w-3.5 h-3.5' }),
        )
      return h('div', { class: 'flex items-center gap-1' }, [
        btn(PlayIcon, 'text-green-400', () => startTask(t.id), !t.enabled || (isScheduler(t) && !!t.desired_running)),
        ...(isScheduler(t) ? [btn(PauseIcon, 'text-amber-400', async () => { await tasksApi.cancel(t.id); qc.invalidateQueries({ queryKey: ['tasks'] }) }, !t.desired_running)] : [btn(t.enabled ? PauseIcon : PlayIcon, t.enabled ? 'text-amber-400' : 'text-slate-400', () => doToggle(t))]),
        ...(!isScheduler(t) ? [btn(Trash2Icon, 'text-red-400', () => {
          if (confirm('Delete this task?')) doDelete(t.id)
        })] : []),
        h('button', { class: 'text-xs text-sky-400', onClick: () => selectTask(t) }, 'History / Edit'),
      ])
    }
  },
})

const columnDefs: ColDef<Task>[] = [
  { headerName: 'Task', field: 'task_definition_name', minWidth: 240, flex: 2, cellRenderer: TaskNameCell },
  {
    headerName: 'Platform',
    field: 'platform_id',
    width: 180,
    valueFormatter: (p) => platformName(p.value),
    cellClass: 'text-xs text-slate-400',
  },
  { headerName: 'Schedule', field: 'schedule', width: 160, cellRenderer: ScheduleCell },
  { headerName: 'Status', field: 'enabled', width: 130, cellRenderer: StatusCell, filter: 'agTextColumnFilter', valueGetter: (p) => p.data && (isScheduler(p.data) ? p.data.desired_running : p.data.enabled) },
  { headerName: 'Next run', field: 'next_run_at', width: 180, valueFormatter: (p) => p.value ? new Date(p.value).toLocaleString() : '—' },
  { headerName: 'Actions', width: 200, cellRenderer: ActionsCell, sortable: false, filter: false, resizable: false },
]
</script>
