<script setup lang="ts">
import mark from '/favicon.svg'

defineProps<{ compact?: boolean }>()
</script>

<template>
  <span class="inline-flex items-center gap-[0.35em] font-bold leading-none tracking-[-0.05em] text-slate-50">
    <img :src="mark" :alt="compact ? 'Unhiro' : ''" class="h-[1.4em] w-[1.28em] shrink-0" />
    <span v-if="!compact">Unhiro</span>
  </span>
</template>
