<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <span class="text-sm text-slate-400">{{ platforms?.total ?? 0 }} platforms</span>
      <AppButton size="sm" @click="showCreate = true">
        <PlusIcon class="w-4 h-4" />
        Add Platform
      </AppButton>
    </div>

    <!-- Grid of platform cards -->
    <div v-if="isLoading" class="flex justify-center py-20">
      <AppSpinner />
    </div>

    <div v-else-if="platforms?.items.length" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
      <div
        v-for="platform in platforms.items"
        :key="platform.id"
        class="card p-5 flex flex-col gap-4"
      >
        <div class="flex items-start justify-between">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-brand/10 flex items-center justify-center">
              <CpuIcon class="w-5 h-5 text-brand-400" />
            </div>
            <div>
              <p class="font-medium text-slate-100 text-sm">{{ platform.display_name }}</p>
              <p class="text-xs text-slate-500 font-mono">{{ platform.platform_type }}</p>
            </div>
          </div>
          <AppBadge :variant="platform.enabled ? 'success' : 'muted'">
            {{ platform.enabled ? 'active' : 'disabled' }}
          </AppBadge>
        </div>

        <div class="flex items-center justify-between text-xs text-slate-500">
          <span>{{ platform.credential_assignment_mode }} auth</span>
          <span v-if="platform.updated_at">Updated {{ formatRelative(platform.updated_at) }}</span>
        </div>

        <div class="flex gap-2 pt-1 border-t border-slate-700/60">
          <AppButton variant="secondary" size="sm" @click="runTasks(platform)">
            <PlayIcon class="w-3.5 h-3.5" />
            {{ microsoft(platform) ? 'Connection & collection' : 'Run tasks' }}
          </AppButton>
          <AppButton variant="ghost" size="sm" :aria-label="`Delete ${platform.display_name}`" :title="`Delete ${platform.display_name}`" @click="deletePlatform(platform)">
            <Trash2Icon class="w-3.5 h-3.5 text-red-400" />
          </AppButton>
        </div>
      </div>
    </div>

    <div v-else class="card p-12 text-center text-slate-500">
      <CpuIcon class="w-10 h-10 mx-auto mb-3 text-slate-700" />
      <p class="text-sm">No platforms configured yet.</p>
      <AppButton class="mt-4" @click="showCreate = true">Add your first platform</AppButton>
    </div>

    <AppDialog v-model="showCollection" :title="selectedPlatform?.display_name || 'Collection'" max-width="2xl">
      <PlatformCollection v-if="showCollection && selectedPlatform" :key="selectedPlatform.id" :platform="selectedPlatform" />
    </AppDialog>
    <!-- Create dialog -->
    <AppDialog v-model="showCreate" title="Add Platform" max-width="lg">
      <div class="space-y-4">
        <div>
          <label class="text-xs font-medium text-slate-400">Platform type</label>
          <select v-model="form.platform_type" class="input-base mt-1">
            <option value="">Select type…</option>
            <option v-for="(def, key) in catalog" :key="key" :value="key">
              {{ def.display_name ?? key }}
            </option>
          </select>
        </div>
        <template v-if="form.platform_type==='azure'">
          <label class="text-sm">Linked Entra tenant</label>
          <select class="input-base" v-model="linked">
            <option v-for="e in platforms?.items.filter(p=>p.platform_type==='entraid')" :key="e.id" :value="e.id">{{ e.display_name }}</option>
          </select>
          <label class="block text-xs"><input type="checkbox" v-model="allSubscriptions" /> Collect all enabled subscriptions in this tenant</label>
          <AppInput v-if="!allSubscriptions" v-model="subscriptionInput" label="Subscription IDs" placeholder="UUIDs separated by commas or spaces" />
          <label v-for="(_, key) in flags" :key="key" class="block text-xs capitalize"><input type="checkbox" v-model="flags[key]" /> {{ key.replace(/_/g,' ') }}</label>
        </template>
        <label v-if="form.platform_type==='entraid'" class="block text-xs"><input type="checkbox" v-model="directory" /> Sync all directory users, groups and memberships</label>
        <AppInput v-if="form.platform_type==='entraid'" v-model="tenant" label="Tenant ID" placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
        <template v-if="form.platform_type==='cyera'">
          <label class="block text-xs text-slate-400">Region<select v-model="cyera.region" class="input-base mt-1"><option value="us">US</option><option value="eu">EU</option></select></label>
          <label class="block text-xs"><input type="checkbox" v-model="cyera.save" /> Save results on users (off: only count users per level)</label>
        </template>
        <AppInput v-model="form.display_name" label="Display name" placeholder="e.g. Contoso Entra ID" />
        <div>
          <label class="text-xs font-medium text-slate-400">Credential</label>
          <select v-model="form.credential_id" class="input-base mt-1">
            <option :value="null">{{ ['entraid', 'azure'].includes(form.platform_type) ? 'Temporary access token' : form.platform_type === 'cyera' ? 'Select…' : 'None' }}</option>
            <option v-for="c in credentials?.items" :key="c.id" :value="c.id">
              {{ c.name }}
            </option>
          </select>
        </div>
      </div>
      <template #footer>
        <AppButton variant="secondary" @click="showCreate = false">Cancel</AppButton>
        <span v-if="createError" class="text-red-300 text-xs">Check the tenant and platform configuration.</span>
        <AppButton :loading="creating" :disabled="!form.platform_type || !form.display_name || (form.platform_type==='azure' && (!linked || (!allSubscriptions && !subscriptionIds.length))) || (form.platform_type==='entraid' && !tenant.trim()) || (form.platform_type==='cyera' && !form.credential_id)" @click="createPlatform">
          Create
        </AppButton>
      </template>
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import { useQuery, useMutation, useQueryClient } from '@tanstack/vue-query'
import { PlusIcon, CpuIcon, PlayIcon, Trash2Icon } from 'lucide-vue-next'
import { platformsApi, credentialsApi, tasksApi, type Platform } from '@/lib/api'
import { formatRelative } from '@/lib/utils'
import AppButton from '@/components/ui/AppButton.vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'

import PlatformCollection from './settings/PlatformCollection.vue'
const microsoft = (p: Platform) => ['azure', 'entraid'].includes(p.platform_type)
const selectedPlatform = ref<Platform>()
const showCollection = ref(false)
const qc = useQueryClient()

const { data: platforms, isLoading } = useQuery({
  queryKey: ['platforms'],
  queryFn: () => platformsApi.list({ page_size: 100 }),
})

const { data: catalog } = useQuery({
  queryKey: ['platform-catalog'],
  queryFn: platformsApi.catalog,
})

const { data: credentials } = useQuery({
  queryKey: ['credentials'],
  queryFn: () => credentialsApi.list({ page_size: 100 }),
})

const linked=ref<number>()
const tenant=ref('')
const cyera=reactive({region:'us',save:true})
const directory=ref(false)
const flags=reactive({management_groups:true,resources:true,rbac:true,key_vaults:true,groups:true,managed_identities:true,automatic_risk:true})
const allSubscriptions=ref(true)
const subscriptionInput=ref('')
const subscriptionIds=computed(() => subscriptionInput.value.split(/[\s,]+/).filter(Boolean))
const showCreate = ref(false)
const form = reactive({ platform_type: '', display_name: '', credential_id: null as number | null })

const { mutate: doCreate, isPending: creating, isError:createError } = useMutation({
  mutationFn: () =>
    platformsApi.create({
      platform_type: form.platform_type,
      display_name: form.display_name,
      credential_id: form.credential_id,
      config: form.platform_type==='azure'?{...flags,linked_platform_id:linked.value,all_subscriptions:allSubscriptions.value,subscriptions:allSubscriptions.value?[]:subscriptionIds.value}:form.platform_type==='entraid'?{tenant_id:tenant.value.trim(),sync_users_and_groups:directory.value,sync_group_memberships:true}:form.platform_type==='cyera'?{region:cyera.region,report_only:!cyera.save}:{},
    }),
  onSuccess: () => {
    qc.invalidateQueries({ queryKey: ['platforms'] })
    showCreate.value = false
    form.platform_type = ''
    form.display_name = ''
    form.credential_id = null
    linked.value=undefined
    allSubscriptions.value=true
    subscriptionInput.value=''
    tenant.value=""
    directory.value=false
  },
})

function createPlatform() {
  doCreate()
}

const { mutate: doDelete } = useMutation({
  mutationFn: (id: number) => platformsApi.remove(id),
  onSuccess: () => qc.invalidateQueries({ queryKey: ['platforms'] }),
})

function deletePlatform(p: Platform) {
  if (confirm(`Delete platform "${p.display_name}"?`)) doDelete(p.id)
}

async function runTasks(p: Platform) {
  if(microsoft(p)) return openDetail(p)
  const taskList = await tasksApi.list({ platform_id: p.id, page_size: 50 })
  for (const task of taskList.items.filter((t) => t.enabled)) {
    try {
      await tasksApi.start(task.id)
    } catch {
      // individual task failures don't block others
    }
  }
  qc.invalidateQueries({ queryKey: ['worker-stats'] })
}

function openDetail(p: Platform) {
  if (!microsoft(p)) return
  selectedPlatform.value = p
  showCollection.value = true
}
</script>
