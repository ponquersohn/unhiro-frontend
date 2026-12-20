<template>
  <div class="flex flex-col h-full min-h-0 gap-4">
    <div class="shrink-0 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
      <div>
        <h1 class="page-title">{{ pageTitle }}</h1>
        <p class="page-subtitle">{{ pageDescription }}</p>
      </div>
      <label
        v-if="sources.length"
        class="flex items-center gap-2 text-xs text-slate-400 shrink-0"
      >
        Source
        <select
          v-model="source"
          aria-label="Source platform"
          class="input-base !w-auto !py-1.5 !text-xs"
        >
          <option v-if="!azure" :value="undefined">All sources</option>
          <option v-for="p in sources" :key="p.id" :value="p.id">
            {{ p.display_name || p.name }}
          </option>
        </select>
      </label>
    </div>

    <nav aria-label="Inventory platform" class="flex gap-1 self-start rounded-lg bg-surface-50 p-1 text-sm">
      <RouterLink
        v-for="group in groups"
        :key="group.to"
        :to="group.to"
        class="px-3 py-1.5 rounded-md font-medium"
        :class="
          group.to === currentGroup
            ? 'bg-brand-500/15 text-brand-400'
            : 'text-slate-400 hover:text-slate-200'
        "
      >
        {{ group.label }}
      </RouterLink>
    </nav>
    <div class="flex gap-1 border-b border-slate-700/60 shrink-0 overflow-x-auto">
      <RouterLink
        v-for="tab in visibleTabs"
        :key="tab.label"
        :to="{
          path: tab.to,
          query: { platform: source ? String(source) : undefined, section: tab.section },
        }"
        class="tab-link -mb-px whitespace-nowrap"
        :class="
          (tab.section ? activeSection === tab.section : isActive(tab.to))
            ? 'border-brand-500 text-brand-400'
            : 'border-transparent text-slate-500 hover:text-slate-300'
        "
      >
        {{ tab.label }}
      </RouterLink>
    </div>

    <div class="flex-1 min-h-0">
      <RouterView />
    </div>
  </div>
</template>

<script setup lang="ts">
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { computed } from 'vue'
import { azureSections, directorySections, useAzureSection, useAzureSource, useDirectorySection, useInventoryPlatforms, useInventorySource } from '@/lib/inventory-source'

const route = useRoute()
const { platforms, directoryPlatforms } = useInventoryPlatforms()
const { azurePlatforms, current } = useAzureSource()
const azure = computed(() => isActive('/inventory/azure'))
const directory = computed(() => isActive('/inventory/directory'))
const currentGroup = computed(() => azure.value ? '/inventory/azure' : directory.value ? '/inventory/directory' : '/inventory/entra')
const sources = computed(() => azure.value ? azurePlatforms.value : directory.value ? directoryPlatforms.value : platforms.value)
const selected = useInventorySource()
const source = computed({
  get: () => azure.value ? current.value?.id : selected.value,
  set: (value: number | undefined) => { selected.value = value },
})
const section = useAzureSection()
const directorySection = useDirectorySection()
const activeSection = computed(() => directory.value ? directorySection.value : section.value)

const groups = [
  { to: '/inventory/azure', label: 'Microsoft Azure' },
  { to: '/inventory/entra', label: 'Microsoft Entra ID' },
  { to: '/inventory/directory', label: 'Windows Active Directory' },
]
const tabs = [
  { to: '/inventory/entra', label: 'Overview' },
  { to: '/inventory/apps', label: 'App Registrations' },
  { to: '/inventory/service-principals', label: 'Service Principals' },
  { to: '/inventory/users', label: 'Users' },
  { to: '/inventory/groups', label: 'Groups' },
  { to: '/inventory/permissions', label: 'Permissions' },
  { to: '/inventory/credentials', label: 'Credentials' },
]

const visibleTabs = computed(() => azure.value
  ? Object.entries(azureSections).map(([section, label]) => ({ to: '/inventory/azure', section, label }))
  : directory.value ? Object.entries(directorySections).map(([section, label]) => ({ to: '/inventory/directory', section, label }))
  : tabs.map(tab => ({ ...tab, section: undefined })))

const descriptions: Record<string, string> = {
  '/inventory/entra': 'Directory objects, permissions, and risk coverage',
  '/inventory/apps': 'Applications registered in Microsoft Entra ID',
  '/inventory/service-principals': 'Application identities and their observed access',
  '/inventory/users': 'Directory accounts and their relationships',
  '/inventory/groups': 'Directory groups and memberships',
  '/inventory/permissions': 'Application roles and delegated scopes',
  '/inventory/credentials': 'Secrets and certificates collected from applications',
}
const pageTitle = computed(() => azure.value
  ? section.value === 'overview' ? 'Azure overview' : azureSections[section.value as keyof typeof azureSections] ?? 'Azure resources'
  : directory.value ? directorySection.value === 'overview' ? 'Active Directory overview' : directorySections[directorySection.value]
  : tabs.find(tab => isActive(tab.to))?.label === 'Overview' ? 'Entra ID overview' : tabs.find(tab => isActive(tab.to))?.label ?? 'Entra ID inventory')
const pageDescription = computed(() => azure.value
  ? 'Microsoft Azure resources and access in the selected source'
  : directory.value ? 'Windows Active Directory objects and who controls them'
  : descriptions[route.path] ?? 'Microsoft Entra ID inventory')

function isActive(path: string) {
  return route.path.startsWith(path)
}
</script>
