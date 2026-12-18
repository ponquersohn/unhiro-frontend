<template>
  <button type="button" :class="classes" :disabled="disabled || loading" v-bind="$attrs" @click="$emit('click', $event)">
    <LoaderCircleIcon v-if="loading" class="w-4 h-4 animate-spin" />
    <slot v-else />
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { LoaderCircleIcon } from 'lucide-vue-next'
import { cn } from '@/lib/utils'

const props = withDefaults(
  defineProps<{
    variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
    size?: 'sm' | 'md' | 'lg'
    disabled?: boolean
    loading?: boolean
  }>(),
  { variant: 'primary', size: 'md' },
)

defineEmits<{ click: [e: MouseEvent] }>()

const classes = computed(() =>
  cn(
    'inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed',
    props.size === 'sm' && 'px-3 py-1.5 text-xs',
    props.size === 'md' && 'px-4 py-2 text-sm',
    props.size === 'lg' && 'px-5 py-2.5 text-sm',
    {
      primary: 'bg-brand-500 hover:bg-brand-600 text-white focus:ring-brand-500',
      secondary: 'bg-surface-50 hover:bg-surface-100 border border-slate-700 text-slate-200 focus:ring-slate-500',
      danger: 'bg-red-600 hover:bg-red-700 text-white focus:ring-red-500',
      ghost: 'text-slate-400 hover:text-slate-200 hover:bg-surface-50 focus:ring-slate-500',
    }[props.variant],
  ),
)
</script>
