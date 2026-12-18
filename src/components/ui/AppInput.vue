<template>
  <div class="flex flex-col gap-1">
    <label v-if="label" :for="inputId" class="control-label">{{ label }}</label>
    <input
      :class="cn('input-base', $props.class)"
      v-bind="$attrs"
      :id="inputId"
      :aria-describedby="hint ? hintId : undefined"
      :value="modelValue"
      @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    />
    <p v-if="hint" :id="hintId" class="text-xs text-slate-400">{{ hint }}</p>
  </div>
</template>

<script setup lang="ts">
import { cn } from '@/lib/utils'
import { useId } from 'vue'

const inputId = useId()
const hintId = `${inputId}-hint`

defineProps<{
  modelValue?: string
  label?: string
  hint?: string
  class?: string
}>()
defineEmits<{ 'update:modelValue': [value: string] }>()
</script>
