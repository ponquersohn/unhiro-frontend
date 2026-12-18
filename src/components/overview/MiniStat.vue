<template>
  <div class="rounded-xl bg-surface-50 border border-slate-700/60 px-4 py-3 flex items-start gap-3 min-w-0">
    <span class="text-xl font-semibold tabular-nums text-slate-50 leading-tight">{{ compact(value) }}</span>
    <div class="min-w-0">
      <p class="text-xs text-slate-200">{{ label }}</p>
      <p v-if="hint" class="text-xs text-slate-500 leading-snug mt-0.5">{{ hint }}</p>
    </div>
  </div>
</template>
<script setup lang="ts">
import { compact } from './palette'
defineProps<{ label: string; value: number | null | undefined; hint?: string }>()
</script>
