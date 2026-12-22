<template>
  <InventoryTable entity-kind="users" :column-defs="columnDefs" :row-id="(r) => r.object_id" :fetch-page="(p) => usersApi.list(p)" :fetch-detail="(r) => usersApi.get(r.object_id, r.source_platform_id)" :detail-title="(r) => r.display_name || r.user_principal_name || r.object_id" search-placeholder="Search users by name, UPN, or mail…">
    <template #detail="{ detail }">
      <div v-if="detail" class="space-y-5 text-xs">
        <LiveActions v-if="detail.source_platform_id" :user="{ objectId: detail.object_id, platformId: detail.source_platform_id }" :name="detail.display_name || detail.user_principal_name || detail.object_id" />
        <dl class="space-y-1.5">
          <div class="flex items-center justify-between gap-3"><dt class="text-slate-500">Status</dt><dd><EnabledBadge :params="{ value: detail.account_enabled }" /></dd></div>
          <div class="flex items-center justify-between gap-3"><dt class="text-slate-500">Overall risk</dt><dd><RiskBadge :level="detail.risk_level" /></dd></div>
          <div class="flex items-center justify-between gap-3"><dt class="text-slate-500">Data Blast Radius</dt><dd><RiskBadge :level="detail.data_blast_radius_level" /></dd></div>
        </dl>
        <ul v-if="detail.data_blast_radius_reasons?.length" class="space-y-1 text-slate-400 list-disc pl-4">
          <li v-for="reason in detail.data_blast_radius_reasons" :key="reason">{{ reason }}</li>
        </ul>

        <dl class="space-y-1.5">
          <Field label="Job title" :value="detail.job_title" />
          <Field label="Department" :value="detail.department" />
          <Field label="UPN" :value="detail.user_principal_name" mono />
          <Field label="Mail" :value="detail.mail" />
          <Field label="Type" :value="detail.user_type" />
          <Field label="Created" :value="day(detail.created_datetime)" />
          <Field label="Password changed" :value="day(detail.last_password_change_datetime)" />
          <Field label="Synced from AD" :value="detail.account_enabled == null ? null : detail.on_premises_sync_enabled ? 'Yes' : 'No'" />
          <Field label="Object ID" :value="detail.object_id" mono />
        </dl>

        <dl class="grid grid-cols-2 gap-2">
          <div v-for="item in access(detail)" :key="item.label" class="rounded bg-surface px-2.5 py-2">
            <dt class="text-slate-500">{{ item.label }}</dt>
            <dd class="text-sm font-semibold tabular-nums text-slate-200">{{ item.value.toLocaleString() }}</dd>
          </div>
        </dl>

        <Section v-if="detail.owned_apps?.length" :label="`Owns apps (${detail.owned_apps_count ?? detail.owned_apps.length})`">
          <li v-for="a in detail.owned_apps" :key="a.app_id" class="rounded bg-surface px-2.5 py-1.5 flex items-center justify-between gap-2">
            <span class="truncate">{{ a.display_name || a.app_id }}</span>
            <RiskBadge :level="a.risk_level" />
          </li>
        </Section>
        <Attributes :items="detail.attributes" />
      </div>
    </template>
  </InventoryTable>
</template>

<script setup lang="ts">
import { defineComponent, h, type PropType } from 'vue'
import type { ColDef } from 'ag-grid-community'
import { usersApi, type UserDetail, type UserSummary } from '@/lib/api'
import InventoryTable from './InventoryTable.vue'
import RiskBadge from '@/components/ui/RiskBadge.vue'
import LiveActions from '@/components/user/LiveActions.vue'
import { Attributes, Field, Section } from './detail-parts'

const day = (value?: string | null) => (value ? new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '')
const access = (d: UserDetail) => [
  { label: 'Groups', value: d.group_count ?? 0 },
  { label: 'Directory roles', value: d.directory_role_count ?? 0 },
  { label: 'Azure assignments', value: d.azure_assignment_count ?? 0 },
  { label: 'Owned apps', value: d.owned_apps_count ?? 0 },
]

const RiskCell = defineComponent({
  props: { params: { type: Object as PropType<{ value?: string | null }>, required: true } },
  setup: (props) => () => h(RiskBadge, { level: props.params.value }),
})
const EnabledBadge = defineComponent({
  props: { params: { type: Object as PropType<{ value?: boolean | null }>, required: true } },
  setup: (props) => () => {
    const value = props.params.value
    if (value == null) return h('span', { class: 'text-slate-600' }, '—')
    return h('span', { class: value ? 'text-emerald-400' : 'text-slate-500' }, value ? 'Enabled' : 'Disabled')
  },
})

const risk = { hide: true, sortable: true, filter: 'agTextColumnFilter', width: 145 }
const date = { hide: true, width: 160, filter: false, cellClass: 'text-slate-400', valueFormatter: (p: { value?: string | null }) => day(p.value) }
const columnDefs: ColDef<UserSummary>[] = [
  { headerName: 'Display name', field: 'display_name', flex: 1, minWidth: 180 },
  { headerName: 'UPN', field: 'user_principal_name', flex: 1, minWidth: 200, cellClass: 'font-mono text-slate-400 text-xs' },
  { headerName: 'Overall risk', field: 'risk_level', width: 130, cellRenderer: RiskCell },
  { headerName: 'Data Blast Radius', field: 'data_blast_radius_level', width: 165, cellRenderer: RiskCell },
  { headerName: 'Status', field: 'account_enabled', width: 110, cellRenderer: EnabledBadge },
  { headerName: 'Type', field: 'user_type', width: 110, cellClass: 'text-slate-400' },
  { headerName: 'Department', field: 'department', width: 170, cellClass: 'text-slate-400' },
  { headerName: 'Job title', field: 'job_title', width: 180, cellClass: 'text-slate-400' },
  { headerName: 'Mail', field: 'mail', hide: true, width: 220, cellClass: 'text-slate-400' },
  { headerName: 'Created', field: 'created_datetime', ...date },
  { headerName: 'Password changed', field: 'last_password_change_datetime', ...date },
  { headerName: 'Synced from AD', field: 'on_premises_sync_enabled', hide: true, width: 150, filter: false, valueFormatter: (p) => (p.value ? 'Yes' : '') },
  { headerName: 'Direct risk', field: 'direct_risk_level', ...risk },
  { headerName: 'Inherited risk', field: 'inherited_risk_level', ...risk },
  { headerName: 'Exposure risk', field: 'exposure_risk_level', ...risk },
  { headerName: 'Assessment coverage', field: 'risk_coverage', ...risk },
]
</script>
