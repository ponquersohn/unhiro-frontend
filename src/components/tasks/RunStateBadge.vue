<template>
  <AppBadge :variant="look.variant" class="gap-1.5 whitespace-nowrap">
    <span class="w-1.5 h-1.5 rounded-full" :class="look.dot" />{{ look.label }}
  </AppBadge>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { RunState } from '@/lib/api'
import { RUN_STATE } from '@/lib/tasks'
import AppBadge from '@/components/ui/AppBadge.vue'

const props = defineProps<{ state: RunState }>()
const look = computed(() => RUN_STATE[props.state] ?? { label: props.state, variant: 'muted' as const, dot: 'bg-slate-500' })
</script>
