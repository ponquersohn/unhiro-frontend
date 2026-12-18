<template>
  <div class="flex flex-col gap-3">
    <div
      role="img"
      :aria-label="ariaLabel"
      class="flex w-full gap-[2px]"
      :class="tall ? 'h-7' : 'h-2'"
      @mouseleave="active = null"
    >
      <div
        v-for="(part, i) in visible"
        :key="part.key"
        class="relative h-full transition-opacity flex items-center overflow-hidden"
        :class="[tall ? 'rounded' : 'rounded-full', active && active !== part.key ? 'opacity-30' : '']"
        :style="{ flexGrow: part.value, flexBasis: 0, minWidth: '3px', background: colorOf(part, i) }"
        :title="`${part.label}: ${full(part.value)} (${pct(part.value, total)})`"
        @mouseenter="active = part.key"
      >
        <span
          v-if="tall && part.value / total > 0.09"
          class="px-2 text-xs font-semibold tabular-nums"
          :class="darkText(colorOf(part, i)) ? 'text-slate-950' : 'text-white'"
          >{{ pct(part.value, total) }}</span
        >
      </div>
      <div v-if="!total" class="h-full w-full rounded-full bg-slate-700/50" />
    </div>
    <ul v-if="!hideLegend" class="grid gap-x-6 gap-y-1.5" :class="columns === 2 ? 'sm:grid-cols-2' : ''">
      <li
        v-for="(part, i) in parts"
        :key="part.key"
        class="flex items-center gap-2 text-xs min-w-0 rounded px-1 -mx-1 transition-colors"
        :class="active === part.key ? 'bg-slate-700/40' : ''"
        @mouseenter="active = part.key"
        @mouseleave="active = null"
      >
        <span class="w-2.5 h-2.5 rounded-sm shrink-0" :style="{ background: colorOf(part, i) }" />
        <component :is="part.to ? RouterLink : 'span'" :to="part.to" class="truncate text-slate-300" :class="part.to ? 'hover:text-white hover:underline' : ''" :title="part.hint">
          {{ part.label }}
        </component>
        <span v-if="part.hint" class="text-slate-500 truncate hidden xl:inline">{{ part.hint }}</span>
        <span class="ml-auto tabular-nums text-slate-200">{{ full(part.value) }}</span>
        <span class="w-10 text-right tabular-nums text-slate-500">{{ pct(part.value, total) }}</span>
      </li>
    </ul>
  </div>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import { full, pct, SERIES } from './palette'

export interface SplitPart {
  key: string
  label: string
  value: number
  color?: string
  hint?: string
  to?: RouteLocationRaw
}
const props = defineProps<{ parts: SplitPart[]; tall?: boolean; hideLegend?: boolean; columns?: 1 | 2; label?: string }>()
const active = ref<string | null>(null)
const total = computed(() => props.parts.reduce((s, p) => s + (p.value || 0), 0))
const visible = computed(() => props.parts.filter((p) => p.value > 0))
// Colour by the part's position in the full list, so a zero part never shifts the others.
const colorOf = (part: SplitPart, _i: number) => part.color ?? SERIES[props.parts.indexOf(part) % SERIES.length]
const ariaLabel = computed(
  () => (props.label ? props.label + ': ' : '') + props.parts.map((p) => `${p.label} ${full(p.value)}`).join(', '),
)
function darkText(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 150
}
</script>
