<template>
  <span :class="classes">
    <slot />
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { cn } from '@/lib/utils'

const props = withDefaults(
  defineProps<{
    variant?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'muted' | 'risk-critical' | 'risk-high' | 'risk-medium' | 'risk-low'
    size?: 'sm' | 'md'
  }>(),
  { variant: 'default', size: 'md' },
)

const classes = computed(() =>
  cn(
    'inline-flex items-center rounded-full font-medium',
    props.size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-0.5 text-xs',
    {
      default: 'bg-slate-700 text-slate-300',
      success: 'bg-green-500/20 text-green-400',
      warning: 'bg-amber-500/20 text-amber-400',
      danger: 'bg-red-500/20 text-red-400',
      info: 'bg-brand/20 text-brand-400',
      muted: 'bg-slate-700/60 text-slate-300',
      'risk-critical': 'bg-red-500/20 text-red-400',
      'risk-high': 'bg-orange-500/20 text-orange-300',
      'risk-medium': 'bg-amber-500/20 text-amber-300',
      'risk-low': 'bg-blue-500/20 text-blue-400',
    }[props.variant],
  ),
)
</script>
