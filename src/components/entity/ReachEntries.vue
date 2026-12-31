<script setup lang="ts">
import EntityLink from './EntityLink.vue'
import type { ReachPage } from '@/lib/reach'
import AwsEntries from '@/views/inventory/AwsEntries.vue'

defineProps<{ page: ReachPage; outgoing?: boolean }>()
</script>

<template>
  <div class="divide-y divide-slate-700/50 text-xs">
    <p v-for="warning in page.warnings" :key="warning" class="py-2 text-amber-300">{{ warning }}</p>
    <p v-if="!page.total" class="py-3 text-slate-400">No matching access in the collected data.</p>
    <details v-for="item in page.items" :key="item.entity.element_id + item.relationship_kind" class="py-3">
      <summary class="cursor-pointer space-x-2">
        <span v-if="outgoing" class="text-indigo-300">{{ item.family }} · {{ item.label }}</span>
        <span class="font-medium text-slate-200">{{ item.entity.name }}</span>
        <span class="text-slate-400">{{ item.entity.type_label }}</span>
        <span v-if="!outgoing" class="text-indigo-300">{{ item.family }} · {{ item.label }}</span>
        <span v-for="certainty in new Set(item.evidence.map(e => e.certainty))" :key="certainty"
          :class="certainty === 'Confirmed' ? 'text-emerald-400' : 'text-amber-300'">{{ certainty }}</span>
      </summary>
      <div class="pl-4 mt-3 space-y-3">
        <EntityLink :entity="item.entity" icon />
        <div v-for="(proof, index) in item.evidence" :key="index" class="space-y-1 break-words border-l border-slate-600 pl-3">
          <p>{{ proof.certainty }} · {{ proof.detail }}</p>
          <p class="text-slate-400">{{ proof.native_kind }} · {{ proof.scope }}</p>
          <p v-if="proof.principal">Principal · {{ proof.principal }}</p>
          <p v-if="proof.via?.length">Through · {{ proof.via.join(' → ') }}</p>
          <p v-if="proof.role || proof.grant">{{ proof.role }} {{ proof.grant }}</p>
          <p v-if="proof.eligible || proof.conditional" class="text-amber-300">{{ proof.eligible ? 'Eligible through PIM' : 'Conditional grant' }}</p>
          <AwsEntries v-if="proof.decision && item.entity.platform_id" :entries="[proof.decision]"
            :platform-id="item.entity.platform_id" empty="" />
        </div>
      </div>
    </details>
    <details v-if="page.openings.length" class="py-3">
      <summary class="cursor-pointer">Other principals named in resource policies and role trusts</summary>
      <p v-for="(opening, i) in page.openings" :key="i" class="pt-2 break-words">
        {{ opening.account_name || opening.name }} · {{ opening.principal_kind }} · {{ opening.capability }}
        <span v-if="opening.role">via {{ opening.role.name }}</span>
        <span v-if="!opening.unconditional"> · Conditional</span>
      </p>
    </details>
  </div>
</template>
