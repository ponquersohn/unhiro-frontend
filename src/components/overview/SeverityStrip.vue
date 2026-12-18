<template>
  <!-- One row per object kind: a thin severity split with the risky counts spelled out. -->
  <ul class="flex flex-col gap-3">
    <li v-for="row in rows" :key="row.key" class="flex flex-col gap-1.5">
      <div class="flex items-baseline gap-2 text-xs">
        <component :is="row.to ? RouterLink : 'span'" :to="row.to" class="text-slate-200 truncate" :class="row.to ? 'hover:text-white hover:underline' : ''">{{ row.label }}</component>
        <span class="ml-auto flex items-center gap-3 tabular-nums">
          <span v-for="level in ['critical', 'high', 'medium']" :key="level" class="flex items-center gap-1" :class="row.counts[level] ? 'text-slate-200' : 'text-slate-600'" :title="level">
            <span class="w-1.5 h-1.5 rounded-full" :style="{ background: row.counts[level] ? SEVERITY[level] : '#334155' }" />
            {{ compact(row.counts[level] || 0) }}
          </span>
        </span>
      </div>
      <SplitBar :parts="parts(row)" hide-legend :label="row.label + ' by risk level'" />
    </li>
    <li class="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-slate-500">
      <span v-for="level in levels" :key="level" class="flex items-center gap-1.5 capitalize">
        <span class="w-2 h-2 rounded-sm" :style="{ background: SEVERITY[level] }" />{{ level }}
      </span>
    </li>
  </ul>
</template>
<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import SplitBar, { type SplitPart } from './SplitBar.vue'
import { compact, SEVERITY, SEVERITY_ORDER } from './palette'

export interface SeverityRow {
  key: string
  label: string
  counts: Record<string, number>
  to?: RouteLocationRaw
}
const props = defineProps<{ rows: SeverityRow[] }>()
const levels = computed(() => SEVERITY_ORDER.filter((l) => props.rows.some((r) => r.counts[l])))
const parts = (row: SeverityRow): SplitPart[] =>
  SEVERITY_ORDER.filter((l) => row.counts[l]).map((l) => ({ key: l, label: l, value: row.counts[l], color: SEVERITY[l] }))
</script>
