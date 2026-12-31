<template>
  <div>
    <input v-if="entries.length > 12" v-model="search" class="input-base !text-xs mb-3 max-w-sm" placeholder="Find by name or account…" aria-label="Find in this list" />
    <p v-if="!entries.length" class="text-sm text-slate-400">{{ empty }}</p>
    <div v-for="group in groups" :key="group.result" class="mb-4 last:mb-0">
      <h3 class="flex items-center gap-2 text-xs font-medium" :class="RESULT[group.result].color">{{ RESULT[group.result].label }} · {{ group.items.length.toLocaleString() }}<span class="font-normal text-slate-500">{{ RESULT[group.result].hint }}</span></h3>
      <ul class="mt-1 divide-y divide-slate-700/40">
        <li v-for="e in group.items.slice(0, limits[group.result] ?? STEP)" :key="key(e)" class="py-2.5 text-xs">
          <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <EntityLink :entity="{ kind: 'aws', id: e.object_id, name: e.name, platform_id: platformId }" />
            <span class="text-slate-500">{{ typeName(e) }} · {{ e.account_id }}{{ e.region ? ` · ${e.region}` : '' }}</span>
            <span v-if="e.is_admin" class="text-amber-300">administrator</span>
            <span v-if="e.capability" class="text-slate-400">{{ e.title }}</span>
            <button type="button" class="ml-auto text-slate-400 hover:text-slate-200" :aria-expanded="open.has(key(e))" @click="toggle(key(e))">{{ open.has(key(e)) ? 'Hide' : 'Why?' }}</button>
          </div>
          <p class="mt-1 text-slate-400">{{ because(e) }}</p>
          <div v-if="open.has(key(e))" class="mt-2 space-y-3 rounded-lg bg-surface px-3 py-2.5">
            <div v-for="d in [e, ...e.needs]" :key="d.action + d.resource">
              <p class="text-slate-300"><code>{{ d.action }}</code> on <code class="break-all">{{ d.resource }}</code>: <span :class="RESULT[d.result].color">{{ RESULT[d.result].label.toLowerCase() }}</span></p>
              <ul class="mt-1 space-y-1 text-slate-400">
                <li v-for="(r, i) in d.reasons" :key="i" class="flex flex-wrap gap-x-2">
                  <span :class="r.effect === 'Deny' ? 'text-red-400' : 'text-emerald-400'">{{ r.effect === 'Deny' ? 'Denied' : 'Allowed' }}</span>
                  <span>by {{ LAYER[r.layer] ?? r.layer }}<template v-if="r.policy_name"> “{{ r.policy_name }}”</template><template v-if="r.statement != null">, statement {{ r.sid || r.statement + 1 }}</template></span>
                  <span v-for="c in r.conditions" :key="c.key" class="basis-full pl-4 text-amber-300">{{ c.answer === 'unknown' ? 'Unhiro could not evaluate' : 'Depends on' }} <code>{{ c.key }}</code>{{ c.values != null ? ` (${[c.values].flat().join(', ')})` : '' }}</span>
                </li>
                <li v-if="!d.reasons.length">No policy Unhiro read says more about this.</li>
              </ul>
            </div>
          </div>
        </li>
      </ul>
      <button v-if="group.items.length > (limits[group.result] ?? STEP)" type="button" class="toolbar-action mt-2" @click="limits[group.result] = (limits[group.result] ?? STEP) + 100">Show more</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import type { AwsEntry, AwsResult } from '@/lib/api'
import EntityLink from '@/components/entity/EntityLink.vue'

/** Answers of the access engine, by result, each with the statements that decided it. */
const props = defineProps<{ entries: AwsEntry[]; platformId: number; empty: string }>()
const STEP = 25
const RESULT: Record<AwsResult, { label: string; hint: string; color: string }> = {
  allowed: { label: 'Allowed', hint: '', color: 'text-emerald-400' },
  potential: { label: 'Potential', hint: 'depends on the request, for example where it comes from', color: 'text-amber-300' },
  unknown: { label: 'Unknown', hint: 'a policy could not be read or evaluated', color: 'text-slate-300' },
  denied: { label: 'Denied', hint: '', color: 'text-red-400' },
}
const LAYER: Record<string, string> = {
  identity: 'its own policy', resource: "the resource's policy", grant: 'a grant on the key', boundary: 'its permissions boundary',
  scp: 'the organization policy (SCP)', rcp: 'the organization policy (RCP)',
}
const TYPE: Record<string, string> = { user: 'User', role: 'Role', secret: 'Secret', 'kms-key': 'KMS key' }
const typeName = (e: AwsEntry) => (e.role_kind === 'sso' ? 'Identity Center role' : e.role_kind === 'service_linked' ? 'Service-linked role' : TYPE[e.object_type] ?? e.object_type)
const key = (e: AwsEntry) => e.arn + (e.capability ?? '')

const search = ref('')
const groups = computed(() => {
  const text = search.value.trim().toLowerCase()
  const found = text ? props.entries.filter((e) => `${e.name} ${e.account_id} ${e.arn}`.toLowerCase().includes(text)) : props.entries
  return (['allowed', 'potential', 'unknown'] as const).map((result) => ({ result, items: found.filter((e) => e.result === result) })).filter((g) => g.items.length)
})
const limits = reactive<Record<string, number>>({})
const open = reactive(new Set<string>())
const toggle = (k: string) => { if (!open.delete(k)) open.add(k) }

/** The first line: how, in one sentence. */
function because(e: AwsEntry) {
  if (e.via.length) return `By first becoming ${e.via.map((s) => s.name).join(', then ')}`
  const reason = e.reasons.find((r) => ['identity', 'resource', 'grant'].includes(r.layer) && r.effect === 'Allow')
  if (!reason) return e.reasons[0] ? `Decided by ${LAYER[e.reasons[0].layer] ?? e.reasons[0].layer}` : 'No single policy decides this'
  const name = reason.policy_name && reason.layer === 'identity' ? ` “${reason.policy_name}”` : ''
  return `Through ${LAYER[reason.layer]}${name}`
}
</script>
