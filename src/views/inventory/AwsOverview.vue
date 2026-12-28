<template>
  <div class="h-full min-h-0 overflow-auto">
    <div class="flex flex-col gap-8 pb-10">
      <div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400">
        <span v-if="data?.generated_at">Summary computed {{ formatRelative(data.generated_at) }}</span>
        <button type="button" class="ml-auto inline-flex items-center gap-1.5 text-brand-400 hover:text-brand-300 disabled:opacity-50" :disabled="refreshing" @click="refresh">
          <RefreshCw class="w-3.5 h-3.5" :class="refreshing ? 'animate-spin' : ''" />{{ refreshing ? 'Recomputing…' : 'Recompute' }}
        </button>
      </div>
      <p v-if="error" class="text-sm text-amber-300" role="alert">Could not load the overview.</p>
      <div v-if="!data && !error" class="grid grid-cols-2 lg:grid-cols-5 gap-3" aria-busy="true">
        <div v-for="i in 5" :key="i" class="h-[118px] rounded-xl bg-surface-50 border border-slate-700/60 animate-pulse" />
      </div>
      <p v-else-if="data && !data.accounts.total" class="text-sm text-slate-400">Nothing collected yet. Run the platform's task first.</p>

      <template v-else-if="data">
        <p v-if="data.accounts.limits_unknown" class="rounded-lg border border-slate-700/60 bg-surface-50 px-4 py-3 text-xs text-slate-300">
          The policies of the organization (SCPs) could not be read for {{ full(data.accounts.limits_unknown) }} {{ data.accounts.limits_unknown === 1 ? 'account' : 'accounts' }}. They can only take access away, so access may look wider than it is.
        </p>
        <div class="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <KpiTile label="Accounts" :value="data.accounts.total" :icon="Cloud" :to="tab('account')" :sub="data.accounts.left ? `${full(data.accounts.left)} no longer present` : undefined" />
          <KpiTile label="Users" :value="data.users.total" :icon="UserRound" :to="tab('user')" :sub="`${compact(data.users.console)} with console sign-in`" />
          <KpiTile label="Roles" :value="data.roles.total" :icon="ShieldCheck" :to="tab('role')" :sub="`${compact(data.roles.service_linked)} service-linked · ${compact(data.roles.sso)} Identity Center`" />
          <KpiTile label="Active access keys" :value="data.keys.active" :icon="KeyRound" :to="tab('access_key')" :sub="`${full(data.keys.old)} older than a year`" />
          <KpiTile label="Secrets" :value="data.objects.secret ?? 0" :icon="Lock" :to="tab('secret')" />
        </div>
        <div class="grid lg:grid-cols-5 gap-3">
          <OvCard class="lg:col-span-3" title="What needs attention" hint="Risk rules that matched objects in scope, worst first. Open a rule to see every match.">
            <FindingsList :findings="data.findings" :limit="9" />
          </OvCard>
          <OvCard class="lg:col-span-2" title="Risk by object type" hint="Objects that risk rules have scored, by their highest risk level.">
            <SeverityStrip :rows="riskRows" />
          </OvCard>
        </div>
        <OvSection title="Who has power" :icon="ShieldCheck" description="Worked out from every policy that applies, not only from policy names." :to="tab('role')" link-label="All roles">
          <div class="grid lg:grid-cols-3 gap-3">
            <OvCard title="Roles" hint="Share of all roles."><MeterList :items="roleMeters" /></OvCard>
            <OvCard title="Users" hint="Share of all users."><MeterList :items="userMeters" /></OvCard>
            <OvCard title="Resources" hint="Objects of each type Unhiro reads."><RankedBars :items="data.resources.map((r) => ({ key: r.value, label: r.value, value: r.total }))" /></OvCard>
          </div>
        </OvSection>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { Cloud, KeyRound, Lock, RefreshCw, ShieldCheck, UserRound } from 'lucide-vue-next'
import { awsApi, type AwsOverview } from '@/lib/api'
import { useAwsSections, useInventorySource } from '@/lib/inventory-source'
import { formatRelative } from '@/lib/utils'
import FindingsList from '@/components/overview/FindingsList.vue'
import KpiTile from '@/components/overview/KpiTile.vue'
import MeterList, { type Meter } from '@/components/overview/MeterList.vue'
import OvCard from '@/components/overview/OvCard.vue'
import OvSection from '@/components/overview/OvSection.vue'
import RankedBars from '@/components/overview/RankedBars.vue'
import SeverityStrip, { type SeverityRow } from '@/components/overview/SeverityStrip.vue'
import { compact, full } from '@/components/overview/palette'

const source = useInventorySource()
const { sections } = useAwsSections()
const queryClient = useQueryClient()
const key = computed(() => ['aws-overview', source.value ?? 'all'])
const { data, error } = useQuery<AwsOverview>({ queryKey: key, queryFn: () => awsApi.overview(source.value), staleTime: 60_000 })
const refreshing = ref(false)
async function refresh() {
  refreshing.value = true
  try {
    queryClient.setQueryData(key.value, await awsApi.overview(source.value, true))
  } finally {
    refreshing.value = false
  }
}
const tab = (section: string) => ({ path: '/inventory/aws', query: { section, platform: source.value ? String(source.value) : undefined } })
const riskRows = computed<SeverityRow[]>(() =>
  Object.entries(sections.value).filter(([k]) => data.value?.risk[k]).map(([k, label]) => ({ key: k, label, counts: data.value!.risk[k], to: tab(k) })))
const roleMeters = computed<Meter[]>(() => {
  const r = data.value!.roles
  return [
    { key: 'admin', label: 'Administrators', value: r.admins, total: r.total, tone: 'medium' },
    { key: 'escalate', label: 'Can become administrator', value: r.can_escalate, total: r.total, tone: 'high' },
    { key: 'secrets', label: 'Can read a secret', value: r.read_secrets, total: r.total, tone: 'medium' },
    { key: 'outside', label: 'Open to an account not known to be ours', value: r.outside, total: r.total, tone: 'medium' },
  ]
})
const userMeters = computed<Meter[]>(() => {
  const u = data.value!.users
  return [
    { key: 'admin', label: 'Administrators', value: u.admins, total: u.total, tone: 'medium' },
    { key: 'escalate', label: 'Can become administrator', value: u.can_escalate, total: u.total, tone: 'high' },
    { key: 'secrets', label: 'Can read a secret', value: u.read_secrets, total: u.total, tone: 'medium' },
    { key: 'mfa', label: 'Console sign-in without MFA', value: u.no_mfa, total: u.total, tone: 'high' },
  ]
})
</script>
