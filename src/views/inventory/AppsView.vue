<template>
  <InventoryTable entity-kind="apps" :column-defs="columnDefs" :row-id="(r) => r.app_id" :fetch-page="fetchPage" :fetch-detail="(r) => appsApi.get(r.app_id, r.source_platform_id)" :detail-title="(r) => r.display_name || r.app_id" search-placeholder="Search apps by name or app id…">
    <template #detail="{ detail }">
      <div v-if="detail" class="space-y-5 text-xs">
        <dl class="space-y-1.5">
          <Field label="App ID" :value="detail.app_id" mono />
          <Field label="Object ID" :value="detail.object_id" mono />
          <Field label="Audience" :value="detail.sign_in_audience" />
          <Field label="Publisher" :value="detail.publisher_domain" />
          <Field label="Home tenant" :value="detail.source_tenant_id" mono />
        </dl>

        <Section v-if="detail.permissions?.length" :label="`Permissions (${detail.permissions.length})`">
          <li v-for="p in detail.permissions" :key="p.permission_id ?? p.permission_name" class="rounded bg-surface px-2.5 py-1.5">
            <div class="flex items-center justify-between gap-2">
              <span class="font-mono truncate">{{ p.api_name }} · {{ p.permission_name }}</span>
              <span :title="p.risk_reasons?.join('\n') || undefined"><RiskBadge :level="p.effective_risk_level ?? p.risk_level" /></span>
            </div>
            <span class="text-slate-500">{{ p.permission_type }}</span>
            <span v-if="p.admin_consent_granted" class="text-green-400"> · granted</span>
            <p v-if="p.risk_reasons?.length" class="text-xs text-slate-500 truncate" :title="p.risk_reasons.join('\n')">{{ p.risk_reasons[0] }}</p>
          </li>
        </Section>

        <Section v-if="detail.owners?.length" :label="`Owners (${detail.owners.length})`">
          <li v-for="o in detail.owners" :key="o.object_id" class="rounded bg-surface px-2.5 py-1.5">
            <span class="text-slate-200">{{ o.display_name || o.user_principal_name || o.object_id }}</span>
            <span class="text-slate-500"> · {{ o.type }}</span>
          </li>
        </Section>

        <Section v-if="detail.credentials?.length" :label="`Credentials (${detail.credentials.length})`">
          <li v-for="c in detail.credentials" :key="c.key_id" class="rounded bg-surface px-2.5 py-1.5 flex items-center justify-between gap-2">
            <span class="truncate">{{ c.display_name || c.key_id }}</span>
            <span :class="['font-mono', c.is_expired ? 'text-red-400' : 'text-slate-400']">{{ c.credential_type }}</span>
          </li>
        </Section>
        <Attributes :items="detail.attributes" />
      </div>
    </template>
  </InventoryTable>
</template>

<script setup lang="ts">
import { h, defineComponent, type PropType } from 'vue'
import type { ColDef } from 'ag-grid-community'
import { appsApi, type AppRegistrationSummary, type PaginatedResponse } from '@/lib/api'
import { riskPillClass } from '@/lib/risk'
import InventoryTable from './InventoryTable.vue'
import RiskBadge from '@/components/ui/RiskBadge.vue'
import { Attributes, Field, Section } from './detail-parts'

function fetchPage(params: { page: number; page_size: number; search?: string }): Promise<PaginatedResponse<AppRegistrationSummary>> {
  return appsApi.list(params)
}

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

const columnDefs: ColDef<AppRegistrationSummary>[] = [
  {
    headerName: 'App registration',
    field: 'display_name',
    flex: 2,
    minWidth: 200,
    cellRenderer: defineComponent({
      props: { params: { type: Object as PropType<{ data?: AppRegistrationSummary }>, required: true } },
      setup(p) {
        return () => {
          const d = p.params.data
          if (!d) return null
          return h('div', { class: 'flex flex-col leading-tight py-1' }, [
            h('span', { class: 'text-sm text-slate-200 truncate' }, d.display_name || '—'),
            h('span', { class: 'text-xs text-slate-500 font-mono truncate' }, d.app_id),
          ])
        }
      },
    }),
  },
  // Shown under the name in the first column; as its own (hidden) column so CSV exports carry it by default.
  { headerName: 'Client ID', field: 'app_id', hide: true, context: { exportDefault: true } },
  { headerName: 'Risk', field: 'risk_level', width: 120, cellRenderer: RiskCell, headerTooltip: 'Privilege from reviewed granted permissions; ungranted requests are Low; hygiene is separate' },
  { headerName: 'Hygiene', field: 'hygiene_risk_level', width: 120, cellRenderer: RiskCell },
  { headerName: 'Unclassified', field: 'unclassified_permission_count', width: 120, headerTooltip: 'Granted access with unreviewed permission or delegation context', cellClass: 'font-mono text-slate-400' },
  { headerName: 'Perms', field: 'permission_count', width: 90, cellClass: 'font-mono text-slate-400' },
  { headerName: 'Owners', field: 'owner_count', width: 90, cellClass: 'font-mono text-slate-400' },
  { headerName: 'Active creds', field: 'active_credential_count', width: 110, cellClass: 'font-mono text-slate-400' },
  { headerName: 'Expired', field: 'expired_credential_count', width: 90, cellClass: 'font-mono text-amber-400' },
  { headerName: 'Direct risk', field: 'direct_risk_level', hide: true, sortable: true, filter: 'agTextColumnFilter', width: 145 },
  { headerName: 'Inherited risk', field: 'inherited_risk_level', hide: true, sortable: true, filter: 'agTextColumnFilter', width: 145 },
  { headerName: 'Exposure risk', field: 'exposure_risk_level', hide: true, sortable: true, filter: 'agTextColumnFilter', width: 145 },
  { headerName: 'Assessment coverage', field: 'risk_coverage', hide: true, sortable: true, filter: 'agTextColumnFilter', width: 145 },
]
</script>
