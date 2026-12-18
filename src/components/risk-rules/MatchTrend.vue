<template>
  <!-- Matches per full evaluation, oldest first. -->
  <figure class="min-w-0" @mouseleave="active = null">
    <div class="relative h-12" role="img" :aria-label="summary">
      <svg class="absolute inset-0 w-full h-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polygon :points="`0,100 ${line} 100,100`" :fill="SERIES[0]" fill-opacity="0.12" />
        <polyline :points="line" fill="none" :stroke="SERIES[0]" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" />
      </svg>
      <span
        class="absolute w-2 h-2 -ml-1 -mt-1 rounded-full ring-2 ring-surface-50"
        :style="{ left: x(shown) + '%', top: y(shown) + '%', background: SERIES[0] }"
      />
      <div class="absolute inset-0 flex">
        <div v-for="(point, i) in points" :key="point.run_id" class="flex-1" @mouseenter="active = i" />
      </div>
    </div>
    <figcaption class="mt-2 text-xs text-slate-500 tabular-nums">
      <template v-if="active != null"><span class="text-slate-200">{{ full(points[active].matches) }}</span> on {{ when(points[active].started_at) }}</template>
      <template v-else>{{ change }}</template>
    </figcaption>
  </figure>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { full, SERIES } from '@/components/overview/palette'

/** At least two points. */
const props = defineProps<{ points: { run_id: string; started_at: string; matches: number }[] }>()
const active = ref<number | null>(null)
const shown = computed(() => active.value ?? props.points.length - 1)
const max = computed(() => Math.max(1, ...props.points.map((p) => p.matches)))
const x = (i: number) => (i / (props.points.length - 1)) * 100
const y = (i: number) => 100 - (props.points[i].matches / max.value) * 92
const line = computed(() => props.points.map((_, i) => `${x(i)},${y(i)}`).join(' '))
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const change = computed(() => {
  const [before, now] = props.points.slice(-2).map((p) => p.matches)
  return now === before ? 'Same as the previous evaluation' : `${full(Math.abs(now - before))} ${now > before ? 'more' : 'fewer'} than the previous evaluation`
})
const summary = computed(() => 'Matches per evaluation: ' + props.points.map((p) => `${when(p.started_at)} ${full(p.matches)}`).join(', '))
</script>
