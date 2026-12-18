<template>
  <ul class="flex flex-col" :class="compact ? 'gap-2' : 'gap-3.5'">
    <li v-for="m in items" :key="m.key" class="flex flex-col gap-1.5">
      <div class="flex items-baseline gap-2 text-xs">
        <span class="w-2 h-2 rounded-full shrink-0 self-center" :style="{ background: colorOf(m) }" :aria-label="m.tone" />
        <component :is="m.to ? RouterLink : 'span'" :to="m.to" class="text-slate-200 truncate" :class="m.to ? 'hover:text-white hover:underline' : ''">{{ m.label }}</component>
        <span class="ml-auto tabular-nums text-slate-100 font-medium">{{ full(m.value) }}</span>
        <span class="tabular-nums text-slate-500">of {{ full(m.total) }}</span>
      </div>
      <div class="rounded-full overflow-hidden" :class="compact ? 'h-1' : 'h-1.5'" :style="{ background: colorOf(m) + '26' }">
        <div class="h-full rounded-full" :style="{ width: (m.total ? Math.max(m.value ? 0.8 : 0, (m.value / m.total) * 100) : 0) + '%', background: colorOf(m) }" />
      </div>
      <p v-if="m.hint" class="text-xs text-slate-500 leading-snug">{{ m.hint }}</p>
    </li>
  </ul>
</template>
<script setup lang="ts">
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { full, SEVERITY, SERIES } from './palette'

export interface Meter {
  key: string
  label: string
  value: number
  total: number
  /** Severity when the share is a problem; omit for a neutral share. */
  tone?: 'critical' | 'high' | 'medium' | 'low' | 'good'
  hint?: string
  to?: RouteLocationRaw
}
defineProps<{ items: Meter[]; compact?: boolean }>()
const colorOf = (m: Meter) => (m.tone === 'good' ? '#0aac23' : m.tone ? SEVERITY[m.tone] : SERIES[0])
</script>
