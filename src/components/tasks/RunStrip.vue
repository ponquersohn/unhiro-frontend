<template>
  <!-- Oldest to newest, like a timeline. -->
  <div v-if="runs?.length" class="flex items-center gap-1">
    <button
      v-for="run in [...runs].reverse()"
      :key="run.id"
      type="button"
      class="w-2 h-5 rounded-sm opacity-80 hover:opacity-100 transition-opacity"
      :class="RUN_STATE[run.state]?.dot"
      :title="describe(run)"
      :aria-label="describe(run)"
      @click.stop="emit('open', run.id)"
    />
  </div>
  <span v-else class="text-xs text-slate-500">Never run</span>
</template>

<script setup lang="ts">
import type { RunSummary } from '@/lib/api'
import { RUN_STATE, runDuration } from '@/lib/tasks'
import { formatDate } from '@/lib/utils'

defineProps<{ runs?: RunSummary[] }>()
const emit = defineEmits<{ open: [id: number] }>()
const describe = (run: RunSummary) => `Run ${run.id}: ${RUN_STATE[run.state]?.label ?? run.state}, ${formatDate(run.created_at)}, ${runDuration(run)}`
</script>
