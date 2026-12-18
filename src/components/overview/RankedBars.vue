<template>
  <div class="flex flex-col gap-0.5">
    <component
      :is="item.to ? RouterLink : 'div'"
      v-for="item in shown"
      :key="item.key"
      :to="item.to"
      class="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-md px-2 py-1.5 -mx-2"
      :class="item.to ? 'hover:bg-slate-700/30' : ''"
      :title="item.title"
    >
      <span class="flex items-baseline gap-2 min-w-0">
        <span class="truncate text-xs text-slate-200" :class="item.to ? 'group-hover:text-white' : ''">{{ item.label }}</span>
        <span v-if="item.tag" class="shrink-0 text-xs px-1.5 py-px rounded bg-slate-700/60 text-slate-400">{{ item.tag }}</span>
        <span v-if="item.sub" class="truncate text-xs text-slate-500" :class="subMono ? 'font-mono' : ''">{{ item.sub }}</span>
      </span>
      <span class="text-xs tabular-nums text-slate-300">{{ full(item.value) }}</span>
      <span class="col-span-2 h-1.5 rounded-full bg-slate-700/40 overflow-hidden">
        <span class="block h-full rounded-full" :style="{ width: Math.max(0.6, (item.value / max) * 100) + '%', background: item.color || color }" />
      </span>
    </component>
    <button
      v-if="items.length > limit"
      type="button"
      class="self-start mt-1 text-xs text-brand-400 hover:text-brand-300"
      @click="expanded = !expanded"
    >
      {{ expanded ? 'Show fewer' : `Show all ${items.length}` }}
    </button>
    <p v-if="!items.length" class="text-xs text-slate-500 py-2">{{ empty || 'Nothing to show' }}</p>
  </div>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { full, SERIES } from './palette'

export interface RankedItem {
  key: string
  label: string
  value: number
  sub?: string
  tag?: string
  title?: string
  color?: string
  to?: RouteLocationRaw
}
const props = withDefaults(defineProps<{ items: RankedItem[]; limit?: number; color?: string; subMono?: boolean; empty?: string }>(), {
  limit: 8,
  color: SERIES[0],
})
const expanded = ref(false)
const shown = computed(() => (expanded.value ? props.items : props.items.slice(0, props.limit)))
const max = computed(() => Math.max(1, ...props.items.map((i) => i.value)))
</script>
