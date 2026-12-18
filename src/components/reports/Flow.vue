<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { sankey, sankeyLinkHorizontal } from 'd3-sankey'
import { labels, color, values, count, type Group, type Selection } from './model'
const props = defineProps<{ groups: Group[]; dims: string[]; mini?: boolean }>()
const emit = defineEmits<{ pick: [Selection] }>()
const uid = useId() + '-'
const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumSignificantDigits: 3 })
const hover = ref<Selection>({})
const total = computed(() => count(props.groups, {}))
const focused = computed(() => count(props.groups, hover.value))
const description = computed(() =>
  Object.entries(hover.value)
    .map(([k, v]) => labels[k] + ' · ' + v)
    .join(' → '),
)
function share(n: number) {
  return percent.format(n / total.value)
}
const flow = computed(() => {
  const nodes = props.dims.flatMap((k, i) =>
    values(props.groups, k).map((v) => ({ i, k, v, filter: { [k]: v } })),
  )
  const links = nodes.flatMap((a, source) =>
    nodes.flatMap((b, target) => {
      if (b.i !== a.i + 1) return []
      const filter = { ...a.filter, ...b.filter },
        value = count(props.groups, filter)
      return value ? [{ source, target, value, filter, left: color(a.v), right: color(b.v) }] : []
    }),
  )
  return sankey<(typeof nodes)[number], Omit<(typeof links)[number], 'source' | 'target'>>()
    .nodeWidth(12)
    .nodePadding(props.mini ? 24 : 42)
    .nodeSort(null)
    .extent([
      [props.mini ? 14 : 192, 14],
      [props.mini ? 986 : 808, 426],
    ])({ nodes, links })
})
function active(filter: Selection) {
  return (
    Object.keys(filter).every((k) => !hover.value[k] || filter[k] === hover.value[k]) &&
    count(props.groups, { ...filter, ...hover.value }) > 0
  )
}
function tip(filter: Selection, n = 0) {
  return (
    Object.values(filter).join(' → ') +
    ' · ' +
    n.toLocaleString() +
    ' (' +
    ((100 * n) / count(props.groups, {})).toFixed(2) +
    '%)'
  )
}
const path = sankeyLinkHorizontal()
</script>
<template>
  <div class="flex flex-col h-full" @mouseleave="hover = {}">
    <div v-if="!mini" class="flex flex-wrap items-center gap-2 text-sm my-2 print:hidden">
      <span class="mr-auto">{{ description || 'Select a node or ribbon to filter identities' }}</span>
      <strong class="tabular-nums">{{ focused.toLocaleString() }} · {{ share(focused) }}</strong>
    </div>
    <svg
      viewBox="0 0 1000 440"
      class="w-full flex-1 min-h-0"
      role="group"
      aria-label="Identity flows"
      @mouseleave="hover = {}"
      @click.self="hover = {}"
    >
      <g
        v-for="(l, i) in flow.links"
        :key="i"
        @mouseleave="hover = {}"
        @mouseenter="hover = l.filter"
        @click="emit('pick', l.filter)"
      >
        <!-- Horizontal ribbons have a zero-height bounding box. Use chart coordinates. -->
        <linearGradient
          :id="uid + i"
          gradientUnits="userSpaceOnUse"
          :x1="typeof l.source === 'object' ? l.source.x1 : 0"
          :x2="typeof l.target === 'object' ? l.target.x0 : 1000"
        >
          <stop :stop-color="l.left" />
          <stop offset="1" :stop-color="l.right" />
        </linearGradient>
        <path
          :d="path(l)!"
          fill="none"
          :stroke="'url(#' + uid + i + ')'"
          :stroke-width="Math.max(1, l.width!)"
          :opacity="active(l.filter) ? (description ? 0.78 : 0.42) : 0.055"
        >
          <title>{{ tip(l.filter, l.value) }}</title>
        </path>
        <path
          v-if="!mini"
          :d="path(l)!"
          fill="none"
          stroke="transparent"
          :stroke-width="Math.max(9, l.width!)"
          role="button"
          tabindex="0"
          :aria-label="tip(l.filter, l.value)"
          @focus="hover = l.filter"
          @blur="hover = {}"
          @keydown.enter.space.prevent="emit('pick', l.filter)"
        />
      </g>
      <g
        v-for="(n, i) in flow.nodes"
        :key="i"
        @mouseleave="hover = {}"
        @mouseenter="hover = n.filter"
        @click="emit('pick', n.filter)"
        :tabindex="mini ? undefined : 0"
        :role="mini ? undefined : 'button'"
        :aria-label="tip(n.filter, n.value)"
        @focus="hover = n.filter"
        @blur="hover = {}"
        @keydown.enter.space.prevent="emit('pick', n.filter)"
        :opacity="active(n.filter) ? 1 : 0.28"
      >
        <title>{{ tip(n.filter, n.value) }}</title>
        <rect :x="n.x0" :y="n.y0" width="12" :height="Math.max(1, n.y1! - n.y0!)" rx="3" :fill="color(n.v)" />
        <g
          v-if="!mini"
          :transform="`translate(${n.i === 0 ? n.x0! - 14 : n.x1! + 14},${(n.y0! + n.y1!) / 2})`"
        >
          <rect
            :x="n.i === 0 ? -170 : -7"
            y="-19"
            width="177"
            height="38"
            rx="6"
            :fill="n.i === 1 ? '#101827' : 'transparent'"
            fill-opacity=".92"
            class="label-bg"
          />
          <text :text-anchor="n.i === 0 ? 'end' : 'start'" fill="currentColor" font-size="16">
            <tspan x="0" y="-2" font-weight="600">
              {{ n.v === 'unknown' ? 'Unassessed' : n.v.charAt(0).toUpperCase() + n.v.slice(1) }}
            </tspan>
            <tspan x="0" y="15" font-size="14" opacity=".85">
              {{ n.value?.toLocaleString() }} · {{ share(n.value!) }}
            </tspan>
          </text>
        </g>
      </g>
    </svg>
  </div>
</template>
<style scoped>
g {
  cursor: pointer;
  transition: opacity 0.18s;
}
@media print {
  .label-bg {
    fill: white;
  }
}
</style>
