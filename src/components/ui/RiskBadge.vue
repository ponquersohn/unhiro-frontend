<template>
  <AppBadge v-if="level" :variant="riskVariant(level)" :size="size" class="capitalize">{{ level }}</AppBadge>
  <span v-else class="text-slate-600">—</span>
</template>

<script setup lang="ts">
import AppBadge from '@/components/ui/AppBadge.vue'
import { riskVariant } from '@/lib/risk'

withDefaults(defineProps<{ level?: string | null; size?: 'sm' | 'md' }>(), { size: 'sm' })
</script>
