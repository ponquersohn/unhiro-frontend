<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center gap-2">
      <input v-model="search" type="search" class="input-base !w-72" placeholder="Search the logs of all runs" aria-label="Search logs" />
      <select v-model="level" class="input-base !w-auto" aria-label="Minimum level">
        <option value="">All levels</option>
        <option value="WARNING">Warnings and errors</option>
        <option value="ERROR">Errors only</option>
      </select>
      <select v-model="hours" class="input-base !w-auto" aria-label="Period">
        <option v-for="p in PERIODS" :key="p.hours" :value="p.hours">{{ p.label }}</option>
      </select>
      <span class="ml-auto text-xs text-slate-400">Newest first. Logs are kept for 30 days.</span>
    </div>
    <div v-if="error" class="empty-state" role="alert">{{ apiError(error) }} <button class="toolbar-action ml-2" @click="refetch()">Retry</button></div>
    <div v-else class="card bg-surface py-2 overflow-x-auto">
      <LogLines :lines="lines" :search="applied" with-date>
        <template #origin="{ line }">
          <button type="button" class="shrink-0 w-72 truncate text-left text-brand-400 hover:underline" :title="`Open run ${line.execution_id}`" @click="emit('open', line.execution_id)">
            {{ line.execution_id }} · {{ line.platform_name }} · {{ taskLabel(line.task_definition_name) }}
          </button>
        </template>
      </LogLines>
      <AppSpinner v-if="isLoading" />
      <p v-else-if="!lines.length" class="p-10 text-center text-sm text-slate-400">No log lines match.</p>
    </div>
    <div v-if="hasNextPage" class="text-center"><button class="toolbar-action" :disabled="isFetchingNextPage" @click="fetchNextPage()">Load older lines</button></div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useInfiniteQuery } from '@tanstack/vue-query'
import { useDebounce } from '@vueuse/core'
import { runsApi } from '@/lib/api'
import { apiError } from '@/lib/rules'
import { PERIODS, useCatalog } from '@/lib/tasks'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import LogLines from './LogLines.vue'

const props = defineProps<{ platformId?: number }>()
const emit = defineEmits<{ open: [id: number] }>()
const { taskLabel } = useCatalog()

const PAGE = 200
const search = ref(''), level = ref(''), hours = ref(24 * 7)
const applied = useDebounce(search, 300)
const { data, isLoading, error, refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = useInfiniteQuery({
  queryKey: computed(() => ['runs', 'logs', applied.value, level.value, hours.value, props.platformId]),
  queryFn: ({ pageParam }) => runsApi.searchLogs({ search: applied.value, level: level.value, hours: hours.value, platform_id: props.platformId, before: pageParam, limit: PAGE }),
  initialPageParam: 0,
  getNextPageParam: (page) => (page.length === PAGE ? page[page.length - 1].id : undefined),
})
const lines = computed(() => data.value?.pages.flat() ?? [])
</script>
