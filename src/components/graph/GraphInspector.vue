<template>
  <aside class="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-slate-700/50 bg-surface-50 text-xs">
    <!-- Nothing selected -->
    <div v-if="!node && !edge" class="p-4 text-slate-500 space-y-2">
      <p class="text-slate-300 font-medium">Inspector</p>
      <p>Click a node or edge to see what it is and why it is here.</p>
      <p>Double-click a node to expand its relations, or a group to load its members.</p>
      <p v-if="explorer.seedId.value">Left of the seed: who controls, inherits or acts as it. Right: what it can do.</p>
    </div>

    <!-- Node -->
    <template v-else-if="node && node.kind !== 'group'">
      <header class="p-4 border-b border-slate-700/50 space-y-2">
        <div class="flex items-center gap-2 text-slate-500">
          <component :is="kindIcon(node.kind)" class="w-3.5 h-3.5" />
          <span>{{ node.type_label }}<template v-if="node.persona_kind"> · {{ node.persona_kind }}</template></span>
          <button class="ml-auto text-slate-500 hover:text-slate-200" title="Close" @click="$emit('close')"><X class="w-3.5 h-3.5" /></button>
        </div>
        <p class="text-sm font-medium text-slate-100 break-words">{{ node.label }}</p>
        <div class="flex items-center gap-2">
          <RiskBadge :level="node.risk_level" />
          <EntityLink v-if="node.ref" :entity="node.ref">Open page</EntityLink>
        </div>
      </header>
      <div class="flex flex-wrap gap-1.5 p-3 border-b border-slate-700/50">
        <button v-if="!isExpanded" class="insp-btn" :disabled="isExpanding" @click="explorer.expand(node.id)">
          <Expand class="w-3.5 h-3.5" />{{ isExpanding ? 'Expanding…' : 'Expand' }}
        </button>
        <button v-else class="insp-btn" @click="explorer.collapse(node.id)"><Shrink class="w-3.5 h-3.5" />Collapse</button>
        <button v-if="node.ref && canFocus" class="insp-btn" @click="$emit('focus', node.ref)"><Crosshair class="w-3.5 h-3.5" />Focus</button>
        <button v-if="!isRoot" class="insp-btn" @click="hide(node.id)"><EyeOff class="w-3.5 h-3.5" />Hide</button>
        <button class="insp-btn" @click="explorer.hideKind(node.kind)"><EyeOff class="w-3.5 h-3.5" />Hide {{ kindLabel(node.kind, true).toLowerCase() }}</button>
      </div>
      <div class="flex-1 overflow-y-auto">
        <section v-if="summary.length" class="p-4 border-b border-slate-700/50">
          <h3 class="insp-title">Relations</h3>
          <template v-for="side in sides" :key="side.key">
            <p v-if="summary.some(s => s.side === side.key)" class="mt-2 mb-1 text-xs uppercase tracking-wider text-slate-600">{{ side.label }}</p>
            <button v-for="entry in summary.filter(s => s.side === side.key)" :key="entryKey(entry)"
              class="w-full flex items-center gap-2 py-1 text-left text-slate-400 hover:text-slate-100"
              :title="entry.group_id ? 'Select the group to load its members' : 'Shown in the graph'"
              @click="entry.group_id && $emit('select', { type: 'node', id: entry.group_id })">
              <component :is="kindIcon(entry.kind)" class="w-3 h-3 shrink-0 opacity-60" />
              <span class="truncate">{{ entry.key ? `${entry.key} · ` : '' }}{{ entry.label }}</span>
              <span class="ml-auto font-mono text-slate-500">{{ entry.count.toLocaleString() }}</span>
              <ChevronRight v-if="entry.group_id" class="w-3 h-3 shrink-0" />
            </button>
          </template>
        </section>
        <section v-if="propEntries.length" class="p-4">
          <h3 class="insp-title">Properties</h3>
          <dl class="space-y-1.5">
            <div v-for="[key, value] in propEntries" :key="key">
              <dt class="text-slate-500">{{ humanize(key) }}</dt>
              <dd class="text-slate-300 break-words font-mono text-xs">{{ displayValue(value) }}</dd>
            </div>
          </dl>
        </section>
      </div>
    </template>

    <!-- Group -->
    <template v-else-if="node && node.group">
      <header class="p-4 border-b border-slate-700/50 space-y-2">
        <div class="flex items-center gap-2 text-slate-500">
          <component :is="kindIcon(node.group.kind)" class="w-3.5 h-3.5" />
          <span>Group · {{ kindLabel(node.group.kind, true) }}</span>
          <button class="ml-auto text-slate-500 hover:text-slate-200" title="Close" @click="$emit('close')"><X class="w-3.5 h-3.5" /></button>
        </div>
        <p class="text-sm font-medium text-slate-100">{{ node.label }}</p>
        <p class="text-slate-400">
          {{ node.group.count.toLocaleString() }} {{ node.group.count === 1 ? 'object' : 'objects' }}
          <span v-if="node.group.approximate" class="text-slate-500"> · too many to rank by risk</span>
        </p>
        <div v-if="riskCounts.length" class="flex flex-wrap gap-1.5">
          <span v-for="[level, count] in riskCounts" :key="level" class="rounded px-1.5 py-0.5" :class="riskPillClass(level)">{{ count }} {{ level }}</span>
        </div>
      </header>
      <div class="p-4 space-y-3">
        <div class="relative">
          <Search class="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-slate-500" />
          <input v-model="groupSearch" class="input-base !pl-8 !text-xs" placeholder="Find in this group…" aria-label="Search group members" @keydown.enter="searchGroup" />
        </div>
        <p class="text-slate-500">
          <template v-if="state?.search">Matching “{{ state.search }}”: </template>
          {{ (state?.loaded ?? 0).toLocaleString() }} shown
          <template v-if="state?.total != null"> of {{ state.total.toLocaleString() }}</template>
          <template v-else-if="state"> (more may match)</template>
        </p>
        <div class="flex flex-wrap gap-1.5">
          <button class="insp-btn" :disabled="state?.loading || exhausted" @click="explorer.loadGroup(node.id)">
            <Plus class="w-3.5 h-3.5" />{{ state?.loading ? 'Loading…' : state?.loaded ? `Load ${GROUP_PAGE} more` : `Show first ${GROUP_PAGE}` }}
          </button>
          <button v-if="state?.loaded" class="insp-btn" @click="explorer.collapse(node.id)"><Shrink class="w-3.5 h-3.5" />Close group</button>
          <button class="insp-btn" @click="hide(node.id)"><EyeOff class="w-3.5 h-3.5" />Hide</button>
        </div>
        <p v-if="node.group.approximate" class="text-slate-500">Members are listed in storage order. Use search to find a specific one.</p>
        <p v-else class="text-slate-500">Members are listed highest risk first.</p>
      </div>
    </template>

    <!-- Edge -->
    <template v-else-if="edge">
      <header class="p-4 border-b border-slate-700/50 space-y-2">
        <div class="flex items-center gap-2 text-slate-500">
          <span>{{ edge.family || 'Relationship' }} · <span class="font-mono">{{ edge.relationship_kind || edge.relation }}</span></span>
          <button class="ml-auto text-slate-500 hover:text-slate-200" title="Close" @click="$emit('close')"><X class="w-3.5 h-3.5" /></button>
        </div>
        <p class="text-sm text-slate-200 leading-relaxed">
          <button class="text-indigo-300 hover:underline" @click="$emit('select', { type: 'node', id: edge.source })">{{ nodeLabel(edge.source) }}</button>
          <span class="text-slate-400"> {{ edge.label }} </span>
          <button class="text-indigo-300 hover:underline" @click="$emit('select', { type: 'node', id: edge.target })">{{ nodeLabel(edge.target) }}</button>
        </p>
        <div class="flex items-center gap-2">
          <RiskBadge v-if="edge.risk_level" :level="edge.risk_level" />
          <span v-if="edge.dormant" class="rounded px-1.5 py-0.5 bg-amber-500/20 text-amber-300">Requested, not granted</span>
        </div>
      </header>
      <p v-if="edge.native_kind" class="p-4 font-mono break-words">{{ edge.native_kind }}</p>
      <section v-for="(proof, i) in edge.evidence" :key="i" class="p-4 space-y-1 break-words">
        <p class="text-slate-200">{{ proof.certainty }} · {{ proof.native_kind }}</p>
        <p>{{ proof.detail }}</p><p>{{ proof.scope }}</p>
        <p v-if="proof.role">{{ proof.role }}</p>
        <p v-if="proof.via?.length">{{ proof.via.join(' → ') }}</p>
        <p v-if="proof.grant">{{ proof.grant }}</p>
        <p v-for="(reason, j) in proof.decision?.reasons" :key="j">{{ reason.effect }} · {{ reason.policy_name || reason.layer }} {{ reason.sid }}</p>
      </section>
      <section v-if="edgeProps.length" class="p-4">
        <dl class="space-y-1.5">
          <div v-for="[key, value] in edgeProps" :key="key">
            <dt class="text-slate-500">{{ humanize(key) }}</dt>
            <dd class="text-slate-300 break-words">{{ displayValue(value) }}</dd>
          </div>
        </dl>
      </section>
    </template>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronRight, Crosshair, Expand, EyeOff, Plus, Search, Shrink, X, Boxes } from 'lucide-vue-next'
import EntityLink from '@/components/entity/EntityLink.vue'
import RiskBadge from '@/components/ui/RiskBadge.vue'
import { displayValue, entityKinds, humanize, type EntityRef } from '@/lib/entities'
import { riskPillClass } from '@/lib/risk'
import { kindLabel } from '@/lib/graph/style'
import type { SummaryEntry } from '@/lib/graph/types'
import { GROUP_PAGE, type GraphExplorerState } from '@/composables/useGraphExplorer'
import type { Selection } from './GraphCanvas.vue'

const props = defineProps<{ explorer: GraphExplorerState; selection: Selection; canFocus?: boolean }>()
defineEmits<{
  (e: 'close'): void
  (e: 'focus', ref: EntityRef): void
  (e: 'select', selection: Selection): void
}>()

const sides = [
  { key: 'exposure', label: 'Exposure · who can reach it' },
  { key: 'access', label: 'Access · what it reaches' },
] as const

const node = computed(() => {
  props.explorer.structure.value // eslint-disable-line no-unused-expressions
  return props.selection?.type === 'node' ? props.explorer.nodes.get(props.selection.id) ?? null : null
})
const edge = computed(() => (props.selection?.type === 'edge' ? props.explorer.edges.get(props.selection.id) ?? null : null))
const isExpanded = computed(() => !!node.value && props.explorer.expanded.has(node.value.id))
const isExpanding = computed(() => !!node.value && props.explorer.expanding.has(node.value.id))
const isRoot = computed(() => !!node.value && [props.explorer.seedId.value, props.explorer.cardId.value].includes(node.value.id))
const summary = computed<SummaryEntry[]>(() => (node.value ? props.explorer.summaries.get(node.value.id) ?? [] : []))
const propEntries = computed(() => Object.entries(node.value?.props ?? {}))
const edgeProps = computed(() => Object.entries(edge.value?.props ?? {}))
const state = computed(() => (node.value ? props.explorer.groups.get(node.value.id) : undefined))
const riskCounts = computed(() => Object.entries(node.value?.group?.risk_counts ?? {}))
const exhausted = computed(() => !!state.value && state.value.total != null && state.value.loaded >= state.value.total)

const groupSearch = ref('')
watch(() => node.value?.id, () => { groupSearch.value = state.value?.search ?? '' })

function searchGroup() {
  if (node.value) props.explorer.loadGroup(node.value.id, groupSearch.value)
}

function hide(id: string) {
  props.explorer.hide(id)
}

function kindIcon(kind: string) {
  return entityKinds[kind as keyof typeof entityKinds]?.icon ?? Boxes
}

function nodeLabel(id: string) {
  return props.explorer.nodes.get(id)?.label ?? 'object'
}

function entryKey(entry: SummaryEntry) {
  return `${entry.anchor}|${entry.relation}|${entry.outgoing}|${entry.kind}|${entry.key ?? ''}`
}
</script>

<style scoped>
.insp-btn {
  @apply inline-flex items-center gap-1.5 rounded-md bg-surface px-2.5 py-1.5 text-slate-300 hover:bg-slate-700/60 hover:text-white disabled:opacity-50 disabled:cursor-not-allowed;
}
.insp-title {
  @apply mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500;
}
</style>
