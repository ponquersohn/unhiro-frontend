<template>
  <!-- Definite-height column so child pages using h-full / flex-1 (DataGrid)
       get real height; without it AG Grid collapses to just its pagination bar. -->
  <div class="h-full min-h-0 flex flex-col gap-6">
    <div>
      <h1 class="page-title">{{ pageTitle }}</h1>
      <p class="page-subtitle">{{ pageDescription }}</p>
    </div>

    <!-- Tab bar -->
    <div class="flex gap-1 border-b border-slate-700/60 shrink-0 overflow-x-auto overflow-y-hidden">
      <RouterLink
        v-for="tab in tabs"
        :key="tab.to"
        :to="tab.to"
        class="tab-link -mb-px whitespace-nowrap"
        :class="
          isActive(tab.to)
            ? 'border-brand-500 text-brand-400'
            : 'border-transparent text-slate-500 hover:text-slate-300'
        "
      >
        {{ tab.label }}
      </RouterLink>
    </div>

    <div class="flex-1 min-h-0 overflow-y-auto pr-2">
      <RouterView />
    </div>
  </div>
</template>

<script setup lang="ts">
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { computed } from 'vue'
import { can } from '@/composables/useAccess'

const route = useRoute()

const tabs = computed(() => [
  { to: '/settings/access', label: 'Access Control' },
  { to: '/settings/platforms', label: 'Platforms' },
  ...(can('platforms.manage') ? [{ to: '/settings/askai', label: 'AskAI' }] : []),
  { to: '/settings/credentials', label: 'Credentials' },
  { to: '/settings/tasks', label: 'Tasks' },
  { to: '/settings/workers', label: 'Workers' },
  { to: '/settings/risk-rules', label: 'Risk Rules' },
  { to: '/settings/tags', label: 'Tags' },
])
const descriptions: Record<string, string> = {
  '/settings/access': 'Users, roles, capabilities, and audit history',
  '/settings/askai': 'Choose how AskAI connects to a model for this workspace',
  '/settings/platforms': 'Connected sources and collection configuration',
  '/settings/credentials': 'Authentication credentials for connected sources',
  '/settings/tasks': 'Schedules, runs and logs',
  '/settings/workers': 'Processes that run the tasks',
  '/settings/risk-rules': 'Rules that score observed access and exposure',
  '/settings/tags': 'Labels on inventory objects, set by hand or by rules',
}
const pageTitle = computed(() => tabs.value.find(tab => isActive(tab.to))?.label ?? 'Settings')
const pageDescription = computed(() => descriptions[route.path] ?? 'Workspace configuration')

function isActive(path: string) {
  return route.path.startsWith(path)
}
</script>
