<template>
  <div class="flex flex-col gap-3 h-full min-h-0">
    <!-- Toolbar -->
    <div v-if="!hideToolbar" class="flex flex-wrap items-center gap-2 sm:gap-3 shrink-0">
      <div class="relative w-full sm:w-auto sm:flex-1 sm:max-w-sm">
        <SearchIcon class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 pointer-events-none" />
        <input
          :value="searchValue"
          type="text"
          :placeholder="searchPlaceholder"
          class="input-base !pl-9"
          @input="onSearchInput"
        />
      </div>
      <div v-if="rowCountText" class="text-xs text-slate-400 font-mono whitespace-nowrap">{{ rowCountText }}</div>
      <slot name="toolbar" />
      <button v-if="urlState" type="button" class="toolbar-action shrink-0" title="Copy a link to this table with its search, filters and sort" @click="copyLink">
        <LinkIcon class="w-3.5 h-3.5" />{{ copied ? 'Copied' : 'Copy link' }}
      </button>
      <details v-if="optionalColumns.length" class="relative text-xs shrink-0">
        <summary class="cursor-pointer text-slate-300 hover:text-slate-100">More columns</summary>
        <div class="absolute right-0 mt-2 z-30 w-52 rounded-lg p-2 border border-slate-700 bg-surface-50 shadow-xl">
          <label v-for="column in optionalColumns" :key="column.field" class="flex items-center p-2 gap-2">
            <input type="checkbox" class="accent-brand" :checked="gridApi?.getColumn(String(column.field))?.isVisible()"
              @change="setColumnVisible(String(column.field), $event)" />
            {{ column.headerName }}
          </label>
        </div>
      </details>
      <ExportMenu
        v-if="exportable"
        :source="exportSource"
        :filename="exportName"
        :enrich-label="exportEnrich?.label"
        :enrich-max="exportEnrich?.maxRows"
        :column-choices="exportColumnChoices"
        :hint="datasource ? 'All rows matching the current search, sort and column filters' : 'Rows matching the current filters, in current sort order'"
        :class="hasToolbarSlot ? '' : 'ml-auto'"
      />
    </div>

    <!-- Grid -->
    <div class="ag-theme-unhiro relative flex-1 min-h-0">
      <!-- Infinite (server-paged) mode -->
      <AgGridVue
        v-if="datasource"
        style="height: 100%; width: 100%"
        :theme="theme"
        :column-defs="columnDefs"
        :default-col-def="mergedDefaults"
        :animate-rows="true"
        :row-selection="rowSelection"
        :get-row-id="getRowId"
        :loading="loading"
        :overlay-no-rows-template="emptyMessage"
        row-model-type="infinite"
        suppress-multi-sort
        :datasource="datasource"
        :cache-block-size="cacheBlockSize"
        :max-blocks-in-cache="maxBlocksInCache"
        :infinite-initial-row-count="1"
        :pagination="false"
        :initial-state="initialState"
        @grid-ready="onGridReady"
        @sort-changed="writeUrl"
        @row-clicked="onRowClicked"
        @row-double-clicked="onRowDoubleClicked"
        @selection-changed="onSelectionChanged"
        @filter-changed="onFilterChanged"
      />
      <!-- Client-side mode (default) -->
      <AgGridVue
        v-else
        style="height: 100%; width: 100%"
        :theme="theme"
        :column-defs="columnDefs"
        :row-data="rowData"
        :row-height="rowHeight"
        :default-col-def="mergedDefaults"
        :quick-filter-text="quickFilter"
        :pagination="pagination"
        :pagination-page-size="paginationPageSize"
        :pagination-page-size-selector="paginationPageSizeSelector"
        :animate-rows="true"
        :row-selection="rowSelection"
        :get-row-id="getRowId"
        :loading="loading"
        :overlay-no-rows-template="emptyMessage"
        :initial-state="initialState"
        @grid-ready="onGridReady"
        @sort-changed="writeUrl"
        @row-clicked="onRowClicked"
        @row-double-clicked="onRowDoubleClicked"
        @selection-changed="onSelectionChanged"
        @filter-changed="onFilterChanged"
      />
      <div v-if="errorMessage" class="absolute inset-0 z-10 flex items-center justify-center bg-surface/90 p-6" role="alert">
        <div class="empty-state max-w-sm w-full">
          <p>{{ errorMessage }}</p>
          <button type="button" class="toolbar-action mt-4" @click="emit('retry')">Retry</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts" generic="TRow extends Record<string, any>">
import { computed, ref, watch, useSlots, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AgGridVue } from 'ag-grid-vue3'
import {
  ModuleRegistry,
  AllCommunityModule,
  InfiniteRowModelModule,
  themeQuartz,
  colorSchemeDarkBlue,
  type ColDef,
  type GridReadyEvent,
  type RowClickedEvent,
  type RowDoubleClickedEvent,
  type SelectionChangedEvent,
  type GridApi,
  type IDatasource,
  type IGetRowsParams,
  type SortModelItem,
  type GridState,
  type FilterChangedEvent,
} from 'ag-grid-community'
import { SearchIcon, LinkIcon } from 'lucide-vue-next'
import { urlSearch, urlFilter, urlSort, sortText, filterText } from '@/lib/grid-url'
import { copyText } from '@/lib/clipboard'
import ExportMenu from './ExportMenu.vue'
import { getPath, enrichRows, MAX_EXPORT_ROWS, type ExportColumn, type ExportColumnChoice, type ExportData, type ExportEnricher, type ExportSource } from '@/lib/export'

ModuleRegistry.registerModules([AllCommunityModule, InfiniteRowModelModule])

const props = withDefaults(
  defineProps<{
    columnDefs: ColDef<TRow>[]
    rowData?: TRow[] | null | undefined
    loading?: boolean
    errorMessage?: string
    pagination?: boolean
    paginationPageSize?: number
    paginationPageSizeSelector?: number[] | boolean
    searchPlaceholder?: string
    rowSelection?: 'single' | 'multiple' | undefined
    getRowId?: (params: { data: TRow }) => string
    emptyMessage?: string
    hideToolbar?: boolean
    floatingFilters?: boolean
    /** For rows with two lines of text; the theme's height by default. */
    rowHeight?: number
    selectedRowId?: string | null
    deferRowClick?: boolean
    // Infinite-mode opt-in. When provided, the grid switches to row-model 'infinite'
    // and fetches blocks via this datasource. quickFilter becomes a controlled
    // input the parent reads via update:search to push WHERE clauses to the server.
    datasource?: IDatasource | null
    cacheBlockSize?: number
    maxBlocksInCache?: number
    search?: string
    totalRowsLabel?: string
    // Infinite mode only: enable column-header sort/filter so the parent's
    // datasource can read sortModel/filterModel from getRows params and push
    // them server-side. Ignored in client mode (always interactive there).
    serverSideControls?: boolean
    // CSV/JSON export button in the toolbar. Client mode exports the filtered +
    // sorted rows; infinite mode pages through the datasource (getRows is called
    // with `context: { export: true }` so parents can skip loading/total side effects).
    exportable?: boolean
    exportName?: string
    exportPageSize?: number
    exportTotal?: number
    // Shapes each row for the JSON export (e.g. drop view-model-only fields).
    exportJson?: (row: TRow) => unknown
    // Optional "Include connected items" export: per-row detail fetch + extra columns.
    exportEnrich?: ExportEnricher<TRow>
    // Keep search (?q=), column filters (?filter=) and sort (?sort=) in the
    // address bar, so the filtered table can be shared as a link. Infinite mode:
    // the parent owns the search and starts it from urlSearch(route.query).
    urlState?: boolean
  }>(),
  {
    pagination: true,
    paginationPageSize: 25,
    paginationPageSizeSelector: () => [10, 25, 50, 100],
    searchPlaceholder: 'Search…',
    emptyMessage: '<span style="color: #64748b">No rows to display</span>',
    rowSelection: undefined,
    getRowId: undefined,
    floatingFilters: true,
    selectedRowId: null,
    datasource: null,
    cacheBlockSize: 100,
    maxBlocksInCache: 10,
    search: '',
    totalRowsLabel: '',
    serverSideControls: false,
    exportable: true,
    exportName: 'export',
    exportPageSize: 100,
    exportTotal: undefined,
    exportJson: undefined,
    exportEnrich: undefined,
    urlState: false,
  },
)

const emit = defineEmits<{
  rowClick: [row: TRow]
  rowDoubleClick: [row: TRow]
  selectionChanged: [rows: TRow[]]
  filterChanged: [active: boolean]
  retry: []
  ready: [api: GridApi<TRow>]
  'update:search': [value: string]
}>()

const slots = useSlots()
const hasToolbarSlot = computed(() => !!slots.toolbar)
const route = useRoute(), router = useRouter()
const quickFilter = ref(props.urlState && !props.datasource ? urlSearch(route.query) : '')
const gridApi = ref<GridApi<TRow> | null>(null)

const optionalColumns = computed(() => props.columnDefs.filter((column) => column.hide && column.field))
function setColumnVisible(field: string, event: Event) {
  gridApi.value?.setColumnsVisible([field], (event.target as HTMLInputElement).checked)
}

// Search field is shared between client and infinite modes. In client mode it
// drives quickFilterText; in infinite mode it bubbles up via update:search so
// the parent can push it into Cypher params.
const searchValue = computed(() => (props.datasource ? props.search : quickFilter.value))

function onSearchInput(e: Event) {
  const v = (e.target as HTMLInputElement).value
  if (props.datasource) {
    emit('update:search', v)
  } else {
    quickFilter.value = v
  }
}

const theme = computed(() =>
  themeQuartz.withPart(colorSchemeDarkBlue).withParams({
    backgroundColor: '#0f172a',
    foregroundColor: '#e2e8f0',
    headerBackgroundColor: '#1e293b',
    headerTextColor: '#cbd5e1',
    chromeBackgroundColor: '#1e293b',
    borderColor: 'rgba(51, 65, 85, 0.6)',
    accentColor: '#6366f1',
    rowHoverColor: 'rgba(99, 102, 241, 0.08)',
    selectedRowBackgroundColor: 'rgba(99, 102, 241, 0.18)',
    fontFamily: 'inherit',
    fontSize: 13,
    rowHeight: 38,
    headerHeight: 38,
    cellHorizontalPadding: 12,
  }),
)

const mergedDefaults = computed<ColDef<TRow>>(() => {
  // Client mode always has sort/filter (operates on loaded rows). Infinite
  // (server-paged) mode only enables them when the parent opts in via
  // `serverSideControls` — AG Grid then forwards sortModel/filterModel into the
  // datasource's getRows params for the parent to push to the server. Without
  // opt-in we keep them off, since a datasource that ignores the model would
  // render dead header controls. Per-column opt-outs in columnDefs still win.
  const interactive = !props.datasource || props.serverSideControls
  return {
    sortable: interactive,
    resizable: true,
    filter: interactive,
    floatingFilter: interactive && props.floatingFilters,
    flex: 1,
    minWidth: 100,
  }
})

const rowCountText = computed(() => {
  if (props.datasource) return props.totalRowsLabel
  if (!props.rowData) return ''
  const total = props.rowData.length
  return total === 1 ? '1 row' : `${total} rows`
})

function onGridReady(e: GridReadyEvent<TRow>) {
  gridApi.value = e.api
  emit('ready', e.api)
  if (props.urlState) emit('filterChanged', eFilterActive(e.api))
  applySelection()
}

function onFilterChanged(e: FilterChangedEvent<TRow>) {
  emit('filterChanged', eFilterActive(e.api))
  writeUrl()
}

// ── Address bar state ─────────────────────────────────────────────────────
// Read once for the grid's initial state (applied before the first fetch);
// later changes are written back with replace, so they add no history entries.
// A link to the same page with other values (e.g. the menu entry) is applied.
const initialState = (() => {
  if (!props.urlState) return undefined
  const state: GridState = {}
  const filterModel = urlFilter(route.query)
  const sortModel = urlSort(route.query)
  if (filterModel) state.filter = { filterModel }
  if (sortModel.length) state.sort = { sortModel }
  return state
})()

function currentSort(api: GridApi<TRow>): SortModelItem[] {
  return api.getColumnState().filter((c) => c.sort).map((c) => ({ colId: c.colId, sort: c.sort as 'asc' | 'desc' }))
}

function gridState() {
  const api = gridApi.value
  return {
    q: searchValue.value.trim(),
    filter: api ? filterText(api.getFilterModel()) : filterText(urlFilter(route.query)),
    sort: api ? sortText(currentSort(api)) : sortText(urlSort(route.query)),
  }
}

const routeState = () => ({ q: urlSearch(route.query), filter: filterText(urlFilter(route.query)), sort: sortText(urlSort(route.query)) })
const same = (a: { q: string; filter: string; sort: string }, b: typeof a) => a.q === b.q && a.filter === b.filter && a.sort === b.sort
// What this grid last put in the address bar: seeing it come back is not a new link.
let written = routeState()

function writeUrl() {
  if (!props.urlState) return
  const state = gridState()
  if (same(state, routeState())) return
  written = state
  void router.replace({ query: { ...route.query, q: state.q || undefined, filter: state.filter || undefined, sort: state.sort || undefined } })
}

let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(searchValue, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(writeUrl, 400)
})

watch(
  () => [route.query.q, route.query.filter, route.query.sort],
  () => {
    const api = gridApi.value
    if (!props.urlState || !api || same(routeState(), written)) return
    written = routeState()
    const q = urlSearch(route.query)
    if (q !== searchValue.value.trim()) {
      clearTimeout(searchTimer)
      if (props.datasource) emit('update:search', q)
      else quickFilter.value = q
    }
    const filterModel = urlFilter(route.query)
    if (filterText(filterModel) !== filterText(api.getFilterModel())) api.setFilterModel(filterModel)
    const sortModel = urlSort(route.query)
    if (sortText(sortModel) !== sortText(currentSort(api))) {
      api.applyColumnState({ state: sortModel.map((s) => ({ colId: s.colId, sort: s.sort })), defaultState: { sort: null } })
    }
  },
)

const copied = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | undefined
async function copyLink() {
  clearTimeout(searchTimer)
  writeUrl()
  const state = gridState()
  const target = router.resolve({ query: { ...route.query, q: state.q || undefined, filter: state.filter || undefined, sort: state.sort || undefined } })
  copied.value = await copyText(new URL(target.href, window.location.origin).href)
  clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => (copied.value = false), 1800)
}

let rowClickTimer: ReturnType<typeof setTimeout> | undefined
function isInteractiveTarget(e: Event | null | undefined) {
  return e?.target instanceof Element && !!e.target.closest('a, button, input, select, [role="button"]')
}
function onRowClicked(e: RowClickedEvent<TRow>) {
  if (!e.data || isInteractiveTarget(e.event)) return
  if (!props.deferRowClick) { emit('rowClick', e.data); return }
  clearTimeout(rowClickTimer)
  const row = e.data
  rowClickTimer = setTimeout(() => emit('rowClick', row), 280)
}

function onRowDoubleClicked(e: RowDoubleClickedEvent<TRow>) {
  clearTimeout(rowClickTimer)
  if (e.data && !isInteractiveTarget(e.event)) emit('rowDoubleClick', e.data)
}

onBeforeUnmount(() => {
  clearTimeout(rowClickTimer)
  clearTimeout(searchTimer)
  clearTimeout(copiedTimer)
})

function onSelectionChanged(e: SelectionChangedEvent<TRow>) {
  emit('selectionChanged', e.api.getSelectedRows() as TRow[])
}

function eFilterActive(api: GridApi<TRow>) { return Object.keys(api.getFilterModel()).length > 0 }

function applySelection() {
  if (!gridApi.value || !props.selectedRowId || !props.getRowId) return
  const node = gridApi.value.getRowNode(props.selectedRowId)
  if (node) {
    gridApi.value.deselectAll()
    node.setSelected(true)
    gridApi.value.ensureNodeVisible(node, 'middle')
  }
}

// ── Export ────────────────────────────────────────────────────────────────
// CSV columns default to what the user sees (displayed columns, in display
// order). The export menu's column picker also offers hidden grid columns and
// raw row fields that no column shows (ids like app_id / object_id, tenant…).
// A colDef can opt in by default with `context: { exportDefault: true }`.
type ExportCandidate = ExportColumn<TRow> & ExportColumnChoice

function gridColumnCandidates(api: GridApi<TRow>): ExportCandidate[] {
  const cols: ExportCandidate[] = []
  for (const column of api.getAllGridColumns()) {
    const def = column.getColDef()
    const field = def.field as string | undefined
    const label = def.headerName ?? field ?? ''
    const base = { id: `col:${column.getColId()}`, label, header: label, group: 'table' as const, default: column.isVisible() || def.context?.exportDefault === true }
    if (field) cols.push({ ...base, value: (row) => getPath(row, field) })
    else if (typeof def.valueGetter === 'function') {
      const getter = def.valueGetter
      cols.push({
        ...base,
        value: (row) => {
          try {
            return getter({ data: row, colDef: def, column, api, node: null, context: undefined, getValue: (f: string) => getPath(row, f) } as any)
          } catch {
            return ''
          }
        },
      })
    }
  }
  return cols
}

function sampleRows(api: GridApi<TRow>): TRow[] {
  if (!props.datasource) return (props.rowData ?? []).slice(0, 50)
  const rows: TRow[] = []
  for (let i = 0; i < Math.min(api.getDisplayedRowCount(), 50); i++) {
    const data = api.getDisplayedRowAtIndex(i)?.data
    if (data) rows.push(data)
  }
  return rows
}

function exportCandidates(api: GridApi<TRow>): ExportCandidate[] {
  const cols = gridColumnCandidates(api)
  const covered = new Set(api.getAllGridColumns().map((c) => c.getColDef().field).filter(Boolean) as string[])
  const seen = new Set<string>()
  for (const row of sampleRows(api)) {
    for (const key of Object.keys(row ?? {})) {
      if (covered.has(key) || seen.has(key)) continue
      seen.add(key)
      cols.push({ id: `field:${key}`, label: key, header: key, group: 'field', default: false, value: (r) => r?.[key] })
    }
  }
  return cols
}

const exportColumnChoices = (): ExportColumnChoice[] =>
  gridApi.value ? exportCandidates(gridApi.value).map(({ id, label, default: d, group }) => ({ id, label, default: d, group })) : []

function exportColumns(api: GridApi<TRow>, selected?: string[]): ExportColumn<TRow>[] {
  const all = exportCandidates(api)
  if (!selected) return all.filter((c) => c.default)
  const byId = new Map(all.map((c) => [c.id, c]))
  return selected.map((id) => byId.get(id)).filter(Boolean) as ExportColumn<TRow>[]
}

function fetchBlock(ds: IDatasource, startRow: number, endRow: number, sortModel: SortModelItem[], filterModel: any) {
  return new Promise<{ rows: TRow[]; lastRow?: number }>((resolve, reject) => {
    ds.getRows({
      startRow,
      endRow,
      sortModel,
      filterModel,
      context: { export: true },
      successCallback: (rows: any[], lastRow?: number) => resolve({ rows: rows as TRow[], lastRow }),
      failCallback: () => reject(new Error('Failed to fetch rows for export')),
    } as IGetRowsParams)
  })
}

const exportSource: ExportSource<TRow> = async (ctx) => {
  const base = await collectRows(ctx)
  if (ctx.options.enrich && props.exportEnrich && base.rows.length && !ctx.signal.aborted) {
    return enrichRows(base, props.exportEnrich, ctx)
  }
  return base
}

async function collectRows({ signal, progress, options }: Parameters<ExportSource<TRow>>[0]): Promise<ExportData<TRow>> {
  const api = gridApi.value
  if (!api) return { rows: [] }
  const columns = exportColumns(api, options.columns)
  const shape = (rows: TRow[]) => ({ rows, columns, json: props.exportJson ? rows.map(props.exportJson) : rows })

  if (!props.datasource) {
    const rows: TRow[] = []
    api.forEachNodeAfterFilterAndSort((node) => { if (node.data) rows.push(node.data) })
    return shape(rows)
  }

  const ds = props.datasource
  const sortModel: SortModelItem[] = api
    .getColumnState()
    .filter((c) => c.sort)
    .sort((a, b) => (a.sortIndex ?? 0) - (b.sortIndex ?? 0))
    .map((c) => ({ colId: c.colId, sort: c.sort as 'asc' | 'desc' }))
  const filterModel = api.getFilterModel()
  const size = props.exportPageSize
  const parallel = 4
  const rows: TRow[] = []
  let total = props.exportTotal
  let done = false
  let block = 0
  while (!done && !signal.aborted && rows.length < MAX_EXPORT_ROWS) {
    const starts = Array.from({ length: parallel }, (_, i) => (block + i) * size).filter((s) => s < MAX_EXPORT_ROWS && (total == null || s < total))
    if (!starts.length) break
    const results = await Promise.all(starts.map((s) => fetchBlock(ds, s, s + size, sortModel, filterModel)))
    for (const r of results) {
      rows.push(...r.rows)
      if (r.lastRow != null) total = r.lastRow
      if (r.rows.length < size) { done = true; break }
    }
    block += starts.length
    progress({ rows: rows.length, total: total != null ? Math.min(total, MAX_EXPORT_ROWS) : undefined, phase: 'Rows' })
  }
  const truncated = !done && rows.length >= MAX_EXPORT_ROWS && (total == null || total > MAX_EXPORT_ROWS)
  return { ...shape(rows.slice(0, MAX_EXPORT_ROWS)), truncated }
}

watch(() => props.selectedRowId, applySelection)
watch(() => props.rowData, () => applySelection(), { flush: 'post' })
</script>

<style>
.ag-theme-unhiro {
  --ag-font-family: inherit;
}
.ag-theme-unhiro .ag-row-selected::before {
  background: rgba(99, 102, 241, 0.18) !important;
}
</style>
