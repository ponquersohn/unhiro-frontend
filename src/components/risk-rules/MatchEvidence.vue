<template>
  <div class="space-y-2 text-xs">
    <template v-if="evidence.supporting_records?.length">
      <MatchEvidence v-for="(record, i) in evidence.supporting_records" :key="i" :evidence="record ?? {}" :subject="subject" />
    </template>

    <template v-else-if="evidence.permissions?.length">
      <div v-for="(p, i) in evidence.permissions" :key="i" class="item">
        <p class="text-slate-200 font-medium break-words">{{ p.permission }}</p>
        <p class="text-slate-500">{{ [p.api, p.permission_type].filter(Boolean).join(' · ') }}</p>
        <p v-for="reason in p.reasons ?? []" :key="reason" class="text-slate-400 leading-relaxed">{{ reason }}</p>
      </div>
    </template>

    <template v-else-if="evidence.resources?.length">
      <div v-for="(r, i) in evidence.resources" :key="i" class="item">
        <p v-if="r.name && r.name !== subject" class="text-slate-200 font-medium break-words">{{ r.name }}</p>
        <dl class="space-y-1">
          <Field v-if="r.holder !== subject" label="Who" :value="r.holder" />
          <Field label="Role" :value="r.role" />
          <Field label="Through group" :value="r.through" />
          <Field v-if="r.eligible" label="Access" value="Must be activated (PIM)" />
          <Field label="Subscription" :value="r.subscription" mono />
          <Field v-if="r.coverage && r.coverage !== 'Complete'" label="Data coverage" :value="r.coverage" />
        </dl>
      </div>
      <p v-if="evidence.count > evidence.resources.length" class="text-slate-500">
        Showing {{ evidence.resources.length }} of {{ evidence.count.toLocaleString() }}.
      </p>
    </template>

    <template v-else-if="evidence.sources?.length">
      <div v-for="(s, i) in evidence.sources" :key="i" class="item">
        <div class="flex items-center justify-between gap-2"><EntityLink :entity="s" icon /><RiskBadge :level="s.risk_level" /></div>
        <p class="text-slate-400">{{ [s.relationship, s.confidence].filter(Boolean).join(' · ') }}</p>
        <p v-if="s.capabilities?.length" class="text-slate-500">{{ s.capabilities.map(humanize).join(', ') }}</p>
      </div>
      <p v-if="evidence.count > evidence.sources.length" class="text-slate-500">
        Showing {{ evidence.sources.length }} of {{ evidence.count.toLocaleString() }}.
      </p>
    </template>

    <div v-else-if="evidence.rule" class="item">
      <p class="text-slate-200 font-medium">{{ evidence.rule }}</p>
      <p class="text-slate-500">Found on the linked {{ ARM[evidence.arm_type] ?? 'account' }}</p>
    </div>

    <dl v-else-if="plain.length" class="item space-y-1">
      <Field v-for="[key, value] in plain" :key="key" :label="humanize(key)" :value="format(key, value)" :mono="key.endsWith('_id')" />
    </dl>

    <p v-else class="text-slate-400 leading-relaxed">The object fits the rule as described. The rule records no further details.</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { displayValue, humanize as title } from '@/lib/entities'
import EntityLink from '@/components/entity/EntityLink.vue'
import RiskBadge from '@/components/ui/RiskBadge.vue'
import { Field } from '@/views/inventory/detail-parts'

/** `subject` is the matched object's name, so the evidence does not repeat it. */
const props = defineProps<{ evidence: Record<string, any>; subject?: string }>()
const ARM: Record<string, string> = {
  EntraIDAppRegistration: 'app registration',
  EntraIDServicePrincipal: 'service principal',
  EntraIDUser: 'user account',
}
const plain = computed(() => Object.entries(props.evidence).filter(([, v]) => v != null && v !== '' && !(Array.isArray(v) && !v.length)))
const humanize = (value: string) => {
  const text = title(value.toLowerCase()).toLowerCase().replace(/\bid\b/g, 'ID').replace(/\bupn\b/g, 'UPN')
  return text.charAt(0).toUpperCase() + text.slice(1)
}
function format(key: string, value: unknown) {
  if (key.endsWith('_at')) {
    const date = new Date(String(value))
    if (!Number.isNaN(date.getTime())) return date.toLocaleDateString(undefined, { dateStyle: 'medium' })
  }
  return displayValue(value)
}
</script>

<style scoped>
.item { @apply rounded-lg bg-surface px-3 py-2.5 space-y-1; }
</style>
