<template>
  <FactGrid :facts="facts" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { displayValue, humanize } from '@/lib/entities'
import FactGrid from './FactGrid.vue'

const props = defineProps<{ data: Record<string, unknown> }>()
const facts = computed(() => Object.entries(props.data).filter(([, v]) => v != null && v !== '').map(([k, v]) => ({ label: humanize(k), value: displayValue(v) })))
</script>
