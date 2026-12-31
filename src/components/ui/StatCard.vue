<template>
  <div class="card flex flex-col items-start gap-3 p-3 sm:flex-row sm:gap-4 sm:p-5">
    <div :class="cn('w-10 h-10 rounded-lg flex items-center justify-center shrink-0', iconBg)">
      <component :is="icon" class="w-5 h-5" :class="iconColor" />
    </div>
    <div class="min-w-0">
      <p class="text-xs text-slate-400 font-medium uppercase tracking-wide">{{ label }}</p>
      <p class="text-lg sm:text-2xl font-semibold text-slate-100 mt-0.5">
        <AppSpinner v-if="loading" />
        <span v-else>{{ typeof value === 'number' ? value.toLocaleString() : value ?? '—' }}</span>
      </p>
      <p v-if="sub" class="text-xs text-slate-400 mt-0.5">{{ sub }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import { cn } from '@/lib/utils'
import AppSpinner from './AppSpinner.vue'

defineProps<{
  label: string
  value?: string | number | null
  sub?: string
  icon: Component
  iconBg?: string
  iconColor?: string
  loading?: boolean
}>()
</script>
