<template>
  <InventoryTable entity-kind="permissions" :column-defs="columnDefs" :row-id="(r) => r.permission_id ?? r.permission_name ?? ''" :fetch-page="(p) => permissionsApi.list({ ...p, unclassified: unclassifiedOnly || undefined })" :filters="{ unclassified: unclassifiedOnly }" :detail-title="(r) => r.permission_name ?? r.permission_id ?? ''" search-placeholder="Search permissions by name or API…">
    <template #toolbar>
      <label class="inline-flex items-center gap-2 text-xs text-slate-300 shrink-0" title="Permissions held by at least one grant or request that no risk statement matches — the classification work queue">
        <input v-model="unclassifiedOnly" type="checkbox" class="rounded border-slate-600 bg-surface text-brand" /> Unclassified only
      </label>
    </template>
    <template #detail="{ row }">
      <dl class="space-y-1.5 text-xs">
        <Field label="Name" :value="row.permission_name" mono />
        <Field label="API" :value="row.api_name" />
        <Field label="Type" :value="row.permission_type" />
        <Field label="Observed risk" :value="row.risk_level" />
        <Field label="Unclassified grants" :value="row.unclassified_edge_count || undefined" />
        <Field label="Admin consent" :value="row.admin_consent_required ? 'required' : 'not required'" />
        <Field label="Requested by" :value="row.app_count != null ? `${row.app_count} apps` : undefined" />
        <Field label="Description" :value="row.description" />
      </dl>
      <a :href="entityHref('permissions', row.permission_id ?? '') + '#risk'" target="_blank" rel="noopener noreferrer"
        class="mt-4 inline-flex items-center gap-1.5 text-xs text-indigo-300 hover:text-indigo-200">Edit risk statements ↗</a>
    </template>
  </InventoryTable>
</template>

<script setup lang="ts">
import { h, computed, defineComponent, type PropType } from 'vue'
import { useQueryParam } from '@/lib/grid-url'
import { entityHref } from '@/lib/entities'
import type { ColDef } from 'ag-grid-community'
import { permissionsApi, type PermissionRef } from '@/lib/api'
import { riskPillClass } from '@/lib/risk'
import InventoryTable from './InventoryTable.vue'
import { Field } from './detail-parts'

const RiskCell = defineComponent({
  props: { params: { type: Object as PropType<{ value?: string }>, required: true } },
  setup(p) {
    return () => {
      const v = p.params.value || ''
      if (!v) return h('span', { class: 'text-slate-600' }, '—')
      return h('span', { class: ['inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium capitalize', riskPillClass(v)] }, v)
    }
  },
})

// Application = app role; Delegated = OAuth scope.
const TypeCell = defineComponent({
  props: { params: { type: Object as PropType<{ value?: string }>, required: true } },
  setup(p) {
    return () => {
      const v = p.params.value || ''
      const cls = v === 'Application' ? 'text-orange-300' : 'text-amber-300'
      return h('span', { class: ['text-xs', cls] }, v || '—')
    }
  },
})

const columnDefs: ColDef<PermissionRef>[] = [
  { headerName: 'Permission', field: 'permission_name', flex: 2, minWidth: 220, cellClass: 'font-mono text-sm text-slate-200' },
  { headerName: 'API', field: 'api_name', flex: 1, minWidth: 160, cellClass: 'text-slate-400' },
  { headerName: 'Type', field: 'permission_type', width: 130, cellRenderer: TypeCell },
  { headerName: 'Observed risk', field: 'risk_level', width: 150, cellRenderer: RiskCell, headerTooltip: 'Highest effective risk across the grants and requests of this permission that exist now (decided per grant by risk statements)' },
  { headerName: 'Unclassified', field: 'unclassified_edge_count', width: 120, headerTooltip: 'Grants/requests of this permission that no risk statement matches', cellClass: (p) => (p.value ? 'font-mono text-amber-400' : 'font-mono text-slate-600') },
  { headerName: 'Apps', field: 'app_count', width: 90, cellClass: 'font-mono text-slate-400' },
]

const unclassified = useQueryParam('unclassified', '', ['1'])
const unclassifiedOnly = computed({ get: () => unclassified.value === '1', set: (on: boolean) => (unclassified.value = on ? '1' : '') })
</script>
