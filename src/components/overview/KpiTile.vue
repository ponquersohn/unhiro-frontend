<template>
  <component
    :is="to ? RouterLink : 'div'"
    :to="to"
    class="group relative rounded-xl bg-surface-50 border border-slate-700/60 p-4 flex flex-col gap-3 min-w-0 overflow-hidden transition-colors"
    :class="to ? 'hover:border-slate-500/70 hover:bg-slate-800/80' : ''"
  >
    <div class="flex items-center justify-between gap-2">
      <span class="text-xs font-medium uppercase tracking-wider text-slate-400 truncate">{{ label }}</span>
      <component :is="icon" v-if="icon" class="w-4 h-4 text-slate-500 group-hover:text-slate-300 shrink-0" />
    </div>
    <div class="text-[28px] leading-none font-semibold text-slate-50" :title="full(value)">{{ compact(value) }}</div>
    <div class="flex flex-col gap-1 text-xs min-h-[2rem]">
      <span v-if="alert" class="flex items-center gap-1.5 text-slate-200">
        <span class="w-1.5 h-1.5 rounded-full shrink-0" :style="{ background: alertColor }" />
        <span class="truncate">{{ alert }}</span>
      </span>
      <span v-if="sub" class="text-slate-500 line-clamp-2">{{ sub }}</span>
    </div>
  </component>
</template>
<script setup lang="ts">
import { computed, type Component } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { compact, full, SEVERITY } from './palette'
const props = defineProps<{
  label: string
  value: number | null | undefined
  sub?: string
  /** One line that needs attention, marked with a severity dot. */
  alert?: string
  tone?: 'critical' | 'high' | 'medium' | 'low'
  icon?: Component
  to?: RouteLocationRaw
}>()
const alertColor = computed(() => SEVERITY[props.tone || 'medium'])
</script>
