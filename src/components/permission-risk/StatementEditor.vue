<template>
  <AppDialog :model-value="modelValue" :title="title" max-width="2xl" @update:model-value="emit('update:modelValue', $event)">
    <div class="max-h-[70vh] overflow-y-auto pr-1 space-y-5 text-xs">
      <p v-if="readonly" class="rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-amber-300">
        Built-in statement — read only. Duplicate it to customise, or disable it from the list.
      </p>

      <!-- Name + reason -->
      <div class="grid sm:grid-cols-2 gap-3">
        <label class="field">
          <span>Name</span>
          <input v-model="draft.display_name" :disabled="readonly" class="input-base !text-xs" placeholder="e.g. SharePoint app roles are high" />
        </label>
        <label class="field">
          <span>Reason <em>(shown on the grant and the app)</em></span>
          <input v-model="draft.reason" :disabled="readonly" class="input-base !text-xs" placeholder="Why this context has this risk" />
        </label>
      </div>

      <!-- Matcher -->
      <section class="space-y-2">
        <h4 class="sec">Applies to</h4>
        <div class="flex flex-wrap gap-1.5">
          <button v-for="m in matchModes" :key="m.id" type="button" :disabled="readonly"
            :class="['mode', matchMode === m.id && 'mode-on']" @click="setMatchMode(m.id)">{{ m.label }}</button>
        </div>
        <div class="grid sm:grid-cols-3 gap-3">
          <label v-if="matchMode === 'pattern'" class="field sm:col-span-2">
            <span>Permission name pattern <em>(glob: * and ?)</em></span>
            <input v-model="draft.permission_name_pattern" :disabled="readonly" class="input-base !text-xs font-mono" placeholder="*.ReadWrite.All" />
          </label>
          <label v-if="matchMode !== 'any'" class="field">
            <span>API app ID</span>
            <input v-model="draft.api_app_id" :disabled="readonly || matchMode === 'permission'" class="input-base !text-xs font-mono" :placeholder="permission?.api_app_id ?? 'any API'" />
          </label>
          <label class="field">
            <span>Permission type</span>
            <select v-model="draft.permission_type" :disabled="readonly" class="input-base !text-xs">
              <option :value="null">Any</option>
              <option value="Application">Application</option>
              <option value="Delegated">Delegated</option>
            </select>
          </label>
          <label class="field">
            <span>Platform</span>
            <select v-model="draft.platform_id" :disabled="readonly" class="input-base !text-xs">
              <option :value="null">All Entra ID platforms</option>
              <option v-for="p in platforms" :key="p.id" :value="p.id">{{ p.display_name }}</option>
            </select>
          </label>
        </div>
        <p class="text-xs text-slate-500">{{ matcherSummary }}</p>
      </section>

      <!-- Condition -->
      <section class="space-y-2">
        <div class="flex items-center justify-between">
          <h4 class="sec">When</h4>
          <button type="button" class="text-xs text-slate-400 hover:text-slate-200" @click="toggleRaw">{{ raw ? 'Builder' : 'Raw JSON' }}</button>
        </div>
        <div v-if="raw" class="space-y-1">
          <textarea v-model="rawText" :disabled="readonly" rows="10" spellcheck="false"
            class="w-full input-base !text-xs font-mono leading-relaxed" aria-label="Condition JSON" />
          <p v-if="rawError" class="text-red-300">{{ rawError }}</p>
        </div>
        <div v-else-if="catalog" class="rounded-lg bg-surface border border-slate-700/60 p-3">
          <ConditionNode :node="root" :catalog="catalog.facts" :operators="catalog.operators" :disabled="readonly"
            @replace="(n) => (root = n)" />
        </div>
        <p class="text-xs text-slate-500">
          Evaluated on every grant of the matched permissions: <code>requested</code> (declared on the app),
          <code>application</code> (app role granted to the SP), <code>delegated</code> (each consent, with the user's roles).
        </p>
      </section>

      <!-- Result -->
      <section class="space-y-2">
        <h4 class="sec">Then</h4>
        <div class="flex flex-wrap items-end gap-3">
          <label class="field">
            <span>Risk level</span>
            <select v-model="draft.risk_level" :disabled="readonly" class="input-base !text-xs w-36">
              <option v-for="l in levels" :key="l" :value="l">{{ l }}</option>
            </select>
          </label>
          <label class="field">
            <span>Score <em>(optional)</em></span>
            <input v-model.number="draft.score" :disabled="readonly" type="number" min="0" max="100" class="input-base !text-xs w-24" placeholder="auto" />
          </label>
          <label class="flex items-center gap-2 pb-2 text-slate-300">
            <input v-model="draft.enabled" :disabled="readonly" type="checkbox" class="rounded border-slate-600 bg-surface text-brand" /> Enabled
          </label>
        </div>
        <p class="text-xs text-slate-500">All matching statements fire on a grant; the highest level wins. <code>unknown</code> beats anything below high.</p>
      </section>

      <!-- Preview -->
      <section v-if="!readonly" class="space-y-2">
        <div class="flex items-center gap-3">
          <h4 class="sec">Impact</h4>
          <button type="button" class="btn-secondary !text-xs !py-1 inline-flex items-center gap-1.5" :disabled="previewing || !!validationError" @click="runPreview">
            <LoaderIcon v-if="previewing" class="w-3.5 h-3.5 animate-spin" /> Preview changes
          </button>
          <span v-if="previewing" class="text-slate-500">Dry run over every grant of the matched permissions — can take a minute…</span>
        </div>
        <div v-if="previewError" class="text-red-300">{{ previewError }}</div>
        <div v-else-if="preview" class="rounded-lg bg-surface border border-slate-700/60 p-3 space-y-3">
          <p class="text-slate-400">
            {{ preview.permission_count }} permission(s) ·
            {{ Object.entries(preview.edges).map(([k, n]) => `${n.toLocaleString()} ${k}`).join(' · ') || 'no grants' }}
          </p>
          <p v-if="!preview.change_counts.length" class="text-emerald-300">No grant changes.</p>
          <ul v-else class="space-y-1">
            <li v-for="c in preview.change_counts" :key="c.kind + c.before + c.after" class="flex items-center gap-2">
              <span class="w-24 text-slate-500">{{ c.kind.replace('_', ' ') }}</span>
              <span :class="pill(c.before)">{{ c.before }}</span><ArrowRightIcon class="w-3 h-3 text-slate-500" /><span :class="pill(c.after)">{{ c.after }}</span>
              <span class="ml-auto font-mono text-slate-400">{{ c.count.toLocaleString() }}</span>
            </li>
          </ul>
          <div v-if="preview.apps.length">
            <p class="text-slate-400 mb-1">Highest grant level changes for {{ preview.apps_total ?? preview.apps.length }} app(s):</p>
            <ul class="max-h-40 overflow-y-auto space-y-1">
              <li v-for="a in preview.apps" :key="a.sp_id + a.platform_id" class="flex items-center gap-2">
                <span class="truncate flex-1 text-slate-200">{{ a.name || a.app_id }}</span>
                <span :class="pill(a.grant_level_before)">{{ a.grant_level_before }}</span><ArrowRightIcon class="w-3 h-3 text-slate-500" /><span :class="pill(a.grant_level_after)">{{ a.grant_level_after }}</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      <p v-if="validationError && !readonly" class="text-amber-300">{{ validationError }}</p>
      <p v-if="saveError" class="text-red-300 whitespace-pre-line">{{ saveError }}</p>
    </div>

    <template #footer>
      <button class="btn-secondary" @click="emit('update:modelValue', false)">{{ readonly ? 'Close' : 'Cancel' }}</button>
      <button v-if="!readonly" class="btn-primary inline-flex items-center gap-1.5" :disabled="saving || !!validationError" @click="save">
        <LoaderIcon v-if="saving" class="w-4 h-4 animate-spin" /> {{ statement ? 'Save' : 'Create statement' }}
      </button>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ArrowRightIcon, LoaderIcon } from 'lucide-vue-next'
import AppDialog from '@/components/ui/AppDialog.vue'
import ConditionNode from './ConditionNode.vue'
import { riskPillClass } from '@/lib/risk'
import {
  permissionRiskApi,
  platformsApi,
  type ConditionNode as Node,
  type PermissionFactCatalog,
  type PermissionStatement,
  type PermissionStatementInput,
  type Platform,
  type StatementPreview,
  type StatementSaveResult,
} from '@/lib/api'

export interface PermissionContext {
  id: string
  name: string
  api_app_id?: string | null
  api_name?: string | null
  type?: string | null
}

const props = defineProps<{
  modelValue: boolean
  statement: PermissionStatement | null
  permission?: PermissionContext | null
  catalog: PermissionFactCatalog | null
}>()
const emit = defineEmits<{ 'update:modelValue': [v: boolean]; saved: [r: StatementSaveResult] }>()

type MatchMode = 'permission' | 'name' | 'pattern' | 'api' | 'any'
const levels = computed(() => props.catalog?.levels ?? ['critical', 'high', 'medium', 'low', 'none', 'unknown'])
const readonly = computed(() => !!props.statement?.builtin)
const title = computed(() => (props.statement ? (readonly.value ? props.statement.display_name : 'Edit risk statement') : 'New risk statement'))

const draft = ref<PermissionStatementInput>(blank())
const root = ref<Node>({ all: [] })
const matchMode = ref<MatchMode>('permission')
const raw = ref(false)
const rawText = ref('')
const rawError = ref('')
const preview = ref<StatementPreview | null>(null)
const previewing = ref(false)
const previewError = ref('')
const saving = ref(false)
const saveError = ref('')
const platforms = ref<Platform[]>([])

const matchModes = computed(() => [
  ...(props.permission ? [
    { id: 'permission' as const, label: `This permission (${props.permission.name})` },
    { id: 'name' as const, label: `“${props.permission.name}” on this API` },
  ] : []),
  { id: 'pattern' as const, label: 'Name pattern' },
  { id: 'api' as const, label: props.permission?.api_name ? `All of ${props.permission.api_name}` : 'Whole API' },
  { id: 'any' as const, label: 'Any permission (condition only)' },
])

function blank(): PermissionStatementInput {
  return {
    display_name: '', reason: '', platform_type: 'entraid', platform_id: null, api_app_id: null, permission_id: null,
    permission_name_pattern: null, permission_type: null, condition: {}, risk_level: 'high', score: null, enabled: true,
  }
}

function modeOf(s: PermissionStatementInput): MatchMode {
  if (s.permission_id) return 'permission'
  if (s.permission_name_pattern && !/[*?[]/.test(s.permission_name_pattern)) return props.permission ? 'name' : 'pattern'
  if (s.permission_name_pattern) return 'pattern'
  if (s.api_app_id) return 'api'
  return 'any'
}

function setMatchMode(mode: MatchMode) {
  matchMode.value = mode
  const p = props.permission
  const d = draft.value
  d.permission_id = mode === 'permission' && p ? p.id : null
  if (mode === 'name' && p) d.permission_name_pattern = p.name
  else if (mode !== 'pattern') d.permission_name_pattern = null
  if ((mode === 'permission' || mode === 'name' || mode === 'api') && p) d.api_app_id = p.api_app_id ?? null
  if (mode === 'any') d.api_app_id = null
  if ((mode === 'permission' || mode === 'name') && p?.type) d.permission_type = p.type
}

watch(
  () => [props.modelValue, props.statement] as const,
  ([open]) => {
    if (!open) return
    const s = props.statement
    draft.value = s ? { ...blank(), ...JSON.parse(JSON.stringify(s)) } : blank()
    const cond = (draft.value.condition ?? {}) as Node
    root.value = 'all' in cond || 'any' in cond ? cond : Object.keys(cond).length ? { all: [cond] } : { all: [] }
    preview.value = null
    previewError.value = saveError.value = rawError.value = ''
    raw.value = false
    if (s) matchMode.value = modeOf(draft.value)
    else setMatchMode(props.permission ? 'permission' : 'pattern')
    if (!platforms.value.length) platformsApi.list({ platform_type: 'entraid' }).then((r) => (platforms.value = r.items)).catch(() => {})
  },
  { immediate: true },
)

// Root {all: []} = no condition.
function conditionOut(): Node {
  const r = root.value as any
  if (('all' in r || 'any' in r) && !(r.all ?? r.any).length) return {}
  if ('all' in r && r.all.length === 1) return r.all[0]
  return r
}

function toggleRaw() {
  if (!raw.value) {
    rawText.value = JSON.stringify(conditionOut(), null, 2)
    raw.value = true
    return
  }
  try {
    const parsed = rawText.value.trim() ? JSON.parse(rawText.value) : {}
    root.value = 'all' in parsed || 'any' in parsed ? parsed : Object.keys(parsed).length ? { all: [parsed] } : { all: [] }
    rawError.value = ''
    raw.value = false
  } catch (e: any) {
    rawError.value = `Invalid JSON: ${e.message}`
  }
}

function payload(): PermissionStatementInput {
  let condition: Node = conditionOut()
  if (raw.value) {
    condition = rawText.value.trim() ? JSON.parse(rawText.value) : {}
  }
  const d = draft.value
  const blankToNull = (v: unknown) => (v === '' || v === undefined ? null : v)
  return {
    ...d,
    reason: (d.reason as string)?.trim() || d.display_name,
    api_app_id: blankToNull(d.api_app_id) as string | null,
    permission_name_pattern: blankToNull(d.permission_name_pattern) as string | null,
    score: d.score === null || (d.score as unknown) === '' || Number.isNaN(d.score) ? null : d.score,
    condition,
  }
}

const matcherSummary = computed(() => {
  const d = draft.value
  const parts = [
    d.permission_id ? `permission ${props.permission?.name ?? d.permission_id}` : d.permission_name_pattern ? `permissions named ${d.permission_name_pattern}` : 'any permission',
    d.api_app_id ? `on API ${d.api_app_id === props.permission?.api_app_id && props.permission?.api_name ? props.permission.api_name : d.api_app_id}` : 'on any API',
    d.permission_type ? `(${d.permission_type})` : '',
    d.platform_id ? `in platform ${platforms.value.find((p) => p.id === d.platform_id)?.display_name ?? d.platform_id}` : 'in all Entra ID platforms',
  ]
  return `Matches ${parts.filter(Boolean).join(' ')}.`
})

const validationError = computed(() => {
  const d = draft.value
  if (!d.display_name?.trim()) return 'Give the statement a name.'
  if (matchMode.value === 'pattern' && !d.permission_name_pattern) return 'Enter a name pattern.'
  if (matchMode.value === 'any' && !Object.keys(conditionOut()).length && !raw.value) return 'A statement matching any permission needs a condition.'
  return ''
})

function pill(level?: string | null) {
  return ['inline-flex px-1.5 py-0.5 rounded text-xs capitalize', riskPillClass(level === 'unset' ? null : level)]
}

function errorText(e: any) {
  const detail = e?.response?.data?.detail
  return Array.isArray(detail) ? detail.map((d: any) => (typeof d === 'string' ? d : d.msg)).join('\n') : detail || e?.message || 'Request failed'
}

async function runPreview() {
  previewing.value = true
  previewError.value = ''
  try {
    preview.value = await permissionRiskApi.preview(payload(), props.statement?.id)
  } catch (e) {
    previewError.value = errorText(e)
  } finally {
    previewing.value = false
  }
}

async function save() {
  saving.value = true
  saveError.value = ''
  try {
    const body = payload()
    const result = props.statement
      ? await permissionRiskApi.update(props.statement.id, {
          ...body,
          clear: (['api_app_id', 'permission_id', 'permission_name_pattern', 'permission_type', 'platform_id'] as const).filter((f) => body[f] == null),
        })
      : await permissionRiskApi.create(body)
    emit('saved', result)
    emit('update:modelValue', false)
  } catch (e) {
    saveError.value = errorText(e)
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.field {
  @apply flex flex-col gap-1 text-xs text-slate-400;
}
.field em {
  @apply not-italic text-slate-600;
}
.sec {
  @apply text-xs font-semibold uppercase tracking-wider text-slate-500;
}
.mode {
  @apply px-2.5 py-1 rounded-full border border-slate-700/70 text-xs text-slate-400 hover:text-slate-200 disabled:opacity-50;
}
.mode-on {
  @apply border-indigo-400/60 bg-indigo-400/10 text-indigo-200;
}
code {
  @apply text-slate-400;
}
</style>
