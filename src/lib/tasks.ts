// Names and formatting for tasks and their runs, shared by the task, platform and worker pages.
import { computed } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { platformsApi, type RunState, type RunSummary, type Task } from '@/lib/api'

export const RUN_STATE: Record<RunState, { label: string; variant: 'success' | 'danger' | 'warning' | 'info' | 'muted'; dot: string }> = {
  QUEUED: { label: 'Queued', variant: 'muted', dot: 'bg-slate-500' },
  STARTED: { label: 'Running', variant: 'info', dot: 'bg-brand-400 animate-pulse' },
  SUCCESS: { label: 'Succeeded', variant: 'success', dot: 'bg-green-500' },
  FAILURE: { label: 'Failed', variant: 'danger', dot: 'bg-red-500' },
  TIMEOUT: { label: 'Timed out', variant: 'danger', dot: 'bg-red-500' },
  CANCELLED: { label: 'Cancelled', variant: 'warning', dot: 'bg-amber-500' },
  SKIPPED: { label: 'Skipped', variant: 'muted', dot: 'bg-slate-600' },
}
export const TRIGGER: Record<RunSummary['trigger'], string> = {
  manual: 'Started by hand',
  schedule: 'Schedule',
  connection_test: 'Connection test',
}
export const PERIODS = [
  { hours: 24, label: 'Last 24 hours' },
  { hours: 24 * 7, label: 'Last 7 days' },
  { hours: 24 * 30, label: 'Last 30 days' },
]

export const isActive = (run?: { state: string } | null) => run?.state === 'QUEUED' || run?.state === 'STARTED'
export const isScheduler = (task: Task) => task.task_definition_name.endsWith('.SchedulerTask')
/** The scheduler holds a lease while a worker runs it. */
export const schedulerRunning = (task: Task) => !!task.lease_expires_at && new Date(task.lease_expires_at) > new Date()

/** Platform types with their settings and tasks, and the display name of a task. */
export function useCatalog() {
  const { data: catalog } = useQuery({ queryKey: ['platform-catalog'], queryFn: platformsApi.catalog, staleTime: Infinity })
  const tasks = computed(() => new Map(Object.values(catalog.value ?? {}).flatMap((p) => p.available_tasks).map((t) => [t.task_type, t])))
  const taskLabel = (name: string) =>
    tasks.value.get(name)?.label ?? (name.split('.').pop() ?? name).replace(/Task$/, '').replace(/([a-z])([A-Z])/g, '$1 $2')
  const taskDescription = (name: string) =>
    tasks.value.get(name)?.description ?? (name.endsWith('.SchedulerTask') ? 'Starts tasks when their schedule is due' : '')
  return { catalog, taskLabel, taskDescription }
}

export function formatSeconds(seconds: number): string {
  if (seconds < 1) return '<1s'
  const s = Math.round(seconds)
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`
}

/** How long the run took, or has been going. Pass a ticking `now` to keep it moving. */
export function runDuration(run: RunSummary, now = Date.now()): string {
  if (!run.started_at) return '—'
  const end = run.completed_at ? new Date(run.completed_at).getTime() : now
  return formatSeconds(Math.max(0, (end - new Date(run.started_at).getTime()) / 1000))
}

export const stageLabel = (stage: string) => {
  const text = stage.replace(/[_-]/g, ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** Plain words for the schedules the editor offers; other expressions are shown as they are. */
export function describeSchedule(cron?: string | null): string {
  if (!cron) return 'Manual'
  const simple = /^(\d+) (\*|\*\/\d+|\d+) \* \* (\*|[0-6])$/.exec(cron.trim())
  if (!simple) return cron
  const [, minute, hour, day] = simple
  if (hour === '*') return day === '*' ? (minute === '0' ? 'Every hour' : `Every hour at :${minute.padStart(2, '0')}`) : cron
  if (hour.startsWith('*/')) return day === '*' && minute === '0' ? `Every ${hour.slice(2)} hours` : cron
  const time = `${hour.padStart(2, '0')}:${minute.padStart(2, '0')} UTC`
  return day === '*' ? `Daily at ${time}` : `${DAYS[Number(day)]}s at ${time}`
}
