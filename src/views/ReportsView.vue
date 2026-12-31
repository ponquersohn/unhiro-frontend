<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useQueries, useQuery } from '@tanstack/vue-query'
import { refDebounced } from '@vueuse/core'
import AppButton from '@/components/ui/AppButton.vue'
import DataGrid from '@/components/ui/DataGrid.vue'
import ReportFilters from '@/components/reports/ReportFilters.vue'
import Findings from '@/components/reports/Findings.vue'
import Chart from '@/components/reports/Chart.vue'
import Flow from '@/components/reports/Flow.vue'
import CicdAccess from '@/components/reports/CicdAccess.vue'
import AccessReport from '@/components/reports/AccessReport.vue'
import AccessPaths from '@/components/reports/AccessPaths.vue'
import { access, catalog, labels, type Selection, type Report } from '@/components/reports/model'
import { http } from '@/lib/api'
import { urlSearch } from '@/lib/grid-url'
const route = useRoute(),
  router = useRouter()
const slug = computed(() => String(route.params.slug || ''))
const platform = (key: string) => access[key] ? 'Azure' : key === 'credential-health' ? 'Entra ID' : ''
const sections = [
  { title: 'Unhiro reports', cards: catalog.filter(([key]) => !platform(key)) },
  { title: 'Platform reports', cards: catalog.filter(([key]) => platform(key)).sort(([a],[b]) => platform(a).localeCompare(platform(b))) },
]
const shared = computed(() => ['key-vault-access', 'storage-access'].includes(slug.value))
const grantsView = computed(() => shared.value && route.query.view === 'grants')
function switchView(grants: boolean) {
  if (grants === grantsView.value) return
  const query = { ...route.query, view: grants ? 'grants' : undefined }
  void router.replace({ query })
}
const item = computed(() => catalog.find((c) => c[0] === slug.value))
const credential = computed(() => slug.value === 'credential-health')
const accessReport = computed(() => access[slug.value])
const previewMetric: Record<string, number> = {
  'identity-landscape': 0, 'risk-anatomy': 1, 'data-blast-radius': 2, 'credential-health': 0,
  'executive-overview': 1, 'key-vault-access': 1, 'kubernetes-access': 2, 'storage-access': 1,
}
const filterKeys = computed(() =>
  credential.value
    ? ['kind', 'horizon']
    : accessReport.value
      ? ['kind', ...(shared.value ? ['family', 'certainty'] : []), 'can', 'level', 'reach', grantsView.value ? 'grant_scope' : 'via', 'status']
      : ['kind', 'risk', 'radius', 'coverage'],
)
const defaults = ['kind', 'risk', 'radius']
const dimensions = Object.keys(labels).slice(0, 7)
const dims = computed(() => {
  const d = String(route.query.dims || '').split(',')
  return d.length === 3 && new Set(d).size === 3 && d.every((k) => dimensions.includes(k)) ? d : defaults
})
const filters = computed(
  () =>
    Object.fromEntries(
      Object.entries(route.query).filter(
        ([k, v]) => Object.hasOwnProperty.call(labels, k) && typeof v === 'string' && v
          && (grantsView.value ? k !== 'via' : k !== 'grant_scope' && !(k === 'kind' && ['group', 'unresolved'].includes(v))),
      ),
    ) as Selection,
)
const viewParams = computed<Selection>(() => {
  const params: Selection = {}
  if (grantsView.value) {
    params.view = 'grants'
    if (filters.value.grant_scope) params.grant_scope = filters.value.grant_scope
    if (params.grant_scope && typeof route.query.scope_key === 'string') params.scope_key = route.query.scope_key
  }
  return params
})
const reportParams = computed(() => ({ ...filters.value, ...viewParams.value }))
function pick(change: Selection) {
  const query = { ...reportParams.value, ...change }
  if ('grant_scope' in change) delete query.scope_key
  Object.keys(query).forEach((k) => {
    if (!query[k]) delete query[k]
  })
  if (slug.value === 'identity-landscape') query.dims = dims.value.join(',')
  if (term.value) query.q = term.value
  router.push({ query })
}
function dimension(i: number, k: string) {
  const d = [...dims.value],
    old = d.indexOf(k)
  if (old >= 0) d[old] = d[i]
  d[i] = k
  router.push({ query: { ...filters.value, dims: d.join(','), q: term.value || undefined } })
}
const { data: overview, isError: galleryError } = useQuery({
  queryKey: ['reports', 'gallery'],
  enabled: computed(() => !slug.value),
  queryFn: async () => (await http.get<Record<string, Report>>('/reports', { params: { legacy_access: false } })).data,
})
// Keep the other previews usable during the first Azure model build.
const previews = useQueries({
  queries: computed(() => Object.keys(access).map(key => ({
    queryKey: ['report', key, {}],
    enabled: !slug.value,
    queryFn: async () => (await http.get<Report>('/reports/' + key)).data,
  }))),
})
const gallery = computed<Record<string, Report | undefined>>(() => ({
  ...overview.value,
  ...Object.fromEntries(Object.keys(access).map((key, i) => [key, previews.value[i]?.data])),
}))
function previewStatus(key: string) {
  const failed = access[key] ? previews.value[Object.keys(access).indexOf(key)]?.isError : galleryError.value
  return failed ? 'Unavailable' : gallery.value[key] ? 'No records' : 'Loading…'
}
const { data, isError } = useQuery({
  queryKey: ['report', slug, reportParams],
  enabled: computed(() => !!item.value),
  queryFn: async ({ signal }) =>
    (await http.get<Report>('/reports/' + slug.value, { params: reportParams.value, signal })).data,
})
// The row search is kept in the address bar (?q=) with the filters, so the link shares it.
const search = ref(urlSearch(route.query)),
  term = refDebounced(search, 350),
  page = ref(1)
watch([slug, reportParams, term], () => (page.value = 1))
watch(term, (q) => {
  if (q !== urlSearch(route.query)) void router.replace({ query: { ...route.query, q: q || undefined } })
})
watch(() => route.query.q, () => {
  if (urlSearch(route.query) !== term.value) search.value = urlSearch(route.query)
})
const { data: rows, isError: rowError } = useQuery({
  queryKey: ['reportRows', slug, reportParams, term, page],
  enabled: computed(() => !!item.value),
  queryFn: async ({ signal }) =>
    (
      await http.get<{ items: Selection[]; more: boolean; total?: number }>('/reports/' + slug.value + '/rows', {
        params: { ...reportParams.value, search: term.value, page: page.value },
        signal,
      })
    ).data,
})
const extra = computed<Selection>(() => {
  const a = accessReport.value
  return {
    score: 'Score',
    paths: 'Paths',
    ...(a && {
      [a.total]: a.plural[0].toUpperCase() + a.plural.slice(1) + ', any access',
      ...Object.fromEntries(a.levels.map(([, field, title]) => [field, title])),
    }),
  }
})
const columns = computed(() =>
  (credential.value
    ? ['name', 'kind', 'day']
    : accessReport.value
      ? ['name', 'kind', 'level', 'reach', ...accessReport.value.columns, accessReport.value.total, 'paths', shared.value ? 'certainty' : 'status']
      : ['name', 'kind', 'score', 'risk', 'direct', 'inherited', 'radius']
  ).map((field) => ({
    field,
    headerName:
      labels[field] ||
      extra.value[field] ||
      (credential.value ? 'Application' : accessReport.value ? 'Principal' : 'Identity'),
    flex: field === 'name' ? 2 : 1,
    sortable: false,
    filter: false,
  })),
)
const root = ref<HTMLElement>(),
  hero = ref<HTMLElement>(),
  notice = ref('')
async function expand(el?: HTMLElement) {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await el?.requestFullscreen()
}
async function share() {
  try {
    await navigator.clipboard.writeText(
      location.origin +
        router.resolve({
          path: route.path,
          query: {
            ...reportParams.value,
            ...(slug.value === 'identity-landscape' ? { dims: dims.value.join(',') } : {}),
            ...(search.value.trim() ? { q: search.value.trim() } : {}),
          },
        }).href,
    )
    notice.value = 'Link copied'
  } catch {
    notice.value = 'Copy the address from your browser'
  }
  setTimeout(() => (notice.value = ''), 3000)
}
async function printReport() {
  if (document.fullscreenElement) await document.exitFullscreen()
  window.print()
}
// Access reports: a row opens its paths beside the table; exports cover every row.
const chosen = ref<Selection | null>(null)
watch([slug, reportParams], () => (chosen.value = null))
function openRow(row: Selection) {
  if (accessReport.value) chosen.value = row
  else
    router.push({
      name: 'entity-detail',
      params: { entityKind: credential.value ? 'credentials' : 'personas', entityId: row.id },
    })
}
const exporting = ref('')
async function exportCsv(what: 'principals' | 'paths') {
  exporting.value = what
  try {
    const response = await http.get<Blob>('/reports/' + slug.value + '/export', {
      params: { ...reportParams.value, search: term.value, what },
      responseType: 'blob',
    })
    const name = /filename="([^"]+)"/.exec(String(response.headers['content-disposition']))?.[1]
    const link = document.createElement('a')
    link.href = URL.createObjectURL(response.data)
    link.download = name || `${slug.value}-${what}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  } catch {
    notice.value = 'Export failed. Try again.'
    setTimeout(() => (notice.value = ''), 4000)
  } finally {
    exporting.value = ''
  }
}
const support = computed(() =>
  credential.value ? 'calendar' : accessReport.value ? 'kind' : slug.value === 'risk-anatomy' ? 'direct' : 'risk',
)
</script>
<template>
  <section ref="root" class="reports space-y-5 print:space-y-2 text-slate-200">
    <template v-if="!slug">
      <h1>Security reports</h1>
      <p v-if="galleryError">Report previews unavailable</p>
      <section v-for="(section, sectionIndex) in sections" :key="section.title" class="space-y-3">
        <h2 class="pt-2 text-slate-100">{{ section.title }}</h2>
        <div class="grid md:grid-cols-2 gap-5">
          <RouterLink v-if="!sectionIndex" to="/reports/cicd-access" class="panel md:col-span-2 hover:border-indigo-400 transition-colors">
            <div>
              <small>AZURE DEVOPS</small>
              <h2 class="my-2">CI/CD Access ↗</h2>
              <p>Follow pipeline authorizations through resource checks and service connections to Azure privileges.</p>
            </div>
          </RouterLink>
          <RouterLink v-if="!sectionIndex" to="/reports/access"
            class="panel md:col-span-2 hover:border-indigo-400 transition-colors flex items-center justify-between gap-5">
            <div>
              <small>AZURE · AWS</small>
              <h2 class="my-2">Access ↗</h2>
              <p>Review access by resource across platforms and inspect the evidence behind each decision.</p>
            </div>
            <div class="hidden md:flex flex-wrap gap-2 text-xs">
              <span v-for="label in ['Control', 'Write', 'Read']" :key="label"
                class="rounded-full border border-indigo-400/40 bg-indigo-400/10 px-3 py-1 text-indigo-200">{{ label }}</span>
            </div>
          </RouterLink>
          <RouterLink
            v-for="[key, title, desc] in section.cards"
            :key="key"
            :to="'/reports/' + key"
            class="panel hover:border-indigo-400 transition-colors"
          >
            <div class="flex-1">
              <small>{{ platform(key).toUpperCase() || 'UNHIRO' }}</small>
              <h2 class="my-2">{{ title }} ↗</h2>
              <p>{{ desc }}</p>
              <strong v-if="gallery[key]" class="block mt-4"
                >{{ Object.values(gallery[key].metrics)[previewMetric[key]].toLocaleString() }}
                {{ Object.keys(gallery[key].metrics)[previewMetric[key]].toLowerCase() }}</strong
              >
            </div>
            <div class="h-44 flex-1 pointer-events-none">
              <template v-if="gallery[key]?.groups.length"
                ><Flow v-if="key === 'identity-landscape'" mini :groups="gallery[key].groups" :dims="defaults" /><Chart
                  v-else
                  mini
                  :mode="key"
                  :data="gallery[key]"
              /></template>
              <p v-else>{{ previewStatus(key) }}</p>
            </div>
          </RouterLink>
        </div>
      </section>
    </template>
    <CicdAccess v-else-if="slug === 'cicd-access'" />
    <AccessReport v-else-if="slug === 'access'" />
    <template v-else>
      <header class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <small>{{ platform(slug).toUpperCase() || 'UNHIRO' }} / REPORTS{{ data ? ' · ' + new Date(data.generated).toLocaleString() : '' }}</small>
          <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
            <h1>{{ item?.[1] || 'Report not found' }}</h1>
            <nav v-if="shared" aria-label="Report view" class="view-switch print:hidden">
              <button :aria-pressed="!grantsView" @click="switchView(false)">Effective access</button>
              <button :aria-pressed="grantsView" @click="switchView(true)">Grants</button>
            </nav>
            <span v-if="shared" class="hidden print:inline">{{ grantsView ? 'Grants' : 'Effective access' }}</span>
          </div>
          <p v-if="grantsView">Review grants to groups, people and applications. Each group counts once, regardless of its size.</p>
          <p v-else>{{ item?.[2] }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2 print:hidden">
          <span v-if="notice" class="mr-2 text-xs text-slate-400" role="status">{{ notice }}</span>
          <RouterLink v-if="shared" class="toolbar-action" :to="{ path: '/reports/access',
            query: { resource_type: slug, family: filters.family, certainty: filters.certainty } }">View by resource</RouterLink>
          <AppButton variant="secondary" @click="share">Copy link</AppButton>
          <AppButton variant="secondary" @click="expand(root)">Presentation</AppButton>
          <template v-if="accessReport"
            ><AppButton variant="secondary" :disabled="!!exporting" @click="exportCsv('principals')">{{
              exporting === 'principals' ? 'Exporting…' : 'Export CSV'
            }}</AppButton
            ><AppButton variant="secondary" :disabled="!!exporting" @click="exportCsv('paths')">{{
              exporting === 'paths' ? 'Exporting…' : 'Export paths CSV'
            }}</AppButton></template
          >
          <AppButton :disabled="!data || !rows" @click="printReport">Export PDF</AppButton>
        </div>
      </header>
      <ReportFilters :scope-key="viewParams.scope_key" :slug="slug" :filters="filters" :data="data" :keys="filterKeys" @pick="pick" />
      <p v-if="isError">Report unavailable. Check the graph connection and retry.</p>
      <p v-else-if="!data && item">Calculating report…</p>
      <template v-else-if="data">
        <div class="grid grid-cols-2 md:grid-cols-4 print:grid-cols-4 gap-3">
          <div class="panel" v-for="(n, k) in data.metrics">
            <p>{{ k }}</p>
            <strong>{{ n.toLocaleString() }}</strong>
          </div>
        </div>
        <p v-if="!data.groups.length">No matching records. Check the filters and collection coverage.</p>
        <template v-else>
          <div ref="hero" class="panel hero">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <template v-if="slug === 'identity-landscape'"
                ><div v-for="(key, i) in dims">
                  <span class="hidden print:inline">{{ labels[key] }}</span>
                  <select :value="key" @change="dimension(i, ($event.target as HTMLSelectElement).value)">
                    <option v-for="k in dimensions" :value="k">{{ labels[k] }}</option>
                  </select>
                </div></template
              >
              <h2 v-else>
                {{
                  credential
                    ? 'Upcoming expirations'
                    : accessReport
                      ? 'Principals by strongest access and the scope it was granted at'
                      : slug === 'executive-overview'
                      ? 'Share of identities'
                      : slug === 'risk-anatomy'
                        ? 'Identities by risk source'
                        : 'Bubble area represents identity count'
                }}
              </h2>
              <AppButton size="sm" variant="secondary" @click="expand(hero)">Expand</AppButton>
            </div>
            <div v-if="slug === 'identity-landscape'" class="flex items-center justify-between gap-3 text-xs mt-3">
              <span>None means no attributed risk. Coverage shows assessment gaps.</span>
              <button v-if="filters.risk === 'elevated' || data.metrics['Elevated risk']"
                class="text-indigo-300 print:hidden" @click="pick({ risk: filters.risk === 'elevated' ? '' : 'elevated' })">
                {{ filters.risk === 'elevated' ? 'Show all risk levels' : 'Focus on high and critical' }}
              </button>
            </div>
            <div class="plot">
              <Flow
                v-if="slug === 'identity-landscape'"
                :groups="data.groups"
                :dims="dims"
                @pick="pick"
              /><Chart v-else :mode="slug" :data="data" @pick="pick" />
            </div>
          </div>
          <div class="support grid lg:grid-cols-2 gap-4">
            <Findings class="panel" :items="data.findings" />
            <div class="panel">
              <h2>{{ credential ? 'Expiry calendar · UTC' : labels[support] + ' distribution' }}</h2>
              <div class="h-44"><Chart :mode="support" :data="data" @pick="pick" /></div>
            </div>
          </div>
          <div class="panel investigation">
            <h2>
              {{ credential ? 'Expiring credentials' : accessReport ? 'Principals' : 'Ranked identities' }}
              <span v-if="rows?.total !== undefined" class="text-sm font-normal text-slate-400"
                >· {{ rows.total.toLocaleString() }}{{ accessReport ? ' · select a row to see its paths' : '' }}</span
              >
            </h2>
            <nav class="flex gap-3 my-3 items-center">
              <input v-model="search" class="mr-auto min-w-0" placeholder="Search name or ID" /><AppButton
                size="sm"
                :disabled="page === 1"
                @click="page--"
                >Previous</AppButton
              >{{ page }}<AppButton size="sm" :disabled="!rows?.more" @click="page++">Next</AppButton>
            </nav>
            <p v-if="rowError">Rows unavailable</p>
            <p v-else-if="!rows">Loading records…</p>
            <template v-else
              ><div class="grid-screen flex gap-3" :class="chosen ? 'h-[560px]' : 'h-96'">
                <div class="flex-1 min-w-0">
                  <DataGrid hide-toolbar :row-data="rows.items" :column-defs="columns" @row-click="openRow" />
                </div>
                <AccessPaths
                  v-if="accessReport && chosen"
                  :slug="slug"
                  class="w-[420px] shrink-0"
                  :view-params="viewParams"
                  :family="filters.family"
                  :certainty="filters.certainty"
                  :principal-key="chosen.key"
                  :name="chosen.name"
                  :entity-id="chosen.kind === 'group' ? chosen.object_id : chosen.id"
                  :group="chosen.kind === 'group'"
                  @close="chosen = null"
                />
              </div>
              <table class="hidden">
                <caption>
                  Page
                  {{
                    page
                  }}
                  {{
                    term
                  }}
                </caption>
                <tr>
                  <th v-for="c in columns">{{ c.headerName }}</th>
                </tr>
                <tr v-for="row in rows.items.slice(0, 10)">
                  <td v-for="c in columns">{{ row[c.field] }}</td>
                </tr>
              </table></template
            >
          </div></template
        ></template
      ></template
    >
  </section>
</template>
<style scoped>
.view-switch {
  @apply w-fit rounded-xl border border-slate-700 p-1;
}
.view-switch button {
  @apply rounded-lg px-3 py-1 text-xs font-medium text-slate-400 hover:text-white;
}
.view-switch button[aria-pressed=true] {
  @apply bg-indigo-500/20 text-indigo-200;
}
.reports {
  font-size: 14px;
}
.reports:fullscreen,
.hero:fullscreen {
  background: var(--ui-surface);
  overflow: auto;
  padding: 3vw;
}
h1,
strong {
  font-size: 26px;
  font-weight: 650;
  letter-spacing: -0.03em;
}
h2 {
  font-size: 18px;
  font-weight: 600;
}
small {
  color: var(--ui-accent);
  letter-spacing: 0.13em;
}
p {
  color: var(--ui-muted);
}
.panel {
  padding: 20px;
  border-radius: 16px;
  border: 1px solid #334155;
  background: radial-gradient(ellipse at top right, #33415544, transparent 70%), var(--ui-panel);
  min-width: 0;
}
select,
input {
  background: var(--ui-surface);
  border: 1px solid var(--ui-border);
  border-radius: 7px;
  padding: 7px;
}
.plot {
  height: 420px;
}
.hero:fullscreen .plot {
  height: 82vh;
}
@media print {
  @page {
    size: A4 landscape;
    margin: 10mm;
  }
  :global(body:has(.reports) #app *) {
    overflow: visible !important;
  }
  :global(body:has(.reports) #app div:has(main)),
  :global(body:has(.reports) main) {
    display: block !important;
    height: auto !important;
    padding: 0 !important;
    background: white !important;
  }
  :global(body:has(.reports) #app div:has(main) > :not(main):not(:has(main))),
  nav,
  button,
  select,
  .grid-screen {
    display: none !important;
  }
  .reports,
  .panel,
  p,
  small,
  button {
    color: #192338 !important;
    background: white !important;
    print-color-adjust: exact;
  }

  .panel {
    padding: 10px;
    border-color: #ccd4df;
    break-inside: avoid;
  }
  :global(body:has(.reports)) {
    background: white !important;
  }
  .plot {
    height: 400px;
  }
  .support {
    break-before: page;
    grid-template-columns: 1fr 1fr;
  }
  .investigation {
    break-inside: avoid;
  }
  table {
    display: table;
    width: 100%;
    text-align: left;
    font-size: 11px;
  }
  td {
    border-top: 1px solid #ddd;
    padding: 3px;
    overflow-wrap: anywhere;
    max-width: 65mm;
  }
}
</style>
