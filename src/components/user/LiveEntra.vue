<template>
  <div class="space-y-6">
    <FactGrid :facts="facts" />
    <div v-if="data.manager" class="text-sm">
      <p class="text-xs text-slate-500 mb-0.5">Manager</p>
      <a :href="entityHref('users', data.manager.object_id, platformId)" target="_blank" rel="noopener noreferrer" class="text-indigo-300 hover:underline">{{ data.manager.display_name || data.manager.user_principal_name }}</a>
    </div>
    <div>
      <p class="text-xs text-slate-500 mb-1.5">Licenses</p>
      <div v-if="data.licenses.length" class="flex flex-wrap gap-1.5"><span v-for="l in data.licenses" :key="l" class="rounded bg-surface px-2 py-1 text-xs font-mono text-slate-300">{{ l }}</span></div>
      <p v-else class="text-sm text-slate-400">None</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { EntraLiveDetails } from '@/lib/api'
import { entityHref } from '@/lib/entities'
import { formatDate } from '@/lib/utils'
import FactGrid from './FactGrid.vue'

const props = defineProps<{ data: EntraLiveDetails; platformId: number }>()
const facts = computed(() => {
  const d = props.data
  return [
    { label: 'Status', value: d.account_enabled == null ? null : d.account_enabled ? 'Enabled' : 'Disabled' },
    { label: 'Company', value: d.company_name },
    { label: 'Office', value: d.office_location },
    { label: 'Country', value: d.country || d.usage_location },
    { label: 'Employee ID', value: d.employee_id },
    { label: 'Employee type', value: d.employee_type },
    { label: 'AD domain', value: d.on_premises_domain_name },
    { label: 'Last AD sync', value: d.on_premises_last_sync_datetime ? formatDate(d.on_premises_last_sync_datetime) : null },
    { label: 'Password policy', value: d.password_policies },
  ]
})
</script>
