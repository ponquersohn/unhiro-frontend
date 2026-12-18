<template>
  <div class="grid grid-cols-1 xl:grid-cols-3 gap-5 items-start">
    <div class="xl:col-span-2 space-y-5">
      <section class="card p-5">
        <header class="flex items-center justify-between mb-3">
          <h2 class="text-sm font-medium text-slate-200">What needs attention</h2>
          <span v-if="findings.length" class="text-xs text-slate-500">{{ findings.length }} findings</span>
        </header>
        <ul v-if="findings.length" class="divide-y divide-slate-700/40">
          <li v-for="f in findings" :key="f.id">
            <button class="w-full py-2.5 flex items-center gap-3 text-left group" @click="emit('finding', f.id)">
              <span class="w-16 shrink-0"><RiskBadge :level="f.risk_level" /></span>
              <span class="text-sm text-slate-200 flex-1 min-w-0 group-hover:text-indigo-300">{{ f.rule_display || humanize(f.rule_name) }}</span>
              <span class="text-xs text-slate-500 capitalize">{{ f.risk_category }}</span>
            </button>
          </li>
        </ul>
        <p v-else class="text-sm text-slate-400">No risk findings for this user.</p>
      </section>

      <section class="card p-5">
        <h2 class="text-sm font-medium text-slate-200 mb-3">Access</h2>
        <ul class="divide-y divide-slate-700/40">
          <li v-for="item in access" :key="item.label">
            <button class="w-full py-2.5 flex items-center gap-3 text-left group disabled:cursor-default" :disabled="!item.count" @click="item.open()">
              <component :is="item.icon" class="w-4 h-4 shrink-0 text-slate-500" />
              <span class="flex-1 text-sm" :class="item.count ? 'text-slate-200 group-hover:text-indigo-300' : 'text-slate-500'">{{ item.label }}</span>
              <span class="text-sm tabular-nums" :class="item.count ? 'text-slate-200' : 'text-slate-500'">{{ item.count ? item.count.toLocaleString() : 'None' }}</span>
              <ChevronRight class="w-4 h-4" :class="item.count ? 'text-slate-500' : 'invisible'" />
            </button>
          </li>
        </ul>
      </section>
    </div>

    <div class="space-y-5">
      <section class="card p-5">
        <h2 class="text-sm font-medium text-slate-200 mb-3">Account</h2>
        <dl class="space-y-2.5 text-xs">
          <div v-for="fact in account" :key="fact.label" class="flex items-baseline justify-between gap-4">
            <dt class="text-slate-500 shrink-0">{{ fact.label }}</dt><dd class="text-slate-200 text-right min-w-0 break-words" :title="fact.title">{{ fact.value }}</dd>
          </div>
          <div v-if="persona" class="flex items-baseline justify-between gap-4"><dt class="text-slate-500 shrink-0">Identity</dt><dd class="min-w-0"><EntityLink :entity="persona" /></dd></div>
        </dl>
      </section>
      <section v-if="p.data_blast_radius_level" class="card p-5">
        <h2 class="text-sm font-medium text-slate-200 mb-3 flex items-center justify-between">Data Blast Radius<RiskBadge :level="p.data_blast_radius_level" /></h2>
        <BlastRadiusFacts :properties="p" />
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Box, ChevronRight, Cloud, Link2, ShieldCheck, Users } from 'lucide-vue-next'
import type { EntityDetail } from '@/lib/entity-api'
import { humanize } from '@/lib/entities'
import { formatDate, timeSince } from '@/lib/utils'
import EntityLink from '@/components/entity/EntityLink.vue'
import RiskBadge from '@/components/ui/RiskBadge.vue'
import BlastRadiusFacts from './BlastRadiusFacts.vue'

const props = defineProps<{ detail: EntityDetail }>()
const emit = defineEmits<{ tab: [id: string]; relation: [relation: string]; finding: [id: string] }>()
const p = computed(() => props.detail.entity?.properties ?? {})
const persona = computed(() => props.detail.identities?.[0])

const LEVELS = ['critical', 'high', 'medium', 'low']
const rank = (level: string) => (LEVELS.includes(level) ? LEVELS.indexOf(level) : LEVELS.length)
const findings = computed(() => [...props.detail.findings].sort((a, b) => rank(a.risk_level) - rank(b.risk_level)))

const count = (relation: string) => props.detail.relationship_summary.filter((s) => s.relation === relation).reduce((n, s) => n + s.count, 0)
const access = computed(() => [
  { label: 'Directory roles', icon: ShieldCheck, count: count('HAS_DIRECTORY_ROLE'), open: () => emit('relation', 'HAS_DIRECTORY_ROLE') },
  { label: 'Direct Azure access', icon: Cloud, count: count('HAS_AZURE_ASSIGNMENT') + count('GRANTS_TO'), open: () => emit('tab', 'azure') },
  { label: 'Owned applications', icon: Box, count: count('OWNED_BY'), open: () => emit('relation', 'OWNED_BY') },
  { label: 'Groups', icon: Users, count: count('MEMBER_OF'), open: () => emit('relation', 'MEMBER_OF') },
  { label: 'Permissions given to apps', icon: Link2, count: props.detail.access.delegations_total, open: () => emit('tab', 'access') },
])

const account = computed(() => {
  const u = p.value
  const when = (value?: string) => ({ value: value ? timeSince(value) : '', title: value ? formatDate(value) : undefined })
  const same = u.mail && u.mail.toLowerCase() === u.user_principal_name?.toLowerCase()
  return [
    { label: 'Type', value: u.user_type },
    { label: 'Mail', value: same ? '' : u.mail },
    { label: 'Created', ...when(u.created_datetime) },
    { label: 'Password changed', ...when(u.last_password_change_datetime) },
    { label: 'Managed in', value: u.account_enabled == null ? '' : u.on_premises_sync_enabled ? 'On-premises AD, synced' : 'Entra only' },
    { label: 'Last synced here', ...when(u.last_seen_at) },
  ].filter((f) => f.value) as { label: string; value: string; title?: string }[]
})
</script>
