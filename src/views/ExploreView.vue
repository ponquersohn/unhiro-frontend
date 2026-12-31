<template>
  <div class="flex h-full min-h-0 flex-col gap-3">
    <div class="flex flex-wrap items-center gap-3">
      <div class="flex items-center gap-1">
        <button class="btn-secondary !px-2 !py-1" title="Back" :disabled="!canGoBack" @click="router.back()"><ArrowLeft class="w-3.5 h-3.5" /></button>
        <button class="btn-secondary !px-2 !py-1" title="Forward" @click="router.forward()"><ArrowRight class="w-3.5 h-3.5" /></button>
      </div>
      <div class="relative w-full sm:w-80">
        <Search class="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
        <input v-model="pickerSearch" class="input-base !pl-9 !text-sm" placeholder="Start from an identity…" aria-label="Find an identity to explore"
          @focus="pickerOpen = true" @blur="closePicker" @keydown.enter="pickFirst" />
        <div v-if="pickerOpen && pickerSearch.trim().length >= 2" class="absolute z-20 mt-1 w-full rounded-lg border border-slate-700 bg-surface-50 shadow-xl max-h-80 overflow-y-auto">
          <div v-if="pickerLoading" class="p-3 text-xs text-slate-500">Searching…</div>
          <div v-else-if="!pickerResults.length" class="p-3 text-xs text-slate-500">No identities match.</div>
          <button v-for="item in pickerResults" :key="item.id" class="w-full flex items-center gap-2 px-3 py-2 text-left text-xs hover:bg-surface"
            @mousedown.prevent="pick(item)">
            <component :is="item.kind === 'workload' ? Workflow : User" class="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span class="truncate text-slate-200">{{ item.display_name }}</span>
            <RiskBadge class="ml-auto" :level="item.risk_level" />
          </button>
        </div>
      </div>
      <p v-if="seed" class="text-xs text-slate-500">
        Exploring <span class="text-slate-300">{{ entityKinds[seed.kind]?.label ?? seed.kind }}</span>
        · <EntityLink :entity="{ kind: seed.kind, id: seed.id, name: 'open page', platform_id: seed.platform_id }" />
      </p>
    </div>

    <div class="card min-h-0 flex-1 p-3">
      <GraphExplorer v-if="seed" :key="graphKey" :seed="seed" :comparisons="comparisons" :steps="initialSteps" :filters="initialFilters" :lens="activeLens" :layout="initialLayout"
        @state="saveState" @focus="focus" />
      <div v-else class="flex h-full flex-col items-center gap-3 overflow-y-auto text-center text-sm text-slate-400 [container-type:size]">
        <img :src="investigate" alt="" class="mt-auto w-52 max-w-[min(65%,38cqh)] shrink-0 drop-shadow-[0_8px_24px_#2563eb30]" />
        <h1 class="page-title">Start an investigation</h1>
        <p class="max-w-md leading-relaxed">Search for a person or workload above. Follow the links to see who controls it and what it can reach.</p>
        <RouterLink to="/identities" class="btn-primary mb-auto mt-2">Browse identities</RouterLink>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter, type LocationQueryRaw } from 'vue-router'
import { ArrowLeft, ArrowRight, Search, User, Workflow } from 'lucide-vue-next'
import { refDebounced } from '@vueuse/core'
import GraphExplorer from '@/components/graph/GraphExplorer.vue'
import investigate from '@/assets/illustrations/investigate.webp'
import EntityLink from '@/components/entity/EntityLink.vue'
import RiskBadge from '@/components/ui/RiskBadge.vue'
import { identitiesApi, type IdentitySummary } from '@/lib/api'
import { entityKinds, type EntityKind, type EntityRef } from '@/lib/entities'
import { decodeSteps, encodeSteps, type Step } from '@/composables/useGraphExplorer'
import { graphComparisons } from '@/lib/graph/identity-location'
import type { LayoutName, Lens, SeedRef } from '@/lib/graph/types'

const route = useRoute()
const router = useRouter()

const seed = computed<SeedRef | null>(() => {
  const { kind, id, platform_id } = route.query
  if (typeof kind !== 'string' || typeof id !== 'string' || !(kind in entityKinds)) return null
  return { kind: kind as EntityKind, id, platform_id: platform_id ? Number(platform_id) : null }
})
const comparisons = computed(() => graphComparisons(route.query.compare)
  .filter(id => seed.value?.kind !== 'personas' || id !== seed.value.id))
const graphKey = computed(() => JSON.stringify([seed.value, comparisons.value]))

// Read once per seed: the explorer owns the state afterwards and reports it back.
const initialSteps = ref<Step[]>([])
const initialFilters = ref<Record<string, string>>({})
const activeLens = computed<Lens>(() => {
  const lens = route.query.lens
  return lens === 'access' || lens === 'exposure' ? lens : 'overview'
})
const initialLayout = ref<LayoutName>('columns')
watch(graphKey, () => {
  initialSteps.value = decodeSteps(route.query.s)
  initialFilters.value = {}
  for (const key of ['family', 'exclude_kind', 'exclude_native', 'certainty']) {
    const value = route.query[key]
    if (typeof value === 'string') initialFilters.value[key] = value
  }
  initialLayout.value = (['columns', 'radial', 'force'].includes(String(route.query.layout)) ? route.query.layout : 'columns') as LayoutName
}, { immediate: true })

const canGoBack = computed(() => !!window.history.state?.back)

function saveState(state: { steps: Step[]; lens: Lens; layout: LayoutName; filters: Record<string, string> }) {
  const query: LocationQueryRaw = { ...route.query }
  for (const [k,v] of Object.entries(state.filters)) {
    if (v) query[k] = v
    else delete query[k]
  }
  const steps = encodeSteps(state.steps)
  if (steps) query.s = steps; else delete query.s
  if (state.lens !== 'overview') query.lens = state.lens; else delete query.lens
  if (state.layout !== 'columns') query.layout = state.layout; else delete query.layout
  router.replace({ query })
}

function focus(ref: EntityRef) {
  const query: Record<string, string> = { kind: ref.kind, id: ref.id }
  if (ref.platform_id != null) query.platform_id = String(ref.platform_id)
  router.push({ query })
}

// Identity picker.
const pickerSearch = ref('')
const pickerOpen = ref(false)
const pickerLoading = ref(false)
const pickerResults = ref<IdentitySummary[]>([])
const debounced = refDebounced(pickerSearch, 250)
let request = 0
watch(debounced, async term => {
  if (term.trim().length < 2) { pickerResults.value = []; return }
  const mine = ++request
  pickerLoading.value = true
  try {
    const result = await identitiesApi.list({ search: term.trim(), limit: 12, sort_by: 'risk_score', sort_dir: 'desc' })
    if (mine === request) pickerResults.value = result.items
  } finally {
    if (mine === request) pickerLoading.value = false
  }
})

function pick(item: IdentitySummary) {
  pickerOpen.value = false
  pickerSearch.value = ''
  router.push({ query: { kind: 'personas', id: item.id } })
}

function pickFirst() {
  if (pickerResults.value[0]) pick(pickerResults.value[0])
}

function closePicker() {
  setTimeout(() => { pickerOpen.value = false }, 120)
}
</script>
