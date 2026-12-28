<template>
  <section class="card max-w-xl space-y-4">
    <h2 class="text-sm font-semibold text-slate-100">Chat</h2>
    <p class="text-sm text-slate-400">AskAI sends your message and any attached graph context to the selected Anthropic connection.</p>
    <p v-if="loading" class="text-sm text-slate-400">Loading AI settings…</p>
    <template v-else-if="ready">
      <label class="control-label block">
        <span id="ai-platform-label">Platform</span>
        <select aria-labelledby="ai-platform-label" v-model="platformId" :disabled="busy" class="input-base mt-1" @change="changePlatform">
          <option :value="null">Select an Anthropic connection</option>
          <option v-if="platformId && !platforms.some(p => p.id === platformId)" :value="platformId" disabled>Unavailable connection</option>
          <option v-for="platform in platforms" :key="platform.id" :value="platform.id">{{ platform.display_name }}</option>
        </select>
      </label>
      <p v-if="!platforms.length" class="text-sm text-slate-400">
        Add an enabled Anthropic connection in <RouterLink class="text-brand-400 hover:underline" to="/settings/platforms">Platforms</RouterLink>.
      </p>
      <div class="flex flex-wrap items-end gap-2">
        <label class="control-label block min-w-48 flex-1">
          <span id="ai-model-label">Model</span>
          <select aria-labelledby="ai-model-label" v-model="modelId" class="input-base mt-1" :disabled="!models.length || busy">
            <option value="">Select a model</option>
            <option v-if="modelId && !models.some(model => model.id === modelId)" :value="modelId">{{ modelId }}</option>
            <option v-for="model in models" :key="model.id" :value="model.id">{{ model.name }}</option>
          </select>
        </label>
        <AppButton variant="secondary" :disabled="!platformId || busy" @click="refreshModels">Refresh models</AppButton>
      </div>
      <div class="flex items-center gap-2">
        <AppButton :disabled="!modelId || !platformId || busy" @click="save">Save</AppButton>
        <AppButton v-if="saved" variant="ghost" :disabled="busy" @click="disable">Disable chat</AppButton>
        <span v-if="status" class="text-sm text-slate-400" role="status">{{ status }}</span>
      </div>
    </template>
    <p v-if="error" class="text-sm text-red-400" role="alert">{{ error }}</p>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import AppButton from '@/components/ui/AppButton.vue'
import { aiApi, type AIAssignment, type AIModel } from '@/lib/ai'
import { platformsApi, type Platform } from '@/lib/api'
import { apiError } from '@/lib/rules'

const platforms = ref<Platform[]>([])
const models = ref<AIModel[]>([])
const saved = ref<AIAssignment | null>(null)
const platformId = ref<number | null>(null)
const modelId = ref('')
const loading = ref(true)
const ready = ref(false)
const busy = ref(false)
const error = ref('')
const status = ref('')

onMounted(async () => {
  try {
    const [available, assignment] = await Promise.all([
      platformsApi.list({ platform_type: 'anthropic', enabled_only: true, page_size: 100 }),
      aiApi.assignment(),
    ])
    platforms.value = available.items
    saved.value = assignment
    platformId.value = assignment?.platform_id ?? null
    modelId.value = assignment?.model_id ?? ''
    ready.value = true
  } catch (e) {
    error.value = apiError(e)
  } finally {
    loading.value = false
  }
})

function changePlatform() {
  models.value = []
  modelId.value = ''
  status.value = ''
  error.value = ''
}

async function run(action: () => Promise<void>) {
  busy.value = true
  status.value = ''
  error.value = ''
  try {
    await action()
  } catch (e) {
    error.value = apiError(e)
  } finally {
    busy.value = false
  }
}

function refreshModels() {
  const id = platformId.value
  if (!id) return
  return run(async () => {
    const available = await aiApi.models(id)
    if (platformId.value !== id) return
    models.value = available
    if (modelId.value && !available.some(model => model.id === modelId.value)) {
      modelId.value = ''
      status.value = 'The previous model is unavailable.'
    } else {
      status.value = available.length ? 'Model list refreshed.' : 'No models available.'
    }
  })
}

function save() {
  const id = platformId.value
  if (!id || !modelId.value) return
  return run(async () => {
    saved.value = await aiApi.assign({ platform_id: id, model_id: modelId.value })
    status.value = 'Chat model saved.'
  })
}

function disable() {
  return run(async () => {
    await aiApi.disable()
    saved.value = null
    status.value = 'Chat disabled.'
  })
}
</script>
