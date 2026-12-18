<template>
  <div ref="root" class="relative shrink-0">
    <!-- Running: progress + cancel -->
    <div
      v-if="busy"
      class="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-700/60 bg-surface-50 text-xs text-slate-300"
      role="status"
    >
      <LoaderIcon class="w-3.5 h-3.5 animate-spin" />
      <span class="font-mono">{{ progressText }}</span>
      <button type="button" class="text-slate-500 hover:text-red-300" title="Cancel export" @click="cancel">
        <XIcon class="w-3.5 h-3.5" />
      </button>
    </div>
    <button
      v-else
      type="button"
      :disabled="disabled"
      :title="title"
      :class="[
        'inline-flex items-center gap-1.5 rounded-lg border border-slate-700/60 text-slate-400 hover:text-slate-200 hover:border-slate-500 transition-colors disabled:opacity-30 disabled:cursor-not-allowed',
        compact ? 'p-1.5' : 'px-2.5 py-1.5 text-xs bg-surface-50',
      ]"
      aria-haspopup="menu"
      :aria-expanded="open"
      @click.stop="toggleOpen"
    >
      <DownloadIcon class="w-3.5 h-3.5" />
      <span v-if="!compact">Export</span>
      <ChevronDownIcon v-if="!compact" class="w-3 h-3" />
    </button>

    <div
      v-if="open"
      role="menu"
      class="absolute right-0 top-full mt-1 z-50 min-w-[230px] rounded-lg border border-slate-700/70 bg-surface-50 shadow-xl py-1 text-xs font-normal normal-case tracking-normal"
    >
      <button type="button" role="menuitem" class="menu-item" @click="run('csv')">
        <FileSpreadsheetIcon class="w-3.5 h-3.5" /> Export as CSV
        <span v-if="choices.length && !selected.length" class="ml-auto text-xs text-amber-400">no columns</span>
      </button>
      <button type="button" role="menuitem" class="menu-item" @click="run('json')">
        <FileJsonIcon class="w-3.5 h-3.5" /> Export as JSON
      </button>
      <button type="button" role="menuitem" class="menu-item" @click="run('jsonl')">
        <FileTextIcon class="w-3.5 h-3.5" /> Export as JSONL
      </button>
      <label
        v-if="enrichLabel"
        class="flex items-start gap-2 px-3 py-2 mt-1 border-t border-slate-700/50 text-slate-300 cursor-pointer hover:bg-surface-100"
        @click.stop
      >
        <input v-model="enrich" type="checkbox" class="mt-0.5 rounded border-slate-600 bg-surface text-brand focus:ring-brand" />
        <span>
          Include connected items
          <span class="block text-xs text-slate-500 leading-snug">{{ enrichLabel }} · one request per row, first {{ enrichMax.toLocaleString() }} rows</span>
        </span>
      </label>
      <div v-if="choices.length" class="mt-1 border-t border-slate-700/50" @click.stop>
        <button type="button" class="menu-item" :aria-expanded="pickerOpen" @click="pickerOpen = !pickerOpen">
          <Columns3Icon class="w-3.5 h-3.5" />
          <span class="flex-1">CSV columns</span>
          <span class="font-mono text-xs text-slate-500">{{ selected.length }}/{{ choices.length }}</span>
          <ChevronDownIcon :class="['w-3 h-3 transition-transform', pickerOpen ? 'rotate-180' : '']" />
        </button>
        <div v-if="pickerOpen" class="px-3 pb-2">
          <div class="flex items-center gap-3 py-1 text-xs">
            <button type="button" class="text-slate-400 hover:text-slate-200" @click="setSelection(choices.map((c) => c.id))">All</button>
            <button type="button" class="text-slate-400 hover:text-slate-200" @click="setSelection([])">None</button>
            <button type="button" class="text-slate-400 hover:text-slate-200" @click="resetSelection">Reset</button>
          </div>
          <div class="max-h-64 overflow-y-auto pr-1">
            <template v-for="group in groups" :key="group.key">
              <p v-if="group.items.length" class="pt-1.5 pb-0.5 text-xs uppercase tracking-wide text-slate-500">{{ group.title }}</p>
              <label v-for="c in group.items" :key="c.id" class="flex items-center gap-2 py-0.5 text-slate-300 cursor-pointer hover:text-slate-100">
                <input
                  type="checkbox"
                  :checked="selectedSet.has(c.id)"
                  class="rounded border-slate-600 bg-surface text-brand focus:ring-brand"
                  @change="toggle(c.id)"
                />
                <span :class="['truncate', c.group === 'field' ? 'font-mono text-xs' : '']" :title="c.label">{{ c.label || '(untitled)' }}</span>
              </label>
            </template>
          </div>
          <p class="pt-1 text-xs text-slate-500 leading-snug">JSON / JSONL always include every field.</p>
        </div>
      </div>
      <p v-if="hint" class="px-3 pt-1.5 pb-1 text-xs text-slate-500 border-t border-slate-700/50 mt-1">{{ hint }}</p>
    </div>

    <p v-if="message" class="absolute right-0 top-full mt-1 z-50 w-64 rounded-lg border border-amber-700/50 bg-surface-50 px-3 py-2 text-xs text-amber-300 shadow-xl">
      {{ message }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { DownloadIcon, ChevronDownIcon, FileSpreadsheetIcon, FileJsonIcon, FileTextIcon, LoaderIcon, XIcon, Columns3Icon } from 'lucide-vue-next'
import { exportData, MAX_EXPORT_ROWS, MAX_ENRICH_ROWS, type ExportColumnChoice, type ExportFormat, type ExportProgress, type ExportSource } from '@/lib/export'

const props = withDefaults(
  defineProps<{
    source: ExportSource
    filename: string
    disabled?: boolean
    compact?: boolean
    hint?: string
    title?: string
    // When set, shows an "Include connected items" checkbox (passed to the source as options.enrich).
    enrichLabel?: string
    enrichMax?: number
    // When set, shows a "CSV columns" picker; the selection is passed as options.columns
    // and remembered per filename.
    columnChoices?: () => ExportColumnChoice[]
  }>(),
  { disabled: false, compact: false, hint: '', title: 'Export to CSV, JSON or JSONL', enrichLabel: '', enrichMax: MAX_ENRICH_ROWS },
)

const root = ref<HTMLElement | null>(null)
const open = ref(false)
const busy = ref(false)
const progress = ref<ExportProgress>({ rows: 0 })
const message = ref('')
const enrich = ref(false)
let controller: AbortController | null = null

// ── Column picker ──────────────────────────────────────────────────────────
const choices = ref<ExportColumnChoice[]>([])
const selected = ref<string[]>([])
const pickerOpen = ref(false)
const selectedSet = computed(() => new Set(selected.value))
const groups = computed(() => [
  { key: 'table', title: 'Table columns', items: choices.value.filter((c) => c.group === 'table') },
  { key: 'field', title: 'More fields', items: choices.value.filter((c) => c.group === 'field') },
])
const storageKey = computed(() => `unhiro.export.columns.${props.filename}`)

function loadChoices() {
  choices.value = props.columnChoices?.() ?? []
  if (!choices.value.length) return
  let saved: string[] | null = null
  try {
    saved = JSON.parse(localStorage.getItem(storageKey.value) || 'null')
  } catch {
    saved = null
  }
  const defaults = choices.value.filter((c) => c.default).map((c) => c.id)
  // Saved selections keep the choices' order; ids of columns that no longer exist are dropped.
  const kept = Array.isArray(saved) ? choices.value.filter((c) => saved!.includes(c.id)).map((c) => c.id) : []
  selected.value = Array.isArray(saved) && (kept.length || !saved.length) ? kept : defaults
}
function setSelection(ids: string[]) {
  selected.value = choices.value.filter((c) => ids.includes(c.id)).map((c) => c.id)
  localStorage.setItem(storageKey.value, JSON.stringify(selected.value))
}
function toggle(id: string) {
  setSelection(selectedSet.value.has(id) ? selected.value.filter((s) => s !== id) : [...selected.value, id])
}
function resetSelection() {
  localStorage.removeItem(storageKey.value)
  selected.value = choices.value.filter((c) => c.default).map((c) => c.id)
}
function toggleOpen() {
  open.value = !open.value
  if (open.value) loadChoices()
}
let messageTimer: ReturnType<typeof setTimeout> | undefined

const progressText = computed(() => {
  const { rows, total, phase } = progress.value
  const count = total ? `${rows.toLocaleString()} / ${total.toLocaleString()}` : `${rows.toLocaleString()} rows…`
  return phase ? `${phase} ${count}` : count
})

function flash(text: string) {
  message.value = text
  clearTimeout(messageTimer)
  messageTimer = setTimeout(() => (message.value = ''), 6000)
}

async function run(format: ExportFormat) {
  if (format === 'csv' && choices.value.length && !selected.value.length) return flash('Pick at least one CSV column.')
  open.value = false
  busy.value = true
  progress.value = { rows: 0 }
  controller = new AbortController()
  try {
    const data = await props.source({
      signal: controller.signal,
      progress: (p) => (progress.value = p),
      options: { enrich: !!props.enrichLabel && enrich.value, columns: choices.value.length ? [...selected.value] : undefined },
    })
    if (controller.signal.aborted) return
    if (!data.rows.length) return flash('Nothing to export.')
    exportData(format, props.filename, data)
    if (data.notice) flash(data.notice)
    else if (data.truncated) flash(`Export capped at ${MAX_EXPORT_ROWS.toLocaleString()} rows — narrow the search or filters to get the rest.`)
  } catch (e) {
    if (!controller?.signal.aborted) flash('Export failed — check the connection and try again.')
    console.error('export failed', e)
  } finally {
    busy.value = false
    controller = null
  }
}

function cancel() {
  controller?.abort()
}

function onDocClick(e: MouseEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) open.value = false
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') open.value = false
}
onMounted(() => {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onKey)
  controller?.abort()
  clearTimeout(messageTimer)
})
</script>

<style scoped>
.menu-item {
  @apply w-full flex items-center gap-2 px-3 py-1.5 text-left text-slate-300 hover:bg-surface-100 hover:text-slate-100;
}
</style>
