<template>
  <div class="h-full min-h-0 flex flex-col gap-4 overflow-y-auto">
    <nav class="flex items-center gap-2 text-xs text-slate-500 shrink-0">
      <RouterLink to="/settings/risk-rules" class="hover:text-indigo-300">Risk rules</RouterLink>
      <ChevronRight class="w-3 h-3" /><span class="truncate text-slate-400">{{ rule?.display_name ?? 'Rule' }}</span>
    </nav>

    <AppSpinner v-if="isLoading" />
    <div v-else-if="!rule || !insights" class="card p-12 text-center space-y-3" role="alert">
      <h1 class="text-lg font-medium">{{ notFound ? 'This rule does not exist' : 'Could not load this rule' }}</h1>
      <p class="text-sm text-slate-400">{{ notFound ? 'It may have been deleted.' : 'Check the connection and try again.' }}</p>
      <button v-if="!notFound" class="btn-secondary" @click="refetch()">Try again</button>
    </div>

    <template v-else>
      <header class="shrink-0 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div class="min-w-0 flex-1 basis-[420px]">
          <div class="flex items-center gap-3 flex-wrap">
            <h1 class="text-xl font-semibold tracking-tight text-slate-100">{{ rule.display_name }}</h1>
            <span class="inline-flex items-center gap-1.5 text-xs font-medium capitalize text-slate-200" :title="`Score ${rule.score} of 100`">
              <ShieldAlert class="w-4 h-4" :style="{ color: SEVERITY[rule.risk_level] ?? SEVERITY.unknown }" />{{ rule.risk_level }} · {{ rule.score }}
            </span>
            <span v-if="rule.modified" class="text-xs text-slate-500" title="This built-in rule was changed. Edit it to restore the original.">Edited</span>
          </div>
          <p class="mt-2 max-w-3xl text-sm leading-relaxed" :class="rule.description ? 'text-slate-300' : 'text-slate-500'">
            {{ rule.description || 'No description yet. Edit the rule to add one.' }}
          </p>
        </div>
        <div v-if="can('risk.rules.manage')" class="flex items-center gap-2">
          <button
            type="button" role="switch" :aria-checked="rule.enabled" :disabled="toggling"
            class="inline-flex items-center gap-2 px-2 py-1.5 text-xs text-slate-300 disabled:opacity-50"
            @click="toggle"
          >
            <span class="w-8 h-[18px] rounded-full p-[2px] transition-colors" :class="rule.enabled ? 'bg-emerald-500' : 'bg-slate-600'">
              <span class="block w-[14px] h-[14px] rounded-full bg-white transition-transform" :class="rule.enabled ? 'translate-x-[14px]' : ''" />
            </span>
            {{ rule.enabled ? 'On' : 'Off' }}
          </button>
          <AppButton size="sm" variant="secondary" title="See what this rule would flag right now. Nothing is saved." @click="tester?.run(rule)"><Play class="w-3.5 h-3.5" />Test rule</AppButton>
          <AppButton size="sm" @click="editing = true"><Pencil class="w-3.5 h-3.5" />Edit</AppButton>
        </div>
      </header>

      <div v-if="notice || actionError" class="shrink-0 rounded-lg bg-slate-800/60 border border-slate-700 px-4 py-2.5 flex items-center gap-3 text-xs" role="status">
        <RefreshCw class="w-3.5 h-3.5 shrink-0 text-slate-400" :class="running && 'animate-spin'" />
        <span class="text-slate-300">{{ actionError || notice }}</span>
        <button v-if="!running && notice" class="ml-auto shrink-0 text-indigo-300 hover:text-indigo-200" @click="evaluate">Evaluate all rules now</button>
      </div>

      <section class="shrink-0 card !p-0 grid md:grid-cols-2 xl:grid-cols-[1.3fr_1fr_1fr] divide-y md:divide-y-0 md:divide-x divide-slate-700/50" aria-label="Overview">
        <div class="p-5 flex gap-6 min-w-0 md:col-span-2 xl:col-span-1">
          <div class="shrink-0">
            <p class="text-4xl font-semibold tracking-tight text-slate-50 leading-none">{{ full(insights.affected) }}</p>
            <p class="mt-2.5 text-xs text-slate-400 max-w-[180px] leading-relaxed">
              <template v-if="insights.population">{{ insights.affected === 1 ? 'match' : 'matches' }}, {{ pct(insights.affected, insights.population.total) }} of {{ full(insights.population.total) }} {{ insights.population.name }}</template>
              <template v-else>{{ insights.affected === 1 ? 'match' : 'matches' }}</template>
            </p>
          </div>
          <MatchTrend v-if="insights.history.length > 1" class="flex-1" :points="insights.history" />
        </div>
        <div class="p-5 min-w-0">
          <h2 class="label">How to fix</h2>
          <p class="text-[13px] leading-relaxed" :class="rule.remediation ? 'text-slate-200' : 'text-slate-500'">{{ rule.remediation || 'No advice yet.' }}</p>
        </div>
        <div class="p-5 min-w-0">
          <h2 class="label">How it works</h2>
          <ul class="space-y-1 text-[13px] text-slate-200 leading-relaxed">
            <li>Checks {{ scope }}</li>
            <li v-for="[key, value] in usedParams(rule)" :key="key"><span class="text-slate-400">{{ paramLabel(key) }}:</span> {{ displayValue(value) }}</li>
            <li v-for="p in insights.prerequisites" :key="p.id" class="flex gap-1.5 min-w-0"><span class="text-slate-400 shrink-0">Runs after</span><EntityLink :entity="{ kind: 'rules', id: p.id, name: p.name }" /></li>
          </ul>
          <button class="mt-2 text-xs text-indigo-300 hover:text-indigo-200" @click="showQuery = true">View query</button>
        </div>
      </section>

      <RuleMatches
        v-if="insights.affected" class="min-h-[420px]" :rule="rule" :insights="insights"
        :type="text(route.query.type)" :source="text(route.query.source)"
        @update:type="setQuery({ type: $event || undefined })" @update:source="setQuery({ source: $event || undefined })"
      />
      <div v-else class="card !py-12 space-y-1.5 text-center">
        <p class="text-sm text-slate-300">{{ rule.enabled ? 'Nothing matches this rule' : 'This rule is off' }}</p>
        <p class="text-xs text-slate-500">{{ rule.enabled ? 'Matches appear here after an evaluation finds some.' : 'Turn it on to include it in the next evaluation, or test it to see what it would flag.' }}</p>
      </div>

      <AppDialog v-model="showQuery" title="Query" max-width="2xl">
        <p class="mb-3 text-xs text-slate-400"><code>{{ rule.name }}</code> · {{ rule.builtin ? 'built-in' : 'custom' }} rule{{ rule.modified ? ', edited' : '' }}</p>
        <pre class="max-h-[60vh] overflow-auto rounded-lg bg-surface p-3 text-xs leading-relaxed font-mono text-slate-300 whitespace-pre-wrap break-words">{{ rule.condition_query }}</pre>
      </AppDialog>
      <RuleFormDialog v-model="editing" :rule="rule" @saved="onChanged" />
      <RuleTestDialog ref="tester" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { can } from '@/composables/useAccess'
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { ChevronRight, Pencil, Play, RefreshCw, ShieldAlert } from 'lucide-vue-next'
import { riskRulesApi } from '@/lib/api'
import { displayValue } from '@/lib/entities'
import { apiError, paramLabel, ruleScope, usedParams } from '@/lib/rules'
import { full, pct, SEVERITY } from '@/components/overview/palette'
import AppDialog from '@/components/ui/AppDialog.vue'
import EntityLink from '@/components/entity/EntityLink.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import MatchTrend from '@/components/risk-rules/MatchTrend.vue'
import RuleFormDialog from '@/components/risk-rules/RuleFormDialog.vue'
import RuleMatches from '@/components/risk-rules/RuleMatches.vue'
import RuleTestDialog from '@/components/risk-rules/RuleTestDialog.vue'

const route = useRoute()
const router = useRouter()
const qc = useQueryClient()
const id = computed(() => String(route.params.entityId))

const { data: insights, isLoading, error, refetch } = useQuery({
  queryKey: ['rule-insights', id],
  queryFn: () => riskRulesApi.insights(id.value),
  retry: (count, err: any) => err?.response?.status !== 404 && count < 2,
})
const rule = computed(() => insights.value?.rule)
const notFound = computed(() => (error.value as any)?.response?.status === 404)
watch(rule, (r) => { if (r) document.title = `${r.display_name} — Unhiro` })

// Filters live in the URL, so a view can be shared.
const text = (value: unknown) => (typeof value === 'string' ? value : '')
const setQuery = (query: Record<string, string | undefined>) => router.replace({ query: { ...route.query, ...query } })

const showQuery = ref(false)
const scope = computed(() => {
  const s = rule.value ? ruleScope(rule.value, insights.value?.population?.name) : ''
  return s.charAt(0).toLowerCase() + s.slice(1)
})

// ── Editing ──
const editing = ref(false)
const toggling = ref(false)
const changed = ref(false)
const actionError = ref('')
const tester = ref<InstanceType<typeof RuleTestDialog> | null>(null)

function onChanged() {
  changed.value = true
  actionError.value = ''
  refetch()
}
async function toggle() {
  if (!rule.value) return
  toggling.value = true
  try {
    await riskRulesApi.update(rule.value.id, { enabled: !rule.value.enabled })
    qc.invalidateQueries({ queryKey: ['risk-rules'] })
    onChanged()
  } catch (err) {
    actionError.value = apiError(err)
  } finally {
    toggling.value = false
  }
}

// ── Evaluation: matches only follow a change once the rules have run again ──
const { data: runs, refetch: refetchRuns } = useQuery({
  queryKey: ['risk-rule-runs'],
  queryFn: riskRulesApi.runs,
  refetchInterval: (query) => (query.state.data?.[0]?.status === 'running' ? 5000 : 60000),
})
const running = computed(() => ['running', 'cancelling'].includes(runs.value?.[0]?.status ?? ''))
watch(running, (now, before) => {
  if (!before || now) return
  if (runs.value?.[0]?.status === 'success') changed.value = false
  else actionError.value = 'The last evaluation did not finish. See Risk rules for details.'
  refetch()
})
const notice = computed(() => {
  if (running.value) return 'Evaluating all rules. The numbers here update when it finishes, usually after several minutes.'
  switch (insights.value?.pending) {
    case 'disabled': return 'The rule is off. Its current matches go away with the next evaluation.'
    case 'severity': return 'The severity or score has changed. Matches keep the old one until the next evaluation.'
    case 'not_evaluated': return 'This rule was not part of the last evaluation, so its matches may be missing or out of date.'
  }
  return changed.value ? 'Saved. Matches follow the change after the next evaluation.' : ''
})
async function evaluate() {
  actionError.value = ''
  try {
    await riskRulesApi.evaluate()
  } catch (err) {
    actionError.value = apiError(err)
  }
  refetchRuns()
}
watch(id, () => { changed.value = false; actionError.value = ''; editing.value = false })
</script>

<style scoped>
.label { @apply text-xs font-medium text-slate-400 mb-2; }
</style>
