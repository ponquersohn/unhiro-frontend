<script setup lang="ts">
import { labels, levels, values, access, type Report, type Selection } from './model'
defineProps<{ slug: string; keys: string[]; scopeKey?: string; filters: Selection; data?: Report }>()
const emit = defineEmits<{ pick: [Selection] }>()
</script>
<template>
  <div class="flex flex-wrap gap-2">
    <button
      v-for="(v, k) in filters"
      :key="k"
      class="print:block rounded-full bg-indigo-500/20 px-3 py-1"
      @click="emit('pick', { [k]: '' })"
    >
      {{ labels[k] }} · {{ v }} <span class="print:hidden">×</span>
    </button>
    <template v-if="data"
      ><select
        v-for="k in keys"
        :key="k"
        :aria-label="labels[k]"
        :value="filters[k] || ''"
        @change="emit('pick', { [k]: ($event.target as HTMLSelectElement).value })"
      >
        <option value="">All · {{ labels[k] }}</option>
        <option
          v-for="v in ['risk', 'radius'].includes(k)
            ? [...levels.filter((v) => k !== 'risk' || v !== 'unknown'), 'elevated']
            : k === 'certainty' ? ['Confirmed', 'Potential', 'Unknown']
            : k === 'family' ? ['Control', 'Write', 'Read', ...(slug === 'key-vault-access' ? ['Discovery', 'Operation'] : [])]
            : k === 'grant_scope' ? access[slug].reach
            : k === 'can'
              ? access[slug].levels.map((l) => l[0])
              : k === 'kind' && access[slug]
                ? ['service principal', ...values(data.groups, k)]
                : values(data.groups, k)"
          :value="v"
        >
          {{
            k === 'horizon'
              ? ({ '7': 'Under 7 days', '30': '7–30 days', '90': '30–90 days' } as Selection)[v]
              : v === 'service principal'
                ? 'any service principal'
                : v
          }}
        </option>
      </select>
      <select v-if="data.scopes" aria-label="Exact scope" :value="scopeKey || ''"
        class="max-w-full" @change="emit('pick', { scope_key: ($event.target as HTMLSelectElement).value })">
        <option value="">All {{ filters.grant_scope }}s</option>
        <option v-for="(name, key) in data.scopes" :key="key" :value="key" :title="key">
          {{ name }} · Source {{ key.split(':')[0] }}
        </option>
      </select>
    </template>
  </div>
</template>
<style scoped>
select {
  background: var(--ui-surface);
  border: 1px solid var(--ui-border);
  border-radius: 7px;
  padding: 7px;
}
@media print {
  select {
    display: none;
  }
  button {
    color: #192338;
    background: white;
    padding: 0;
  }
}
</style>
