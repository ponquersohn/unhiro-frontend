<template>
  <div class="flex h-full min-h-0 w-full flex-col gap-2">
    <!-- Toolbar -->
    <div class="flex flex-wrap items-center gap-2 text-xs">
      <div v-if="seed" class="seg" role="group" aria-label="Lens">
        <button v-for="item in lenses" :key="item.key" :aria-pressed="explorer.lens.value === item.key" :title="item.title"
          :class="explorer.lens.value === item.key ? 'seg-on' : 'seg-off'" @click="setLens(item.key)">{{ item.label }}</button>
      </div>
      <select v-if="seed" v-model="explorer.family.value" class="input-base !w-auto !text-xs" aria-label="Relationship family">
        <option value="">All relationships</option>
        <option v-for="name in families" :key="name">{{ name }}</option>
      </select>
      <select v-if="seed" v-model="explorer.excludeKind.value" class="input-base !w-auto !text-xs" aria-label="Exclude relationship">
        <option value="">No exclusions</option>
        <option v-for="kind in knownKinds" :key="kind" :value="kind">Exclude {{ kind.toLowerCase().replace(/_/g, ' ') }}</option>
      </select>
      <select v-if="seed && !compact" v-model="explorer.excludeNative.value" class="input-base !w-auto !text-xs" aria-label="Exclude mechanism">
        <option value="">All mechanisms</option>
        <option v-for="name in mechanisms" :key="name" :value="name">Exclude {{ name }}</option>
      </select>
      <select v-if="seed && !compact" v-model="explorer.certainty.value" class="input-base !w-auto !text-xs" aria-label="Access certainty">
        <option value="">All evidence</option>
        <option v-for="name in accessCertainties" :key="name">{{ name }}</option>
      </select>
      <div class="seg" role="group" aria-label="Layout">
        <button v-for="item in layouts" :key="item.key" :aria-pressed="layout === item.key"
          :class="layout === item.key ? 'seg-on' : 'seg-off'" @click="setLayout(item.key)">{{ item.label }}</button>
      </div>
      <label v-if="!compact" class="inline-flex items-center gap-2 text-slate-400">
        Spacing
        <input v-model.number="spacing" type="range" min="0.6" max="2" step="0.1" class="w-20 accent-brand-400" />
      </label>
      <div class="relative">
        <Search class="w-3.5 h-3.5 absolute left-2.5 top-2 text-slate-500" />
        <input v-model="search" class="input-base !py-1 !pl-8 !text-xs !w-40" placeholder="Find in graph…" aria-label="Find in graph" />
      </div>
      <span class="ml-auto text-slate-500">{{ explorer.visibleNodes.value.length }} shown</span>
      <button v-if="hiddenCount" class="btn-secondary !px-2 !py-1" title="Show hidden nodes and types" @click="explorer.showAll()">
        Show {{ hiddenCount }} hidden
      </button>
      <button class="btn-secondary !px-2 !py-1" title="Fit all nodes" @click="canvas?.fit()">Fit</button>
      <button class="btn-secondary !px-2 !py-1" title="Re-run the layout" @click="canvas?.relayout()">Tidy</button>
      <RouterLink v-if="compact && seed" :to="explorerLink" class="btn-secondary !px-2 !py-1 inline-flex items-center gap-1">
        Open in Explorer <ArrowUpRight class="w-3 h-3" />
      </RouterLink>
    </div>

    <div v-if="explorer.error.value" class="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-300 flex items-center gap-2">
      {{ explorer.error.value }}
      <button class="ml-auto text-amber-200/70 hover:text-amber-100" @click="explorer.error.value = null"><X class="w-3.5 h-3.5" /></button>
    </div>

    <p v-for="warning in explorer.warnings.value" :key="warning" class="text-amber-300 text-xs">{{ warning }}</p>
    <!-- Canvas + inspector -->
    <div class="relative flex min-h-0 flex-1 gap-2">
      <div class="relative min-h-0 min-w-0 flex-1">
        <GraphCanvas ref="canvas" :elements="explorer.elements.value" :structure="explorer.structure.value"
          :layout="layout" :spacing="spacing" :search="search" :selected="selection"
          @select="selection = $event" @expand="explorer.expand($event)" />
        <div v-if="explorer.loading.value" class="absolute inset-0 flex items-center justify-center bg-surface/60 rounded-lg">
          <AppSpinner />
        </div>
        <div v-else-if="!explorer.nodes.size && !explorer.error.value" class="absolute inset-0 flex items-center justify-center text-sm text-slate-500">
          Nothing to show
        </div>
      </div>
      <GraphInspector v-if="!compact || selection" :explorer="explorer" :selection="selection" :can-focus="!!seed || !!allowFocus"
        :class="compact ? 'absolute right-2 top-2 bottom-2 w-72 shadow-xl z-10' : 'w-80 shrink-0'"
        @close="selection = null" @select="selection = $event" @focus="emit('focus', $event)" />
    </div>

    <!-- Legend -->
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
      <button v-for="[kind, count] in explorer.kinds.value" :key="kind"
        class="inline-flex items-center gap-1 rounded px-1 hover:text-slate-200"
        :class="explorer.hiddenKinds.has(kind) ? 'line-through opacity-50' : ''"
        :title="explorer.hiddenKinds.has(kind) ? 'Show' : 'Hide'"
        @click="explorer.hiddenKinds.has(kind) ? explorer.showKind(kind) : explorer.hideKind(kind)">
        <component :is="kindIcon(kind)" class="w-3 h-3" />{{ kindLabel(kind, true) }} {{ count }}
      </button>
      <span class="mx-1 h-3 w-px bg-slate-700" />
      <span v-for="level in RISK_LEVELS" :key="level" class="inline-flex items-center gap-1 capitalize">
        <span class="h-2.5 w-2.5 rounded-full" :style="{ backgroundColor: RISK_COLOR[level] }" />{{ level }}
      </span>
      <span class="mx-1 h-3 w-px bg-slate-700" />
      <span class="inline-flex items-center gap-1"><span class="w-4 border-t-2 border-red-400" />control</span>
      <span class="inline-flex items-center gap-1"><span class="w-4 border-t-2 border-dashed border-amber-500" />requested only</span>
      <span v-if="explorer.truncated.value" class="text-amber-400">Result capped at 500 nodes</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { accessCertainties } from '@/lib/reach'
import { computed, ref, watch } from 'vue'
import { ArrowUpRight, Boxes, Search, X } from 'lucide-vue-next'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import GraphCanvas, { type Selection } from './GraphCanvas.vue'
import GraphInspector from './GraphInspector.vue'
import { encodeSteps, useGraphExplorer, type Step } from '@/composables/useGraphExplorer'
import { RISK_COLOR, RISK_LEVELS, kindLabel } from '@/lib/graph/style'
import { entityKinds, type EntityRef } from '@/lib/entities'
import type { GraphElements, LayoutName, Lens, SeedRef } from '@/lib/graph/types'

const props = defineProps<{
  seed?: SeedRef | null
  elements?: GraphElements | null
  steps?: Step[]
  comparisons?: string[]
  filters?: Record<string, string>
  lens?: Lens
  layout?: LayoutName
  compact?: boolean
  allowFocus?: boolean
}>()

const emit = defineEmits<{
  (e: 'state', state: { steps: Step[]; lens: Lens; layout: LayoutName; filters: Record<string, string> }): void
  (e: 'focus', ref: EntityRef): void
}>()

const explorer = useGraphExplorer()
explorer.family.value = props.filters?.family ?? ''
explorer.excludeKind.value = props.filters?.exclude_kind ?? ''
explorer.excludeNative.value = props.filters?.exclude_native ?? ''
explorer.certainty.value = props.filters?.certainty ?? ''
const canvas = ref<InstanceType<typeof GraphCanvas> | null>(null)
const selection = ref<Selection>(null)
const search = ref('')
const spacing = ref(1)
const layout = ref<LayoutName>(props.layout ?? (props.seed ? 'columns' : 'force'))
watch(() => props.lens, lens => setLens(lens ?? 'overview'), { immediate: true })

const lenses = [
  { key: 'overview', label: 'Overview', title: 'Both sides of the seed' },
  { key: 'exposure', label: 'Exposure', title: 'Who controls, inherits or acts as it (left)' },
  { key: 'access', label: 'Access', title: 'What it can do (right)' },
] as const
const layouts = [
  { key: 'columns', label: 'Columns' },
  { key: 'radial', label: 'Radial' },
  { key: 'force', label: 'Force' },
] as const

const hiddenCount = computed(() => explorer.hidden.size + explorer.hiddenKinds.size)

const seedKey = computed(() => (props.seed ? `${props.seed.kind}|${props.seed.id}|${props.seed.platform_id ?? ''}` : ''))
const families = computed(() => explorer.families.value)
const mechanisms = ref<string[]>(explorer.excludeNative.value ? [explorer.excludeNative.value] : [])
const knownKinds = ref<string[]>(explorer.excludeKind.value ? [explorer.excludeKind.value] : [])
watch(explorer.structure, () => {
  const edges = Array.from(explorer.edges.values())
  mechanisms.value = [...new Set([...mechanisms.value, ...edges.flatMap(e => [
    ...(e.native_kind ? [e.native_kind] : []), ...(e.native_kinds ?? []), ...(e.evidence?.map(p => p.native_kind) ?? []),
  ])])].sort()
  knownKinds.value = [...new Set([...knownKinds.value, ...edges.flatMap(e => e.relationship_kind ? [e.relationship_kind] : [])])].sort()
})
watch([seedKey, explorer.filters], () => {
  selection.value = null
  if (props.seed) explorer.seed(props.seed, props.steps ?? [], props.comparisons)
}, { immediate: true })

watch(() => props.elements, elements => {
  selection.value = null
  if (elements && !props.seed) explorer.load(elements)
}, { immediate: true })

watch([explorer.steps, explorer.lens, layout, explorer.filters, explorer.loading], () => {
  if (explorer.loading.value) return
  emit('state', { steps: explorer.steps.value, lens: explorer.lens.value, layout: layout.value, filters: explorer.filters.value })
})

// Selection follows removals.
watch(explorer.structure, () => {
  const sel = selection.value
  if (sel && !(sel.type === 'node' ? explorer.nodes.has(sel.id) : explorer.edges.has(sel.id))) selection.value = null
})

const explorerLink = computed(() => {
  if (!props.seed) return '/explore'
  const query: Record<string, string> = { kind: props.seed.kind, id: props.seed.id }
  if (props.seed.platform_id != null) query.platform_id = String(props.seed.platform_id)
  const steps = encodeSteps(explorer.steps.value)
  if (steps) query.s = steps
  for (const [k,v] of Object.entries(explorer.filters.value)) if (v) query[k] = v
  if (explorer.lens.value !== 'overview') query.lens = explorer.lens.value
  return { path: '/explore', query }
})

function setLens(value: Lens) {
  explorer.lens.value = value
  explorer.structure.value++
}

function setLayout(value: LayoutName) {
  layout.value = value
}

function kindIcon(kind: string) {
  return entityKinds[kind as keyof typeof entityKinds]?.icon ?? Boxes
}
</script>

<style scoped>
.seg {
  @apply inline-flex rounded-lg bg-surface p-0.5;
}
.seg-on {
  @apply rounded-md px-2.5 py-1 bg-brand-500/20 text-brand-400;
}
.seg-off {
  @apply rounded-md px-2.5 py-1 text-slate-400 hover:text-slate-200;
}
</style>
