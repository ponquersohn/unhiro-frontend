<template>
  <div class="flex h-full min-h-0 gap-4 relative">
    <div class="flex-1 min-w-0 card !p-3 overflow-hidden">
      <DataGrid
        :column-defs="filterableColumns"
        server-side-controls
        url-state
        :floating-filters="showColumnFilters"
        :datasource="datasource"
        :loading="loading"
        :error-message="tableError"
        defer-row-click
        :get-row-id="getRowId"
        row-selection="single"
        :selected-row-id="selectedId"
        :search="search"
        :search-placeholder="searchPlaceholder"
        :total-rows-label="totalLabel"
        :export-name="entityKind ? entityKinds[entityKind].plural : exportName"
        :export-total="total"
        :export-enrich="entityKind ? inventoryEnrichers[entityKind] : undefined"
        @row-click="onRowClick"
        @row-double-click="openDetails"
        @filter-changed="hasColumnFilters = $event"
        @retry="retryTable"
        @ready="gridApi = $event"
        @update:search="search = $event"
      >
        <template #toolbar>
          <slot name="toolbar" />
          <button type="button" class="toolbar-action" :aria-pressed="showColumnFilters" @click="showColumnFilters = !showColumnFilters">{{ showColumnFilters ? 'Hide column filters' : 'Column filters' }}{{ hasColumnFilters ? ' · active' : '' }}</button>
          <button v-if="search || hasColumnFilters" type="button" class="toolbar-action shrink-0" @click="clearFilters">Clear filters</button>
        </template>
      </DataGrid>
    </div>

    <Transition name="panel">
      <aside v-if="selected" class="absolute inset-0 z-20 card !p-0 flex flex-col overflow-hidden shadow-2xl lg:static lg:w-[380px] lg:shrink-0">
        <div class="px-4 py-3 border-b border-slate-700/60 flex items-start justify-between gap-3">
          <h3 class="text-sm font-semibold text-slate-100 truncate flex-1" :title="drawerTitle">{{ drawerTitle }}</h3>
          <div class="flex items-center gap-2 shrink-0">
            <button class="icon-action" type="button" aria-label="Close details" title="Close" @click="close">
              <XIcon class="w-4 h-4" />
            </button>
          </div>
        </div>
        <div class="flex-1 overflow-y-auto px-4 py-4">
          <AppSpinner v-if="detailLoading" />
          <div v-else-if="detailError" class="empty-state">Could not load preview. <button class="toolbar-action mt-3" @click="retryDetail">Retry</button></div>
          <template v-else>
            <EntityTags v-if="tagTarget" :key="`${tagTarget.kind}:${tagTarget.platformId}:${tagTarget.id}`" class="mb-5" :kind="tagTarget.kind" :id="tagTarget.id" :platform-id="tagTarget.platformId" @changed="onTagsChanged" />
            <slot name="detail" :row="selected" :detail="detail" />
          </template>
        </div>
        <div v-if="selectedHref" class="px-4 py-3 border-t border-slate-700/60 flex items-center gap-2">
          <RouterLink :to="selectedHref" class="flex-1 toolbar-action justify-center">
            Open full details
          </RouterLink>
          <a
            v-if="portalUrl"
            :href="portalUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-sky-200 border border-sky-800/60 hover:bg-sky-900/20 transition-colors"
          >
            <CloudIcon class="w-3.5 h-3.5" /> Azure portal
          </a>
        </div>
      </aside>
    </Transition>
  </div>
</template>

<script setup lang="ts" generic="TRow extends Record<string, any>">
import { ref, computed, watch, h, defineComponent, onBeforeUnmount, type PropType } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { XIcon, CloudIcon } from 'lucide-vue-next'
import type { ColDef, IDatasource, IGetRowsParams, GridApi } from 'ag-grid-community'
import type { PaginatedResponse } from '@/lib/api'
import { entityHref, entityKinds, type EntityKind, type EntityRef } from '@/lib/entities'
import { azurePortalUrl } from '@/lib/azure-portal'
import { inventoryEnrichers } from '@/lib/export-enrich'
import { urlSearch, urlFilter } from '@/lib/grid-url'
import { useInventoryPlatforms, useInventorySource } from '@/lib/inventory-source'
import DataGrid from '@/components/ui/DataGrid.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import EntityTags from '@/components/tags/EntityTags.vue'
import { TagsCell, isTagKind } from '@/components/tags/tags'
import TagSetFilter from '@/components/tags/TagSetFilter.vue'
import TagSetFloatingFilter from '@/components/tags/TagSetFloatingFilter.vue'

// `detail` is intentionally `any` — each view fetches its own typed detail and
// reads known fields off it in the slot.
const props = defineProps<{
  entityKind?: EntityKind
  /** For lists that mix kinds: the object a row stands for. */
  rowEntity?: (row: TRow) => EntityRef
  exportName?: string
  columnDefs: ColDef<TRow>[]
  rowId: (row: TRow) => string
  fetchPage: (params: { page: number; page_size: number; search?: string; filter_model?: string; sort?: string; sort_order?: 'asc' | 'desc' }) => Promise<PaginatedResponse<TRow>>
  fetchDetail?: (row: TRow) => Promise<any>
  searchPlaceholder?: string
  detailTitle?: (row: TRow) => string
  filters?: Record<string, unknown>
  /** Show the Tags column for rows of a kind not given by `entityKind` (Azure). */
  tagged?: boolean
}>()
const router = useRouter()

const source = useInventorySource()
const { forInventory, nameOf } = useInventoryPlatforms()
const route = useRoute()
const sources = computed(() => forInventory(route.path))

const refOf = (row: TRow) => props.rowEntity?.(row)
const hrefFor = (row: TRow) => refOf(row) ? entityHref(refOf(row)!.kind, refOf(row)!.id, refOf(row)!.platform_id) : props.entityKind ? entityHref(props.entityKind, props.rowId(row), row.source_platform_id) : ''

const numericFields = new Set(['permission_count', 'owner_count', 'active_credential_count', 'expired_credential_count', 'app_count', 'unclassified_permission_count', 'unclassified_edge_count', 'app_permission_count', 'delegated_permission_count', 'azure_access_count'])

// First column keeps its own renderer. Rows open a preview on click and full
// details on double-click.
// Source column (tenant name) after the primary column — only when there is
// more than one source to tell apart. Permissions are a global catalog with no
// source on the row, so they never get one.
const sourceColumn: ColDef<TRow> = {
  headerName: 'Source',
  field: 'source_platform_id' as any,
  width: 140,
  sortable: false,
  filter: false,
  cellClass: 'text-slate-400',
  valueFormatter: (p) => nameOf(p.value as number | null),
}

const tagsColumn: ColDef<TRow> = {
  headerName: 'Tags',
  field: 'unhiro_tags' as any,
  width: 230,
  sortable: false,
  cellRenderer: TagsCell,
  filter: TagSetFilter,
  floatingFilterComponent: TagSetFloatingFilter,
  headerTooltip: 'Filter: has any, all or none of the tags you pick',
  valueFormatter: (p) => ((p.value as string[] | undefined) ?? []).join(' '),
  context: { exportDefault: true },
}

const filterableColumns = computed<ColDef<TRow>[]>(() => {
  const columns = props.columnDefs.map((column, index) => {
    const original = column.cellRenderer
    const isNumeric = numericFields.has(String(column.field)) || column.filter === 'agNumberColumnFilter'
    const isBoolean = column.context?.boolean === true
    return {
      ...column,
      ...((props.entityKind || props.rowEntity) && index === 0
        ? {
            cellRenderer: defineComponent({
              props: { params: { type: Object as PropType<{ data?: TRow; value?: string }>, required: true } },
              setup(p) {
                return () => {
                  const row = p.params.data
                  if (!row) return null
                  return h('div', { class: 'flex items-center gap-2 min-w-0 w-full h-full group' }, [
                    h('div', { class: 'min-w-0 flex-1' }, [
                      original ? h(original as any, { params: p.params }) : h('span', { class: 'block truncate text-slate-200' }, p.params.value || props.rowId(row)),
                    ]),
                  ])
                }
              },
            }),
          }
        : {}),
      filter: column.filter === false ? false : isNumeric ? 'agNumberColumnFilter' : 'agTextColumnFilter',
      filterParams: {
        maxNumConditions: 1,
        debounceMs: 250,
        filterOptions: isNumeric
          ? ['equals', 'notEqual', 'lessThan', 'lessThanOrEqual', 'greaterThan', 'greaterThanOrEqual', 'blank', 'notBlank']
          : column.field === 'account_enabled' || isBoolean
            ? ['equals']
            : ['contains', 'equals', 'startsWith', 'endsWith', 'blank', 'notBlank'],
      },
      ...(column.field === 'account_enabled' ? { headerTooltip: 'Filter using true (enabled) or false (disabled)' } : isBoolean ? { headerTooltip: 'Filter using true or false' } : {}),
    } as ColDef<TRow>
  })
  if (props.entityKind && props.entityKind !== 'permissions' && sources.value.length > 1) columns.splice(1, 0, sourceColumn)
  if (props.tagged || isTagKind(props.entityKind)) {
    // Suggest the tags of this kind of object.
    columns.push({ ...tagsColumn, filterParams: { kind: isTagKind(props.entityKind) ? props.entityKind : 'azure' } })
  }
  return columns
})

watch(source, () => close())
// Started from the link (?q=, ?filter=), so a shared table opens as it was.
const search = ref(urlSearch(route.query))
const showColumnFilters = ref(!!urlFilter(route.query))
const hasColumnFilters = ref(false)
const debouncedSearch = ref(search.value.trim())
const loading = ref(false)
const tableError = ref('')
const total = ref(0)
const gridApi = ref<GridApi<TRow> | null>(null)
const getRowId = (params: { data: TRow }) => props.rowId(params.data)
const totalLabel = computed(() => `${total.value.toLocaleString()} rows`)

let debounce: ReturnType<typeof setTimeout> | undefined
watch(search, (value) => {
  clearTimeout(debounce)
  debounce = setTimeout(() => (debouncedSearch.value = value.trim()), 200)
})

let generation = 0
const datasource = computed<IDatasource>(() => {
  const request = ++generation
  const currentSearch = debouncedSearch.value
  const currentFilters = { ...props.filters, ...(props.entityKind ? {platform_id: source.value} : {}) }
  return {
    getRows: async (params: IGetRowsParams) => {
      // Export paging (DataGrid) shouldn't flash the overlay or touch the row count.
      const background = params.context?.export === true
      if (!background && params.startRow === 0) loading.value = true
      if (!background) tableError.value = ''
      try {
        const size = params.endRow - params.startRow
        const page = Math.floor(params.startRow / size) + 1
        const res = await props.fetchPage({
          page,
          page_size: size,
          search: currentSearch || undefined,
          ...currentFilters,
          filter_model: JSON.stringify(params.filterModel || {}),
          sort: params.sortModel[0]?.colId,
          sort_order: params.sortModel[0]?.sort,
        })
        if (!background && request === generation) total.value = res.total
        params.successCallback(res.items, res.total)
      } catch {
        if (!background && request === generation) tableError.value = 'Could not load inventory rows.'
        params.failCallback()
      } finally {
        if (!background && request === generation) loading.value = false
      }
    },
  }
})

function clearFilters() {
  search.value = ''
  debouncedSearch.value = ''
  gridApi.value?.setFilterModel(null)
}
function retryTable() {
  tableError.value = ''
  gridApi.value?.refreshInfiniteCache()
}
function openDetails(row: TRow) {
  const href = hrefFor(row)
  if (href) router.push(href)
}

// ── Selection / drawer ──
const selected = ref<TRow | null>(null)
const selectedId = computed(() => (selected.value ? props.rowId(selected.value) : null))
const detail = ref<any>(null)
const detailLoading = ref(false)
const detailError = ref(false)

const drawerTitle = computed(() => (selected.value ? props.detailTitle?.(selected.value) ?? props.rowId(selected.value) : ''))
const selectedHref = computed(() => (selected.value ? hrefFor(selected.value) : '#'))
const portalUrl = computed(() => {
  const entity = selected.value && refOf(selected.value)
  if (entity) return azurePortalUrl(entity.kind, { ...entity.properties, ...(detail.value?.entity?.properties ?? {}) }, entity.id)
  return selected.value && props.entityKind ? azurePortalUrl(props.entityKind, { ...selected.value, ...(detail.value ?? {}) }, props.rowId(selected.value)) : null
})

let detailVersion = 0
function onRowClick(row: TRow) {
  selected.value = row
  detail.value = null
  detailError.value = false
  if (!props.fetchDetail) return
  detailLoading.value = true
  const request = ++detailVersion
  props
    .fetchDetail(row)
    .then((d) => { if (request === detailVersion) detail.value = d })
    .catch(() => { if (request === detailVersion) { detail.value = null; detailError.value = true } })
    .finally(() => { if (request === detailVersion) detailLoading.value = false })
}
const tagTarget = computed(() => {
  const row = selected.value
  if (!row) return null
  const entity = refOf(row)
  if (entity) return isTagKind(entity.kind) ? { kind: entity.kind, id: entity.id, platformId: entity.platform_id ?? null } : null
  return isTagKind(props.entityKind) ? { kind: props.entityKind, id: props.rowId(row), platformId: (row.source_platform_id as number | null) ?? null } : null
})
// Show a change in the row at once; the grid's cache is refreshed on the next page load.
function onTagsChanged(tags: string[]) {
  const row = selected.value
  if (!row) return
  const node = gridApi.value?.getRowNode(props.rowId(row))
  if (node?.data) node.setData({ ...node.data, unhiro_tags: tags })
}
function retryDetail() {
  if (selected.value) onRowClick(selected.value as TRow)
}

function close() {
  detailVersion++
  detailLoading.value = false
  selected.value = null
  detail.value = null
  detailError.value = false
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') close()
}
window.addEventListener('keydown', onKey)

onBeforeUnmount(() => {
  clearTimeout(debounce)
  window.removeEventListener('keydown', onKey)
})
</script>

<style scoped>
.panel-enter-active,
.panel-leave-active {
  transition: transform 0.2s ease, opacity 0.2s ease;
}
.panel-enter-from,
.panel-leave-to {
  transform: translateX(20px);
  opacity: 0;
}
</style>
