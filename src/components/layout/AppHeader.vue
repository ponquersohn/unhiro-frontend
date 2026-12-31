<template>
  <header class="h-14 shrink-0 flex items-center justify-between gap-2 px-3 sm:px-6 border-b border-slate-700/60 bg-surface-50">
    <div class="min-w-0 text-sm">
      <span class="block truncate text-slate-200 font-medium">{{ sectionTitle }}</span>
    </div>

    <div class="flex shrink-0 items-center gap-1 sm:gap-3">
      <slot />
      <!-- Backend status -->
      <div class="flex items-center gap-2 text-xs">
        <span
          :class="[
            'inline-block w-2 h-2 rounded-full',
            backendStatus === null
              ? 'bg-slate-500'
              : backendStatus
                ? 'bg-green-500'
                : 'bg-red-500',
          ]"
        />
        <span class="text-slate-400">
          {{ backendStatus === null ? 'checking…' : backendStatus ? 'API online' : 'API offline' }}
        </span>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { useAppStore } from '@/stores/app'
import { healthApi } from '@/lib/api'

const route = useRoute()
const store = useAppStore()
const sectionTitle = computed(() => {
  const path = route.path
  if (path.startsWith('/inventory')) return 'Inventory'
  if (path.startsWith('/settings') || path.startsWith('/entities/rules/')) return 'Settings'
  if (path.startsWith('/entities/')) return 'Object details'
  if (path.startsWith('/identities')) return 'Identities'
  if (path.startsWith('/reports')) return 'Reports'
  if (path.startsWith('/explore')) return 'Explore'
  if (path.startsWith('/workbench')) return 'Workbench'
  if (path.startsWith('/docs')) return 'Documentation'
  return 'Dashboard'
})

const { data: health } = useQuery({
  queryKey: ['health'],
  queryFn: healthApi.check,
  refetchInterval: 30_000,
})

const backendStatus = computed(() => {
  if (health.value) return true
  return store.backendOnline
})
</script>
