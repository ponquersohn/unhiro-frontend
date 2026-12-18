<script setup lang="ts">
import { labels, levels, values, type Report, type Selection } from './model'
defineProps<{ credential: boolean; filters: Selection; data?: Report }>()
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
        v-for="k in credential ? ['kind', 'horizon'] : ['kind', 'risk', 'radius', 'coverage']"
        :key="k"
        :value="filters[k] || ''"
        @change="emit('pick', { [k]: ($event.target as HTMLSelectElement).value })"
      >
        <option value="">All · {{ labels[k] }}</option>
        <option
          v-for="v in ['risk', 'radius'].includes(k)
            ? [...levels.filter((v) => k !== 'risk' || v !== 'unknown'), 'elevated']
            : values(data.groups, k)"
          :value="v"
        >
          {{
            k === 'horizon'
              ? ({ '7': 'Under 7 days', '30': '7–30 days', '90': '30–90 days' } as Selection)[v]
              : v
          }}
        </option>
      </select></template
    >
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
