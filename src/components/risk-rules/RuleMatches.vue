<template>
  <InventoryTable
    :key="rule.id"
    class="flex-1"
    :export-name="`${rule.name}-matches`"
    :row-entity="(r) => r.entity"
    :column-defs="columns"
    :row-id="(r) => r.id"
    :fetch-page="(p) => riskRulesApi.matches(rule.id, p)"
    :fetch-detail="(r) => riskRulesApi.match(rule.id, r.id)"
    :detail-title="(r) => r.name"
    :filters="filters"
    search-placeholder="Search matches by name or ID…"
  >
    <template #toolbar>
      <select v-if="insights.types.length > 1" :value="type" class="input-base !w-40 !py-1.5 !text-xs" aria-label="Type" @change="$emit('update:type', value($event))">
        <option value="">All types</option>
        <option v-for="t in insights.types" :key="t.key" :value="t.key">{{ matchType(t, true) }} ({{ full(t.count) }})</option>
      </select>
      <select v-if="insights.platforms.length > 1" :value="source" class="input-base !w-40 !py-1.5 !text-xs" aria-label="Source" @change="$emit('update:source', value($event))">
        <option value="">All sources</option>
        <option v-for="p in insights.platforms" :key="p.platform_id" :value="String(p.platform_id)">{{ p.name }} ({{ full(p.count) }})</option>
      </select>
    </template>
    <template #detail="{ row, detail }">
      <div class="space-y-5 text-xs">
        <p v-if="row.stale" class="text-amber-300/90 leading-relaxed">This match may be out of date, because the last collection for its subscription was incomplete.</p>
        <section>
          <h4 class="heading">Why it matched</h4>
          <MatchEvidence v-if="detail" :evidence="detail.evidence" :subject="row.name" />
          <p v-else class="text-slate-400">Could not load the details. The match may be gone since the last evaluation.</p>
        </section>
        <section v-if="detail?.other_findings.length">
          <h4 class="heading">Also flagged by</h4>
          <ul class="space-y-1.5">
            <li v-for="f in detail.other_findings" :key="f.id" class="flex items-center justify-between gap-2">
              <EntityLink :entity="{ kind: 'rules', id: f.id, name: f.name }" /><RiskBadge :level="f.risk_level" />
            </li>
          </ul>
        </section>
        <section>
          <h4 class="heading">Object</h4>
          <dl class="space-y-1.5">
            <Field label="Type" :value="typeName(row)" />
            <Field label="Source" :value="row.platform" />
            <Field label="Overall risk" :value="row.risk_level" />
            <Field label="Last evaluated" :value="new Date(row.evaluated_at).toLocaleString()" />
          </dl>
          <p v-if="row.entity.properties?.arm_id" class="mt-3 font-mono text-xs text-slate-500 break-all">{{ row.entity.properties.arm_id }}</p>
        </section>
      </div>
    </template>
  </InventoryTable>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, type PropType } from 'vue'
import type { ColDef } from 'ag-grid-community'
import { riskRulesApi, type RiskRule, type RuleInsights, type RuleMatch } from '@/lib/api'
import { matchType } from '@/lib/rules'
import { full } from '@/components/overview/palette'
import EntityLink from '@/components/entity/EntityLink.vue'
import RiskBadge from '@/components/ui/RiskBadge.vue'
import InventoryTable from '@/views/inventory/InventoryTable.vue'
import { Field } from '@/views/inventory/detail-parts'
import MatchEvidence from './MatchEvidence.vue'

const props = defineProps<{ rule: RiskRule; insights: RuleInsights; type: string; source: string }>()
defineEmits<{ 'update:type': [value: string]; 'update:source': [value: string] }>()

const value = (e: Event) => (e.target as HTMLSelectElement).value
const filters = computed(() => ({ type: props.type || undefined, platform_id: props.source || undefined }))
const typeName = (row: RuleMatch) => matchType({ key: row.type, label: row.type_label })

const RiskCell = defineComponent({
  props: { params: { type: Object as PropType<{ value?: string }>, required: true } },
  setup: (p) => () =>
    p.params.value && p.params.value !== 'none' ? h(RiskBadge, { level: p.params.value }) : h('span', { class: 'text-slate-600' }, '—'),
})

const resourceGroup = (row?: RuleMatch) => /\/resourcegroups\/([^/]+)/i.exec(row?.entity.properties?.arm_id ?? '')?.[1] ?? ''

// Columns that would say the same thing on every row are left out.
const columns = computed<ColDef<RuleMatch>[]>(() => [
  { headerName: 'Object', field: 'name', flex: 2, minWidth: 220 },
  ...(props.insights.has_reasons ? [{ headerName: 'Why it matched', field: 'reason', flex: 3, minWidth: 260, sortable: false, filter: false, cellClass: 'text-slate-400', tooltipField: 'reason' } as ColDef<RuleMatch>] : []),
  ...(props.rule.platform_type === 'azure' && props.rule.entity_type === 'resource' ? [{ headerName: 'Resource group', colId: 'resource_group', flex: 2, minWidth: 180, sortable: false, filter: false, cellClass: 'text-slate-400', valueGetter: (p) => resourceGroup(p.data) } as ColDef<RuleMatch>] : []),
  ...(props.insights.types.length > 1 ? [{ headerName: 'Type', colId: 'type', width: 170, sortable: false, filter: false, cellClass: 'text-slate-400', valueGetter: (p) => (p.data ? typeName(p.data) : '') } as ColDef<RuleMatch>] : []),
  ...(props.insights.platforms.length > 1 ? [{ headerName: 'Source', field: 'platform', width: 150, sortable: false, filter: false, cellClass: 'text-slate-400' } as ColDef<RuleMatch>] : []),
  { headerName: 'Overall risk', field: 'risk_level', width: 140, cellRenderer: RiskCell },
])
</script>

<style scoped>
.heading { @apply text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2; }
</style>
