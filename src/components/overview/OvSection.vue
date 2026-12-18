<template>
  <section class="space-y-3">
    <header class="flex items-end justify-between gap-4">
      <div class="flex items-center gap-2.5 min-w-0">
        <span v-if="icon" class="w-7 h-7 rounded-lg bg-slate-800 ring-1 ring-slate-700/60 flex items-center justify-center shrink-0">
          <component :is="icon" class="w-3.5 h-3.5 text-slate-300" />
        </span>
        <div class="min-w-0">
          <h2 class="text-sm font-semibold text-slate-100">{{ title }}</h2>
          <p v-if="description" class="text-xs text-slate-500 truncate">{{ description }}</p>
        </div>
      </div>
      <RouterLink v-if="to" :to="to" class="text-xs text-brand-400 hover:text-brand-300 shrink-0">{{ linkLabel || 'Browse' }} →</RouterLink>
    </header>
    <slot />
  </section>
</template>
<script setup lang="ts">
import type { Component } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
defineProps<{ title: string; description?: string; icon?: Component; to?: RouteLocationRaw; linkLabel?: string }>()
</script>
