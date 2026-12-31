<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <span class="text-sm text-slate-400">{{ shown.length }} {{ shown.length === 1 ? 'platform' : 'platforms' }}</span>
      <div class="flex items-center gap-3">
        <RouterLink to="/docs/platforms" class="text-sm text-brand-400 hover:underline">Documentation</RouterLink>
        <AppButton v-if="can('platforms.manage')" size="sm" @click="edit(null)"><PlusIcon class="w-4 h-4" />Add platform</AppButton>
      </div>
    </div>
    <p v-if="actionError" class="text-sm text-red-400" role="alert">{{ actionError }}</p>

    <div v-if="error" class="empty-state" role="alert">{{ apiError(error) }} <button class="toolbar-action ml-2" @click="refetch()">Retry</button></div>
    <AppSpinner v-else-if="isLoading" />
    <div v-else-if="shown.length" class="card overflow-x-auto">
      <table class="table-base">
        <thead><tr><th>Platform</th><th>Status</th><th>Last run</th><th>Recent runs</th><th>Schedule</th><th>Credential</th><th><span class="sr-only">Actions</span></th></tr></thead>
        <tbody>
          <tr v-for="p in shown" :key="p.id">
            <td class="min-w-[200px]"><p class="font-medium text-slate-100">{{ p.display_name }}</p><p class="text-xs text-slate-400">{{ catalog?.[p.platform_type]?.display_name ?? p.platform_type }}</p></td>
            <td><AppBadge :variant="p.enabled ? 'success' : 'muted'">{{ p.enabled ? 'Enabled' : 'Disabled' }}</AppBadge></td>
            <td class="max-w-xs">
              <RouterLink v-if="latest(p)" :to="runLink(latest(p)!.id)" class="block">
                <span class="flex items-center gap-2"><RunStateBadge :state="latest(p)!.state" /><span class="text-xs text-slate-400 whitespace-nowrap">{{ latest(p)!.state === 'STARTED' ? `${Math.round(latest(p)!.progress ?? 0)}%` : formatRelative(latest(p)!.completed_at ?? latest(p)!.created_at) }}</span></span>
                <span v-if="latest(p)!.error" class="block mt-1 text-xs text-red-300 truncate" :title="latest(p)!.error!">{{ latest(p)!.error }}</span>
              </RouterLink>
              <span v-else class="text-xs text-slate-500">—</span>
            </td>
            <td><RunStrip :runs="runs(p)" @open="(id) => router.push(runLink(id))" /></td>
            <td class="text-xs text-slate-300 whitespace-nowrap">{{ schedules(p) }}</td>
            <td class="text-xs text-slate-300">{{ credentialNames(p) }}</td>
            <td>
              <div class="flex items-center justify-end gap-1">
                <button v-if="can('tasks.execute')" type="button" class="icon-action" :disabled="!p.enabled || busy === p.id || tasksOf(p).every((t) => isActive(t.recent_runs?.[0]))" title="Run now" aria-label="Run now" @click="start(p)"><PlayIcon class="w-4 h-4" /></button>
                <button v-if="microsoft(p) && can('tasks.execute')" type="button" class="icon-action" :disabled="!p.enabled" title="Test connection or use a temporary token" aria-label="Test connection or use a temporary token" @click="testing = p"><PlugIcon class="w-4 h-4" /></button>
                <button v-if="can('platforms.manage')" type="button" class="icon-action" title="Edit platform" aria-label="Edit platform" @click="edit(p)"><PencilIcon class="w-4 h-4" /></button>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="empty-state">
      <p>No platforms yet. Add one to start collecting identities and access.</p>
      <AppButton v-if="can('platforms.manage')" class="mt-4" @click="edit(null)">Add platform</AppButton>
    </div>

    <PlatformDialog :open="dialog" :platform="editing" :tasks="editing ? tasksOf(editing) : []" :platforms="platforms?.items ?? []" @close="dialog = false" />
    <AppDialog :model-value="!!testing" :title="`Connection · ${testing?.display_name}`" max-width="2xl" @update:model-value="testing = null">
      <PlatformCollection v-if="testing" :key="testing.id" :platform="testing" />
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { PencilIcon, PlayIcon, PlugIcon, PlusIcon } from 'lucide-vue-next'
import { credentialsApi, platformsApi, tasksApi, type Platform } from '@/lib/api'
import { apiError } from '@/lib/rules'
import { describeSchedule, isActive, useCatalog } from '@/lib/tasks'
import { formatRelative } from '@/lib/utils'
import { can } from '@/composables/useAccess'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import PlatformDialog from '@/components/platforms/PlatformDialog.vue'
import RunStateBadge from '@/components/tasks/RunStateBadge.vue'
import RunStrip from '@/components/tasks/RunStrip.vue'
import PlatformCollection from './settings/PlatformCollection.vue'

const router = useRouter(), qc = useQueryClient()
const { catalog } = useCatalog()
const { data: platforms, isLoading, error, refetch } = useQuery({ queryKey: ['platforms'], queryFn: () => platformsApi.list({ page_size: 100 }) })
const { data: tasks } = useQuery({
  queryKey: ['tasks'],
  queryFn: () => tasksApi.list({ page_size: 100 }),
  enabled: can('tasks.view'),
  refetchInterval: (query) => (query.state.data?.items.some((t) => isActive(t.recent_runs?.[0])) ? 3000 : 15_000),
})
const { data: credentials } = useQuery({ queryKey: ['credentials'], queryFn: () => credentialsApi.list({ page_size: 100 }), enabled: can('credentials.view') })

// The built-in system platform has nothing to configure.
const shown = computed(() => (platforms.value?.items ?? []).filter((p) => p.platform_type !== 'system'))
const microsoft = (p: Platform) => ['azure', 'entraid'].includes(p.platform_type)
const tasksOf = (p: Platform) => (tasks.value?.items ?? []).filter((t) => t.platform_id === p.id)
const runs = (p: Platform) => tasksOf(p).flatMap((t) => t.recent_runs ?? []).sort((a, b) => b.id - a.id).slice(0, 10)
const latest = (p: Platform) => runs(p)[0]
const runLink = (id: number) => ({ name: 'settings-tasks', query: { run: id } })
const schedules = (p: Platform) => [...new Set(tasksOf(p).filter((t) => t.enabled).map((t) => describeSchedule(t.schedule)))].join(', ') || '—'
function credentialNames(p: Platform) {
  const ids = [...new Set(tasksOf(p).map((t) => t.credential_id).filter(Boolean))]
  return ids.map(id => credentials.value?.items.find(c => c.id === id)?.name ?? `#${id}`).join(', ') || 'None'
}

const dialog = ref(false), editing = ref<Platform | null>(null), testing = ref<Platform | null>(null)
function edit(p: Platform | null) {
  editing.value = p
  dialog.value = true
}

const busy = ref<number | null>(null), actionError = ref('')
async function start(p: Platform) {
  busy.value = p.id
  actionError.value = ''
  const ready = tasksOf(p).filter((t) => t.enabled && !isActive(t.recent_runs?.[0]))
  if (!ready.length) actionError.value = `${p.display_name} has no enabled task to run.`
  for (const task of ready) {
    try {
      await tasksApi.start(task.id)
    } catch (e) {
      actionError.value = `${p.display_name}: ${apiError(e)}`
    }
  }
  busy.value = null
  qc.invalidateQueries({ queryKey: ['tasks'] })
  qc.invalidateQueries({ queryKey: ['runs'] })
}
</script>
