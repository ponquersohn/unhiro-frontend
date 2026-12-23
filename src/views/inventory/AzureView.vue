<template>
  <div class="azure h-full flex flex-col min-h-0 overflow-auto gap-3 text-sm text-slate-300">
    <label v-if="principal && platforms.length > 1" class="flex items-center gap-2 text-xs text-slate-400">
      Source
      <select v-model="localSource" aria-label="Source platform" class="bg-surface-50 border border-slate-700/60 rounded-lg text-xs text-slate-200 px-2 py-1.5">
        <option v-for="p in platforms" :key="p.id" :value="p.id">{{ p.display_name || p.name }}</option>
      </select>
    </label>
    <p v-if="!isLoading && !current" class="text-sm text-slate-400">
      No Azure source available. <RouterLink class="text-brand-400" to="/settings/platforms">Manage platforms</RouterLink>
    </p>
    <div v-if="!principal && current && section === 'coverage'" class="text-xs text-slate-400 flex flex-wrap gap-3">
      <span>{{ resourceCoverage.length }} of {{ savedCount }} subscriptions with resource inventory</span>
      <span
        >{{ resourceCoverage.reduce((count, row) => count + row.item_count, 0).toLocaleString() }} collected
        resources</span
      >
      <span v-if="running" class="text-indigo-300">Collecting {{ running.dataset }}</span>
      <span v-if="gaps" class="text-amber-300">{{ gaps }} datasets with gaps</span>
      <button class="ml-auto text-brand-400" @click="refresh">Refresh</button>
    </div>
    <p v-if="loading && section !== 'overview'" class="text-xs text-indigo-300" role="status">Loading {{ section }}…</p>
    <p v-if="message" role="status" class="text-amber-300">{{ message }}</p>

    <template v-if="current && !principal">
      <AzureOverview
        v-if="section === 'overview'"
        :key="source"
        :platform-id="source"
        :coverage="coverage"
        :subscriptions="[...saved]"
      />

      <div v-else-if="section === 'coverage'" class="flex-1 min-h-64 card !p-3 overflow-hidden">
        <DataGrid :column-defs="coverageColumns" :row-data="coverage" :loading="loading" export-name="Azure coverage" />
      </div>
      <template v-else>
        <AppDialog v-model="showFilters" title="Scope and access filters">
          <form class="grid gap-3" @submit.prevent="applyFilters">
            <label v-for="(_, field) in filters" :key="field" class="grid gap-1 text-xs capitalize text-slate-400">
              {{ label(field) }}
              <input class="input-base" v-model="filters[field]" />
            </label>
            <div class="flex justify-end gap-3">
              <button type="button" class="text-slate-400" @click="clearScope">Reset</button>
              <button type="submit" class="text-brand-400">Apply</button>
            </div>
          </form>
        </AppDialog>
        <div class="flex-1 min-h-64">
          <InventoryTable
            :key="gridKey"
            :row-entity="(row) => ({ kind: 'azure', id: row.uid, platform_id: source, name: row.name, properties: row })"
            tagged
            :column-defs="columns"
            :row-id="(row) => row.uid"
            :export-name="'Azure ' + label(section)"
            :filters="applied"
            :fetch-page="fetchPage"
            :fetch-detail="inspect"
            :detail-title="(row) => row.name"
            search-placeholder="Search names and IDs…"
          >
            <template #toolbar>
              <button class="text-xs text-slate-400 hover:text-slate-200 shrink-0" @click="editFilters">
                Scope filters{{ filterCount ? ' (' + filterCount + ')' : '' }}
              </button>
            </template>
            <template #detail>
              <div v-if="detail" class="resource space-y-3 text-xs">
                  <button
                  v-if="['subscriptions', 'resource-groups'].includes(section)"
                  @click="children(detail.resource)"
                >
                  Browse children
                </button>
                <h3><EntityLink :entity="{ kind:'azure', id:detail.resource.uid, platform_id:source, name:detail.resource.name }" /> · {{ assessment(detail.resource) }}</h3>
                <div class="flex flex-wrap gap-3">
                  <span v-for="field in ['direct_risk_level','inherited_risk_level','exposure_risk_level','risk_coverage']" :key="field">
                    {{ label(field) }} · {{ detail.resource[field] || 'Unknown' }}
                  </span>
                </div>
                <nav class="flex flex-wrap gap-2">
                  <button v-for="tab in tabs" :key="tab" :class="{ active: tab === active }" @click="openTab(tab)">
                    {{ tab }}
                  </button>
                </nav>
                <div v-if="active === 'Configuration' && detail.resource.vault" class="grid grid-cols-1 gap-3">
                  <div v-for="(value, label) in panel" :key="label">
                    <strong>{{ label }}</strong>
                    <pre>{{ JSON.stringify(value, null, 2) }}</pre>
                  </div>
                </div>
                <div v-else-if="active === 'Risk findings'">
                  <p v-if="!panel.length">{{ assessment(detail.resource) }}</p>
                  <details v-for="finding in panel" :key="finding.id">
                    <summary>
                      {{ finding.risk_level }} · {{ finding.rule_display }} ·
                      {{ finding.coverage }}
                    </summary>
                    <EntityLink v-if="finding.rule_id" :entity="{kind:'rules',id:finding.rule_id,name:finding.rule_display}" />
                    <pre>{{ JSON.stringify(JSON.parse(finding.evidence), null, 2) }}</pre>
                  </details>
                </div>
                <pre v-else-if="active !== 'Access'">{{ JSON.stringify(panel, null, 2) }}</pre>

                <template v-if="active === 'Access'">
                  <AccessEntries :entries="access" />
                </template>
                <button
                  v-if="active === 'Access' && accessMore"
                  @click="nextAccess"
                >
                  Load more access
                </button>
              </div>
            </template>
          </InventoryTable>
        </div>
      </template>
    </template>
    <template v-if="principal">
      <AccessEntries :entries="access" />
      <footer v-if="page > 1 || more" class="flex gap-3 items-center">
        <button
          :disabled="page === 1"
          @click="changePage(-1)"
        >
          Previous
        </button>
        Page {{ page }}
        <button
          :disabled="!more"
          @click="changePage(1)"
        >
          Next
        </button>
      </footer>
    </template>
  </div>
</template>
<script setup lang="ts">
import { computed, watch, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAzureSection, useAzureSource } from '@/lib/inventory-source'
const props = defineProps<{ principal?: string; linked?: number }>()
const route = useRoute()
const router = useRouter()
const { azurePlatforms, current: inventorySource, isLoading } = useAzureSource()
const platforms = computed(() => azurePlatforms.value.filter(p => !props.linked || p.config?.linked_platform_id === props.linked))
const localSource = ref<number>()
const current = computed(() => props.principal
  ? platforms.value.find(p => p.id === localSource.value) ?? platforms.value[0]
  : inventorySource.value)
const source = computed(() => current.value?.id ?? 0)
import EntityLink from '@/components/entity/EntityLink.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import DataGrid from '@/components/ui/DataGrid.vue'
import { azureRequest } from '@/lib/azure-api'
import type { ColDef } from 'ag-grid-community'
import InventoryTable from './InventoryTable.vue'
import { withoutGridState } from '@/lib/grid-url'
import AccessEntries from './AccessEntries.vue'
import AzureOverview from './AzureOverview.vue'
const api = (path: string) => azureRequest(source.value, path)
const message = ref(''),
  detail = ref<any>(),
  coverage = ref<any[]>([])
const loading = ref(false)
const saved = computed(() => new Set(
  current.value?.config?.all_subscriptions
    ? coverage.value.filter(row => row.dataset === 'subscriptions' && row.state === 'Available').map(row => row.subscription as string)
    : ((current.value?.config?.subscriptions as string[] | undefined) ?? []),
))
const savedCount = computed(() => saved.value.size)
const resourceCoverage = computed(() =>
  coverage.value.filter(
    (row) => row.dataset === 'resources' && row.state === 'Available' && saved.value.has(row.subscription),
  ),
)
const running = computed(() => coverage.value.find((row) => row.state === 'Running'))
const gaps = computed(
  () => coverage.value.filter((row) => ['Expired', 'Unavailable', 'Partial'].includes(row.state)).length,
)
const access = ref<any[]>([]),
  page = ref(1),
  more = ref(false)
const section = useAzureSection()
const active = ref('')
const tabs = [
  'Overview',
  'Risk findings',
  'Access',
  'Role assignments',
  'Managed identities',
  'Relationships',
  'Configuration',
  'Coverage',
]
const filters = ref<Record<string, string>>({})
const label = (s: string) => s.replace(/[-_]/g, ' ')
function assessment(n: any) {
  return n.incomplete
    ? 'Incomplete'
    : n.coverage === 'Stale'
      ? 'Stale'
      : n.coverage === 'Partial'
        ? 'Partial coverage'
        : !n.last_risk_evaluated_at
          ? 'Unknown'
          : n.risk_score
            ? n.risk_level + ' · ' + n.risk_score
            : 'No findings'
}
const panel = computed(() => {
  const d = detail.value,
    n = d.resource
  switch (active.value) {
    case 'Configuration':
      return JSON.parse(n.vault || n.detail || '{}')
    case 'Risk findings':
      return d.findings
    case 'Relationships':
      return d.relationships
    case 'Managed identities':
      return n.identities
    case 'Role assignments':
      return access.value.flatMap((e) => e.assignments)
    case 'Coverage':
      return coverage.value.filter((r) => r.subscription === n.subscription)
    default:
      return n
  }
})

const applied = ref<Record<string, string>>({})
const showFilters = ref(false)
const filterCount = computed(() => Object.values(applied.value).filter(Boolean).length)
function editFilters() {
  filters.value = { ...applied.value }
  showFilters.value = true
}
function applyFilters() {
  applied.value = { ...filters.value }
  showFilters.value = false
  if (filters.value.parent !== (route.query.parent || '')) {
    void router.replace({ query: { ...route.query, parent: filters.value.parent || undefined } })
  }
}
function clearScope() {
  showFilters.value = false
  if (route.query.parent) void router.replace({ query: { ...route.query, parent: undefined } })
  else resetPage()
}
const gridKey = ref(0)
const coverageColumns: ColDef[] = [
  { headerName: 'Subscription', field: 'subscription', flex: 2 },
  { headerName: 'Dataset', field: 'dataset' },
  { headerName: 'State', field: 'state' },
  { field: 'item_count', headerName: 'Count' },
  { headerName: 'Last success', field: 'last_success', flex: 2 },
]
const columns = computed<ColDef[]>(() => [
  { headerName: 'Name', field: 'name', minWidth: 180, flex: 2 },
  ...(section.value === 'role-assignments'
    ? [
        { headerName: 'Role', field: 'role_name', sortable: false, filter: false },
        { headerName: 'Principal name', field: 'principal_name', sortable: false, filter: false },
        { headerName: 'Principal ID', field: 'principal' },
      ]
    : [
        { headerName: 'Type', field: 'type' },
        { headerName: 'Location', field: 'location' },
      ]),
  { headerName: 'Coverage', field: 'coverage' },
  { headerName: 'Risk', field: 'risk_level' },
  { headerName: 'Direct risk', field: 'direct_risk_level', hide: true, sortable: true, filter: 'agTextColumnFilter', width: 145 },
  { headerName: 'Inherited risk', field: 'inherited_risk_level', hide: true, sortable: true, filter: 'agTextColumnFilter', width: 145 },
  { headerName: 'Exposure risk', field: 'exposure_risk_level', hide: true, sortable: true, filter: 'agTextColumnFilter', width: 145 },
  { headerName: 'Assessment coverage', field: 'risk_coverage', hide: true, sortable: true, filter: 'agTextColumnFilter', width: 145 },
  { field: 'arm_id', headerName: 'ARM ID', minWidth: 200, flex: 2 },
])
async function fetchPage(params: { page: number; page_size: number; search?: string }) {
  const { search, ...rest } = params
  const query = new URLSearchParams()
  for (const [k, v] of Object.entries(rest)) if (v != null && String(v) !== '') query.set(k, String(v))
  if (search) query.set('q', search)
  return api(section.value + '?' + query)
}
function refresh() {
  inspection++
  detail.value = null
  gridKey.value++
  coverage.value = []
  void load()
}
function resetPage(parent = '') {
  inspection++
  page.value = 1
  active.value = ''
  detail.value = null
  gridKey.value++
  requestVersion++
  access.value = []
  const fromUrl = (name: string) => (typeof route.query[name] === 'string' ? (route.query[name] as string) : '')
  filters.value = {
    subscription: fromUrl('subscription'),
    resource_group: '',
    type: fromUrl('type'),
    location: fromUrl('location'),
    tag: '',
    risk_level: fromUrl('risk_level'),
    coverage: '',
    capability: '',
    parent,
  }
  applied.value = { ...filters.value }
  load()
}
function children(n: any) {
  router.push({ query: { ...withoutGridState(route.query), section: section.value === 'subscriptions' ? 'resource-groups' : 'resources', parent: n.arm_id } })
}
function changePage(delta: number) {
  page.value += delta
  void load()
}
function nextAccess() {
  accessPage.value++
  void loadAccess()
}
async function inspect(n: any) {
  detail.value = null
  const version = ++inspection
  try {
    const data = await api('resources/' + n.uid)
    if (version !== inspection) return
    detail.value = data
    active.value = 'Overview'
    access.value = []
    accessPage.value = 1
    accessMore.value = false
    return data
  } catch (e) {
    message.value = String(e)
  }
}
const accessPage = ref(1),
  accessMore = ref(false)
async function openTab(tab: string) {
  active.value = tab
  if ((tab === 'Access' || tab === 'Role assignments') && !access.value.length) {
    try {
      await loadAccess()
    } catch (e) {
      message.value = String(e)
    }
  }
}
async function loadAccess() {
  const uid = detail.value.resource.uid
  const result = await api('resources/' + uid + '/access?page=' + accessPage.value)
  if (uid !== detail.value?.resource.uid) return
  access.value.push(...result.items)
  accessMore.value = result.more
}
let inspection = 0,
  requestVersion = 0
async function load() {
  const version = ++requestVersion
  message.value = ''
  try {
    loading.value = true
    if (!props.principal && (!coverage.value.length || ['coverage', 'overview'].includes(section.value))) {
      const currentCoverage = await api('coverage')
      if (version !== requestVersion) return
      coverage.value = currentCoverage
    }
    more.value = false
    if (props.principal) {
      const result = await api('principals/' + encodeURIComponent(props.principal) + '/access?page=' + page.value)
      if (version !== requestVersion) return
      access.value = result.items
      more.value = result.more
      if (!result.items.length) message.value = 'No matching access evidence.'
    }
  } catch (e) {
    if (version === requestVersion) message.value = String(e)
  } finally {
    if (version === requestVersion) loading.value = false
  }
}
watch([source, section, () => route.query.parent, () => route.query.type, () => route.query.location], ([id, , parent], previous) => {
  if (id !== previous?.[0]) {
    coverage.value = []
    if (props.principal) localSource.value = id
  }
  if (id && id === previous?.[0] && section.value === previous?.[1] && (parent || '') === applied.value.parent && previous?.[3] === route.query.type && previous?.[4] === route.query.location) return
  showFilters.value = false
  if (id) resetPage(typeof parent === 'string' ? parent : '')
}, { immediate: true })
</script>
<style scoped>
.resource button {
  border: 1px solid var(--ui-border);
  padding: 0.4rem 0.8rem;
  border-radius: 0.5rem;
  text-transform: capitalize;
}
.resource button:hover,
.resource button.active {
  background: #3730a3;
  color: white;
}
.resource button:disabled {
  opacity: 0.45;
}
.azure .input-base {
  width: auto;
  max-width: 100%;
}
.azure h3 {
  font-weight: 600;
  text-transform: capitalize;
  margin-bottom: 0.5rem;
}
.azure pre {
  font-size: 0.75rem;
  background: var(--ui-surface);
  border: 1px solid var(--ui-border);
  border-radius: 0.5rem;
  padding: 0.75rem;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 28rem;
  overflow: auto;
}
.azure summary {
  cursor: pointer;
  color: var(--ui-accent);
}
</style>
