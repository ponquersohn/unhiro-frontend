<template>
  <div class="flex flex-col gap-8 pb-10">
    <!-- Status line -->
    <div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
      <span class="flex items-center gap-1.5">
        <span class="w-1.5 h-1.5 rounded-full" :class="running ? 'bg-indigo-400 animate-pulse' : gaps ? 'bg-amber-400' : 'bg-emerald-400'" />
        <template v-if="running">Collecting {{ running.dataset }}…</template>
        <template v-else-if="gaps">{{ gaps }} dataset{{ gaps === 1 ? '' : 's' }} with gaps</template>
        <template v-else>All datasets collected</template>
      </span>
      <span v-if="data?.collected?.newest">Last collected {{ formatRelative(data.collected.newest) }}</span>
      <span v-if="data?.generated_at" class="text-slate-500">Summary computed {{ formatRelative(data.generated_at) }}</span>
      <button type="button" class="ml-auto inline-flex items-center gap-1.5 text-brand-400 hover:text-brand-300 disabled:opacity-50" :disabled="refreshing" @click="refresh">
        <RefreshCw class="w-3.5 h-3.5" :class="refreshing ? 'animate-spin' : ''" />
        {{ refreshing ? 'Recomputing…' : 'Recompute' }}
      </button>
    </div>

    <p v-if="error" class="text-sm text-amber-300" role="alert">{{ error }}</p>

    <!-- Skeleton -->
    <div v-if="!data" class="grid grid-cols-2 lg:grid-cols-5 gap-3" aria-busy="true">
      <div v-for="i in 5" :key="i" class="h-[118px] rounded-xl bg-surface-50 border border-slate-700/60 animate-pulse" />
    </div>

    <template v-else>
      <!-- Headline -->
      <div class="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiTile label="Resources" :value="data.resources.total" :icon="Boxes" :to="section('resources')"
          :sub="`${typeCount} types · ${regions.length} regions`" />
        <KpiTile label="Subscriptions" :value="data.estate.subscriptions" :icon="Building2" :to="section('subscriptions')"
          :sub="`${full(data.estate.resource_groups)} resource groups · ${full(data.estate.management_groups)} management groups`" />
        <KpiTile label="Role assignments" :value="data.access.assignments" :icon="KeyRound" :to="section('role-assignments')"
          :alert="unresolved ? `${full(unresolved)} to unknown principals` : undefined" tone="medium"
          :sub="`${full(data.access.roles_in_use)} of ${full(data.access.role_definitions.total)} roles in use`" />
        <KpiTile label="Key vaults" :value="data.key_vaults.total" :icon="Vault" :to="section('key-vaults')"
          :alert="data.key_vaults.public_network ? `${full(data.key_vaults.public_network)} publicly reachable` : undefined" tone="high"
          :sub="`${pct(data.key_vaults.access_policies, data.key_vaults.total)} on legacy access policies`" />
        <KpiTile label="Flagged objects" :value="flagged" :icon="ShieldAlert" to="/settings/risk-rules"
          :alert="highOrWorse ? `${full(highOrWorse)} high or critical` : undefined" :tone="criticalCount ? 'critical' : 'high'"
          :sub="`${data.findings.length} rule${data.findings.length === 1 ? '' : 's'} triggered`" />
      </div>

      <!-- Attention -->
      <div class="grid lg:grid-cols-5 gap-3">
        <OvCard class="lg:col-span-3" title="What needs attention" hint="Risk rules that matched Azure objects, worst first. Open a rule to see every match.">
          <FindingsList :findings="data.findings" unit="objects" />
        </OvCard>
        <OvCard class="lg:col-span-2" title="How much is risk-assessed"
          :hint="`Rules currently assess subscriptions, key vaults and role assignments; most resource types are inventoried only.`">
          <div class="flex items-baseline gap-2">
            <span class="text-2xl font-semibold text-slate-50">{{ pct(assessed, data.resources.total) }}</span>
            <span class="text-xs text-slate-400">of resources assessed · {{ full(assessed) }} of {{ full(data.resources.total) }}</span>
          </div>
          <SplitBar :parts="riskParts" label="Resources by risk level" />
        </OvCard>
      </div>

      <!-- Access -->
      <OvSection title="Who has access" :icon="Users" description="Azure RBAC role assignments, from management groups down to single resources." :to="section('role-assignments')" link-label="All assignments">
        <div class="grid lg:grid-cols-3 gap-3">
          <OvCard title="Assigned to" :hint="`${full(data.access.assignments)} assignments by Entra ID principal type`">
            <SplitBar tall :parts="principalParts" label="Role assignments by principal type" />
            <p v-if="unresolved" class="text-xs text-slate-500 leading-snug">
              Unknown principals are not in the linked Entra ID data: deleted objects, other tenants, or a directory sync that has not run.
            </p>
          </OvCard>
          <OvCard title="Granted at" hint="The scope each assignment applies to. Higher scopes inherit down to everything below.">
            <SplitBar tall :parts="scopeParts" label="Role assignments by scope level" />
          </OvCard>
          <OvCard title="Most assigned roles" :hint="`${full(data.access.role_definitions.builtin)} built-in and ${full(data.access.role_definitions.custom)} custom roles defined`">
            <RankedBars :items="roleItems" :limit="6" />
          </OvCard>
        </div>
        <div class="grid sm:grid-cols-3 gap-3">
          <MiniStat label="Deny assignments" :value="data.access.deny_assignments" hint="Block actions even where a role allows them; usually set by managed apps such as Databricks." />
          <MiniStat label="Users with owner-level control" :value="data.access.privileged.users" hint="Confirmed users who can assign roles or manage resources. Needs Entra membership sync to resolve groups." />
          <MiniStat label="Service principals with owner-level control" :value="data.access.privileged.service_principals" hint="Confirmed applications and managed identities that can assign roles or manage resources." />
        </div>
      </OvSection>

      <!-- Key vaults -->
      <OvSection title="Key vaults" :icon="Vault" description="Where secrets, keys and certificates live, and who can reach them." :to="section('key-vaults')" link-label="All vaults">
        <div class="grid lg:grid-cols-3 gap-3">
          <OvCard title="Permission model" hint="Azure RBAC is the recommended model. Access policies grant data-plane rights per vault and bypass RBAC review.">
            <SplitBar tall :parts="vaultModelParts" label="Key vaults by permission model" />
            <div class="rounded-lg bg-slate-800/60 ring-1 ring-slate-700/50 px-3 py-2.5 text-xs text-slate-300 leading-relaxed">
              <span class="font-semibold text-slate-100 tabular-nums">{{ full(data.key_vaults.access_policy_entries) }}</span>
              access-policy entries across those vaults: one per principal granted rights directly on a vault.
              These are <em class="not-italic text-slate-100">Key Vault access policies</em>, not Azure Policy.
            </div>
          </OvCard>
          <OvCard class="lg:col-span-2" title="Exposure" hint="Share of all key vaults with each weakness.">
            <MeterList :items="vaultMeters" />
          </OvCard>
        </div>
      </OvSection>

      <!-- Resources -->
      <OvSection title="What's deployed" :icon="Boxes" :description="`${full(data.resources.total)} resources across ${typeCount} resource types in ${categories.length} service areas.`" :to="section('resources')" link-label="All resources">
        <div class="grid lg:grid-cols-5 gap-3">
          <OvCard class="lg:col-span-2" title="By service area" hint="Select an area to see its resource types.">
            <div class="flex flex-col gap-0.5" role="listbox" aria-label="Service areas">
              <button
                v-for="c in categories"
                :key="c.name"
                type="button"
                role="option"
                :aria-selected="c.name === selectedCategory"
                class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-md px-2 py-1.5 -mx-2 text-left transition-colors"
                :class="c.name === selectedCategory ? 'bg-brand-500/10 ring-1 ring-brand-500/40' : 'hover:bg-slate-700/30'"
                @click="selectedCategory = c.name"
              >
                <span class="flex items-baseline gap-2 min-w-0">
                  <span class="truncate text-xs" :class="c.name === selectedCategory ? 'text-white font-medium' : 'text-slate-200'">{{ c.name }}</span>
                  <span class="text-xs text-slate-500 shrink-0">{{ c.types.length }} type{{ c.types.length === 1 ? '' : 's' }}</span>
                </span>
                <span class="text-xs tabular-nums text-slate-300">{{ full(c.total) }}</span>
                <span class="col-span-2 h-1.5 rounded-full bg-slate-700/40 overflow-hidden">
                  <span class="block h-full rounded-full" :style="{ width: Math.max(0.6, (c.total / categories[0].total) * 100) + '%', background: c.name === selectedCategory ? SERIES[0] : '#4b6a99' }" />
                </span>
              </button>
            </div>
          </OvCard>
          <OvCard class="lg:col-span-3" :title="selectedCategory || 'Resource types'" :hint="categoryHint">
            <RankedBars :items="typeItems" :limit="10" sub-mono />
          </OvCard>
        </div>
        <div class="grid lg:grid-cols-5 gap-3">
          <OvCard class="lg:col-span-3" title="Regions" :hint="`${regions.length} regions; ${geographies} geographies`">
            <RankedBars :items="regionItems" :limit="8" />
          </OvCard>
          <OvCard class="lg:col-span-2" title="Freshness" hint="Each scan marks every object Stale, then confirms subscriptions as they complete.">
            <SplitBar tall :parts="freshnessParts" label="Resources by scan state" />
            <p class="text-xs uppercase tracking-wider text-slate-500 pt-1">Subscriptions collected per dataset</p>
            <MeterList compact :items="coverageMeters" />
          </OvCard>
        </div>
      </OvSection>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { Boxes, Building2, KeyRound, RefreshCw, ShieldAlert, Users, Vault } from 'lucide-vue-next'
import { azureRequest } from '@/lib/azure-api'
import { plural, region, resourceType, type ResourceTypeInfo } from '@/lib/azure-names'
import { formatRelative } from '@/lib/utils'
import { entityHref } from '@/lib/entities'
import FindingsList from '@/components/overview/FindingsList.vue'
import KpiTile from '@/components/overview/KpiTile.vue'
import MeterList, { type Meter } from '@/components/overview/MeterList.vue'
import MiniStat from '@/components/overview/MiniStat.vue'
import OvCard from '@/components/overview/OvCard.vue'
import OvSection from '@/components/overview/OvSection.vue'
import RankedBars, { type RankedItem } from '@/components/overview/RankedBars.vue'
import SplitBar, { type SplitPart } from '@/components/overview/SplitBar.vue'
import { compact, full, MUTED, ORDINAL, pct, SERIES, SEVERITY, SEVERITY_ORDER } from '@/components/overview/palette'

interface Bucket { value: string | null; total: number }
interface CoverageRow { subscription: string; dataset: string; state: string; item_count: number }

const props = defineProps<{ platformId: number; coverage: CoverageRow[]; subscriptions: string[] }>()

const queryClient = useQueryClient()
const key = computed(() => ['azure-overview', props.platformId])
const { data, error: queryError } = useQuery({
  queryKey: key,
  queryFn: () => azureRequest(props.platformId, 'overview'),
  staleTime: 60_000,
})
const error = computed(() => (queryError.value ? String(queryError.value) : ''))
const refreshing = ref(false)
async function refresh() {
  refreshing.value = true
  try {
    queryClient.setQueryData(key.value, await azureRequest(props.platformId, 'overview?refresh=true'))
  } finally {
    refreshing.value = false
  }
}

const section = (name: string, extra: Record<string, string> = {}) => ({
  path: '/inventory/azure',
  query: { platform: String(props.platformId), section: name, ...extra },
})

// Coverage (dataset collection state)
const running = computed(() => props.coverage.find((r) => r.state === 'Running'))
const gaps = computed(() => props.coverage.filter((r) => ['Expired', 'Unavailable', 'Partial'].includes(r.state)).length)

// Headline
const unresolved = computed(() => data.value?.access.principals.find((p: Bucket) => p.value === 'unresolved')?.total ?? 0)
const flagged = computed(() => (data.value?.findings ?? []).reduce((s: number, f: any) => s + f.objects, 0))
const highOrWorse = computed(() => (data.value?.findings ?? []).filter((f: any) => ['critical', 'high'].includes(f.risk_level)).reduce((s: number, f: any) => s + f.objects, 0))
const criticalCount = computed(() => (data.value?.findings ?? []).filter((f: any) => f.risk_level === 'critical').length)

// Risk assessment
const assessed = computed(() => (data.value?.resources.risk ?? []).filter((b: Bucket) => b.value !== 'unassessed').reduce((s: number, b: Bucket) => s + b.total, 0))
const riskParts = computed<SplitPart[]>(() => {
  const by = Object.fromEntries((data.value?.resources.risk ?? []).map((b: Bucket) => [b.value, b.total]))
  return SEVERITY_ORDER.filter((l) => by[l]).map((l) => ({
    key: l,
    label: l === 'none' ? 'Assessed, no findings' : l === 'unassessed' ? 'Not assessed' : l[0].toUpperCase() + l.slice(1),
    value: by[l],
    color: SEVERITY[l],
  }))
})

// Access
const PRINCIPALS: Record<string, string> = { group: 'Groups', service_principal: 'Service principals', user: 'Users', unresolved: 'Unknown principals' }
const principalParts = computed<SplitPart[]>(() =>
  (data.value?.access.principals ?? []).map((b: Bucket, i: number) => ({
    key: b.value!,
    label: PRINCIPALS[b.value!] ?? b.value!,
    value: b.total,
    color: b.value === 'unresolved' ? MUTED : SERIES[i],
  })),
)
const SCOPES: Record<string, [string, string]> = {
  management_group: ['Management group', 'inherits to many subscriptions'],
  subscription: ['Subscription', 'everything in one subscription'],
  resource_group: ['Resource group', 'one resource group'],
  resource: ['Single resource', 'narrowest scope'],
}
const scopeParts = computed<SplitPart[]>(() =>
  (data.value?.access.scopes ?? []).map((b: Bucket, i: number) => ({
    key: b.value!,
    label: SCOPES[b.value!]?.[0] ?? b.value!,
    hint: SCOPES[b.value!]?.[1],
    value: b.total,
    color: ORDINAL[i],
  })),
)
const roleItems = computed<RankedItem[]>(() =>
  (data.value?.access.top_roles ?? []).map((r: any) => ({
    key: r.uid ?? r.name,
    label: r.name,
    tag: r.builtin ? undefined : 'Custom',
    value: r.total,
    to: r.uid ? entityHref('azure', r.uid, props.platformId) : undefined,
  })),
)

// Key vaults
const vaultModelParts = computed<SplitPart[]>(() => {
  const v = data.value!.key_vaults
  return [
    { key: 'policies', label: 'Access policies (legacy)', value: v.access_policies, color: SERIES[1] },
    { key: 'rbac', label: 'Azure RBAC', value: v.rbac, color: SERIES[0] },
  ]
})
const vaultMeters = computed<Meter[]>(() => {
  const v = data.value!.key_vaults
  return [
    { key: 'public', label: 'Reachable from public networks', value: v.public_network, total: v.total, tone: 'high',
      hint: 'Public network access is enabled; anyone with credentials can connect from the internet.', to: section('key-vaults') },
    { key: 'legacy', label: 'Using legacy access policies', value: v.access_policies, total: v.total, tone: 'medium',
      hint: 'Data-plane rights are granted per vault and are invisible to RBAC reviews and PIM.' },
    { key: 'purge', label: 'Purge protection disabled', value: v.purge_disabled, total: v.total, tone: 'high',
      hint: 'Deleted vaults and secrets can be permanently purged during the retention period.' },
  ]
})

// Resources
type TypeRow = ResourceTypeInfo & { total: number }
const types = computed<TypeRow[]>(() => (data.value?.resources.types ?? []).filter((b: Bucket) => b.value).map((b: Bucket) => ({ ...resourceType(b.value), total: b.total })))
const typeCount = computed(() => types.value.length)
const categories = computed(() => {
  const by = new Map<string, { name: string; total: number; types: TypeRow[] }>()
  for (const t of types.value) {
    const c = by.get(t.category) ?? { name: t.category, total: 0, types: [] }
    c.total += t.total
    c.types.push(t)
    by.set(t.category, c)
  }
  return [...by.values()].sort((a, b) => b.total - a.total)
})
const selectedCategory = ref('')
watch(categories, (cs) => {
  if (!cs.some((c) => c.name === selectedCategory.value)) selectedCategory.value = cs[0]?.name ?? ''
}, { immediate: true })
const currentCategory = computed(() => categories.value.find((c) => c.name === selectedCategory.value))
const categoryHint = computed(() => {
  const c = currentCategory.value
  if (!c) return ''
  const services = new Set(c.types.map((t) => t.service))
  return `${full(c.total)} resources · ${c.types.length} types · ${services.size} service${services.size === 1 ? '' : 's'}`
})
const typeItems = computed<RankedItem[]>(() =>
  (currentCategory.value?.types ?? []).map((t) => ({
    key: t.type,
    label: plural(t.name),
    sub: t.type,
    title: `${t.service} · ${t.type}`,
    value: t.total,
    to: section('resources', { type: t.type }),
  })),
)
const regions = computed(() => {
  const by = new Map<string, { code: string; name: string; geography: string; total: number }>()
  for (const b of (data.value?.resources.locations ?? []) as Bucket[]) {
    const r = region(b.value)
    const cur = by.get(r.code) ?? { ...r, total: 0 }
    cur.total += b.total
    by.set(r.code, cur)
  }
  return [...by.values()].sort((a, b) => b.total - a.total)
})
const geographies = computed(() => new Set(regions.value.map((r) => r.geography).filter(Boolean)).size)
const regionItems = computed<RankedItem[]>(() =>
  regions.value.map((r) => ({ key: r.code, label: r.name, sub: r.geography, value: r.total, to: section('resources', { location: r.code }) })),
)
const FRESHNESS: Record<string, [string, string]> = {
  Complete: ['Confirmed by latest scan', '#0aac23'],
  Partial: ['Confirmed, access partly resolved', SEVERITY.medium],
  Stale: ['Not confirmed by latest scan', MUTED],
}
const freshnessParts = computed<SplitPart[]>(() =>
  (data.value?.resources.coverage ?? []).map((b: Bucket) => ({
    key: b.value!,
    label: FRESHNESS[b.value!]?.[0] ?? b.value!,
    value: b.total,
    color: FRESHNESS[b.value!]?.[1] ?? SERIES[5],
  })),
)
const DATASETS: Record<string, string> = {
  subscriptions: 'Subscriptions',
  'resource-groups': 'Resource groups',
  resources: 'Resources',
  'key-vaults': 'Key vaults',
  'role-assignments': 'Role assignments',
  'role-eligibilities': 'Eligible roles (PIM)',
  'role-definitions': 'Role definitions',
  denies: 'Deny assignments',
}
const coverageMeters = computed<Meter[]>(() => {
  const saved = new Set(props.subscriptions)
  const total = saved.size
  return Object.entries(DATASETS).map(([dataset, label]) => {
    const ok = props.coverage.filter((r) => r.dataset === dataset && r.state === 'Available' && saved.has(r.subscription)).length
    return {
      key: dataset,
      label,
      value: ok,
      total,
      tone: ok === total ? 'good' : 'medium',
      to: section('coverage'),
    } as Meter
  })
})
</script>
