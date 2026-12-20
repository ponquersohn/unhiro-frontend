<template>
  <div class="h-full min-h-0 overflow-auto">
    <div class="flex flex-col gap-8 pb-10">
      <div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
        <span v-for="d in data?.domains ?? []" :key="d.platform_id" class="flex items-center gap-1.5 text-slate-300">
          <span class="w-1.5 h-1.5 rounded-full bg-emerald-400" />{{ d.name }} <span class="text-slate-500">· collected {{ formatRelative(d.collected) }}</span>
        </span>
        <span v-if="data?.generated_at" class="text-slate-500">Summary computed {{ formatRelative(data.generated_at) }}</span>
        <button type="button" class="ml-auto inline-flex items-center gap-1.5 text-brand-400 hover:text-brand-300 disabled:opacity-50" :disabled="refreshing" @click="refresh">
          <RefreshCw class="w-3.5 h-3.5" :class="refreshing ? 'animate-spin' : ''" />{{ refreshing ? 'Recomputing…' : 'Recompute' }}
        </button>
      </div>
      <p v-if="error" class="text-sm text-amber-300" role="alert">{{ error }}</p>
      <div v-if="!data && !error" class="grid grid-cols-2 lg:grid-cols-5 gap-3" aria-busy="true">
        <div v-for="i in 5" :key="i" class="h-[118px] rounded-xl bg-surface-50 border border-slate-700/60 animate-pulse" />
      </div>
      <p v-else-if="data && !data.domains.length" class="text-sm text-slate-400">Nothing collected yet. Run the platform's task first.</p>

      <template v-else-if="data">
        <div class="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <KpiTile label="Users" :value="data.users.total" :icon="UserRound" :to="tab('user')" :sub="`${compact(data.users.enabled)} enabled`" />
          <KpiTile label="Groups" :value="data.groups.total" :icon="UsersRound" :to="tab('group')" />
          <KpiTile label="Computers" :value="data.computers.total" :icon="Monitor" :to="tab('computer')" :sub="`${compact(data.computers.enabled)} enabled · ${full(data.computers.controllers)} domain controllers`" />
          <KpiTile label="Organizational units" :value="data.objects.ou ?? 0" :icon="FolderTree" :to="tab('ou')" :sub="`${full(data.objects.gpo ?? 0)} group policies`" />
          <KpiTile label="Certificate templates" :value="data.objects.certificate_template ?? 0" :icon="FileBadge" :to="tab('certificate_template')" :sub="`${full(data.objects.certificate_authority ?? 0)} certificate authorities`" />
        </div>

        <div class="grid lg:grid-cols-5 gap-3">
          <OvCard class="lg:col-span-3" title="What needs attention" hint="Risk rules that matched objects in scope, worst first. Open a rule to see every match.">
            <FindingsList :findings="data.findings" :limit="9" />
          </OvCard>
          <OvCard class="lg:col-span-2" title="Risk by object type" hint="Objects that risk rules have scored, by their highest risk level.">
            <SeverityStrip :rows="riskRows" />
          </OvCard>
        </div>

        <OvSection title="Accounts" :icon="UserRound" description="Enabled users, and what makes their passwords easier to obtain." :to="tab('user')" link-label="All users">
          <div class="grid lg:grid-cols-3 gap-3">
            <OvCard title="Account weaknesses" hint="Share of enabled users."><MeterList :items="userMeters" /></OvCard>
            <OvCard title="Administrators" hint="Accounts in each administrative group, directly or through other groups.">
              <RankedBars :items="data.admins.map(ranked)" empty="No administrative groups collected" />
            </OvCard>
            <OvCard title="Matched to people" hint="Accounts linked to an identity by Entra sync, email or UPN.">
              <SplitBar tall :parts="peopleParts" label="Accounts by identity match" />
            </OvCard>
          </div>
        </OvSection>

        <OvSection title="Computers and groups" :icon="Monitor" :to="tab('computer')" link-label="All computers">
          <div class="grid lg:grid-cols-3 gap-3">
            <OvCard title="Computer weaknesses" hint="Share of enabled computers."><MeterList :items="computerMeters" /></OvCard>
            <OvCard title="Operating systems" hint="Enabled computers."><RankedBars :items="data.systems.map(ranked)" /></OvCard>
            <OvCard title="Groups by scope" :hint="`${full(data.groups.total)} groups`"><SplitBar tall :parts="groupParts" label="Groups by scope" /></OvCard>
          </div>
        </OvSection>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { FileBadge, FolderTree, Monitor, RefreshCw, UserRound, UsersRound } from 'lucide-vue-next'
import { activeDirectoryApi, type DirectoryOverview } from '@/lib/api'
import { directorySections, useInventorySource } from '@/lib/inventory-source'
import { formatRelative } from '@/lib/utils'
import FindingsList from '@/components/overview/FindingsList.vue'
import KpiTile from '@/components/overview/KpiTile.vue'
import MeterList, { type Meter } from '@/components/overview/MeterList.vue'
import OvCard from '@/components/overview/OvCard.vue'
import OvSection from '@/components/overview/OvSection.vue'
import RankedBars from '@/components/overview/RankedBars.vue'
import SeverityStrip, { type SeverityRow } from '@/components/overview/SeverityStrip.vue'
import SplitBar, { type SplitPart } from '@/components/overview/SplitBar.vue'
import { compact, full, MUTED, SERIES } from '@/components/overview/palette'

const source = useInventorySource()
const queryClient = useQueryClient()
const key = computed(() => ['directory-overview', source.value ?? 'all'])
const { data, error: queryError } = useQuery<DirectoryOverview>({ queryKey: key, queryFn: () => activeDirectoryApi.overview(source.value), staleTime: 60_000 })
const error = computed(() => (queryError.value ? String(queryError.value) : ''))
const refreshing = ref(false)
async function refresh() {
  refreshing.value = true
  try {
    queryClient.setQueryData(key.value, await activeDirectoryApi.overview(source.value, true))
  } finally {
    refreshing.value = false
  }
}

const tab = (section: string) => ({ path: '/inventory/directory', query: { section, platform: source.value ? String(source.value) : undefined } })
const ranked = (row: { value: string; total: number }) => ({ key: row.value, label: row.value, value: row.total })
const riskRows = computed<SeverityRow[]>(() =>
  Object.entries(directorySections).filter(([k]) => data.value?.risk[k]).map(([k, label]) => ({ key: k, label, counts: data.value!.risk[k], to: tab(k) })))

const userMeters = computed<Meter[]>(() => {
  const u = data.value!.users
  return [
    { key: 'stale', label: 'Not used for 90 days', value: u.stale, total: u.enabled, tone: 'medium' },
    { key: 'never', label: 'Password never expires', value: u.never_expires, total: u.enabled, tone: 'medium' },
    { key: 'spn', label: 'Password can be cracked (SPN)', value: u.spn, total: u.enabled, tone: 'high' },
    { key: 'empty', label: 'Password not required', value: u.no_password, total: u.enabled, tone: 'medium' },
    { key: 'preauth', label: 'No Kerberos pre-authentication', value: u.no_preauth, total: u.enabled, tone: 'high' },
  ]
})
const computerMeters = computed<Meter[]>(() => {
  const c = data.value!.computers
  return [
    { key: 'laps', label: 'Local admin password in LAPS', value: c.laps, total: c.enabled, tone: 'good' },
    { key: 'stale', label: 'Not used for 90 days', value: c.stale, total: c.enabled, tone: 'medium' },
    { key: 'delegation', label: 'Unconstrained delegation', value: c.unconstrained, total: c.enabled, tone: 'high' },
  ]
})
const peopleParts = computed<SplitPart[]>(() => [
  { key: 'entra', label: 'Same person as an Entra ID account', value: data.value!.people.entra ?? 0, color: SERIES[0] },
  { key: 'directory', label: 'Only in Active Directory', value: data.value!.people.directory ?? 0, color: SERIES[1] },
  { key: 'none', label: 'No email or UPN', value: data.value!.people.none ?? 0, color: MUTED },
])
const SCOPES: Record<string, string> = { global: 'Global', universal: 'Universal', 'domain local': 'Domain local' }
const groupParts = computed<SplitPart[]>(() => Object.entries(SCOPES).map(([scope, label], i) => ({
  key: scope, label, value: data.value!.groups.scopes.find((s) => s.value === scope)?.total ?? 0, color: SERIES[i] })))
</script>
