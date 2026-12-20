<template>
  <p v-if="!isLoading && !directoryPlatforms.length" class="text-sm text-slate-400">
    No Active Directory source available. <RouterLink class="text-brand-400" to="/settings/platforms">Manage platforms</RouterLink>
  </p>
  <DirectoryOverview v-else-if="section === 'overview'" />
  <InventoryTable
    v-else
    :key="section"
    entity-kind="directory"
    :column-defs="columns"
    :row-id="(r) => r.object_id"
    :fetch-page="(p) => activeDirectoryApi.list({ ...p, type: section })"
    :fetch-detail="(r) => entityApi.detail('directory', r.object_id, r.source_platform_id)"
    :detail-title="(r) => r.display_name || r.object_id"
    :export-name="'Active Directory ' + directorySections[section]"
    search-placeholder="Search by name, account, mail, employee ID or SID…"
  >
    <template #detail="{ detail }">
      <div v-if="detail?.entity" class="space-y-5 text-xs">
        <div class="flex items-center justify-between gap-3"><span class="text-slate-500">Overall risk</span><RiskBadge :level="detail.entity.risk_level" /></div>
        <Section v-if="detail.findings.length" label="Findings">
          <li v-for="f in detail.findings" :key="f.id" class="rounded bg-surface px-2.5 py-1.5 flex items-center justify-between gap-2"><span>{{ f.rule_display }}</span><RiskBadge :level="f.risk_level" /></li>
        </Section>
        <dl class="space-y-1.5">
          <Field v-for="[key, value] in fields(detail.entity.properties)" :key="key" :label="label(key)" :value="value" />
        </dl>
      </div>
    </template>
  </InventoryTable>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, type PropType } from 'vue'
import { RouterLink } from 'vue-router'
import type { ColDef } from 'ag-grid-community'
import { activeDirectoryApi, type DirectoryObject } from '@/lib/api'
import { displayValue } from '@/lib/entities'
import { entityApi } from '@/lib/entity-api'
import { directorySections, useDirectorySection, useInventoryPlatforms } from '@/lib/inventory-source'
import RiskBadge from '@/components/ui/RiskBadge.vue'
import DirectoryOverview from './DirectoryOverview.vue'
import InventoryTable from './InventoryTable.vue'
import { Field, Section } from './detail-parts'

const { directoryPlatforms, isLoading } = useInventoryPlatforms()
const section = useDirectorySection()

const LABELS: Record<string, string> = {
  sid: 'SID', mail: 'Mail', sam_account_name: 'Account', user_principal_name: 'UPN', has_spn: 'Service account (SPN)',
  has_laps: 'LAPS', dns_host_name: 'DNS name', preauth_not_required: 'No pre-authentication', admin_count: 'Protected account',
  acl_protected: 'Permission inheritance blocked', employee_id: 'Employee ID',
}
const label = (key: string) => LABELS[key] ?? key.replace(/^extra_/, '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
const BOOKKEEPING = /^(source_|scan_marker|risk_|last_risk|.*_risk_level$|object_type|display_name|created_at|updated_at|last_seen_at|extra_keys)/
const DATE = /^\d{4}-\d\d-\d\dT/
const text = (value: unknown) => (typeof value === 'string' && DATE.test(value) ? new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' }) : displayValue(value))
// Flags are worth a line only when set.
const fields = (props: Record<string, unknown>) =>
  Object.entries(props)
    .filter(([key, value]) => !BOOKKEEPING.test(key) && (key === 'account_enabled' || (value !== false && value != null && value !== '')))
    .map(([key, value]) => [key, text(value)] as const)

const RiskCell = defineComponent({
  props: { params: { type: Object as PropType<{ value?: string | null }>, required: true } },
  setup: (props) => () => h(RiskBadge, { level: props.params.value }),
})
type Column = ColDef<DirectoryObject>
const col = (field: string, width = 170, extra: Column = {}): Column => ({ headerName: label(field), field, width, cellClass: 'text-slate-400', ...extra })
const flag = (field: string, width = 150, extra: Column = {}): Column => col(field, width, { filter: false, valueFormatter: (p) => (p.value == null ? '' : p.value ? 'Yes' : 'No'), ...extra })
const date = (field: string): Column => col(field, 150, { filter: false, valueFormatter: (p) => (p.value ? text(p.value) : '') })
const name: Column = { headerName: 'Name', field: 'display_name', flex: 1, minWidth: 200 }
const risk: Column = { headerName: 'Overall risk', field: 'risk_level', width: 130, cellRenderer: RiskCell }
const enabled: Column = col('account_enabled', 110, { headerName: 'Enabled', valueFormatter: (p) => (p.value ? 'Yes' : 'No') })
const dn = col('distinguished_name', 320, { hide: true })

const BY_TYPE: Record<string, Column[]> = {
  user: [col('sam_account_name'), risk, enabled, col('mail', 220), col('employee_id', 130), col('department'), flag('has_spn'), flag('admin_count'), date('last_logon'), date('password_last_set'), col('user_principal_name', 220, { hide: true }), flag('preauth_not_required', 150, { hide: true }), flag('password_never_expires', 170, { hide: true })],
  service_account: [col('sam_account_name'), risk, enabled, col('dns_host_name', 220), date('last_logon')],
  computer: [col('dns_host_name', 260), risk, enabled, col('operating_system', 220), flag('is_domain_controller'), flag('unconstrained_delegation'), flag('has_laps', 100), date('last_logon')],
  group: [risk, col('group_scope', 130), flag('security_enabled'), flag('admin_count'), col('description', 280)],
  ou: [risk, flag('blocks_policy_inheritance', 190), flag('acl_protected', 220), col('description', 280)],
  gpo: [risk, flag('acl_protected', 220), date('created_datetime')],
  certificate_template: [risk, flag('enrollee_supplies_subject', 190), flag('requires_manager_approval', 190)],
  certificate_authority: [risk, col('dns_host_name', 260)],
  domain: [risk, col('sid', 320)],
}
const columns = computed<Column[]>(() => [name, ...(BY_TYPE[section.value] ?? []), dn])
</script>
