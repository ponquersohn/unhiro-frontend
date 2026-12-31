<template>
  <div class="h-full min-h-0 overflow-auto">
    <div class="flex flex-col gap-8 pb-10">
      <p v-if="!isLoading && !platforms.length" class="text-sm text-slate-400">
        No Entra ID source yet. <RouterLink class="text-brand-400" to="/settings/platforms">Manage platforms</RouterLink>
      </p>

      <!-- Status line -->
      <div v-if="platforms.length" class="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
        <span class="flex items-center gap-1.5 text-slate-300">
          <span class="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          <template v-if="selected">{{ nameOf(selected) }}</template>
          <template v-else>All {{ tenants.length || platforms.length }} tenants combined</template>
        </span>
        <span v-for="t in selected ? [] : tenants" :key="t.platform_id" class="text-slate-500">
          {{ t.name }} · {{ formatRelative(t.collected) }}
        </span>
        <span v-if="selected && tenants[0]?.collected">Last collected {{ formatRelative(tenants[0].collected) }}</span>
        <span v-if="data?.generated_at" class="text-slate-500">Summary computed {{ formatRelative(data.generated_at) }}</span>
        <button type="button" class="ml-auto inline-flex items-center gap-1.5 text-brand-400 hover:text-brand-300 disabled:opacity-50" :disabled="refreshing" @click="refresh">
          <RefreshCw class="w-3.5 h-3.5" :class="refreshing ? 'animate-spin' : ''" />
          {{ refreshing ? 'Recomputing…' : 'Recompute' }}
        </button>
      </div>

      <p v-if="error" class="text-sm text-amber-300" role="alert">{{ error }}</p>

      <div v-if="platforms.length && !data" class="grid grid-cols-2 lg:grid-cols-5 gap-3" aria-busy="true">
        <div v-for="i in 5" :key="i" class="h-[118px] rounded-xl bg-surface-50 border border-slate-700/60 animate-pulse" />
      </div>

      <template v-if="data">
        <!-- Headline -->
        <div class="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <KpiTile label="Users" :value="data.users.total" :icon="UserRound" :to="tab('users')"
            :alert="guests ? `${compact(guests)} guests (${pct(guests, data.users.total)})` : undefined" tone="medium"
            :sub="`${compact(count(data.users.types, 'Member'))} members`" />
          <KpiTile label="Groups" :value="data.groups.total" :icon="UsersRound" :to="tab('groups')"
            :sub="`${compact(securityGroups)} security-enabled · ${compact(count(data.groups.types, 'microsoft365'))} Microsoft 365`" />
          <KpiTile label="App registrations" :value="data.apps.total" :icon="AppWindow" :to="tab('apps')"
            :alert="data.apps.ownerless ? `${full(data.apps.ownerless)} without owners` : undefined" tone="high"
            :sub="`${full(multiTenant)} multi-tenant`" />
          <KpiTile label="Service principals" :value="data.service_principals.total" :icon="Bot" :to="tab('service-principals')"
            :alert="riskySps ? `${full(riskySps)} with high or critical risk` : undefined" :tone="data.risk.service_principals?.critical ? 'critical' : 'high'"
            :sub="`${full(thirdParty)} third-party apps`" />
          <KpiTile label="Credentials" :value="data.credentials.total" :icon="KeyRound" :to="tab('credentials')"
            :alert="expiring ? `${full(expiring)} expire within 30 days` : undefined" tone="medium"
            :sub="`${compact(expired)} expired · ${full(data.credentials.certificates)} certificates`" />
        </div>

        <!-- Attention -->
        <div class="grid lg:grid-cols-5 gap-3">
          <OvCard class="lg:col-span-3" title="What needs attention" hint="Risk rules that matched objects in scope, worst first. Open a rule to see every match.">
            <FindingsList :findings="data.findings" :limit="9" />
          </OvCard>
          <OvCard class="lg:col-span-2" title="Risk by object type" hint="Objects that risk rules have scored, by their highest risk level.">
            <SeverityStrip :rows="riskRows" />
          </OvCard>
        </div>

        <!-- People -->
        <OvSection title="People and groups" :icon="UsersRound" description="Who is in the directory, and how groups are used." :to="tab('users')" link-label="All users">
          <div class="grid lg:grid-cols-3 gap-3">
            <OvCard title="Users" :hint="`${full(data.users.total)} accounts by user type`">
              <SplitBar tall :parts="userParts" label="Users by type" />
              <p class="text-xs text-slate-500 leading-snug">Guests are B2B accounts from other organisations. Review their group memberships and app ownership.</p>
            </OvCard>
            <OvCard title="Groups" :hint="`${full(data.groups.total)} groups by purpose`">
              <SplitBar tall :parts="groupParts" label="Groups by type" />
              <p class="text-xs text-slate-500 leading-snug">Only security-enabled groups can be granted access to apps and Azure resources.</p>
            </OvCard>
            <OvCard title="Directory roles" :hint="`${full(directoryRoleTotal)} active role assignments collected`">
              <RankedBars :items="directoryRoleItems" empty="No directory role assignments collected" />
              <p class="text-xs text-slate-500 leading-snug">Unresolved roles are custom roles or role IDs not yet mapped to a name.</p>
            </OvCard>
          </div>
        </OvSection>

        <!-- Applications -->
        <OvSection title="Applications" :icon="AppWindow" description="App registrations defined here, and the service principals that sign in as them." :to="tab('apps')" link-label="All app registrations">
          <div class="grid lg:grid-cols-3 gap-3">
            <OvCard title="Who can sign in" hint="Sign-in audience of each app registration.">
              <SplitBar tall :parts="audienceParts" label="App registrations by sign-in audience" />
            </OvCard>
            <OvCard title="Service principals" :hint="`${full(data.service_principals.total)} by type`">
              <SplitBar tall :parts="spTypeParts" label="Service principals by type" />
            </OvCard>
            <OvCard title="Application publishers" hint="Who owns the app behind each application service principal.">
              <SplitBar tall :parts="publisherParts" label="Application service principals by publisher" />
              <p class="text-xs text-slate-500 leading-snug">Third-party apps run code you do not control with the permissions your tenant granted them.</p>
            </OvCard>
          </div>
          <OvCard title="Ownership and secrets" hint="Share of app registrations.">
            <div class="grid lg:grid-cols-2 gap-x-8">
              <MeterList :items="appMeters.slice(0, 1)" />
              <MeterList :items="appMeters.slice(1)" />
            </div>
          </OvCard>
        </OvSection>

        <!-- Credentials -->
        <OvSection title="Credentials" :icon="KeyRound" description="Client secrets and certificates on app registrations." :to="tab('credentials')" link-label="All credentials">
          <div class="grid lg:grid-cols-3 gap-3">
            <OvCard title="Kind" :hint="`${full(data.credentials.total)} credentials`">
              <SplitBar tall :parts="credentialKindParts" label="Credentials by kind" />
              <p class="text-xs text-slate-500 leading-snug">Certificates or federated credentials are preferred: a secret is a password that can be copied.</p>
            </OvCard>
            <OvCard title="Validity" hint="Measured now, against each credential's end date.">
              <SplitBar tall :parts="credentialStateParts" label="Credentials by validity" />
            </OvCard>
            <OvCard title="Lifetime" hint="Active credentials (valid or expiring).">
              <MeterList :items="lifetimeMeters" />
            </OvCard>
          </div>
        </OvSection>

        <!-- Permissions -->
        <OvSection title="Permissions and consent" :icon="ShieldCheck" description="What service principals were granted, scored by the permission risk statements." :to="tab('permissions')" link-label="All permissions">
          <div class="grid lg:grid-cols-3 gap-3">
            <OvCard title="Application permissions" :hint="`${full(sum(data.permissions.app_roles))} app-only grants; they act without a signed-in user`">
              <SplitBar tall :parts="riskParts(data.permissions.app_roles)" label="Application permission grants by risk" />
            </OvCard>
            <OvCard title="Delegated permissions" :hint="`${full(sum(data.permissions.scopes))} permissions granted to apps on behalf of users`">
              <SplitBar tall :parts="riskParts(data.permissions.scopes)" label="Delegated permission grants by risk" />
            </OvCard>
            <OvCard title="Consent" :hint="`${full(sum(data.permissions.consents))} delegated consent records`">
              <SplitBar tall :parts="consentParts" label="Delegated consents by type" />
              <p class="text-xs text-slate-500 leading-snug">Admin consent for all users applies to everyone in the tenant, including future users.</p>
            </OvCard>
          </div>
        </OvSection>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { AppWindow, Bot, KeyRound, RefreshCw, ShieldCheck, UserRound, UsersRound } from 'lucide-vue-next'
import { entraOverviewApi } from '@/lib/api'
import { entraOverviewKey, useInventoryPlatforms, useInventorySource } from '@/lib/inventory-source'
import { formatRelative } from '@/lib/utils'
import FindingsList from '@/components/overview/FindingsList.vue'
import KpiTile from '@/components/overview/KpiTile.vue'
import MeterList, { type Meter } from '@/components/overview/MeterList.vue'
import OvCard from '@/components/overview/OvCard.vue'
import OvSection from '@/components/overview/OvSection.vue'
import RankedBars, { type RankedItem } from '@/components/overview/RankedBars.vue'
import SeverityStrip, { type SeverityRow } from '@/components/overview/SeverityStrip.vue'
import SplitBar, { type SplitPart } from '@/components/overview/SplitBar.vue'
import { compact, full, MUTED, pct, SERIES, SEVERITY, SEVERITY_ORDER } from '@/components/overview/palette'

interface Bucket { value: string; total: number }

const { platforms, isLoading, nameOf } = useInventoryPlatforms()
const selected = useInventorySource()
// "All sources" (no selection) is the default: every collected tenant combined.
const platformId = computed(() => selected.value)

const queryClient = useQueryClient()
const key = computed(() => entraOverviewKey(platformId.value))
const { data, error: queryError } = useQuery({
  queryKey: key,
  queryFn: () => entraOverviewApi.get(platformId.value),
  enabled: computed(() => platforms.value.length > 0),
  staleTime: 60_000,
})
const tenants = computed<{ platform_id: number; name: string; collected: string }[]>(() => data.value?.tenants ?? [])
const error = computed(() => (queryError.value ? String(queryError.value) : ''))
const refreshing = ref(false)
async function refresh() {
  refreshing.value = true
  try {
    queryClient.setQueryData(key.value, await entraOverviewApi.get(platformId.value, true))
  } finally {
    refreshing.value = false
  }
}

const tab = (name: string) => ({ path: '/inventory/' + name, query: { platform: platformId.value ? String(platformId.value) : undefined } })
const count = (rows: Bucket[] | undefined, value: string) => rows?.find((r) => r.value === value)?.total ?? 0
const sum = (rows: Bucket[] | undefined) => (rows ?? []).reduce((s, r) => s + r.total, 0)
const state = (value: string) => count(data.value?.credentials.states, value)

// Headline
const guests = computed(() => count(data.value?.users.types, 'Guest'))
const securityGroups = computed(() => count(data.value?.groups.types, 'security') + count(data.value?.groups.types, 'mail_security'))
const multiTenant = computed(() => (data.value?.apps.audience ?? []).filter((a: Bucket) => a.value.startsWith('AzureADMultipleOrgs') || a.value === 'AzureADandPersonalMicrosoftAccount').reduce((s: number, a: Bucket) => s + a.total, 0))
const thirdParty = computed(() => count(data.value?.service_principals.publishers, 'third_party'))
const riskySps = computed(() => (data.value?.risk.service_principals?.critical ?? 0) + (data.value?.risk.service_principals?.high ?? 0))
const expiring = computed(() => state('expiring'))
const expired = computed(() => state('expired'))

// Risk
const KIND_LABELS: Record<string, [string, string]> = {
  apps: ['App registrations', 'apps'],
  service_principals: ['Service principals', 'service-principals'],
  users: ['Users', 'users'],
  groups: ['Groups', 'groups'],
}
const riskRows = computed<SeverityRow[]>(() =>
  Object.entries(KIND_LABELS)
    .filter(([k]) => data.value?.risk[k])
    .map(([k, [label, route]]) => ({ key: k, label, counts: data.value.risk[k], to: tab(route) })),
)

// People
const userParts = computed<SplitPart[]>(() => [
  { key: 'Member', label: 'Members', value: count(data.value?.users.types, 'Member'), color: SERIES[0] },
  { key: 'Guest', label: 'Guests', value: count(data.value?.users.types, 'Guest'), color: SERIES[1] },
  { key: 'Unknown', label: 'Type not reported', value: count(data.value?.users.types, 'Unknown'), color: MUTED },
])
const groupParts = computed<SplitPart[]>(() => [
  { key: 'microsoft365', label: 'Microsoft 365 / distribution', value: count(data.value?.groups.types, 'microsoft365'), color: SERIES[0] },
  { key: 'security', label: 'Security', value: count(data.value?.groups.types, 'security'), color: SERIES[1] },
  { key: 'mail_security', label: 'Mail-enabled security', value: count(data.value?.groups.types, 'mail_security'), color: SERIES[2] },
  { key: 'other', label: 'Other', value: count(data.value?.groups.types, 'other'), color: MUTED },
].filter((p) => p.value || p.key !== 'other'))
const directoryRoleTotal = computed(() => sum(data.value?.directory_roles))
const directoryRoleItems = computed<RankedItem[]>(() => (data.value?.directory_roles ?? []).map((r: Bucket) => ({ key: r.value, label: r.value, value: r.total })))

// Applications
const AUDIENCE: Record<string, string> = {
  AzureADMyOrg: 'This tenant only',
  AzureADMultipleOrgs: 'Any Entra tenant',
  AzureADandPersonalMicrosoftAccount: 'Any tenant + personal accounts',
  PersonalMicrosoftAccount: 'Personal accounts only',
}
const audienceParts = computed<SplitPart[]>(() =>
  (data.value?.apps.audience ?? []).map((a: Bucket, i: number) => ({ key: a.value, label: AUDIENCE[a.value] ?? a.value, value: a.total, color: a.value === 'Unknown' ? MUTED : SERIES[i] })),
)
const SP_TYPES: Record<string, string> = {
  Application: 'Applications',
  ManagedIdentity: 'Managed identities',
  ServiceIdentity: 'Service identities',
  Legacy: 'Legacy',
  SocialIdp: 'Social identity provider',
}
const spTypeParts = computed<SplitPart[]>(() =>
  (data.value?.service_principals.types ?? []).map((t: Bucket, i: number) => ({ key: t.value, label: SP_TYPES[t.value] ?? t.value, value: t.total, color: SERIES[i] ?? MUTED })),
)
const publisherParts = computed<SplitPart[]>(() => [
  { key: 'tenant', label: 'Your organisation', value: count(data.value?.service_principals.publishers, 'tenant'), color: SERIES[0] },
  { key: 'third_party', label: 'Third party', value: count(data.value?.service_principals.publishers, 'third_party'), color: SERIES[1] },
  { key: 'microsoft', label: 'Microsoft', value: count(data.value?.service_principals.publishers, 'microsoft'), color: SERIES[2] },
])
const appMeters = computed<Meter[]>(() => {
  const a = data.value!.apps
  return [
    { key: 'ownerless', label: 'No owners', value: a.ownerless, total: a.total, tone: 'high',
      hint: 'Nobody is accountable for rotating secrets or reviewing permissions.', to: tab('apps') },
    { key: 'creds', label: 'Hold a secret or certificate', value: a.with_credentials, total: a.total,
      hint: 'These can sign in as themselves; the rest rely on federation, managed identity or no sign-in at all.', to: tab('credentials') },
  ]
})

// Credentials
const credentialKindParts = computed<SplitPart[]>(() => [
  { key: 'secret', label: 'Client secrets', value: data.value!.credentials.secrets, color: SERIES[1] },
  { key: 'certificate', label: 'Certificates', value: data.value!.credentials.certificates, color: SERIES[0] },
])
const credentialStateParts = computed<SplitPart[]>(() => [
  { key: 'valid', label: 'Valid', value: state('valid'), color: '#0aac23' },
  { key: 'expiring', label: 'Expiring within 30 days', value: state('expiring'), color: SEVERITY.medium },
  { key: 'expired', label: 'Expired (still present)', value: state('expired'), color: MUTED },
  { key: 'unknown', label: 'No end date', value: state('unknown'), color: SEVERITY.unknown },
].filter((p) => p.value || p.key !== 'unknown'))
const lifetimeMeters = computed<Meter[]>(() => {
  const active = state('valid') + state('expiring')
  return [
    { key: 'long', label: 'Valid for more than 2 years', value: data.value!.credentials.long_lived_active, total: active, tone: 'medium',
      hint: 'Long-lived secrets stay useful to an attacker for longer; Microsoft recommends 6 months or less.' },
    { key: 'expiring', label: 'Expiring within 30 days', value: state('expiring'), total: active, tone: 'medium',
      hint: 'Rotate before expiry to avoid outages.' },
  ]
})

// Permissions
const riskParts = (rows: Bucket[]): SplitPart[] => {
  const by = Object.fromEntries(rows.map((r) => [r.value, r.total]))
  return SEVERITY_ORDER.filter((l) => by[l]).map((l) => ({
    key: l,
    label: l === 'unknown' ? 'Not classified' : l[0].toUpperCase() + l.slice(1),
    value: by[l],
    color: SEVERITY[l],
  }))
}
const consentParts = computed<SplitPart[]>(() => [
  { key: 'AllPrincipals', label: 'Admin consent for all users', value: count(data.value?.permissions.consents, 'AllPrincipals'), color: SERIES[1] },
  { key: 'Principal', label: 'Individual user consent', value: count(data.value?.permissions.consents, 'Principal'), color: SERIES[0] },
])
</script>
