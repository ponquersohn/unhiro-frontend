<template>
  <div class="rounded-xl bg-surface-50 border border-slate-700/60 p-5 flex flex-col gap-4 min-w-0">
    <header v-if="title || $slots.aside" class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <h3 class="text-[13px] font-medium text-slate-200">{{ title }}</h3>
        <p v-if="hint" class="text-xs text-slate-500 mt-0.5">{{ hint }}</p>
      </div>
      <slot name="aside" />
    </header>
    <slot />
  </div>
</template>
<script setup lang="ts">
defineProps<{ title?: string; hint?: string }>()
</script>
