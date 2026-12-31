<template>
  <AppDialog :model-value="open" :title="platform ? `Edit ${platform.display_name}` : 'Add platform'" max-width="4xl" @update:model-value="emit('close')">
    <div class="grid sm:grid-cols-[11rem_1fr] gap-6 sm:min-h-[26rem]">
      <nav class="flex sm:flex-col gap-1 overflow-x-auto" aria-label="Platform settings">
        <button v-for="tab in tabs" :key="tab.key" type="button" class="rounded-lg px-3 py-2 text-left text-sm whitespace-nowrap transition-colors disabled:opacity-40" :class="section === tab.key ? 'bg-brand-500/15 text-brand-400 font-medium' : 'text-slate-300 hover:bg-surface-100'" :aria-current="section === tab.key ? 'page' : undefined" :disabled="!form.platform_type && tab.key !== 'general'" @click="section = tab.key">{{ tab.label }}</button>
      </nav>

      <div class="max-h-[60vh] overflow-y-auto px-1 pb-1">
        <div v-show="section === 'general'" class="space-y-5">
          <label v-if="!platform" class="control-label block">Type
            <select v-model="form.platform_type" class="input-base mt-1 font-normal" @change="form.config = defaults(definition)">
              <option value="">Select…</option>
              <option v-for="p in addable" :key="p.platform_type" :value="p.platform_type">{{ p.display_name }}</option>
            </select>
            <span v-if="definition" class="block mt-1 text-xs font-normal text-slate-400">{{ definition.description }}</span>
          </label>
          <AppInput v-model="form.display_name" label="Name" placeholder="Contoso production" />
          <label class="flex items-start gap-3 text-sm text-slate-200">
            <input v-model="form.enabled" type="checkbox" class="mt-0.5 accent-brand" />
            <span>Enabled<span class="block text-xs text-slate-400">{{ anthropic ? 'A disabled connection cannot serve AskAI.' : 'A disabled platform is not collected. Data already collected stays.' }}</span></span>
          </label>
          <dl v-if="platform" class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-slate-700/60 pt-4 text-xs">
            <template v-for="[label, value] in facts" :key="label"><dt class="text-slate-500">{{ label }}</dt><dd class="text-slate-300">{{ value }}</dd></template>
          </dl>
        </div>

        <AwsConnect v-if="aws && open" v-show="section === 'credentials'" v-model:config="form.config" v-model:credential-id="form.credential_id" v-model:access-key="accessKey" :definition="definition" :credentials="usable" />
        <div v-else v-show="section === 'credentials'" class="space-y-5">
          <label v-if="tasks.length > 1 || form.mode !== 'basic'" class="control-label block">Assignment
            <select v-model="form.mode" class="input-base mt-1 font-normal"><option value="basic">One credential for all tasks</option><option value="advanced">A credential for each task</option></select>
          </label>
          <label v-if="form.mode === 'basic'" class="control-label block">Credential
            <select v-model="form.credential_id" class="input-base mt-1 font-normal"><option :value="null">{{ microsoft ? 'None, use a temporary access token' : 'None' }}</option><option v-for="c in usable" :key="c.id" :value="c.id">{{ c.name }}</option></select>
          </label>
          <template v-else>
            <label v-for="task in form.tasks" :key="task.id" class="control-label block">{{ taskLabel(task.name) }}
              <select v-model="task.credential_id" class="input-base mt-1 font-normal"><option :value="null">None</option><option v-for="c in usable" :key="c.id" :value="c.id">{{ c.name }}</option></select>
            </label>
          </template>
          <label v-if="anthropic" class="flex items-center gap-2 text-sm text-slate-200">
            <input v-model="form.config.use_gateway" type="checkbox" class="accent-brand" />
            Use the configured Anthropic-compatible gateway
          </label>
          <p class="text-xs text-slate-400">{{ form.platform_type === 'azure_devops' ? 'Use a read-only PAT, app registration, managed identity or workload identity. Replace the PAT before it expires.' : anthropic ? 'Select an Anthropic API key.' : 'Scheduled Microsoft collection needs a stored credential.' }} <RouterLink to="/settings/credentials" class="text-brand-400 hover:underline">Manage credentials</RouterLink></p>
        </div>

        <SettingsFields v-if="form.platform_type" v-show="section === 'settings'" :key="form.platform_type" v-model="form.config" :definition="definition" :platforms="platforms" :creating="!platform" />

        <div v-show="section === 'schedule'" class="space-y-6">
          <div v-for="task in form.tasks" :key="task.id" class="space-y-3 border-b border-slate-700/60 pb-5 last:border-0">
            <label class="flex items-center gap-3 text-sm font-medium text-slate-100"><input v-model="task.enabled" type="checkbox" class="accent-brand" />{{ taskLabel(task.name) }}</label>
            <ScheduleField v-model="task.schedule" :disabled="!task.enabled" />
          </div>
          <p v-if="!form.tasks.length" class="text-sm text-slate-400">This platform has no tasks.</p>
        </div>
      </div>
    </div>
    <p v-if="error" class="mt-4 text-xs text-red-400 break-words" role="alert">{{ error }}</p>
    <template #footer>
      <AppButton v-if="platform" variant="ghost" class="mr-auto !text-red-400" :disabled="busy" @click="remove">Delete platform</AppButton>
      <span v-if="todo" class="self-center text-xs text-slate-400">{{ todo }}</span>
      <AppButton variant="secondary" @click="emit('close')">Cancel</AppButton>
      <AppButton :loading="busy" :disabled="!!todo" @click="save">{{ platform ? 'Save' : 'Add platform' }}</AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { credentialsApi, platformsApi, tasksApi, type Platform, type Task } from '@/lib/api'
import { defaults, missing, payload, type Config } from '@/lib/platforms'
import { apiError } from '@/lib/rules'
import { isScheduler, useCatalog } from '@/lib/tasks'
import { formatDate } from '@/lib/utils'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import ScheduleField from '@/components/tasks/ScheduleField.vue'
import AwsConnect, { type AccessKey } from './AwsConnect.vue'
import SettingsFields from './SettingsFields.vue'

/** Without `platform` the dialog adds one. `tasks` are those of the platform. */
const props = defineProps<{ open: boolean; platform: Platform | null; tasks: Task[]; platforms: Platform[] }>()
const emit = defineEmits<{ close: [] }>()
const qc = useQueryClient()
const { catalog, taskLabel } = useCatalog()
const { data: credentials } = useQuery({ queryKey: ['credentials'], queryFn: () => credentialsApi.list({ page_size: 100 }) })

const form = reactive({
  platform_type: '', display_name: '', enabled: true, mode: 'basic', credential_id: null as number | null, config: {} as Config,
  tasks: [] as { id: number; name: string; enabled: boolean; schedule: string | null; credential_id: number | null }[],
})
const emptyKey = (): AccessKey => ({ access_key_id: '', secret_access_key: '', session_token: '' })
/** A key typed here is stored as a credential when the platform is saved. */
const accessKey = ref(emptyKey())
const section = ref('general'), busy = ref(false), error = ref('')

watch(() => props.open, (open) => {
  if (!open) return
  const p = props.platform
  const own = props.tasks.filter((t) => !isScheduler(t))
  section.value = 'general'
  error.value = ''
  accessKey.value = emptyKey()
  Object.assign(form, {
    platform_type: p?.platform_type ?? '',
    display_name: p?.display_name ?? '',
    enabled: p?.enabled ?? true,
    mode: p?.credential_assignment_mode ?? 'basic',
    credential_id: p?.platform_type === 'anthropic' ? Number(p.config.credential_id) : own.find((t) => t.credential_id)?.credential_id ?? null,
    config: p ? { ...defaults(catalog.value?.[p.platform_type]), ...p.config } : {},
    tasks: own.map((t) => ({ id: t.id, name: t.task_definition_name, enabled: t.enabled, schedule: t.schedule ?? null, credential_id: t.credential_id ?? null })),
  })
})

// An error is about what was sent; it is out of date once the form changes.
watch(form, () => { error.value = '' }, { deep: true })

const definition = computed(() => catalog.value?.[form.platform_type])
const addable = computed(() => Object.values(catalog.value ?? {}).filter((p) => p.platform_type !== 'system'))
const aws = computed(() => form.platform_type === 'aws')
const anthropic = computed(() => form.platform_type === 'anthropic')
const usable = computed(() => (credentials.value?.items ?? []).filter((c) => {
  const anthropicKey = c.credential_type === 'token' && c.token_type === 'Anthropic API key'
  if (anthropic.value) return c.enabled && anthropicKey
  if (form.platform_type === 'azure_devops') return c.enabled && !anthropicKey && ['token', 'client_secret', 'msi', 'workload_identity', 'certificate'].includes(c.credential_type)
  return c.token_type !== 'Azure DevOps PAT' && !anthropicKey && (c.credential_type === 'aws_access_key') === aws.value
}))
const typedKey = computed(() => aws.value && !form.credential_id && !!(accessKey.value.access_key_id.trim() || accessKey.value.secret_access_key.trim()))
const microsoft = computed(() => ['azure', 'entraid'].includes(form.platform_type))
const tabs = computed(() => [
  { key: 'general', label: 'General' },
  ...(!anthropic.value ? [{ key: 'settings', label: 'Collection' }] : []),
  { key: 'credentials', label: aws.value ? 'Connect' : 'Credentials' },
  ...(props.platform && !anthropic.value ? [{ key: 'schedule', label: 'Schedule' }] : []),
])
const facts = computed(() => [
  ['Type', definition.value?.display_name ?? form.platform_type],
  ['ID', `${props.platform!.id} (${props.platform!.name})`],
  ['Added', formatDate(props.platform!.created_at)],
  ['Last changed', formatDate(props.platform!.updated_at)],
])
/** What still blocks saving. */
const todo = computed(() => {
  if (!form.platform_type) return 'Select a type'
  if (!form.display_name.trim()) return 'Enter a name'
  if (anthropic.value && !form.credential_id) return 'Select an Anthropic API key'
  const fields = missing(definition.value, form.config)
  if (fields.length) return `Under Collection, set: ${fields.join(', ')}`
  if (typedKey.value && !(accessKey.value.access_key_id.trim() && accessKey.value.secret_access_key.trim())) return 'Enter both parts of the access key'
  if (aws.value && !props.platform && !typedKey.value && !form.credential_id) return 'Under Connect, enter an access key'
  return !props.platform && ['cyera', 'active_directory', 'azure_devops'].includes(form.platform_type) && !form.credential_id ? 'Select a credential' : ''
})

async function saveTasks() {
  for (const draft of form.tasks) {
    const { recent_runs: _, ...task } = props.tasks.find((t) => t.id === draft.id)!
    const credential_id = form.mode === 'basic' ? form.credential_id : draft.credential_id
    if (task.enabled === draft.enabled && (task.schedule ?? null) === draft.schedule && (task.credential_id ?? null) === credential_id) continue
    await tasksApi.update(task.id, { ...task, enabled: draft.enabled, schedule: draft.schedule, credential_id })
  }
}

async function run(action: () => Promise<unknown>) {
  busy.value = true
  error.value = ''
  try {
    await action()
    emit('close')
  } catch (e) {
    error.value = apiError(e)
  } finally {
    busy.value = false
    qc.invalidateQueries({ queryKey: ['platforms'] })
    qc.invalidateQueries({ queryKey: ['tasks'] })
  }
}

const save = () => run(async () => {
  if (typedKey.value) {
    const key = accessKey.value
    const created = await credentialsApi.create({
      name: `${form.display_name.trim()} (${key.access_key_id.trim()})`, credential_type: 'aws_access_key', enabled: true,
      access_key_id: key.access_key_id.trim(), secret_access_key: key.secret_access_key.trim(), session_token: key.session_token.trim() || undefined,
    })
    form.credential_id = created.id!  // kept for another try if saving the platform fails
    accessKey.value = emptyKey()
    qc.invalidateQueries({ queryKey: ['credentials'] })
  }
  const data = {
    platform_type: form.platform_type, display_name: form.display_name.trim(), enabled: form.enabled,
    credential_assignment_mode: form.mode,
    config: anthropic.value ? { credential_id: form.credential_id, use_gateway: form.config.use_gateway === true } : payload(definition.value, form.config),
  }
  if (anthropic.value) return props.platform ? platformsApi.update(props.platform.id, data) : platformsApi.create(data)
  if (!props.platform) return platformsApi.create({ ...data, credential_id: form.credential_id })
  // A task can only be scheduled with a credential, so one that loses both is unscheduled first.
  if (form.mode === 'basic' && !form.credential_id) {
    await saveTasks()
    return platformsApi.update(props.platform.id, { ...data, credential_id: null })
  }
  await platformsApi.update(props.platform.id, form.mode === 'basic' ? { ...data, credential_id: form.credential_id } : data)
  await saveTasks()
})
const remove = () => {
  if (confirm(`Delete ${props.platform!.display_name}? Its tasks, runs and logs are deleted too.`)) run(() => platformsApi.remove(props.platform!.id))
}
</script>
