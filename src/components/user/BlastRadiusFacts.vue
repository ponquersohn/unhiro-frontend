<template>
  <div class="space-y-3 text-xs">
    <ul class="space-y-1 text-slate-300"><li v-for="reason in reasons" :key="reason">{{ reason }}</li></ul>
    <div v-for="group in groups" :key="group.source" class="border-t border-slate-700/40 pt-3">
      <dl class="space-y-2">
        <div v-for="fact in group.facts" :key="fact.label" class="flex items-baseline justify-between gap-3">
          <dt class="text-slate-500">{{ fact.label }}</dt><dd class="text-slate-200 tabular-nums" :title="fact.title">{{ fact.value }}</dd>
        </div>
      </dl>
      <p class="text-xs text-slate-500 mt-3">From {{ humanize(group.source) }}<template v-if="group.observed">, imported {{ formatRelative(group.observed) }}</template></p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { humanize } from '@/lib/entities'
import { compactNumber, formatRelative } from '@/lib/utils'

// Facts are account properties named blast_<source>_<fact>; any source can add its own.
const props = defineProps<{ properties: Record<string, any> }>()
const HIDDEN = ['run', 'platform_id', 'observed_at', 'enabled']
const LABELS: Record<string, string> = { records: 'Very sensitive records', records_above_shared: 'More than most users', stale: 'Inactive for 90 days', trust_level: 'Trust level' }
const ORDER = Object.keys(LABELS)
const rank = (name: string) => (ORDER.includes(name) ? ORDER.indexOf(name) : ORDER.length)
const reasons = computed<string[]>(() => props.properties.data_blast_radius_reasons ?? [])
const groups = computed(() => ((props.properties.data_blast_radius_sources ?? []) as string[]).map((source) => {
  const prefix = `blast_${source}_`
  return {
    source,
    observed: props.properties[prefix + 'observed_at'] as string | undefined,
    facts: Object.entries(props.properties)
      .filter(([key, value]) => key.startsWith(prefix) && value != null && !HIDDEN.includes(key.slice(prefix.length)))
      .map(([key, value]) => ({ name: key.slice(prefix.length), raw: value }))
      .sort((a, b) => rank(a.name) - rank(b.name))
      .map(({ name, raw }) => ({
        label: LABELS[name] ?? humanize(name),
        title: String(raw),
        value: typeof raw === 'number' ? compactNumber(raw) : typeof raw === 'boolean' ? (raw ? 'Yes' : 'No') : String(raw),
      })),
  }
}))
</script>
