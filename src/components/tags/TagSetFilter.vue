<template>
  <div class="w-72 p-3 space-y-2 text-sm" @keydown.stop>
    <select v-model="type" class="input-base !py-1.5" aria-label="Match" @change="changed">
      <option v-for="o in OPTIONS" :key="o.value" :value="o.value">{{ o.label }}</option>
    </select>

    <template v-if="needsValues">
      <input
        v-model="search"
        type="search"
        class="input-base !py-1.5"
        placeholder="Find a tag, Enter adds it"
        aria-label="Find a tag"
        @keydown.enter.prevent="addTyped"
      />
      <div class="max-h-60 overflow-y-auto -mx-1" role="group" aria-label="Tags">
        <p v-if="loading" class="px-1 py-2 text-xs text-slate-500">Loading tags…</p>
        <p v-else-if="loadError" class="px-1 py-2 text-xs text-red-400">Could not load tags. Type one and press Enter.</p>
        <p v-else-if="!shown.length" class="px-1 py-2 text-xs text-slate-500">{{ search ? 'No tag matches. Press Enter to use it anyway.' : 'No tags in use yet.' }}</p>
        <label
          v-for="t in shown"
          :key="t.tag"
          class="flex items-center gap-2 px-1 py-1 rounded hover:bg-surface-100 cursor-pointer"
        >
          <input type="checkbox" :checked="picked.has(t.tag)" class="accent-brand-500" @change="toggle(t.tag)" />
          <span class="font-mono text-xs px-1.5 py-0.5 rounded border truncate" :class="tagClass(t.tag)">{{ t.tag }}</span>
          <span v-if="t.count != null" class="ml-auto text-xs text-slate-500 tabular-nums">{{ t.count.toLocaleString() }}</span>
        </label>
      </div>
    </template>

    <p v-if="legacy" class="text-xs text-slate-400">From a link: text filter "{{ legacy.type }} {{ legacy.filter ?? '' }}". Pick tags to replace it.</p>

    <div class="flex items-center justify-between pt-1 border-t border-slate-700/60">
      <span class="text-xs text-slate-500">{{ needsValues ? `${picked.size} picked` : '' }}</span>
      <button type="button" class="toolbar-action" :disabled="!isFilterActive()" @click="reset">Clear</button>
    </div>
  </div>
</template>

<script setup lang="ts">
// Tags column filter: any / all / none of the picked tags, with the tags in use as suggestions.
// The grid is paged on the server, so the model is sent as is (inventory_query.tag_set).
import { computed, onMounted, ref } from 'vue'
import type { IFilterParams } from 'ag-grid-community'
import { tagsApi, type TagCount, type TagKind } from '@/lib/api'
import { normalizeTag, tagClass } from './tags'


const props = defineProps<{ params: IFilterParams & { kind?: TagKind | null } }>()

const type = ref<SetType>('anyOf')
const picked = ref(new Set<string>())
const search = ref('')
// A text filter from a link made before this filter existed: kept until something is picked.
const legacy = ref<TextModel | null>(null)
const needsValues = computed(() => type.value !== 'blank' && type.value !== 'notBlank')

const counts = ref<TagCount[]>([])
const loading = ref(true)
const loadError = ref(false)
onMounted(async () => {
  try {
    counts.value = await cachedTags()
  } catch {
    loadError.value = true
  } finally {
    loading.value = false
  }
})

const shown = computed(() => {
  const kind = props.params.kind
  const byTag = new Map<string, number>()
  for (const c of counts.value) if (!kind || c.kind === kind) byTag.set(c.tag, (byTag.get(c.tag) ?? 0) + c.count)
  // Picked tags stay listed, also ones no longer in use (from a link).
  const rows: { tag: string; count: number | null }[] = [...picked.value].filter((t) => !byTag.has(t)).map((tag) => ({ tag, count: null }))
  rows.push(...[...byTag].map(([tag, count]) => ({ tag, count })))
  const q = search.value.trim().toLowerCase()
  return rows
    .filter((r) => !q || r.tag.includes(q))
    .sort((a, b) => Number(picked.value.has(b.tag)) - Number(picked.value.has(a.tag)) || (b.count ?? 0) - (a.count ?? 0) || a.tag.localeCompare(b.tag))
})

function changed() {
  legacy.value = null
  props.params.filterChangedCallback()
}
function toggle(tag: string) {
  const next = new Set(picked.value)
  if (!next.delete(tag)) next.add(tag)
  picked.value = next
  changed()
}
function addTyped() {
  const tag = normalizeTag(search.value)
  if (!tag || picked.value.has(tag)) return
  picked.value = new Set([...picked.value, tag])
  search.value = ''
  changed()
}
function reset() {
  type.value = 'anyOf'
  picked.value = new Set()
  search.value = ''
  changed()
}

function isFilterActive() {
  return !!legacy.value || !needsValues.value || picked.value.size > 0
}
function getModel(): TagSetModel | TextModel | null {
  if (legacy.value) return legacy.value
  if (!isFilterActive()) return null
  return needsValues.value ? { filterType: 'tags', type: type.value, values: [...picked.value].sort() } : { filterType: 'tags', type: type.value }
}
function setModel(model: TagSetModel | TextModel | null) {
  legacy.value = null
  picked.value = new Set()
  type.value = 'anyOf'
  if (!model) return
  if (model.filterType === 'tags') {
    type.value = OPTIONS.some((o) => o.value === model.type) ? model.type : 'anyOf'
    picked.value = new Set(model.values ?? [])
  } else if (model.type === 'equals' && model.filter) {
    picked.value = new Set([model.filter.toLowerCase()])
  } else if (model.type === 'blank' || model.type === 'notBlank') {
    type.value = model.type
  } else {
    legacy.value = model
  }
}
// Rows come filtered from the server.
const doesFilterPass = () => true
defineExpose({ isFilterActive, getModel, setModel, doesFilterPass })
</script>

<script lang="ts">
export type SetType = 'anyOf' | 'allOf' | 'noneOf' | 'notBlank' | 'blank'
export interface TagSetModel { filterType: 'tags'; type: SetType; values?: string[] }
export type TextModel = { filterType: 'text'; type: string; filter?: string }

const OPTIONS: { value: SetType; label: string }[] = [
  { value: 'anyOf', label: 'Has any of' },
  { value: 'allOf', label: 'Has all of' },
  { value: 'noneOf', label: 'Has none of' },
  { value: 'notBlank', label: 'Has any tag' },
  { value: 'blank', label: 'Has no tags' },
]

/** The filter in a few words, for the row of column filters. */
export function describeTagFilter(model: TagSetModel | TextModel | null | undefined): string {
  if (!model) return ''
  if (model.filterType === 'text') return `${model.type} ${model.filter ?? ''}`.trim()
  const label = OPTIONS.find((o) => o.value === model.type)?.label ?? model.type
  return model.values?.length ? `${label.replace('Has ', '')}: ${model.values.join(', ')}` : label
}

// Every Tags column on the page asks once a minute at most.
let cache: { at: number; items: Promise<TagCount[]> } | null = null
function cachedTags() {
  if (!cache || Date.now() - cache.at > 60_000) {
    const items = tagsApi.list()
    cache = { at: Date.now(), items }
    items.catch(() => (cache = null))
  }
  return cache.items
}
</script>
