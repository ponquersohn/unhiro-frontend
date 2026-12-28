<template>
  <p v-if="!isLoading && !awsPlatforms.length" class="text-sm text-slate-400">
    No AWS source available. <RouterLink class="text-brand-400" to="/settings/platforms">Manage platforms</RouterLink>
  </p>
  <AwsOverview v-else-if="section === 'overview'" />
  <AwsCoverage v-else-if="section === 'coverage'" />
  <InventoryTable
    v-else
    :key="section"
    entity-kind="aws"
    :column-defs="columns"
    :filters="{ scope }"
    :row-id="(r) => r.object_id"
    :fetch-page="(p) => awsApi.list({ ...p, type: section })"
    :fetch-detail="(r) => entityApi.detail('aws', r.object_id, r.source_platform_id)"
    :detail-title="(r) => r.name"
    :export-name="'AWS ' + sections[section]"
    search-placeholder="Search by name or ARN…"
  >
    <template v-if="scopes?.length && section !== 'ou'" #toolbar>
      <select v-model="scope" class="input-base !w-auto !py-1.5 !text-xs max-w-[16rem]" aria-label="Account or organizational unit">
        <option :value="undefined">All accounts</option>
        <optgroup v-if="ous.length" label="Organizational units">
          <option v-for="s in ous" :key="s.id" :value="s.id">{{ s.name }}</option>
        </optgroup>
        <optgroup label="Accounts">
          <option v-for="s in accounts" :key="s.id" :value="s.id">{{ s.name === s.id ? s.id : `${s.name} (${s.id})` }}</option>
        </optgroup>
      </select>
    </template>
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
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import type { ColDef } from 'ag-grid-community'
import { awsApi, type AwsObject } from '@/lib/api'
import { displayValue } from '@/lib/entities'
import { entityApi } from '@/lib/entity-api'
import { useAwsSections, useInventoryPlatforms, useInventorySource } from '@/lib/inventory-source'
import RiskBadge from '@/components/ui/RiskBadge.vue'
import AwsCoverage from './AwsCoverage.vue'
import AwsOverview from './AwsOverview.vue'
import InventoryTable from './InventoryTable.vue'
import { Field, Section } from './detail-parts'

const { awsPlatforms, isLoading } = useInventoryPlatforms()
const { types, sections, section } = useAwsSections()
const source = useInventorySource()
const route = useRoute(), router = useRouter()
const { data: scopes } = useQuery({ queryKey: computed(() => ['aws-scopes', source.value ?? 'all']), queryFn: () => awsApi.scopes(source.value), staleTime: 300_000 })
const accounts = computed(() => (scopes.value ?? []).filter((s) => s.kind === 'account'))
const ous = computed(() => (scopes.value ?? []).filter((s) => s.kind === 'ou'))
const scope = computed<string | undefined>({
  get: () => (typeof route.query.scope === 'string' && route.query.scope) || undefined,
  set: (value) => { router.replace({ query: { ...route.query, scope: value } }) },
})

const LABELS: Record<string, string> = {
  arn: 'ARN', mfa_enabled: 'MFA', is_admin: 'Administrator', can_escalate: 'Can become administrator', read_secret_count: 'Secrets it can read',
  read_secret_identities: 'Can read it', decrypt_identities: 'Can decrypt', role_kind: 'Kind', password_enabled: 'Console sign-in',
  password_last_used: 'Last sign-in', outside_accounts: 'Outside accounts', root_active_keys: 'Root access keys', root_mfa_enabled: 'Root MFA',
}
const label = (key: string) => LABELS[key] ?? key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
const BOOKKEEPING = /^(source_|scan$|unit$|object_|name$|display_name|risk_|last_risk|.*_risk_level$|unhiro_|created_in_unhiro|last_seen_at|document|resource_policy|grants|tags$|unique_id|updated_at|principal_kind|external_account_id)/
const DATE = /^\d{4}-\d\d-\d\dT/
const text = (value: unknown) => (typeof value === 'string' && DATE.test(value) ? new Date(value).toLocaleDateString(undefined, { dateStyle: 'medium' }) : displayValue(value))
const fields = (props: Record<string, unknown>) =>
  Object.entries(props)
    .filter(([key, value]) => !BOOKKEEPING.test(key) && value !== false && value !== 0 && value != null && value !== '' && !(Array.isArray(value) && !value.length))
    .map(([key, value]) => [key, text(value)] as const)

const RiskCell = defineComponent({
  props: { params: { type: Object as PropType<{ value?: string | null }>, required: true } },
  setup: (props) => () => h(RiskBadge, { level: props.params.value }),
})
type Column = ColDef<AwsObject>
const col = (field: string, width = 170, extra: Column = {}): Column => ({ headerName: label(field), field, width, minWidth: Math.min(width, 170), cellClass: 'text-slate-400', ...extra })
const flag = (field: string, width = 140, extra: Column = {}): Column => col(field, width, { context: { boolean: true }, valueFormatter: (p) => (p.value == null ? '' : p.value ? 'Yes' : 'No'), ...extra })
const date = (field: string, extra: Column = {}): Column => col(field, 140, { filter: false, valueFormatter: (p) => (p.value ? text(p.value) : ''), ...extra })
const number = (field: string, width = 160, extra: Column = {}): Column => col(field, width, { filter: 'agNumberColumnFilter', valueFormatter: (p) => (p.value == null ? '' : Number(p.value).toLocaleString()), ...extra })
const KINDS: Record<string, string> = { role: 'Role', sso: 'Identity Center', service_linked: 'Service-linked', managed: 'Managed', inline: 'Inline', scp: 'SCP', rcp: 'RCP' }

const name: Column = { headerName: 'Name', field: 'name', flex: 1, minWidth: 220 }
const risk: Column = { headerName: 'Overall risk', field: 'risk_level', width: 130, cellRenderer: RiskCell }
const account: Column = { ...col('account_id', 210), headerName: 'Account', valueFormatter: (p) => (p.data?.account_name && p.data.account_name !== p.value ? `${p.data.account_name} (${p.value})` : String(p.value ?? '')) }
const region = col('region', 130)
const arn = col('arn', 340, { hide: true })
const kind = (field: string) => col(field, 140, { headerName: 'Kind', valueFormatter: (p) => KINDS[String(p.value)] ?? String(p.value ?? '') })

const FIXED: Record<string, Column[]> = {
  account: [col('account_id', 150, { headerName: 'Account ID' }), risk, number('root_active_keys', 150), flag('root_mfa_enabled', 120), date('root_last_used'), flag('present', 120, { headerName: 'Still present' })],
  user: [risk, account, flag('is_admin'), flag('can_escalate', 190), number('read_secret_count', 170), flag('password_enabled', 150), flag('mfa_enabled', 100), date('password_last_used'), date('created_at')],
  role: [risk, account, kind('role_kind'), flag('is_admin'), flag('can_escalate', 190), number('read_secret_count', 170), col('outside_accounts', 170, { filter: false, sortable: false, valueFormatter: (p) => ((p.value as string[]) ?? []).join(', ') }), date('last_used'), date('created_at')],
  group: [account, date('created_at')],
  policy: [account, kind('policy_type'), flag('aws_managed', 140, { headerName: 'By AWS' }), date('updated_in_aws', { headerName: 'Changed' })],
  access_key: [risk, col('user_name', 200, { headerName: 'User' }), account, flag('active', 110), date('created_at'), date('last_used'), col('last_used_service', 160, { headerName: 'Last used for' })],
  identity_provider: [account, col('protocol', 120), date('valid_until'), date('created_at')],
  ou: [col('path', 360)],
}
const columns = computed<Column[]>(() => {
  const type = types.value?.find((t) => t.key === section.value)
  if (!type) return [name, ...(FIXED[section.value] ?? []), arn]
  const make = { text: col, date: (f: string, _w: number, e: Column) => date(f, e), number, boolean: flag }
  return [
    name, risk, account, ...(type.regional ? [region] : []),
    ...type.capabilities.map((c) => number(`${c.key}_identities`, 170, { headerName: LABELS[`${c.key}_identities`] ?? `Who ${c.title}` })),
    ...type.columns.map((c) => make[c.kind](c.field, c.kind === 'text' ? 220 : 140, { headerName: c.title })),
    flag('open_to_anyone', 150), arn,
  ]
})
</script>
