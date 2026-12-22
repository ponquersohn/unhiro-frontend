<template>
  <InventoryTable entity-kind="service-principals" :column-defs="columnDefs" :row-id="(r) => r.object_id" :fetch-page="(p) => servicePrincipalsApi.list(p)" :fetch-detail="(r) => servicePrincipalsApi.get(r.object_id, r.source_platform_id)" :detail-title="(r) => r.display_name || r.object_id" search-placeholder="Search service principals…">
    <template #detail="{ detail }">
      <div v-if="detail" class="space-y-5 text-xs">
        <dl class="space-y-1.5">
          <div class="flex items-center justify-between gap-3"><dt class="text-slate-500">Status</dt><dd :class="detail.account_enabled === false ? 'text-slate-500' : 'text-emerald-400'">{{ detail.account_enabled === false ? 'Disabled' : 'Enabled' }}</dd></div>
          <div class="flex items-center justify-between gap-3"><dt class="text-slate-500">Overall risk</dt><dd><RiskBadge :level="detail.risk_level" /></dd></div>
          <div class="flex items-center justify-between gap-3">
            <dt class="text-slate-500" :title="IDENTITY_RISK_HINT">Identity risk</dt>
            <dd class="flex items-center gap-2"><a v-if="detail.identity_id" :href="entityHref('personas', detail.identity_id)" target="_blank" rel="noopener noreferrer" class="text-indigo-300 hover:underline">Open identity</a><RiskBadge :level="detail.identity_risk_level" /></dd>
          </div>
        </dl>

        <Section v-if="detail.findings.length" label="Why it is risky">
          <li v-for="(f, i) in detail.findings" :key="i" class="rounded bg-surface px-2.5 py-1.5 flex items-center justify-between gap-2">
            <span class="min-w-0"><span class="text-slate-200">{{ f.name }}</span><span v-if="f.from_app" class="block text-slate-500">On the app registration</span></span>
            <RiskBadge :level="f.risk_level" />
          </li>
        </Section>

        <dl class="grid grid-cols-2 gap-2">
          <div v-for="item in access(detail)" :key="item.label" class="rounded bg-surface px-2.5 py-2">
            <dt class="text-slate-500">{{ item.label }}</dt>
            <dd class="text-sm font-semibold tabular-nums text-slate-200">{{ item.value.toLocaleString() }}</dd>
          </div>
        </dl>

        <Section v-if="detail.top_permissions.length" :label="heading('Permissions', detail.top_permissions.length, (detail.app_permission_count ?? 0) + (detail.delegated_permission_count ?? 0))">
          <li v-for="(g, i) in detail.top_permissions" :key="i" class="rounded bg-surface px-2.5 py-1.5 flex items-center justify-between gap-2">
            <span class="min-w-0"><span class="block truncate font-mono text-slate-200" :title="g.name ?? ''">{{ g.name }}</span><span class="block truncate text-slate-500">{{ [g.api_name, g.grant_type].filter(Boolean).join(' · ') }}</span></span>
            <RiskBadge :level="g.risk_level" />
          </li>
        </Section>

        <Section v-if="detail.owners.length" :label="heading('Owners', detail.owners.length, detail.owner_count)">
          <li v-for="o in detail.owners" :key="o.object_id" class="rounded bg-surface px-2.5 py-1.5 flex items-center justify-between gap-2">
            <a :href="entityHref(o.user ? 'users' : 'service-principals', o.object_id, detail.source_platform_id)" target="_blank" rel="noopener noreferrer" class="truncate text-indigo-300 hover:underline">{{ o.display_name || o.object_id }}</a>
            <span v-if="o.account_enabled === false" class="shrink-0 text-amber-300">Disabled account</span>
          </li>
        </Section>

        <dl class="space-y-1.5">
          <Field label="Type" :value="typeLabel(detail.service_principal_type)" />
          <Field label="Origin" :value="detail.origin" />
          <Field v-if="detail.origin === 'External'" label="Home tenant" :value="detail.app_owner_organization_id" mono />
          <div v-if="detail.app" class="flex items-baseline justify-between gap-3"><dt class="text-slate-500 shrink-0">App registration</dt><dd class="truncate"><a :href="entityHref('apps', detail.app.app_id, detail.source_platform_id)" target="_blank" rel="noopener noreferrer" class="text-indigo-300 hover:underline">{{ detail.app.display_name || detail.app.app_id }}</a></dd></div>
          <Field v-if="detail.app" label="Credentials" :value="credentials(detail)" />
          <Field v-if="!detail.owner_count && detail.service_principal_type === 'Application'" label="Owners" value="None" />
          <Field label="Who can use it" :value="detail.app_role_assignment_required ? 'Assigned users only' : 'Everyone'" v-if="detail.service_principal_type === 'Application'" />
          <Field label="App ID" :value="detail.app_id" mono />
          <Field label="Object ID" :value="detail.object_id" mono />
        </dl>
        <Attributes :items="detail.attributes" />
      </div>
    </template>
  </InventoryTable>
</template>

<script setup lang="ts">
import { h, defineComponent, type PropType } from 'vue'
import type { ColDef } from 'ag-grid-community'
import { servicePrincipalsApi, type ServicePrincipalDetail, type ServicePrincipalSummary } from '@/lib/api'
import { entityHref } from '@/lib/entities'
import InventoryTable from './InventoryTable.vue'
import RiskBadge from '@/components/ui/RiskBadge.vue'
import { Attributes, Field, Section } from './detail-parts'

const IDENTITY_RISK_HINT = 'Highest risk of the whole application, including its app registration'
const TYPES: Record<string, string> = { ManagedIdentity: 'Managed identity', ServiceIdentity: 'Service identity', SocialIdp: 'Social identity provider' }
const typeLabel = (type?: string | null) => TYPES[type ?? ''] ?? type ?? ''
const heading = (label: string, shown: number, total: number) => (total > shown ? `${label} (${shown} of ${total.toLocaleString()})` : `${label} (${total})`)
const credentials = (d: ServicePrincipalDetail) => (d.credential_count ? `${d.credential_count}${d.expired_credential_count ? `, ${d.expired_credential_count} expired` : ''}` : 'None')
const access = (d: ServicePrincipalDetail) => [
  { label: 'App permissions', value: d.app_permission_count ?? 0 },
  { label: 'Delegated permissions', value: d.delegated_permission_count ?? 0 },
  { label: 'Azure access', value: d.azure_access_count ?? 0 },
  ...(d.service_principal_type === 'ManagedIdentity' ? [{ label: 'Used by resources', value: d.used_by_count }] : [{ label: 'Owners', value: d.owner_count }]),
]
const RiskCell = defineComponent({
  props: { params: { type: Object as PropType<{ value?: string | null }>, required: true } },
  setup: (p) => () => h(RiskBadge, { level: p.params.value }),
})

const EnabledCell = defineComponent({
  props: { params: { type: Object as PropType<{ value?: boolean }>, required: true } },
  setup(p) {
    return () =>
      p.params.value === false
        ? h('span', { class: 'inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-slate-800 text-slate-500' }, 'disabled')
        : h('span', { class: 'text-xs text-green-400' }, 'enabled')
  },
})

const risk = { hide: true, sortable: true, filter: 'agTextColumnFilter', width: 145 }
const columnDefs: ColDef<ServicePrincipalSummary>[] = [
  {
    headerName: 'Service principal',
    field: 'display_name',
    flex: 2,
    minWidth: 200,
    cellRenderer: defineComponent({
      props: { params: { type: Object as PropType<{ data?: ServicePrincipalSummary }>, required: true } },
      setup(p) {
        return () => {
          const d = p.params.data
          if (!d) return null
          return h('div', { class: 'flex flex-col leading-tight py-1' }, [
            h('span', { class: 'text-sm text-slate-200 truncate' }, d.display_name || '—'),
            h('span', { class: 'text-xs text-slate-500 font-mono truncate' }, d.object_id),
          ])
        }
      },
    }),
  },
  { headerName: 'Overall risk', field: 'risk_level', width: 130, cellRenderer: RiskCell },
  { headerName: 'Identity risk', field: 'identity_risk_level', width: 130, cellRenderer: RiskCell, headerTooltip: IDENTITY_RISK_HINT },
  { headerName: 'Type', field: 'service_principal_type', width: 150, valueFormatter: (p) => typeLabel(p.value) },
  { headerName: 'Origin', field: 'origin', width: 120, headerTooltip: 'Where the application is defined' },
  { headerName: 'App permissions', field: 'app_permission_count', width: 140, cellClass: 'tabular-nums', headerTooltip: 'Permissions it can use without a signed-in user' },
  { headerName: 'Azure access', field: 'azure_access_count', width: 130, cellClass: 'tabular-nums', headerTooltip: 'Azure role assignments and vault access policies' },
  { headerName: 'State', field: 'account_enabled', width: 110, cellRenderer: EnabledCell },
  { headerName: 'Delegated permissions', field: 'delegated_permission_count', hide: true, width: 170, cellClass: 'tabular-nums' },
  { headerName: 'App ID', field: 'app_id', hide: true, width: 300, cellClass: 'font-mono text-slate-400 text-xs' },
  { headerName: 'Direct risk', field: 'direct_risk_level', ...risk },
  { headerName: 'Inherited risk', field: 'inherited_risk_level', ...risk },
  { headerName: 'Exposure risk', field: 'exposure_risk_level', ...risk },
  { headerName: 'Assessment coverage', field: 'risk_coverage', ...risk },
]
</script>
