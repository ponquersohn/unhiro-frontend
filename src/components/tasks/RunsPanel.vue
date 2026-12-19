<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center gap-2">
      <input v-model="search" type="search" class="input-base !w-72" placeholder="Search errors, tasks, platforms or run ID" aria-label="Search runs" />
      <select :value="filter.state" class="input-base !w-auto" aria-label="State" @change="set('state', $event)">
        <option value="">All states</option>
        <option value="QUEUED,STARTED">Active</option>
        <option value="FAILURE,TIMEOUT">Failed</option>
        <option value="SUCCESS">Succeeded</option>
        <option value="CANCELLED">Cancelled</option>
      </select>
      <select :value="filter.hours ?? ''" class="input-base !w-auto" aria-label="Period" @change="set('hours', $event)">
        <option value="">Any time</option>
        <option v-for="p in PERIODS" :key="p.hours" :value="p.hours">{{ p.label }}</option>
      </select>
      <button v-if="filter.task_id" type="button" class="toolbar-action" @click="emit('update:filter', { ...filter, task_id: undefined })">{{ taskName }} <XIcon class="w-3.5 h-3.5" /><span class="sr-only">Remove filter</span></button>
      <span v-if="data" class="ml-auto text-xs text-slate-400 tabular-nums">{{ data.total.toLocaleString() }} {{ data.total === 1 ? 'run' : 'runs' }}</span>
    </div>

    <div v-if="error" class="empty-state" role="alert">{{ apiError(error) }} <button class="toolbar-action ml-2" @click="refetch()">Retry</button></div>
    <div v-else class="card overflow-x-auto">
      <table class="table-base">
        <thead><tr><th>Run</th><th>Task</th><th>State</th><th>Started</th><th>Duration</th><th>Trigger</th><th>Details</th></tr></thead>
        <tbody>
          <tr v-for="run in data?.items" :key="run.id" class="cursor-pointer" @click="emit('open', run.id)">
            <td><button type="button" class="font-mono text-xs text-brand-400 hover:underline" @click.stop="emit('open', run.id)">{{ run.id }}</button></td>
            <td class="whitespace-nowrap"><p>{{ taskLabel(run.task_definition_name) }}</p><p class="text-xs text-slate-400">{{ run.platform_name }}</p></td>
            <td><RunStateBadge :state="run.state" /></td>
            <td class="whitespace-nowrap text-xs text-slate-300" :title="formatDate(run.created_at)">{{ formatRelative(run.created_at) }}</td>
            <td class="whitespace-nowrap text-xs tabular-nums text-slate-300">{{ runDuration(run, now.getTime()) }}</td>
            <td class="whitespace-nowrap text-xs text-slate-400">{{ TRIGGER[run.trigger] }}</td>
            <td class="text-xs max-w-md">
              <p v-if="run.error" class="text-red-300 line-clamp-2 break-words" :title="run.error">{{ run.error }}</p>
              <p v-else-if="run.state === 'STARTED'" class="text-slate-300">{{ Math.round(run.progress ?? 0) }}% · {{ run.message ?? run.stage }}</p>
              <span v-else class="text-slate-500">—</span>
            </td>
          </tr>
        </tbody>
      </table>
      <AppSpinner v-if="isLoading" />
      <p v-else-if="!data?.items.length" class="p-10 text-center text-sm text-slate-400">No runs match.</p>
    </div>
    <div v-if="data && data.total > PAGE" class="flex items-center justify-end gap-2 text-xs text-slate-400">
      <span>{{ offset + 1 }}–{{ Math.min(offset + PAGE, data.total) }} of {{ data.total.toLocaleString() }}</span>
      <button class="toolbar-action" :disabled="!offset" @click="offset -= PAGE">Newer</button>
      <button class="toolbar-action" :disabled="offset + PAGE >= data.total" @click="offset += PAGE">Older</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { keepPreviousData, useQuery } from '@tanstack/vue-query'
import { useDebounce, useNow } from '@vueuse/core'
import { XIcon } from 'lucide-vue-next'
import { runsApi, type RunFilter } from '@/lib/api'
import { apiError } from '@/lib/rules'
import { isActive, PERIODS, runDuration, TRIGGER, useCatalog } from '@/lib/tasks'
import { formatDate, formatRelative } from '@/lib/utils'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import RunStateBadge from './RunStateBadge.vue'

const props = defineProps<{ filter: RunFilter; taskName?: string }>()
const emit = defineEmits<{ 'update:filter': [filter: RunFilter]; open: [id: number] }>()
const { taskLabel } = useCatalog()
const now = useNow({ interval: 1000 })

const PAGE = 50
const offset = ref(0), search = ref('')
const applied = useDebounce(search, 300)
watch([() => JSON.stringify(props.filter), applied], () => { offset.value = 0 })

function set(key: 'state' | 'hours', event: Event) {
  const value = (event.target as HTMLSelectElement).value
  emit('update:filter', { ...props.filter, [key]: key === 'hours' ? Number(value) || undefined : value })
}

const { data, isLoading, error, refetch } = useQuery({
  queryKey: computed(() => ['runs', 'list', props.filter, applied.value, offset.value]),
  queryFn: () => runsApi.list({ ...props.filter, search: applied.value, offset: offset.value, limit: PAGE }),
  placeholderData: keepPreviousData,
  refetchInterval: (query) => (query.state.data?.items.some(isActive) ? 3000 : 15_000),
})
</script>
