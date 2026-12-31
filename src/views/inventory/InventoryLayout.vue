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

    <nav v-if="shownGroups.length" aria-label="Inventory platform" class="flex flex-wrap gap-1 self-start rounded-lg bg-surface-50 p-1 text-sm">
      <RouterLink
        v-for="group in shownGroups"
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
    <div v-if="emptyState" class="grid flex-1 place-items-center">
      <div class="max-w-md space-y-3 px-4 py-8 text-center text-sm text-slate-400">
        <img :src="hero" alt="" class="mx-auto w-44 translate-x-[15%]" />
        <p class="text-slate-200 font-medium">{{ emptyState.title }}</p>
        <p class="mt-2">{{ emptyState.text }}</p>
        <RouterLink v-if="emptyState.to" :to="emptyState.to" class="toolbar-action mt-4">{{ emptyState.action }}</RouterLink>
      </div>
    </div>
    <template v-else>
    <div class="flex shrink-0 overflow-x-auto overflow-y-hidden border-b border-slate-700/60" :class="visibleTabs.length > 9 ? '[&>a]:!px-3' : 'gap-1'">
      <RouterLink
        v-for="tab in visibleTabs"
        :key="tab.label"
        :to="{
          path: tab.to,
          query: { platform: source ? String(source) : undefined, section: tab.section, scope: aws ? route.query.scope : undefined },
        }"
        class="tab-link whitespace-nowrap"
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
    </template>
  </div>
</template>

<script setup lang="ts">
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { computed, watchEffect } from 'vue'
import hero from '@/assets/illustrations/hero.webp'
import { can } from '@/composables/useAccess'
import { devOpsSections, useDevOpsSection, azureSections, directorySections, useAzureSection, useAzureSource, useDirectorySection, useAwsSections, useInventoryPlatforms, useInventorySource } from '@/lib/inventory-source'

const route = useRoute()
const router = useRouter()
const { forInventory: connected, isLoading } = useInventoryPlatforms()
const { current } = useAzureSource()
const devOps = computed(() => isActive('/inventory/devops'))
const devOpsSection = useDevOpsSection()
const azure = computed(() => isActive('/inventory/azure'))
const directory = computed(() => isActive('/inventory/directory'))
const aws = computed(() => isActive('/inventory/aws'))
const { sections: awsSections, section: awsSection } = useAwsSections()
const currentGroup = computed(() => devOps.value ? '/inventory/devops' : azure.value ? '/inventory/azure' : aws.value ? '/inventory/aws' : directory.value ? '/inventory/directory' : '/inventory/entra')
const sources = computed(() => connected(currentGroup.value))
const selected = useInventorySource()
const source = computed({
  get: () => azure.value ? current.value?.id : selected.value,
  set: (value: number | undefined) => { selected.value = value },
})
const section = useAzureSection()
const directorySection = useDirectorySection()
const activeSection = computed(() => devOps.value ? devOpsSection.value : aws.value ? awsSection.value : directory.value ? directorySection.value : section.value)

const groups = [
  { to: '/inventory/devops', label: 'Azure DevOps' },
  { to: '/inventory/azure', label: 'Microsoft Azure' },
  { to: '/inventory/entra', label: 'Microsoft Entra ID' },
  { to: '/inventory/directory', label: 'Windows Active Directory' },
  { to: '/inventory/aws', label: 'Amazon Web Services' },
]

// Only platform types that are connected get a tab; the page for one that is not,
// or that has not finished a collection yet, explains that instead of empty tables.
const collected = (to: string) => connected(to).some((p) => p.last_success_at)
const shownGroups = computed(() => (isLoading.value ? groups : groups.filter((g) => connected(g.to).length)))
const settingsLink = computed(() => (can('platforms.manage') ? { to: '/settings/platforms', action: 'Connect a platform' } : { to: '', action: '' }))
const emptyState = computed(() => {
  if (isLoading.value || route.path === '/inventory') {
    if (isLoading.value || shownGroups.value.length) return null
    return { title: 'No platforms connected yet', ...settingsLink.value,
      text: can('platforms.manage') ? 'Connect your first platform to see its identities and resources here after collection.' : 'Ask an administrator to connect a platform. Its objects appear here after the first collection.' }
  }
  const group = groups.find((g) => g.to === currentGroup.value)!
  const list = connected(group.to)
  if (!list.length) {
    return { title: `No ${group.label} platform connected yet`, ...settingsLink.value,
      text: can('platforms.manage') ? 'Connect one under Settings → Platforms.' : 'Ask an administrator to connect one.' }
  }
  if (!collected(group.to)) {
    const latest = list.find((p) => p.last_state)?.last_state
    const state = latest === 'FAILURE' ? 'The last collection failed.' : latest === 'CANCELLED' ? 'The last collection was cancelled.' : latest ? 'A collection is running.' : 'No collection has run yet.'
    return { title: 'Collection hasn\'t completed yet', text: `${state} Objects appear here once one completes.`,
      to: can('platforms.view') ? `/settings/tasks?platform=${list[0].id}` : '', action: 'Open tasks' }
  }
  return null
})

// /inventory opens the first platform type with collected data, else the first connected one.
watchEffect(() => {
  if (route.path !== '/inventory' || isLoading.value) return
  const target = groups.find((g) => collected(g.to)) ?? shownGroups.value[0]
  if (target) void router.replace(target.to)
})
const tabs = [
  { to: '/inventory/entra', label: 'Overview' },
  { to: '/inventory/apps', label: 'App Registrations' },
  { to: '/inventory/service-principals', label: 'Service Principals' },
  { to: '/inventory/users', label: 'Users' },
  { to: '/inventory/groups', label: 'Groups' },
  { to: '/inventory/permissions', label: 'Permissions' },
  { to: '/inventory/credentials', label: 'Credentials' },
]

const visibleTabs = computed(() => devOps.value
  ? Object.entries(devOpsSections).map(([section, label]) => ({ to: '/inventory/devops', section, label }))
  : azure.value
  ? Object.entries(azureSections).map(([section, label]) => ({ to: '/inventory/azure', section, label }))
  : aws.value ? Object.entries(awsSections.value).map(([section, label]) => ({ to: '/inventory/aws', section, label }))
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
const pageTitle = computed(() => devOps.value ? devOpsSection.value === 'overview' ? 'Azure DevOps overview' : devOpsSections[devOpsSection.value] : azure.value
  ? section.value === 'overview' ? 'Azure overview' : azureSections[section.value as keyof typeof azureSections] ?? 'Azure resources'
  : aws.value ? awsSection.value === 'overview' ? 'AWS overview' : awsSections.value[awsSection.value]
  : directory.value ? directorySection.value === 'overview' ? 'Active Directory overview' : directorySections[directorySection.value]
  : tabs.find(tab => isActive(tab.to))?.label === 'Overview' ? 'Entra ID overview' : tabs.find(tab => isActive(tab.to))?.label ?? 'Inventory')
const pageDescription = computed(() => devOps.value ? 'Azure DevOps projects, identities and pipeline resources' : azure.value
  ? 'Microsoft Azure resources and access in the selected source'
  : aws.value ? 'AWS accounts, who has access in them, and why'
  : directory.value ? 'Windows Active Directory objects and who controls them'
  : descriptions[route.path] ?? 'Identities and resources from connected platforms')

function isActive(path: string) {
  return route.path.startsWith(path)
}
</script>
