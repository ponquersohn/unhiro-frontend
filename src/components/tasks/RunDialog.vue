<template>
  <AppDialog :model-value="runId != null" :title="title" max-width="4xl" @update:model-value="emit('close')">
    <p v-if="isError" class="empty-state" role="alert">This run could not be loaded. It may have been deleted with its task.</p>
    <AppSpinner v-else-if="!run" />
    <div v-else class="space-y-5">
      <div class="flex flex-wrap items-center gap-x-6 gap-y-3 text-xs">
        <RunStateBadge :state="run.state" />
        <div v-for="[label, value] in facts" :key="label">
          <p class="text-slate-500">{{ label }}</p>
          <p class="text-slate-200 mt-0.5">{{ value }}</p>
        </div>
      </div>

      <div v-if="run.state === 'STARTED'" class="space-y-1.5">
        <div class="flex justify-between text-xs text-slate-300"><span>{{ run.message ?? (run.stage ? stageLabel(run.stage) : 'Starting') }}</span><span class="tabular-nums">{{ Math.round(run.progress ?? 0) }}%</span></div>
        <div class="h-1.5 rounded-full bg-surface overflow-hidden"><div class="h-full bg-brand-500 transition-all" :style="{ width: `${run.progress ?? 0}%` }" /></div>
      </div>

      <div v-if="run.error" class="rounded-lg border border-red-500/40 bg-red-500/10 p-4 space-y-2" role="alert">
        <p class="text-xs font-semibold text-red-300">{{ run.stage ? `Failed during “${stageLabel(run.stage)}”` : 'Failed' }}</p>
        <p class="text-sm text-slate-100 break-words whitespace-pre-wrap">{{ run.error }}</p>
        <details v-if="run.stack_trace" class="text-xs text-slate-400">
          <summary class="cursor-pointer">Stack trace</summary>
          <pre class="mt-2 max-h-64 overflow-auto rounded bg-surface p-3 text-slate-300">{{ run.stack_trace }}</pre>
        </details>
      </div>

      <RunLog v-if="can('executions.logs.view')" :key="run.id" :run-id="run.id" :active="isActive(run)" />

      <details v-if="stages.length" class="text-xs">
        <summary class="section-heading cursor-pointer">Time per stage</summary>
        <div class="mt-3 grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-1.5">
          <template v-for="stage in stages" :key="stage.name">
            <span class="text-slate-300">{{ stageLabel(stage.name) }}</span>
            <span class="h-2 rounded-sm bg-surface"><span class="block h-full rounded-sm bg-brand-500" :style="{ width: `${stage.share}%` }" /></span>
            <span class="text-right tabular-nums text-slate-400">{{ formatSeconds(stage.seconds) }}</span>
          </template>
        </div>
      </details>
      <details v-if="run.report || run.effect" class="text-xs">
        <summary class="section-heading cursor-pointer">Result</summary>
        <pre class="mt-3 max-h-64 overflow-auto rounded-lg bg-surface p-3 text-slate-300 whitespace-pre-wrap break-words">{{ run.report ? JSON.stringify(run.report, null, 2) : run.effect }}</pre>
      </details>
      <p v-if="actionError" class="text-xs text-red-400" role="alert">{{ actionError }}</p>
    </div>
    <template v-if="run" #footer>
      <template v-if="can('tasks.execute')">
        <AppButton v-if="isActive(run)" variant="danger" :loading="busy" @click="act('cancel')">Cancel run</AppButton>
        <AppButton v-else variant="secondary" :loading="busy" @click="act('start')"><PlayIcon class="w-4 h-4" />Run again</AppButton>
      </template>
      <AppButton variant="secondary" @click="emit('close')">Close</AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { useNow } from '@vueuse/core'
import { PlayIcon } from 'lucide-vue-next'
import { runsApi, tasksApi } from '@/lib/api'
import { apiError } from '@/lib/rules'
import { formatSeconds, isActive, runDuration, stageLabel, TRIGGER, useCatalog } from '@/lib/tasks'
import { formatDate } from '@/lib/utils'
import { can } from '@/composables/useAccess'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import RunLog from './RunLog.vue'
import RunStateBadge from './RunStateBadge.vue'

const props = defineProps<{ runId: number | null }>()
const emit = defineEmits<{ close: []; open: [id: number] }>()
const qc = useQueryClient()
const { taskLabel } = useCatalog()
const now = useNow({ interval: 1000 })

const { data: run, isError } = useQuery({
  queryKey: computed(() => ['runs', 'detail', props.runId]),
  queryFn: () => runsApi.get(props.runId!),
  enabled: computed(() => props.runId != null),
  refetchInterval: (query) => (isActive(query.state.data) ? 2000 : false),
})
// Lists show the old state until their next refresh otherwise.
watch(() => run.value?.state, (state, before) => { if (before && state !== before) refresh() })
watch(() => props.runId, () => { actionError.value = '' })

const title = computed(() => (run.value ? `${taskLabel(run.value.task_definition_name)} · run ${run.value.id}` : 'Run'))
const facts = computed(() => {
  const r = run.value!
  return [
    ['Platform', r.platform_name],
    ['Started', formatDate(r.started_at ?? r.created_at)],
    ['Duration', runDuration(r, now.value.getTime())],
    ['Trigger', TRIGGER[r.trigger]],
    ['Worker', r.worker_id ?? '—'],
  ]
})
const stages = computed(() => {
  const entries = Object.entries(run.value?.stage_seconds ?? {}).map(([name, seconds]) => ({ name, seconds }))
  const longest = Math.max(...entries.map((e) => e.seconds), 0.001)
  return entries.map((e) => ({ ...e, share: Math.max(0.5, (100 * e.seconds) / longest) }))
})

const busy = ref(false), actionError = ref('')
function refresh() {
  qc.invalidateQueries({ queryKey: ['runs'] })
  qc.invalidateQueries({ queryKey: ['tasks'] })
  qc.invalidateQueries({ queryKey: ['workers'] })
}
async function act(action: 'start' | 'cancel') {
  busy.value = true
  actionError.value = ''
  try {
    const result = await tasksApi[action](run.value!.task_id)
    refresh()
    if (action === 'start') emit('open', result.execution_id)
  } catch (e) {
    actionError.value = apiError(e)
  } finally {
    busy.value = false
  }
}
</script>
