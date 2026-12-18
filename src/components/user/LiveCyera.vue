<template>
  <p v-if="!data.found" class="py-10 text-center text-sm text-slate-400">Cyera found no very sensitive data for this user, or does not know them.</p>
  <div v-else class="space-y-6">
    <FactGrid :facts="facts" />
    <div>
      <p class="text-xs text-slate-500 mb-2">Largest stores they can reach</p>
      <table class="w-full table-fixed text-sm">
        <thead class="text-xs text-slate-500 text-left">
          <tr class="border-b border-slate-700"><th class="py-2 pr-3 font-medium">Store</th><th class="py-2 w-28 font-medium text-right">Records</th><th class="py-2 pl-3 w-36 font-medium text-right">Who can reach it</th></tr>
        </thead>
        <tbody>
          <tr v-for="s in data.stores" :key="s.uid" class="border-b border-slate-700/40">
            <td class="py-2 pr-3"><p class="truncate text-slate-200" :title="s.name || s.uid">{{ s.name || s.uid }}</p><p class="text-xs text-slate-500">{{ s.type }}<template v-if="s.owner"> · owned by this user</template></p></td>
            <td class="py-2 text-right tabular-nums text-slate-200">{{ compactNumber(s.records) }}</td>
            <td class="py-2 pl-3 text-right tabular-nums text-slate-400">{{ s.identities == null ? 'Unknown' : s.identities.toLocaleString() }}</td>
          </tr>
        </tbody>
      </table>
      <p v-if="(data.stores_read ?? 0) < (data.stores_total ?? 0)" class="text-xs text-amber-300 mt-2">Only {{ data.stores_read?.toLocaleString() }} of {{ data.stores_total?.toLocaleString() }} stores were read, so a larger one may be missing.</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { CyeraLiveDetails } from '@/lib/api'
import { compactNumber } from '@/lib/utils'
import FactGrid from './FactGrid.vue'

const props = defineProps<{ data: CyeraLiveDetails }>()
const facts = computed(() => [
  { label: 'Very sensitive records', value: props.data.records == null ? null : compactNumber(props.data.records) },
  { label: 'Stores they can reach', value: props.data.stores_total?.toLocaleString() },
  { label: 'Trust level', value: props.data.trust_level },
  { label: 'Active in the last 90 days', value: props.data.stale == null ? null : props.data.stale ? 'No' : 'Yes' },
])
</script>
