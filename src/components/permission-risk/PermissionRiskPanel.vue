<template>
  <div class="space-y-5">
    <!-- Summary -->
    <section class="card p-5 space-y-3">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="space-y-1">
          <h2 class="section-title !mb-0"><ShieldCheck class="w-4 h-4 text-slate-500" />Risk statements</h2>
          <p class="text-xs text-slate-500 max-w-3xl">
            Statements decide the risk of each grant of this permission — requested, application, or delegated consent — from its context.
            All matching statements fire; the highest level wins and is what apps and rules see.
          </p>
        </div>
        <div class="flex items-center gap-2">
          <ExportMenu compact :source="statementsExport" :filename="`${permission.name}-risk-statements`" />
          <button class="btn-primary !text-xs !py-1.5 inline-flex items-center gap-1.5 whitespace-nowrap" @click="openEditor(null)"><PlusIcon class="w-3.5 h-3.5" /> Add statement</button>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
        <span class="text-slate-400">Observed risk <RiskBadge v-if="observedLevel" :level="observedLevel" class="ml-1" /><span v-else class="text-slate-500 ml-1">not held</span></span>
        <span v-if="unclassified" class="inline-flex items-center gap-1.5 text-amber-300"><AlertTriangle class="w-3.5 h-3.5" />{{ unclassified.toLocaleString() }} grant(s) match no statement</span>
        <span class="text-slate-500">{{ activeCount }} active · {{ statements.length }} applicable</span>
      </div>
      <div v-if="notice" :class="['rounded-lg px-3 py-2 text-xs flex items-center gap-3', notice.ok ? 'bg-emerald-500/10 text-emerald-300' : 'bg-amber-500/10 text-amber-300']">
        <LoaderIcon v-if="runStatus === 'running' || runStatus === 'pending'" class="w-3.5 h-3.5 animate-spin" />
        <span class="flex-1">{{ notice.text }}</span>
        <button v-if="!notice.ok || runStatus === 'completed' || runStatus === 'failed'" class="underline" @click="reevaluate">Re-evaluate now</button>
      </div>
    </section>

    <!-- List -->
    <section class="card overflow-hidden">
      <div v-if="loading" class="p-8"><AppSpinner /></div>
      <div v-else-if="error" class="p-8 text-center text-sm text-amber-300">Could not load statements. <button class="underline" @click="load">Retry</button></div>
      <div v-else-if="!statements.length" class="p-10 text-center space-y-2">
        <p class="text-sm text-slate-300">No statement applies to this permission.</p>
        <p class="text-xs text-slate-500">Its grants are <strong>unknown</strong> (unclassified) until a statement rates them.</p>
      </div>
      <ul v-else class="divide-y divide-slate-700/40">
        <li v-for="s in statements" :key="s.id" :class="['px-5 py-3.5 flex gap-4 items-start', !s.enabled && 'opacity-50']">
          <span :class="['mt-0.5 shrink-0 inline-flex px-2 py-0.5 rounded-full text-xs font-medium capitalize', riskPillClass(s.risk_level === 'unknown' ? null : s.risk_level)]">{{ s.risk_level }}</span>
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-2">
              <button class="text-sm text-slate-200 hover:text-indigo-300 text-left" @click="openEditor(s)">{{ s.display_name }}</button>
              <span v-if="s.builtin" class="chip">built-in</span>
              <span class="chip" :title="matchedTitle(s)">{{ MATCHED[s.matched_by ?? 'global'] }}</span>
              <span v-if="s.platform_id" class="chip">platform {{ s.platform_id }}</span>
              <span v-if="s.permission_type" class="chip">{{ s.permission_type }}</span>
            </div>
            <p class="text-xs font-mono text-slate-400 break-words">when {{ conditionText(s.condition) }}</p>
            <p v-if="s.reason && s.reason !== s.display_name" class="text-xs text-slate-500">{{ s.reason }}</p>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <label class="switch" :title="s.enabled ? 'Disable' : 'Enable'">
              <input type="checkbox" :checked="s.enabled" :disabled="busy === s.id" @change="toggle(s)" />
              <span />
            </label>
            <button class="icon-btn" title="Duplicate to customise" :disabled="busy === s.id" @click="duplicate(s)"><Copy class="w-3.5 h-3.5" /></button>
            <button v-if="!s.builtin" class="icon-btn hover:!text-red-300" title="Delete" :disabled="busy === s.id" @click="remove(s)"><Trash2 class="w-3.5 h-3.5" /></button>
          </div>
        </li>
      </ul>
    </section>

    <!-- Try it -->
    <section class="card p-5 space-y-3">
      <h2 class="section-title !mb-0"><FlaskConical class="w-4 h-4 text-slate-500" />Try it on an app</h2>
      <p class="text-xs text-slate-500">See the facts of each grant this app holds for {{ permission.name }}, which statements fire, and the result. Uses the saved, enabled statements.</p>
      <form class="flex flex-wrap gap-2" @submit.prevent="tryIt">
        <input v-model="tryAppId" list="perm-try-apps" class="input-base !text-xs !w-auto flex-1 min-w-[260px] font-mono" placeholder="App ID (client application ID)" aria-label="App ID" />
        <datalist id="perm-try-apps"><option v-for="a in appSuggestions" :key="a.app_id" :value="a.app_id">{{ a.name }}</option></datalist>
        <button class="btn-secondary !text-xs inline-flex items-center gap-1.5" :disabled="!tryAppId || trying"><LoaderIcon v-if="trying" class="w-3.5 h-3.5 animate-spin" /> Explain</button>
      </form>
      <p v-if="tryError" class="text-xs text-red-300">{{ tryError }}</p>
      <p v-else-if="tryResults && !tryResults.length" class="text-xs text-slate-500">That app has no requests or grants of this permission.</p>
      <div v-for="(g, i) in tryResults ?? []" :key="i" class="rounded-lg bg-surface border border-slate-700/50 p-3 space-y-2 text-xs">
        <div class="flex flex-wrap items-center gap-2">
          <span class="chip">{{ g.kind }}</span>
          <span v-if="g.count > 1" class="text-slate-500">{{ g.count.toLocaleString() }} {{ g.kind === 'delegated' ? 'consents' : 'edges' }} like this</span>
          <span :class="['ml-auto inline-flex px-2 py-0.5 rounded-full text-xs capitalize', riskPillClass(g.level === 'unknown' ? null : g.level)]">{{ g.level }}</span>
          <span v-if="g.stored_level && g.stored_level !== g.level" class="text-xs text-amber-300">stored: {{ g.stored_level }} (re-evaluate to apply)</span>
        </div>
        <p class="text-slate-300">{{ g.reasons.join(' · ') }}</p>
        <ul class="space-y-0.5">
          <li v-for="s in g.statements" :key="s.id" class="flex items-center gap-2 text-xs">
            <component :is="s.fired ? CheckCircle2 : Circle" :class="['w-3.5 h-3.5 shrink-0', s.fired ? 'text-emerald-400' : 'text-slate-600']" />
            <span :class="s.fired ? 'text-slate-200' : 'text-slate-500'">{{ s.name }}</span>
            <span class="text-slate-600">→ {{ s.risk_level }}</span>
          </li>
        </ul>
        <details>
          <summary class="cursor-pointer text-xs text-slate-500 hover:text-slate-300">Facts</summary>
          <pre class="mt-2 text-xs text-slate-400 whitespace-pre-wrap break-all">{{ JSON.stringify(g.facts, null, 2) }}</pre>
        </details>
      </div>
    </section>

    <StatementEditor v-model="editorOpen" :statement="editing" :permission="permission" :catalog="catalog" @saved="onSaved" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { AlertTriangle, CheckCircle2, Circle, Copy, FlaskConical, LoaderIcon, PlusIcon, ShieldCheck, Trash2 } from 'lucide-vue-next'
import RiskBadge from '@/components/ui/RiskBadge.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import ExportMenu from '@/components/ui/ExportMenu.vue'
import StatementEditor, { type PermissionContext } from './StatementEditor.vue'
import { conditionText } from './conditionText'
import { riskPillClass } from '@/lib/risk'
import { entityApi } from '@/lib/entity-api'
import type { ExportSource } from '@/lib/export'
import {
  permissionRiskApi,
  riskApi,
  type PermissionFactCatalog,
  type PermissionStatement,
  type StatementExplainGroup,
  type StatementSaveResult,
} from '@/lib/api'

const props = defineProps<{
  permission: PermissionContext
  observedLevel?: string | null
  unclassified?: number | null
  platformId?: number | null
}>()

const MATCHED: Record<string, string> = {
  permission: 'this permission', name: 'by name', pattern: 'name pattern', api: 'whole API', global: 'any permission',
}

const statements = ref<PermissionStatement[]>([])
const catalog = ref<PermissionFactCatalog | null>(null)
const loading = ref(false)
const error = ref(false)
const busy = ref<string | null>(null)
const editorOpen = ref(false)
const editing = ref<PermissionStatement | null>(null)
const notice = ref<{ ok: boolean; text: string } | null>(null)
const runId = ref<string | null>(null)
const runStatus = ref<string | null>(null)
let poll: ReturnType<typeof setInterval> | undefined

const activeCount = computed(() => statements.value.filter((s) => s.enabled).length)

async function load() {
  loading.value = true
  error.value = false
  try {
    const [list, facts] = await Promise.all([
      permissionRiskApi.list({ permission_id: props.permission.id }),
      catalog.value ? Promise.resolve(catalog.value) : permissionRiskApi.facts(),
    ])
    statements.value = list.items.sort((a, b) => Number(a.builtin) - Number(b.builtin) || a.name.localeCompare(b.name))
    catalog.value = facts
  } catch {
    error.value = true
  } finally {
    loading.value = false
  }
}

function matchedTitle(s: PermissionStatement) {
  return [s.permission_id && `permission ${s.permission_id}`, s.permission_name_pattern && `name ${s.permission_name_pattern}`, s.api_app_id && `API ${s.api_app_id}`]
    .filter(Boolean).join(' · ') || 'Matches every permission (condition decides)'
}

function openEditor(s: PermissionStatement | null) {
  editing.value = s
  editorOpen.value = true
}

function track(result: StatementSaveResult, action: string) {
  if (result.evaluation_queued && result.evaluation_run_id) {
    runId.value = result.evaluation_run_id
    runStatus.value = 'running'
    notice.value = { ok: true, text: `${action}. Re-evaluating risk — apps and rules update when it finishes.` }
    clearInterval(poll)
    poll = setInterval(checkRun, 5000)
  } else if (result.evaluation_message) {
    notice.value = { ok: false, text: `${action}. ${result.evaluation_message}` }
  }
}

async function checkRun() {
  if (!runId.value) return
  try {
    const run = await riskApi.run(runId.value)
    runStatus.value = run.status
    if (run.status === 'completed' || run.status === 'failed') {
      clearInterval(poll)
      notice.value = run.status === 'completed'
        ? { ok: true, text: 'Risk re-evaluated — grant, app and rule results are up to date.' }
        : { ok: false, text: `Re-evaluation failed: ${run.error_message ?? 'unknown error'}` }
    }
  } catch {
    /* keep polling */
  }
}

async function reevaluate() {
  try {
    const run = await riskApi.evaluate('full')
    track({ evaluation_queued: true, evaluation_run_id: run.id }, 'Evaluation started')
  } catch (e: any) {
    notice.value = { ok: false, text: e?.response?.data?.detail ?? 'Could not start evaluation.' }
  }
}

async function onSaved(result: StatementSaveResult) {
  await load()
  track(result, 'Statement saved')
}

async function toggle(s: PermissionStatement) {
  busy.value = s.id
  try {
    const result = await permissionRiskApi.update(s.id, { enabled: !s.enabled })
    s.enabled = !s.enabled
    track(result, `Statement ${s.enabled ? 'enabled' : 'disabled'}`)
  } catch (e: any) {
    notice.value = { ok: false, text: e?.response?.data?.detail ?? 'Could not update the statement.' }
  } finally {
    busy.value = null
  }
}

async function duplicate(s: PermissionStatement) {
  busy.value = s.id
  try {
    const result = await permissionRiskApi.duplicate(s.id)
    await load()
    const copy = statements.value.find((x) => x.id === result.statement?.id)
    notice.value = { ok: true, text: 'Duplicated as a disabled user statement — edit it, then enable it.' }
    if (copy) openEditor(copy)
  } finally {
    busy.value = null
  }
}

async function remove(s: PermissionStatement) {
  if (!window.confirm(`Delete “${s.display_name}”?`)) return
  busy.value = s.id
  try {
    const result = await permissionRiskApi.remove(s.id)
    await load()
    track(result, 'Statement deleted')
  } finally {
    busy.value = null
  }
}

const statementsExport: ExportSource = async () => ({
  rows: statements.value,
  columns: [
    { header: 'Name', value: (s: PermissionStatement) => s.display_name },
    { header: 'Level', value: (s: PermissionStatement) => s.risk_level },
    { header: 'Matched by', value: (s: PermissionStatement) => s.matched_by },
    { header: 'Condition', value: (s: PermissionStatement) => conditionText(s.condition) },
    { header: 'Reason', value: (s: PermissionStatement) => s.reason },
    { header: 'Built-in', value: (s: PermissionStatement) => s.builtin },
    { header: 'Enabled', value: (s: PermissionStatement) => s.enabled },
  ],
})

// ── Try it ──
const tryAppId = ref('')
const trying = ref(false)
const tryError = ref('')
const tryResults = ref<StatementExplainGroup[] | null>(null)
const appSuggestions = ref<{ app_id: string; name: string }[]>([])

async function loadSuggestions() {
  try {
    const page = await entityApi.relationships('permissions', props.permission.id, props.platformId ?? undefined, { limit: 50 })
    const seen = new Map<string, string>()
    for (const r of page.items) {
      const appId = r.entity.properties?.app_id
      if (appId && !seen.has(appId)) seen.set(appId, r.entity.name)
    }
    appSuggestions.value = [...seen].map(([app_id, name]) => ({ app_id, name }))
  } catch {
    appSuggestions.value = []
  }
}

async function tryIt() {
  trying.value = true
  tryError.value = ''
  try {
    tryResults.value = (await permissionRiskApi.explain(props.permission.id, tryAppId.value.trim(), props.platformId)).results
  } catch (e: any) {
    tryError.value = e?.response?.data?.detail ?? 'Explain failed.'
  } finally {
    trying.value = false
  }
}

watch(() => props.permission.id, () => { load(); loadSuggestions(); tryResults.value = null }, { immediate: true })
onBeforeUnmount(() => clearInterval(poll))
</script>

<style scoped>
.chip {
  @apply inline-flex px-1.5 py-0.5 rounded text-xs bg-slate-800 text-slate-400;
}
.icon-btn {
  @apply p-1.5 rounded text-slate-500 hover:text-slate-200 hover:bg-slate-700/40 disabled:opacity-40;
}
.section-title {
  @apply text-sm font-medium text-slate-200 flex items-center gap-2 mb-4;
}
.switch {
  @apply relative inline-flex items-center cursor-pointer mr-1;
}
.switch input {
  @apply sr-only;
}
.switch span {
  @apply w-7 h-4 rounded-full bg-slate-700 transition-colors relative;
}
.switch span::after {
  content: '';
  @apply absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-slate-300 transition-transform;
}
.switch input:checked + span {
  @apply bg-indigo-500;
}
.switch input:checked + span::after {
  transform: translateX(12px);
}
</style>
