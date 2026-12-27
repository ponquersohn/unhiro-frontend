<template>
  <div class="flex flex-col lg:flex-row gap-4 h-full min-h-0">
    <!-- Saved queries sidebar -->
    <div class="w-full max-h-40 lg:max-h-none lg:w-56 shrink-0 flex flex-col gap-2">
      <div class="flex items-center justify-between mb-1">
        <h2 class="text-xs font-semibold text-slate-400 uppercase tracking-wider">Saved Queries</h2>
        <AppButton variant="ghost" size="sm" aria-label="Save query" title="Save query" @click="showSave = true">
          <PlusIcon class="w-3.5 h-3.5" />
        </AppButton>
      </div>

      <div class="space-y-0.5 overflow-y-auto">
        <template v-if="queriesLoading">
          <div class="text-xs text-slate-500 py-2">Loading…</div>
        </template>
        <template v-else>
          <template v-for="category in groupedQueries" :key="category.name">
            <p class="text-xs text-slate-600 font-medium pt-2 pb-1">{{ category.name }}</p>
            <button
              v-for="q in category.queries"
              :key="q.id"
              class="w-full text-left px-2 py-1.5 rounded-lg text-xs text-slate-400 hover:text-slate-200 hover:bg-surface-50 transition-colors flex items-start gap-2"
              @click="loadQuery(q)"
            >
              <BookmarkIcon class="w-3 h-3 shrink-0 mt-0.5" :class="q.is_example ? 'text-brand-400' : 'text-slate-600'" />
              <span class="truncate">{{ q.name }}</span>
            </button>
          </template>
        </template>
      </div>
    </div>

    <!-- Main area -->
    <div class="flex-1 min-w-0 flex flex-col gap-4">
      <!-- Editor -->
      <div class="card p-4 flex flex-col gap-3">
        <div class="flex items-center justify-between">
          <span class="text-xs font-medium text-slate-400">Cypher Query</span>
          <div class="flex items-center gap-2">
            <AppBadge v-if="lastResult" variant="muted" size="sm">
              {{ lastResult.row_count }} rows · {{ lastResult.execution_time_ms.toFixed(0) }}ms
            </AppBadge>
            <AppButton :loading="running" size="sm" @click="executeQuery">
              <PlayIcon class="w-3.5 h-3.5" />
              Run
            </AppButton>
          </div>
        </div>
        <textarea
          v-model="query"
          class="cypher-editor h-36"
          placeholder="MATCH (n) RETURN n LIMIT 25"
          @keydown.ctrl.enter.prevent="executeQuery"
          @keydown.meta.enter.prevent="executeQuery"
        />
        <p class="text-xs text-slate-600">Tip: Ctrl+Enter or ⌘+Enter to run. Read-only queries only.</p>
      </div>

      <!-- Results -->
      <div class="card flex-1 overflow-hidden flex flex-col">
        <div class="px-4 py-3 border-b border-slate-700/60 flex items-center justify-between shrink-0">
          <div class="flex items-center gap-3">
            <span class="text-sm font-medium text-slate-200">Results</span>
            <div v-if="hasGraph" class="inline-flex rounded-lg bg-surface p-0.5 text-xs" role="group" aria-label="Result view">
              <button v-for="mode in (['table', 'graph'] as const)" :key="mode" :aria-pressed="resultView === mode"
                class="rounded-md px-2.5 py-1 capitalize" :class="resultView === mode ? 'bg-brand-500/20 text-brand-400' : 'text-slate-400 hover:text-slate-200'"
                @click="resultView = mode">{{ mode }}</button>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <ExportMenu
              v-if="lastResult?.success && lastResult.rows?.length"
              :source="resultExport"
              filename="query-results"
              hint="Rows returned by the last query"
            />
            <AppBadge v-if="lastResult?.error" variant="danger">error</AppBadge>
            <AppBadge v-else-if="lastResult?.success" variant="success">ok</AppBadge>
          </div>
        </div>

        <AppSpinner v-if="running" />

        <div v-else-if="lastResult?.error" class="p-4 text-red-400 text-sm font-mono flex-1 overflow-auto">
          {{ lastResult.error }}
        </div>

        <div v-else-if="lastResult?.success && hasGraph && resultView === 'graph'" class="flex-1 min-h-[420px] p-3">
          <GraphExplorer :elements="lastResult.graph" allow-focus @focus="openFocus" />
        </div>

        <div v-else-if="lastResult?.success" class="flex-1 overflow-auto">
          <table class="table-base">
            <thead class="bg-surface-50 sticky top-0">
              <tr>
                <th v-for="col in lastResult.columns" :key="col">{{ col }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in lastResult.rows" :key="i">
                <td v-for="(cell, j) in row" :key="j" class="font-mono text-xs max-w-xs truncate">
                  <EntityValue :value="cell" :column="lastResult.columns[j]" />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-else class="flex-1 flex flex-col items-center justify-center gap-3 text-center text-sm text-slate-400">
          <TerminalIcon class="h-9 w-9 text-brand-400/70" />
          <p class="font-medium text-slate-200">No results yet</p>
          <p>Choose a saved query or write one above, then run it.</p>
        </div>
      </div>
    </div>

    <!-- Save dialog -->
    <AppDialog v-model="showSave" title="Save Query">
      <div class="space-y-4">
        <AppInput v-model="saveForm.name" label="Name" placeholder="My query" />
        <AppInput v-model="saveForm.category" label="Category" placeholder="e.g. Permissions" />
        <AppInput v-model="saveForm.description" label="Description (optional)" />
      </div>
      <template #footer>
        <AppButton variant="secondary" @click="showSave = false">Cancel</AppButton>
        <AppButton :loading="saving" :disabled="!saveForm.name || !saveForm.category" @click="saveQuery">
          Save
        </AppButton>
      </template>
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import EntityValue from '@/components/entity/EntityValue.vue'
import { ref, reactive, computed, watch } from 'vue'
import { useQuery, useMutation, useQueryClient } from '@tanstack/vue-query'
import { PlayIcon, PlusIcon, BookmarkIcon, TerminalIcon } from 'lucide-vue-next'
import { workbenchApi, type QueryResponse, type SavedQuery } from '@/lib/api'
import AppButton from '@/components/ui/AppButton.vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import ExportMenu from '@/components/ui/ExportMenu.vue'
import GraphExplorer from '@/components/graph/GraphExplorer.vue'
import { exploreLocation, type EntityRef } from '@/lib/entities'
import { useRoute, useRouter } from 'vue-router'
import type { ExportSource } from '@/lib/export'

const qc = useQueryClient()
const query = ref('MATCH (n) RETURN n LIMIT 25')
const lastResult = ref<QueryResponse | null>(null)

// Export the result grid as column-keyed objects (graph nodes/maps go out as JSON).
const resultExport: ExportSource = async () => {
  const r = lastResult.value
  if (!r?.success) return { rows: [] }
  const cols = r.columns ?? []
  const rows = (r.rows ?? []).map((row: unknown[]) => Object.fromEntries(cols.map((c, i) => [c, row[i]])))
  return { rows, columns: cols.map((c) => ({ header: c, value: (row: Record<string, unknown>) => row[c] })) }
}
const router = useRouter()
const route = useRoute()
const resultView = ref<'table' | 'graph'>('table')
const hasGraph = computed(() => !!lastResult.value?.graph?.nodes.length)
function openFocus(ref: EntityRef) {
  router.push(exploreLocation(ref.kind, ref.id, ref.platform_id))
}
const running = ref(false)
const showSave = ref(false)
const saveForm = reactive({ name: '', category: 'My Queries', description: '' })

const { data: savedQueries, isLoading: queriesLoading } = useQuery({
  queryKey: ['saved-queries'],
  queryFn: () => workbenchApi.listQueries(),
})

const groupedQueries = computed(() => {
  const queries = savedQueries.value?.queries ?? []
  const map = new Map<string, SavedQuery[]>()
  for (const q of queries) {
    if (!map.has(q.category)) map.set(q.category, [])
    map.get(q.category)!.push(q)
  }
  return Array.from(map.entries()).map(([name, queries]) => ({ name, queries }))
})

async function executeQuery() {
  running.value = true
  try {
    lastResult.value = await workbenchApi.execute(query.value)
    // Graph-shaped results (paths, relationships) open as a graph.
    const graph = lastResult.value?.graph
    resultView.value = graph?.nodes.length && graph.edges.length ? 'graph' : 'table'
  } finally {
    running.value = false
  }
}

function loadQuery(q: SavedQuery) {
  query.value = q.query
}

const savedQueryId = computed(() => route.query.saved)
let openedSavedQuery: string | null = null
watch([savedQueryId, savedQueries], ([id, collection]) => {
  if (typeof id !== 'string') {
    openedSavedQuery = null
    return
  }
  if (id === openedSavedQuery) return
  const saved = collection?.queries.find(q => String(q.id) === id)
  if (saved) {
    openedSavedQuery = id
    lastResult.value = null
    loadQuery(saved)
  }
}, { immediate: true })

const { mutate: doSave, isPending: saving } = useMutation({
  mutationFn: () =>
    workbenchApi.createQuery({
      name: saveForm.name,
      category: saveForm.category,
      description: saveForm.description || undefined,
      query: query.value,
    }),
  onSuccess: () => {
    qc.invalidateQueries({ queryKey: ['saved-queries'] })
    showSave.value = false
    saveForm.name = ''
    saveForm.description = ''
  },
})

function saveQuery() {
  doSave()
}

function formatCell(cell: unknown): string {
  if (cell === null || cell === undefined) return '—'
  if (typeof cell === 'object') return JSON.stringify(cell)
  return String(cell)
}
</script>
