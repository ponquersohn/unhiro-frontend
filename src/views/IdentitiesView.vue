<template>
  <div class="relative flex h-full min-h-0 flex-col gap-4 lg:flex-row">
    <!-- Filter rail -->
    <aside class="w-full max-h-44 shrink-0 flex flex-col gap-4 overflow-y-auto pr-1 lg:w-56 lg:max-h-none">
      <div class="flex items-center justify-between mb-1">
        <h2 class="text-xs font-semibold uppercase tracking-wide text-slate-500">Filters</h2>
        <button
          v-if="hasActiveFilters"
          class="text-xs text-brand-400 hover:text-brand-300"
          @click="clearFilters"
        >
          clear
        </button>
      </div>

      <!-- Persona kind (person vs workload) -->
      <FilterGroup label="Persona kind">
        <FilterCheckbox
          v-for="k in KIND_OPTIONS"
          :key="k.value"
          v-model="selectedKinds"
          :value="k.value"
        >
          <span class="text-sm">{{ k.label }}</span>
        </FilterCheckbox>
      </FilterGroup>

      <!-- Risk level -->
      <FilterGroup label="Risk level">
        <FilterCheckbox
          v-for="level in riskLevels"
          :key="level"
          v-model="selectedRiskLevels"
          :value="level"
        >
          <span :class="riskDotClass(level)" class="w-2 h-2 rounded-full inline-block mr-2" />
          <span class="capitalize">{{ level }}</span>
        </FilterCheckbox>
      </FilterGroup>
    </aside>

    <!-- Center: grid -->
    <div class="flex-1 min-w-0 flex flex-col gap-3">
      <div class="flex items-center justify-between shrink-0">
        <div><h1 class="page-title">Identity browser</h1><p class="page-subtitle">People and workloads across connected sources</p></div>
        <div class="flex items-center gap-2">
          <AppButton size="sm" :loading="loading" @click="refresh">
            <RefreshCwIcon class="w-3.5 h-3.5" />
            Refresh
          </AppButton>
        </div>
      </div>

      <!-- Grid -->
      <div class="flex-1 min-h-0 card !p-0 overflow-hidden">
        <DataGrid
          :column-defs="columnDefs"
          :datasource="datasource"
          :loading="loading"
          :error-message="tableError"
          defer-row-click
          :get-row-id="getRowId"
          row-selection="single"
          :selected-row-id="selectedId"
          :search="search"
          :server-side-controls="true"
          url-state
          :floating-filters="showColumnFilters"
          export-name="identities"
          :export-page-size="500"
          :export-json="identityExportJson"
          :export-enrich="identityEnricher"
          search-placeholder="Search personas, identities, IDs…"
          @row-click="onRowClick"
          @row-double-click="openRowDetails"
          @filter-changed="hasColumnFilters = $event"
          @retry="refresh"
          @ready="onGridReady"
          @update:search="search = $event"
        ><template #toolbar><button type="button" class="toolbar-action" :aria-pressed="showColumnFilters" @click="showColumnFilters = !showColumnFilters">{{ showColumnFilters ? 'Hide column filters' : 'Column filters' }}{{ hasColumnFilters ? ' · active' : '' }}</button></template></DataGrid>
      </div>
    </div>

    <!-- Inline detail panel (sits beside the grid) -->
    <Transition name="panel">
      <aside
        v-if="selected"
        class="absolute inset-0 z-20 card !p-0 flex flex-col overflow-hidden shadow-2xl lg:static lg:w-[380px] lg:shrink-0"
      >
        <!-- Header -->
        <div class="px-4 py-3 border-b border-slate-700/60 flex items-start justify-between gap-3">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2 mb-1 flex-wrap">
              <span
                :class="[
                  'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
                  kindBadgeClass(selected.kind),
                ]"
              >
                {{ kindLabel(selected.kind) }}
              </span>
              <AppBadge :variant="riskVariant(selected.risk_level)" size="sm">
                {{ selected.risk_level || 'unscored' }}
              </AppBadge>
              <span class="text-xs text-slate-500 font-mono">score {{ selected.risk_score ?? 0 }}</span>
            </div>
            <h3 class="text-sm font-semibold text-slate-100 truncate" :title="selected.display_name || selected.id">
              {{ selected.display_name || selected.id }}
            </h3>
            <p class="text-xs text-slate-500 font-mono truncate" :title="selected.id">{{ selected.id }}</p>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <RouterLink
              class="icon-action"
              aria-label="Explore in graph"
              title="Explore in graph"
              :to="exploreLocation('personas', selected.id)"
            >
              <NetworkIcon class="w-4 h-4" />
            </RouterLink>
            <button class="icon-action" type="button" aria-label="Close details" @click="selected = null">
              <XIcon class="w-4 h-4" />
            </button>
          </div>
        </div>

        <!-- Body -->
        <div class="flex-1 overflow-y-auto px-4 py-4">
          <IdentityDetailContent
            :row="selected"
            :findings-loading="findingsLoading"
            :details-loading="detailsLoading"
          />
        </div>

        <div class="px-4 py-3 border-t border-slate-700/60 flex items-center gap-2">
          <RouterLink :to="detailRoute" class="flex-1 toolbar-action justify-center">Open full details</RouterLink>
          <a
            v-if="portalUrl"
            :href="portalUrl"
            target="_blank"
            rel="noopener noreferrer"
            title="Open in Azure portal"
            class="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs text-sky-200 hover:bg-sky-900/20 border border-sky-800/60 transition-colors"
          >
            <CloudIcon class="w-4 h-4" /> Portal
          </a>
        </div>
      </aside>
    </Transition>

  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch, h, defineComponent, type PropType } from 'vue'
import { entityHref } from '@/lib/entities'
import { personaPortalUrl } from '@/lib/azure-portal'
import { identityEnricher } from '@/lib/export-enrich'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { urlSearch, urlFilter } from '@/lib/grid-url'
import {
  RefreshCwIcon,
  XIcon,
  NetworkIcon,
  CloudIcon,
} from 'lucide-vue-next'
import type { ColDef, IDatasource, IGetRowsParams, GridApi } from 'ag-grid-community'
import {
  identitiesApi,
  riskApi,
  type IdentityKind as ApiIdentityKind,
  type RiskFinding,
} from '@/lib/api'
import { riskVariant, riskPillClass, riskDotClass } from '@/lib/risk'
import {
  rowFromSummary,
  loadDetails,
  kindLabel,
  kindBadgeClass,
  type IdentityKind,
  type IdentityRow,
} from '@/lib/identity'
import AppButton from '@/components/ui/AppButton.vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import DataGrid from '@/components/ui/DataGrid.vue'
import IdentityDetailContent from '@/components/identity/IdentityDetailContent.vue'
import { exploreLocation } from '@/lib/entities'

const router = useRouter()
const route = useRoute()
const showColumnFilters = ref(!!urlFilter(route.query))
const hasColumnFilters = ref(false)
const tableError = ref('')

// ── Data ──────────────────────────────────────────────────────────────────
// Rows come from /api/v1/identities — `:Persona` anchors with kind:
//   'person'   — keyed by UPN/email; rolls up EntraIDUser identities.
//   'workload' — keyed by app_id; rolls up EntraIDServicePrincipal identities
//                across tenants plus the EntraIDAppRegistration definition
//                (surfaced as `registration` in the detail payload).
// Row/detail view-model types + builders live in `@/lib/identity` so the
// dedicated detail page (IdentityDetailView) shares them verbatim.

// ── Filters ───────────────────────────────────────────────────────────────
const riskLevels = ['critical', 'high', 'medium', 'low', 'none'] as const
const KIND_OPTIONS: { value: IdentityKind; label: string }[] = [
  { value: 'workload', label: 'Workload' },
  { value: 'person', label: 'Person' },
]
const ALL_KINDS = KIND_OPTIONS.map((k) => k.value)
// The rail is kept in the address bar (?kinds=, ?levels=; the table's own
// search, filters and sort are kept by DataGrid), so a filtered list can be shared.
const listFrom = (value: unknown, allowed: readonly string[]) =>
  typeof value === 'string' ? value.split(',').filter((v) => allowed.includes(v)) : []
const kindsFromUrl = () => {
  const kinds = listFrom(route.query.kinds, ALL_KINDS)
  return kinds.length ? kinds : [...ALL_KINDS]
}
const selectedKinds = ref<string[]>(kindsFromUrl())
const selectedRiskLevels = ref<string[]>(listFrom(route.query.levels, riskLevels))
const search = ref(urlSearch(route.query))
const railQuery = () => ({
  kinds: selectedKinds.value.length && selectedKinds.value.length < ALL_KINDS.length ? selectedKinds.value.join(',') : undefined,
  levels: selectedRiskLevels.value.length ? selectedRiskLevels.value.join(',') : undefined,
})
watch([selectedKinds, selectedRiskLevels], () => {
  const next = railQuery()
  if ((route.query.kinds || undefined) !== next.kinds || (route.query.levels || undefined) !== next.levels) {
    void router.replace({ query: { ...route.query, ...next } })
  }
}, { deep: true })
// A link to this page with another rail (e.g. the menu entry) is applied.
watch(() => [route.query.kinds, route.query.levels], () => {
  const next = railQuery()
  if ((route.query.kinds || undefined) === next.kinds && (route.query.levels || undefined) === next.levels) return
  selectedKinds.value = kindsFromUrl()
  selectedRiskLevels.value = listFrom(route.query.levels, riskLevels)
})

// Debounced left-rail filter state — only this triggers a datasource swap.
// The AG Grid column sort/filter ride along separately via getRows params (see
// makeDatasource); AG Grid auto-refetches block 1 whenever the header changes.
const debouncedFilters = ref({
  kinds: selectedKinds.value as string[],
  risk_levels: selectedRiskLevels.value as string[],
  search: search.value.trim().toLowerCase(),
})
let debounceHandle: ReturnType<typeof setTimeout> | null = null
function scheduleFilterUpdate() {
  if (debounceHandle) clearTimeout(debounceHandle)
  debounceHandle = setTimeout(() => {
    debouncedFilters.value = {
      kinds: [...selectedKinds.value],
      risk_levels: [...selectedRiskLevels.value],
      search: search.value.trim().toLowerCase(),
    }
  }, 150)
}
watch([selectedKinds, selectedRiskLevels, search], scheduleFilterUpdate, { deep: true })

function railParamsFor(filters: typeof debouncedFilters.value) {
  return {
    kinds: filters.kinds.length ? (filters.kinds as ApiIdentityKind[]) : null,
    risk_levels: filters.risk_levels.length ? filters.risk_levels : null,
    search: filters.search || null,
  }
}

const hasActiveFilters = computed(
  () =>
    selectedKinds.value.length !== ALL_KINDS.length ||
    selectedRiskLevels.value.length > 0 ||
    search.value.trim().length > 0,
)

function clearFilters() {
  selectedKinds.value = [...ALL_KINDS]
  selectedRiskLevels.value = []
  search.value = ''
}

// ── Column sort/filter translation (AG Grid model → backend params) ────────
// AG Grid's infinite row model hands the active sortModel/filterModel to every
// getRows call; we translate them into the list endpoint's column params.
const SORTABLE_FIELDS = new Set(['display_name', 'kind', 'risk_level', 'risk_score', 'direct_risk_level', 'inherited_risk_level', 'exposure_risk_level', 'risk_coverage', 'data_blast_radius_level'])

function sortParams(sortModel: IGetRowsParams['sortModel']) {
  const s = (sortModel ?? []).find((m) => SORTABLE_FIELDS.has(m.colId))
  if (!s) return {}
  return { sort_by: s.colId as 'display_name' | 'kind' | 'risk_level' | 'risk_score' | 'direct_risk_level' | 'inherited_risk_level' | 'exposure_risk_level' | 'risk_coverage' | 'data_blast_radius_level', sort_dir: s.sort as 'asc' | 'desc' }
}

function filterParams(filterModel: Record<string, any> | undefined) {
  const fm = filterModel ?? {}
  const out: Record<string, unknown> = {}
  // Text columns → substring params. AG Grid text filter model: { filter: '...' }.
  if (fm.display_name?.filter) out.name = String(fm.display_name.filter)
  if (fm.kind?.filter) out.kind = String(fm.kind.filter)
  if (fm.direct_risk_level?.filter) out.direct_risk_level = String(fm.direct_risk_level.filter)
  if (fm.inherited_risk_level?.filter) out.inherited_risk_level = String(fm.inherited_risk_level.filter)
  if (fm.exposure_risk_level?.filter) out.exposure_risk_level = String(fm.exposure_risk_level.filter)
  if (fm.risk_coverage?.filter) out.risk_coverage = String(fm.risk_coverage.filter)
  if (fm.data_blast_radius_level?.filter) out.data_blast_radius_level = String(fm.data_blast_radius_level.filter)
  if (fm.risk_level?.filter) out.risk_level = String(fm.risk_level.filter)
  // Score number column → range. AG Grid number model: { type, filter, filterTo }.
  const sc = fm.risk_score
  if (sc) {
    const n = typeof sc.filter === 'number' ? sc.filter : Number(sc.filter)
    const to = typeof sc.filterTo === 'number' ? sc.filterTo : Number(sc.filterTo)
    switch (sc.type) {
      case 'equals': out.score_min = n; out.score_max = n; break
      case 'greaterThan': case 'greaterThanOrEqual': out.score_min = n; break
      case 'lessThan': case 'lessThanOrEqual': out.score_max = n; break
      case 'inRange': out.score_min = n; out.score_max = to; break
    }
  }
  return out
}

// ── Datasource (server-paged, infinite scroll) ────────────────────────────
const gridApi = ref<GridApi<IdentityRow> | null>(null)
const loading = ref(false)

function makeDatasource(filters: typeof debouncedFilters.value): IDatasource {
  return {
    getRows: async (params: IGetRowsParams) => {
      // Export paging (DataGrid) shouldn't flash the grid's loading overlay.
      const background = params.context?.export === true
      if (!background) { loading.value = true; tableError.value = '' }
      try {
        const limit = params.endRow - params.startRow
        const result = await identitiesApi.list({
          ...railParamsFor(filters),
          ...sortParams(params.sortModel),
          ...filterParams(params.filterModel),
          skip: params.startRow,
          limit,
        })
        const rows = result.items.map(rowFromSummary)
        // If we got fewer rows than asked, signal end-of-data.
        const lastRow = rows.length < limit ? params.startRow + rows.length : undefined
        params.successCallback(rows, lastRow)
      } catch {
        if (!background) tableError.value = 'Could not load identities.'
        params.failCallback()
      } finally {
        if (!background) loading.value = false
      }
    },
  }
}

const datasource = computed(() => makeDatasource(debouncedFilters.value))

// When rail-filter state changes, swap the datasource — AG Grid resets cache to
// block 1 (carrying the current column sort/filter into the new getRows calls).
watch(datasource, (ds) => {
  if (gridApi.value) gridApi.value.setGridOption('datasource', ds)
})

function onGridReady(api: GridApi<IdentityRow>) {
  gridApi.value = api
}

function refresh() {
  tableError.value = ''
  if (gridApi.value) {
    gridApi.value.setGridOption('datasource', makeDatasource(debouncedFilters.value))
  }
}

// ── Grid columns ──────────────────────────────────────────────────────────
const RiskCellRenderer = defineComponent({
  props: { params: { type: Object as PropType<{ value?: string }>, required: true } },
  setup(props) {
    return () => {
      const v = props.params.value || ''
      if (!v) return h('span', { class: 'text-slate-600' }, '—')
      return h(
        'span',
        {
          class: ['inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium capitalize', riskPillClass(v)],
        },
        v,
      )
    }
  },
})

const TagsCellRenderer = defineComponent({
  props: { params: { type: Object as PropType<{ value?: string[] }>, required: true } },
  setup(props) {
    return () => {
      const tags = props.params.value || []
      if (!tags.length) return h('span', { class: 'text-slate-600' }, '—')
      return h(
        'div',
        { class: 'flex items-center gap-1 flex-wrap' },
        tags.map((t) =>
          h(
            'span',
            {
              class: 'inline-flex items-center px-1.5 py-0.5 rounded text-xs font-mono bg-surface-100 text-slate-300',
            },
            t,
          ),
        ),
      )
    }
  },
})

const KIND_LABELS: Record<string, { text: string; cls: string }> = {
  workload: { text: 'Workload', cls: 'bg-purple-500/15 text-purple-300' },
  person: { text: 'Person', cls: 'bg-slate-700 text-slate-300' },
}

const KindCellRenderer = defineComponent({
  props: { params: { type: Object as PropType<{ value?: string }>, required: true } },
  setup(props) {
    return () => {
      const v = props.params.value || ''
      const meta = KIND_LABELS[v] || { text: v, cls: 'bg-slate-700 text-slate-300' }
      return h(
        'span',
        { class: ['inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium', meta.cls] },
        meta.text,
      )
    }
  },
})

// The server can only sort/filter the materialized Persona columns (display
// name, kind, risk level, risk score). The text filters map to backend substring
// matches, so we pin them to the single 'contains' option (no equals/startsWith,
// which the backend doesn't implement). Client-derived columns (Types/Platforms,
// built from each row's personas) get sortable:false + filter:false.
const CONTAINS_ONLY = { filterOptions: ['contains'], maxNumConditions: 1, buttons: ['reset'] }

const columnDefs: ColDef<IdentityRow>[] = [
  {
    headerName: 'Identity',
    field: 'display_name',
    colId: 'display_name',
    minWidth: 200,
    flex: 2,
    filter: 'agTextColumnFilter',
    filterParams: CONTAINS_ONLY,
    cellRenderer: defineComponent({
      props: { params: { type: Object as PropType<{ data?: IdentityRow }>, required: true } },
      setup(props) {
        return () => {
          const d = props.params.data
          if (!d) return null
          return h('div', { class: 'flex items-center gap-2 min-w-0 w-full h-full group' }, [
            h('div', { class: 'flex flex-col leading-tight py-1 min-w-0 flex-1' }, [
              h('span', { class: 'text-sm text-slate-200 truncate' }, d.display_name),
              h('span', { class: 'text-xs text-slate-500 font-mono truncate' }, d.id),
            ]),
          ])
        }
      },
    }),
  },
  {
    headerName: 'Kind',
    field: 'kind',
    colId: 'kind',
    width: 160,
    cellRenderer: KindCellRenderer,
    filter: 'agTextColumnFilter',
    filterParams: CONTAINS_ONLY,
  },
  {
    headerName: 'Risk',
    field: 'risk_level',
    colId: 'risk_level',
    width: 130,
    cellRenderer: RiskCellRenderer,
    filter: 'agTextColumnFilter',
    filterParams: CONTAINS_ONLY,
  },
  {
    headerName: 'Score',
    field: 'risk_score',
    colId: 'risk_score',
    width: 110,
    filter: 'agNumberColumnFilter',
    filterParams: { filterOptions: ['equals', 'greaterThanOrEqual', 'lessThanOrEqual', 'inRange'], maxNumConditions: 1, buttons: ['reset'] },
    cellClass: 'font-mono',
  },
  {
    headerName: 'Data Blast Radius',
    field: 'data_blast_radius_level',
    colId: 'data_blast_radius_level',
    width: 170,
    cellRenderer: RiskCellRenderer,
    filter: 'agTextColumnFilter',
    filterParams: CONTAINS_ONLY,
  },
  {
    headerName: 'Types',
    field: 'identity_types',
    minWidth: 180,
    flex: 1,
    cellRenderer: TagsCellRenderer,
    filter: false,
    sortable: false,
  },
  {
    headerName: 'Platforms',
    field: 'platforms',
    minWidth: 140,
    cellRenderer: TagsCellRenderer,
    filter: false,
    sortable: false,
  },
  { headerName: 'Direct risk', field: 'direct_risk_level', hide: true, sortable: true, filter: 'agTextColumnFilter', filterParams: CONTAINS_ONLY, width: 145 },
  { headerName: 'Inherited risk', field: 'inherited_risk_level', hide: true, sortable: true, filter: 'agTextColumnFilter', filterParams: CONTAINS_ONLY, width: 145 },
  { headerName: 'Exposure risk', field: 'exposure_risk_level', hide: true, sortable: true, filter: 'agTextColumnFilter', filterParams: CONTAINS_ONLY, width: 145 },
  { headerName: 'Assessment coverage', field: 'risk_coverage', hide: true, sortable: true, filter: 'agTextColumnFilter', filterParams: CONTAINS_ONLY, width: 145 },
]

const getRowId = (params: { data: IdentityRow }) => params.data.id

// ── Selection / drawer ────────────────────────────────────────────────────
const selected = ref<IdentityRow | null>(null)
const selectedId = computed(() => selected.value?.id ?? null)

// JSON export: drop view-model-only fields (search haystack, lazily loaded drawer data).
function identityExportJson({ searchHaystack: _h, findings: _f, details: _d, ...rest }: IdentityRow) {
  return rest
}

function onRowClick(row: IdentityRow) {
  selected.value = row
}

const portalUrl = computed(() => (selected.value ? personaPortalUrl(selected.value) : null))

const findingsLoading = ref(false)
const detailsLoading = ref(false)

// Route to the full details page for the selected Persona.
const detailRoute = computed(() =>
  selected.value
    ? { name: 'entity-detail', params: { entityKind: 'personas', entityId: selected.value.id } }
    : { name: 'identities' },
)

function openRowDetails(row: IdentityRow) {
  router.push(entityHref('personas', row.id))
}

watch(
  () => selected.value?.id,
  async (id) => {
    if (!id || !selected.value) return
    const row = selected.value
    findingsLoading.value = true
    detailsLoading.value = true
    try {
      const personaIds = (row.personas ?? []).map((p) => p.id).filter(Boolean) as string[]
      const ids = Array.from(new Set([id, ...personaIds]))
      const [findingsLists, details] = await Promise.all([
        Promise.all(
          ids.map((entityId) => riskApi.entityFindings(entityId).catch(() => [] as RiskFinding[])),
        ),
        loadDetails(row.kind as ApiIdentityKind, row.id).catch(() => null),
      ])
      const merged = new Map<string, RiskFinding>()
      for (const list of findingsLists) for (const f of list) merged.set(f.id, f)
      if (selected.value && selected.value.id === id) {
        selected.value.findings = Array.from(merged.values())
        if (details) selected.value.details = details
      }
    } finally {
      findingsLoading.value = false
      detailsLoading.value = false
    }
  },
)

// ESC closes drawer
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') selected.value = null
})

// ── Filter rail subcomponents ─────────────────────────────────────────────
const FilterGroup = defineComponent({
  props: { label: { type: String, required: true } },
  setup(props, { slots }) {
    return () =>
      h('div', { class: 'space-y-1.5' }, [
        h(
          'h3',
          { class: 'text-xs font-semibold uppercase tracking-wide text-slate-500' },
          props.label,
        ),
        h('div', { class: 'space-y-1' }, slots.default?.()),
      ])
  },
})

const FilterCheckbox = defineComponent({
  props: {
    modelValue: { type: Array as PropType<string[]>, required: true },
    value: { type: String, required: true },
    count: { type: Number, default: undefined },
  },
  emits: ['update:modelValue'],
  setup(props, { emit, slots }) {
    return () => {
      const checked = props.modelValue.includes(props.value)
      return h(
        'label',
        { class: 'flex items-center justify-between gap-2 text-sm text-slate-300 cursor-pointer hover:text-slate-100 py-0.5' },
        [
          h('span', { class: 'flex items-center min-w-0' }, [
            h('input', {
              type: 'checkbox',
              checked,
              class: 'mr-2 rounded border-slate-600 bg-surface text-brand focus:ring-brand',
              onChange: (e: Event) => {
                const isChecked = (e.target as HTMLInputElement).checked
                const next = isChecked
                  ? [...props.modelValue, props.value]
                  : props.modelValue.filter((v) => v !== props.value)
                emit('update:modelValue', next)
              },
            }),
            slots.default?.(),
          ]),
          props.count !== undefined
            ? h('span', { class: 'text-xs text-slate-500 font-mono' }, String(props.count))
            : null,
        ],
      )
    }
  },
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
