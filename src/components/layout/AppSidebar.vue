<template>
  <aside
    :class="[
      'flex flex-col bg-surface-50 border-r border-slate-700/60 transition-all duration-200 shrink-0',
      compact ? 'w-16' : 'w-56',
    ]"
  >
    <!-- Logo -->
    <RouterLink to="/dashboard" aria-label="Unhiro dashboard" class="flex h-14 shrink-0 items-center border-b border-slate-700/60 px-4">
      <UnhiroLogo :compact="compact" class="text-[1.35rem]" />
    </RouterLink>

    <!-- Nav -->
    <nav class="flex-1 px-2 py-4 space-y-1 overflow-y-auto">
      <SidebarLink
        v-for="item in navItems.filter(i => i.name !== 'workbench' || can('workbench.execute'))"
        :key="item.name"
        :to="item.to"
        :icon="item.icon"
        :label="item.label"
        :collapsed="compact"
      />

      <div class="border-t border-slate-700/60 my-3" />

      <SidebarLink
        v-if="can('platforms.view')"
        to="/settings"
        :icon="SlidersIcon"
        label="Settings"
        :collapsed="compact"
      />
    </nav>

    <div class="text-xs text-center p-2 text-amber-300" v-if="user?.method === 'development'">{{ compact ? 'DEV' : 'Development mode' }}</div>
    <button v-else class="p-2 text-xs text-slate-300 hover:text-white" @click="logout">Sign out</button>
    <!-- Collapse toggle -->
    <button
      type="button"
      :aria-label="collapsed ? 'Expand sidebar' : 'Collapse sidebar'"
      class="hidden md:flex items-center justify-center h-10 border-t border-slate-700/60 text-slate-500 hover:text-slate-300 transition-colors"
      @click="store.toggleSidebar()"
    >
      <ChevronLeftIcon v-if="!collapsed" class="w-4 h-4" />
      <ChevronRightIcon v-else class="w-4 h-4" />
    </button>
  </aside>
</template>

<script setup lang="ts">
import { can, logout, useAccess } from "@/composables/useAccess"
const { user } = useAccess()
import { computed, defineComponent, h } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { RouterLink, useLink, useRoute } from 'vue-router'
import {
  ChartNoAxesCombinedIcon,
  LayoutDashboardIcon,
  UsersIcon,
  BoxesIcon,
  TerminalIcon,
  NetworkIcon,
  SlidersIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from 'lucide-vue-next'
import UnhiroLogo from '@/components/brand/UnhiroLogo.vue'
import { useAppStore } from '@/stores/app'

const store = useAppStore()
const collapsed = computed(() => store.sidebarCollapsed)
const smallScreen = useMediaQuery('(max-width: 767px)')
const compact = computed(() => collapsed.value || smallScreen.value)

const navItems = [
  { name: 'dashboard', to: '/dashboard', icon: LayoutDashboardIcon, label: 'Dashboard' },
  { name: 'reports', to: '/reports', icon: ChartNoAxesCombinedIcon, label: 'Reports' },
  { name: 'identities', to: '/identities', icon: UsersIcon, label: 'Identities' },
  { name: 'inventory', to: '/inventory', icon: BoxesIcon, label: 'Inventory' },
  { name: 'explore', to: '/explore', icon: NetworkIcon, label: 'Explore' },
  { name: 'workbench', to: '/workbench', icon: TerminalIcon, label: 'Workbench' },
]

const SidebarLink = defineComponent({
  props: {
    to: String,
    icon: [Object, Function],
    label: String,
    collapsed: Boolean,
  },
  setup(props) {
    const { isActive } = useLink({ to: props.to! })
    const route=useRoute()
    const detailActive=computed(()=>route.path.startsWith('/entities/') && props.to === (route.params.entityKind==='personas'?'/identities':route.params.entityKind==='rules'?'/settings':'/inventory'))
    return () =>
      h(
        RouterLink,
        {
          to: props.to!,
          'aria-label': props.collapsed ? props.label : undefined,
          title: props.collapsed ? props.label : undefined,
          class: [
            'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors',
            (isActive.value || detailActive.value)
              ? 'bg-brand/20 text-brand-400'
              : 'text-slate-400 hover:text-slate-200 hover:bg-surface-100',
          ],
        },
        () => [
          h(props.icon as any, { class: 'w-4 h-4 shrink-0' }),
          !props.collapsed ? h('span', props.label) : null,
        ],
      )
  },
})
</script>
