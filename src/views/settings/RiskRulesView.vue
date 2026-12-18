<template>
  <div class="space-y-4 h-full flex flex-col min-h-0">
    <div class="flex flex-wrap items-center gap-3 shrink-0">
      <span class="text-sm text-slate-400">{{ rules?.total ?? 0 }} rules</span>

      <div class="flex-1" />

      <select v-model="enabledFilter" class="input-base w-40">
        <option value="all">All statuses</option>
        <option value="enabled">Enabled only</option>
        <option value="disabled">Disabled only</option>
      </select>

      <select v-model="riskLevelFilter" class="input-base w-44">
        <option value="">All risk levels</option>
        <option value="critical">Critical</option>
        <option value="high">High</option>
        <option value="medium">Medium</option>
        <option value="low">Low</option>
      </select>

      <AppButton size="sm" @click="openForm(null)">
        <PlusIcon class="w-4 h-4" />
        Add Rule
      </AppButton>
    </div>

    <details v-if="runs?.length" class="card px-4 py-3 text-xs shrink-0">
      <summary class="cursor-pointer">Latest evaluation · {{ runs[0].scope }} · {{ runs[0].status }}
        <span v-if="runs[0].statistics.stage"> · {{ runs[0].statistics.stage.replace(/_/g, ' ') }}</span>
      </summary>
      <div class="max-h-44 overflow-auto mt-3">
        <table class="w-full text-left">
          <thead><tr><th>Started</th><th>Scope</th><th>Status</th><th>Scored</th><th>Findings</th><th>Removed</th><th>Duration</th></tr></thead>
          <tbody><tr v-for="run in runs" :key="run.id">
            <td class="py-1">{{ new Date(run.started_at).toLocaleString() }}</td>
            <td>{{ run.scope }}</td><td>{{ run.status }}
              <button v-if="run.status === 'running'" class="underline ml-2" @click="cancelRun(run.id)">Cancel</button>
            </td>
            <td>{{ run.entities_scored.toLocaleString() }}</td><td>{{ run.findings_created.toLocaleString() }}</td>
            <td>{{ run.statistics.findings_removed ?? '—' }}</td>
            <td>{{ run.statistics.elapsed_ms ? (run.statistics.elapsed_ms / 1000).toFixed(1) + ' s' : '—' }}</td>
          </tr></tbody>
        </table>
      </div>
    </details>
    <div class="card !p-0 flex-1 min-h-[400px] overflow-hidden">
      <DataGrid
        export-name="risk-rules"
        :column-defs="columnDefs"
        :row-data="visibleRules"
        :row-height="52"
        :loading="isLoading"
        :get-row-id="getRowId"
        search-placeholder="Search rules…"
        empty-message='<span style="color:#64748b">No rules match the current filters</span>'
      />
    </div>

    <RuleFormDialog v-model="showForm" :rule="editing" />
    <RuleTestDialog ref="tester" />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, h, defineComponent, type PropType } from 'vue'
import { RouterLink } from 'vue-router'
import { useQuery, useMutation, useQueryClient } from '@tanstack/vue-query'
import {
  PlusIcon,
  PlayIcon,
  PencilIcon,
  Trash2Icon,
} from 'lucide-vue-next'
import type { ColDef } from 'ag-grid-community'
import { riskRulesApi, type RiskRule } from '@/lib/api'
import { entityHref } from '@/lib/entities'
import AppButton from '@/components/ui/AppButton.vue'
import RuleFormDialog from '@/components/risk-rules/RuleFormDialog.vue'
import RuleTestDialog from '@/components/risk-rules/RuleTestDialog.vue'
import DataGrid from '@/components/ui/DataGrid.vue'

const qc = useQueryClient()

const enabledFilter = ref<'all' | 'enabled' | 'disabled'>('all')
const riskLevelFilter = ref<string>('')

const { data: rules, isLoading } = useQuery({
  queryKey: ['risk-rules'],
  queryFn: () => riskRulesApi.list({ page_size: 100 }),
})

const { data: runs } = useQuery({ queryKey: ['risk-rule-runs'], queryFn: riskRulesApi.runs, refetchInterval: 10000 })
async function cancelRun(id: string) {
  await riskRulesApi.cancelRun(id)
  await qc.invalidateQueries({ queryKey: ['risk-rule-runs'] })
}
function lastStats(rule?: RiskRule) {
  if (!rule) return
  return runs.value?.find(run => run.status === 'success' && run.statistics.rules?.[rule.id])?.statistics.rules?.[rule.id]
}

const visibleRules = computed(() => {
  const items = (rules.value?.items ?? []).map(rule => ({ ...rule, stats: lastStats(rule) }))
  return items.filter((r) => {
    if (enabledFilter.value === 'enabled' && !r.enabled) return false
    if (enabledFilter.value === 'disabled' && r.enabled) return false
    if (riskLevelFilter.value && r.risk_level !== riskLevelFilter.value) return false
    return true
  })
})

// ── Toggle enabled ──────────────────────────────────────────────────────────

const { mutate: doToggle } = useMutation({
  mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) =>
    riskRulesApi.update(id, { enabled }),
  onSuccess: () => qc.invalidateQueries({ queryKey: ['risk-rules'] }),
})

// ── Delete ──────────────────────────────────────────────────────────────────

const { mutate: doDelete } = useMutation({
  mutationFn: (id: string) => riskRulesApi.remove(id),
  onSuccess: () => qc.invalidateQueries({ queryKey: ['risk-rules'] }),
})

function deleteRule(r: RiskRule) {
  if (r.builtin) return
  if (confirm(`Delete rule "${r.display_name}"?`)) doDelete(r.id)
}

// ── Create, edit, test ──────────────────────────────────────────────────────

const showForm = ref(false)
const editing = ref<RiskRule | null>(null)
const tester = ref<InstanceType<typeof RuleTestDialog> | null>(null)

function openForm(rule: RiskRule | null) {
  editing.value = rule
  showForm.value = true
}

// ── Grid columns ──────────────────────────────────────────────────────────

const getRowId = (p: { data: RiskRule }) => p.data.id

const RuleNameCell = defineComponent({
  props: { params: { type: Object as PropType<{ data?: RiskRule }>, required: true } },
  setup(props) {
    return () => {
      const r = props.params.data
      if (!r) return null
      return h('div', { class: 'flex flex-col leading-tight py-1' }, [
        h('div', { class: 'flex items-center gap-2' }, [
          h(
            RouterLink,
            {
              to: entityHref('rules', r.id),
              title: 'Open rule details',
              class: 'text-sm font-medium text-slate-200 hover:text-brand-400 truncate',
            },
            r.display_name,
          ),
          r.builtin
            ? h(
                'span',
                { class: 'inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-slate-800 text-slate-500' },
                'built-in',
              )
            : null,
        ]),
        h('span', { class: 'text-xs text-slate-500 truncate', title: r.description || r.name }, r.description || r.name),
      ])
    }
  },
})

const RiskLevelCell = defineComponent({
  props: { params: { type: Object as PropType<{ value?: string }>, required: true } },
  setup(props) {
    return () => {
      const v = props.params.value || ''
      const cls: Record<string, string> = {
        critical: 'bg-red-500/20 text-red-400',
        high: 'bg-amber-500/20 text-amber-400',
        medium: 'bg-brand/20 text-brand-400',
        low: 'bg-slate-800 text-slate-500',
      }
      return h(
        'span',
        {
          class: ['inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium capitalize', cls[v] || 'bg-slate-700 text-slate-400'],
        },
        v,
      )
    }
  },
})

const EntityCell = defineComponent({
  props: { params: { type: Object as PropType<{ data?: RiskRule }>, required: true } },
  setup(props) {
    return () => {
      const r = props.params.data
      if (!r) return null
      return h('div', { class: 'flex flex-col leading-tight py-1' }, [
        h(
          'span',
          { class: 'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-brand/20 text-brand-400 self-start' },
          r.entity_type,
        ),
      ])
    }
  },
})

const TagsCell = defineComponent({
  props: { params: { type: Object as PropType<{ value?: string[] }>, required: true } },
  setup(props) {
    return () => {
      const tags = props.params.value || []
      if (!tags.length) return h('span', { class: 'text-xs text-slate-600' }, '—')
      return h(
        'div',
        { class: 'flex items-center gap-1 flex-wrap py-1' },
        tags.map((t) =>
          h('span', { class: 'inline-flex items-center px-1.5 py-0.5 rounded text-xs font-mono bg-surface-100 text-slate-300' }, t),
        ),
      )
    }
  },
})

const StatusCell = defineComponent({
  props: { params: { type: Object as PropType<{ data?: RiskRule }>, required: true } },
  setup(props) {
    return () => {
      const r = props.params.data
      if (!r) return null
      return h(
        'button',
        {
          class: [
            'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
            r.enabled ? 'bg-green-500/20 text-green-400' : 'bg-slate-800 text-slate-500',
          ],
          title: r.enabled ? 'Disable rule' : 'Enable rule',
          onClick: (e: Event) => {
            e.stopPropagation()
            doToggle({ id: r.id, enabled: !r.enabled })
          },
        },
        r.enabled ? 'enabled' : 'disabled',
      )
    }
  },
})

const ActionsCell = defineComponent({
  props: { params: { type: Object as PropType<{ data?: RiskRule }>, required: true } },
  setup(props) {
    return () => {
      const r = props.params.data
      if (!r) return null
      const btn = (icon: any, color: string, onClick: () => void, disabled = false, title = '') =>
        h(
          'button',
          {
            class: [
              'inline-flex items-center justify-center w-7 h-7 rounded hover:bg-surface-100',
              color,
              disabled ? 'opacity-40 cursor-not-allowed' : '',
            ],
            disabled,
            title,
            onClick: (e: Event) => {
              e.stopPropagation()
              if (!disabled) onClick()
            },
          },
          h(icon, { class: 'w-3.5 h-3.5' }),
        )
      return h('div', { class: 'flex items-center justify-end gap-1' }, [
        btn(PlayIcon, 'text-green-400', () => tester.value?.run(r), false, 'Test rule'),
        btn(PencilIcon, 'text-slate-300', () => openForm(r), false, 'Edit rule'),
        btn(
          Trash2Icon,
          r.builtin ? 'text-slate-700' : 'text-red-400',
          () => deleteRule(r),
          r.builtin,
          r.builtin ? 'Built-in rules cannot be deleted' : 'Delete rule',
        ),
      ])
    }
  },
})

const columnDefs: ColDef<RiskRule>[] = [
  { headerName: 'Rule', field: 'display_name', minWidth: 360, flex: 2, cellRenderer: RuleNameCell },
  { headerName: 'Platform', valueGetter: p => p.data?.platform_type || 'Global', width: 120 },
  { headerName: 'Stage', field: 'evaluation_stage', width: 140 },
  { headerName: 'Category', field: 'risk_category', width: 130 },
  { headerName: 'Last order', valueGetter: p => lastStats(p.data)?.order, width: 120 },
  { headerName: 'Findings', valueGetter: p => lastStats(p.data)?.findings, width: 110 },
  { headerName: 'Time (ms)', valueGetter: p => lastStats(p.data)?.ms, width: 120 },
  { headerName: 'Risk', field: 'risk_level', width: 130, cellRenderer: RiskLevelCell, filter: 'agTextColumnFilter' },
  { headerName: 'Score', field: 'score', width: 100, filter: 'agNumberColumnFilter', cellClass: 'font-mono text-slate-300' },
  { headerName: 'Entity', field: 'entity_type', width: 180, cellRenderer: EntityCell },
  { headerName: 'Tags', field: 'tags_applied', minWidth: 180, flex: 1, cellRenderer: TagsCell, sortable: false, filter: false },
  { headerName: 'Status', field: 'enabled', width: 110, cellRenderer: StatusCell, filter: 'agTextColumnFilter' },
  { headerName: 'Actions', width: 130, cellRenderer: ActionsCell, sortable: false, filter: false, resizable: false, headerClass: 'ag-right-aligned-header' },
]
</script>
