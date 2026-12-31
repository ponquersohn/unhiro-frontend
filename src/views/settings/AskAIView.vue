<template>
  <section class="card max-w-2xl overflow-hidden">
    <div class="flex items-center gap-4 border-b border-slate-700/60 bg-gradient-to-r from-brand-500/10 to-transparent p-5">
      <img :src="hello" alt="" class="h-14 w-14 sm:h-20 sm:w-20 shrink-0 object-contain" />
      <div>
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="text-base font-semibold text-slate-100">Model connection</h2>
          <span v-if="settings" class="rounded-full border border-slate-600 px-2 py-0.5 text-xs"
                :class="unavailable ? 'text-amber-300' : settings.configured ? 'text-indigo-300' : 'text-slate-400'">
            {{ unavailable ? 'Needs attention' : settings.configured ? 'Configured' : 'Disabled' }}
          </span>
        </div>
        <p class="mt-1 text-xs sm:text-sm leading-5 text-slate-400">
          AskAI sends questions and shared context, including attached graph details, to the selected model.
        </p>
      </div>
    </div>

    <div class="space-y-4 p-5 text-sm text-slate-400">
      <p v-if="!can('platforms.manage')">You need permission to manage platforms to view AskAI settings.</p>
      <p v-else-if="busy === 'load'" role="status">Loading AskAI settings…</p>
      <template v-else-if="settings">
        <p v-if="!settings.connection_types.length" class="text-amber-300">
          No connection type is available. Ask the server administrator to check the gateway URL and allowed types.
        </p>
        <p v-else-if="unavailable" class="text-amber-300">
          The saved connection is unavailable. Choose a permitted connection and an enabled credential to reconnect.
        </p>
        <p v-if="!editable">You need permission to view and manage credentials to test or change this connection.</p>

        <fieldset :disabled="!!busy || !editable || !kind" class="min-w-0 space-y-4">
          <div class="grid gap-4 sm:grid-cols-2">
            <label class="control-label">Provider
              <select class="input-base mt-1.5 font-normal" disabled><option>Anthropic</option></select>
            </label>
            <label class="control-label">Connection type
              <select v-model="kind" class="input-base mt-1.5 font-normal" :disabled="settings.connection_types.length < 2"
                      @change="changeType">
                <option v-if="!kind" :value="null">Unavailable</option>
                <option v-for="type in settings.connection_types" :key="type" :value="type">
                  {{ type === 'gateway' ? 'Gateway' : 'Direct' }}
                </option>
              </select>
            </label>
          </div>
          <label v-if="kind === 'gateway'" class="control-label block">Gateway URL
            <span class="ml-1 font-normal text-slate-400">Set by your server</span>
            <input :value="settings.gateway_url" readonly class="input-base mt-1.5 font-mono text-xs font-normal text-slate-300" />
          </label>
          <p v-else-if="kind === 'direct'" class="text-xs">Direct sends requests to api.anthropic.com using your Anthropic API key.</p>

          <div>
            <div class="flex flex-wrap items-center justify-between gap-1">
              <label for="askai-credential" class="control-label">Credential</label>
              <RouterLink v-if="editable" to="/settings/credentials" class="text-xs text-brand-400 hover:underline">Manage credentials</RouterLink>
            </div>
            <select id="askai-credential" v-model="credentialId" class="input-base mt-1.5" @change="resetModels">
              <option :value="null">{{ kind === 'gateway' ? 'Select a gateway token' : 'Select an Anthropic API key' }}</option>
              <option v-if="credentialId && !hasCredential" :value="credentialId" disabled>
                {{ editable ? 'Unavailable credential' : 'Saved credential' }}
              </option>
              <option v-for="credential in credentials" :key="credential.id" :value="credential.id">{{ credential.name }}</option>
            </select>
            <p v-if="editable && !credentials.length" class="mt-2 text-xs">Add an AskAI credential in Credentials, then return here to test it.</p>
          </div>

          <div class="flex flex-wrap items-end gap-2">
            <label class="control-label min-w-0 grow basis-56">Model
              <select v-model="modelId" class="input-base mt-1.5 font-normal" :disabled="!models.length" @change="notice = ''">
                <option value="">{{ models.length ? 'Select a model' : 'Test or refresh to load models' }}</option>
                <option v-if="modelId && !models.length" :value="modelId">{{ modelId }}</option>
                <option v-for="model in models" :key="model.id" :value="model.id">{{ model.name }}</option>
              </select>
            </label>
            <AppButton variant="secondary" :disabled="!connection" @click="discover('refresh')">
              <RefreshCwIcon class="h-4 w-4" :class="{ 'animate-spin': busy === 'refresh' }" /> Refresh models
            </AppButton>
          </div>
        </fieldset>
        <div class="flex flex-wrap items-center gap-2 border-t border-slate-700/60 pt-4">
          <AppButton :disabled="!!busy || !connection || !modelId" @click="save">{{ busy === 'save' ? 'Saving…' : 'Save' }}</AppButton>
          <AppButton variant="secondary" :disabled="!!busy || !connection" @click="discover('test')">
            {{ busy === 'test' ? 'Testing…' : 'Test connection' }}
          </AppButton>
          <AppButton v-if="settings.configured" variant="ghost" :disabled="!!busy" @click="disable">Disable AskAI</AppButton>
        </div>
      </template>
      <div v-if="error || notice" ref="feedback" class="scroll-mb-4">
        <p v-if="error" role="alert" class="text-red-400">{{ error }}</p>
        <p v-else role="status" class="text-indigo-300">{{ notice }}</p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { RefreshCwIcon } from 'lucide-vue-next'
import hello from '@/assets/illustrations/hello.webp'
import AppButton from '@/components/ui/AppButton.vue'
import { can } from '@/composables/useAccess'
import { aiApi, type AIConnection, type AIModel, type AISettings, type ConnectionType } from '@/lib/ai'
import { credentialsApi, type Credential } from '@/lib/api'
import { apiError } from '@/lib/rules'

const editable = can('credentials.manage') && can('credentials.view')
const settings = ref<AISettings>()
const kind = ref<ConnectionType | null>(null)
const credentials = ref<Credential[]>([])
const credentialId = ref<number | null>(null)
const models = ref<AIModel[]>([])
const modelId = ref('')
const error = ref('')
const notice = ref('')
const feedback = ref<HTMLElement>()
const busy = ref('')
const hasCredential = computed(() => credentials.value.some(c => c.id === credentialId.value))
const unavailable = computed(() => {
  const saved = settings.value?.assignment
  return settings.value?.configured && (!saved || !settings.value.connection_types.includes(saved.connection_type)
    || (editable && !credentials.value.some(c => c.id === saved.credential_id)))
})
const connection = computed<AIConnection | null>(() =>
  editable && kind.value && hasCredential.value && credentialId.value
    ? { provider: 'anthropic', connection_type: kind.value, credential_id: credentialId.value }
    : null,
)

async function run(action: string, operation: () => Promise<void>) {
  busy.value = action
  error.value = notice.value = ''
  try {
    await operation()
  } catch (e) {
    error.value = apiError(e)
  } finally {
    busy.value = ''
    await nextTick()
    feedback.value?.scrollIntoView({ block: 'nearest' })
  }
}

onMounted(() => {
  if (!can('platforms.manage')) return
  run('load', async () => {
    const data = await aiApi.settings()
    if (editable) {
      for (let page = 1; ; page++) {
        const result = await credentialsApi.list({ enabled_only: true, page_size: 100, page })
        credentials.value.push(...result.items.filter(c => c.enabled && c.credential_type === 'token' && c.token_type === 'Anthropic API key'))
        if (page >= result.total_pages || !result.items.length) break
      }
    }
    settings.value = data
    const saved = data.assignment
    if (saved && data.connection_types.includes(saved.connection_type)) {
      kind.value = saved.connection_type
      credentialId.value = saved.credential_id
      modelId.value = saved.model_id
    } else {
      kind.value = data.connection_types[0] ?? null
    }
  })
})

function resetModels() {
  models.value = []
  modelId.value = error.value = notice.value = ''
}

function changeType() {
  credentialId.value = null
  resetModels()
}

function discover(action: 'test' | 'refresh') {
  const draft = connection.value
  if (!draft) return
  run(action, async () => {
    models.value = await aiApi.models(draft)
    if (!models.value.length) {
      modelId.value = ''
      error.value = 'The connection responded but returned no models.'
    } else if (modelId.value && !models.value.some(m => m.id === modelId.value)) {
      modelId.value = ''
      error.value = 'The previous model is unavailable. Choose a different model and save.'
    } else {
      notice.value = (action === 'test' ? 'Connection successful.' : 'Models refreshed.')
        + ' ' + models.value.length + (models.value.length === 1 ? ' model available.' : ' models available.')
    }
  })
}

function save() {
  const draft = connection.value
  const data = settings.value
  if (!data || !draft || !modelId.value) return
  run('save', async () => {
    data.assignment = await aiApi.save({ ...draft, model_id: modelId.value })
    data.configured = true
    notice.value = 'AskAI settings saved.'
  })
}

function disable() {
  const data = settings.value
  if (!data) return
  run('disable', async () => {
    await aiApi.disable()
    data.configured = false
    data.assignment = null
    changeType()
    notice.value = 'AskAI disabled. Your stored credentials are unchanged.'
  })
}
</script>
