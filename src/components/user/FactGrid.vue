<template>
  <dl class="grid sm:grid-cols-2 gap-x-8 gap-y-4 text-sm">
    <div v-for="fact in shown" :key="fact.label" class="min-w-0">
      <dt class="text-xs text-slate-500 mb-0.5">{{ fact.label }}</dt>
      <dd class="text-slate-200 break-words">{{ fact.value }}</dd>
    </div>
  </dl>
</template>

<script setup lang="ts">
import { computed } from 'vue'

// Empty facts are left out instead of shown as "not collected".
const props = defineProps<{ facts: { label: string; value?: string | number | null }[] }>()
const shown = computed(() => props.facts.filter((f) => f.value != null && f.value !== ''))
</script>
