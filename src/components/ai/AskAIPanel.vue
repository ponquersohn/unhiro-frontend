<template>
  <section id="askai-panel" class="flex h-[min(42vh,28rem)] min-h-56 shrink-0 flex-col border-t border-slate-700 bg-surface-50" aria-label="AskAI">
    <div class="flex items-center gap-3 border-b border-slate-700/60 px-4 py-2">
      <RobotIcon class="size-6 shrink-0" />
      <h2 class="text-sm font-medium text-slate-100">AskAI</h2>
      <span class="truncate text-xs text-slate-400">{{ graph ? 'Graph Explorer · Selected object' : page }}</span>
      <button class="ml-auto shrink-0 text-xs text-slate-300 hover:text-white" type="button" @click="clear">New chat</button>
      <button class="rounded p-1 text-slate-400 hover:text-white" type="button" aria-label="Close AskAI" @click="emit('close')">
        <X class="h-4 w-4" />
      </button>
    </div>

    <div ref="transcript" class="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm" role="log" aria-label="Chat messages">
      <div v-if="!messages.length" class="flex min-h-full items-center justify-center gap-4">
        <img :src="hello" alt="" class="w-16 shrink-0 sm:w-24" loading="lazy" />
        <div>
          <p class="font-semibold text-slate-100">What should we investigate?</p>
          <p class="mt-1 text-slate-300">{{ graph && attachContext ? 'Ask what the selected object can access.' : 'Ask a question about Unhiro.' }}</p>
          <button v-if="!draft" type="button" class="mt-2 text-left text-xs text-blue-300 hover:underline"
            @click="draft = suggestion; composer?.focus()">{{ suggestion }}</button>
        </div>
      </div>
      <div v-for="(message, index) in messages" :key="index" class="space-y-1">
        <p class="text-xs font-medium text-slate-400">{{ message.role === 'user' ? 'You' : 'AskAI' }}</p>
        <AskAIMarkdown v-if="message.role === 'assistant' && message.text" :text="message.text" />
        <p v-else class="whitespace-pre-wrap break-words text-slate-100">{{ message.text || 'Working…' }}</p>
        <RouterLink v-if="message.graph" class="inline-block text-xs text-brand-400 hover:underline" :to="graphLink(message.graph)">
          Open Access lens
        </RouterLink>
        <RouterLink v-if="message.graphIdentities" class="inline-block text-xs text-brand-400 hover:underline" :to="addGraphIdentities(route, message.graphIdentities)">
          Add to Graph Explorer
        </RouterLink>
        <RouterLink v-if="message.workbench" class="inline-block text-xs text-brand-400 hover:underline" :to="workbenchLink(message.workbench.id)">
          Open {{ message.workbench.name }} in Workbench
        </RouterLink>
      </div>
      <p v-if="error" class="text-red-400" role="alert">{{ error }}</p>
    </div>

    <form class="flex flex-wrap items-center gap-2 border-t border-slate-700/60 p-3" @submit.prevent="send">
      <input v-if="graph || entraOverview" id="askai-context" v-model="attachContext" type="checkbox" class="accent-brand" />
      <label v-if="graph || entraOverview" for="askai-context" class="mr-1 text-xs text-slate-400">
        {{ graph ? 'Include graph context' : 'Include page totals' }}
      </label>
      <input ref="composer" v-model="draft" data-askai-composer maxlength="4000" class="input-base min-w-32 flex-1" placeholder="Ask Unhiro…" aria-label="AskAI message" />
      <AppButton v-if="busy" type="button" variant="secondary" size="sm" @click="stop">Stop</AppButton>
      <AppButton v-else type="submit" size="sm" :disabled="!draft.trim()">Send</AppButton>
    </form>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { X } from 'lucide-vue-next'
import RobotIcon from '@/components/brand/RobotIcon.vue'
import hello from '@/assets/illustrations/hello.webp'
import { useQueryClient } from '@tanstack/vue-query'
import AppButton from '@/components/ui/AppButton.vue'
import AskAIMarkdown from './AskAIMarkdown.vue'
import { streamChat, type AIGraph, type AIMessage, type AIEntraOverview } from '@/lib/ai'
import { addGraphIdentities } from '@/lib/graph/identity-location'
import { entraOverviewKey, useInventorySource } from '@/lib/inventory-source'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ close: [] }>()
const route = useRoute()
const router = useRouter()
const queryClient = useQueryClient()
const inventorySource = useInventorySource()
const page = computed(() => typeof route.meta.title === 'string' ? route.meta.title : 'Unhiro')
const graph = computed<AIGraph | undefined>(() => {
  const { kind, id, platform_id } = route.query
  if (route.name !== 'explore' || typeof kind !== 'string' || typeof id !== 'string') return
  const platformId = typeof platform_id === 'string' ? Number(platform_id) : undefined
  if (platformId !== undefined && (!Number.isSafeInteger(platformId) || platformId < 1)) return
  return { kind, id, platform_id: platformId }
})

type OverviewCounts = {
  apps: { total: number; ownerless: number }
  service_principals: { total: number }
  users: { total: number }
  groups: { total: number }
  credentials: { total: number }
}

function currentEntraOverview(): AIEntraOverview | undefined {
  if (route.name !== 'inventory-entra') return
  const source = inventorySource.value
  const result = queryClient.getQueryState<OverviewCounts>(entraOverviewKey(source))?.data
  if (!result) return
  return {
    scope: source === undefined ? 'all_sources' : 'selected_source',
    app_registrations: result.apps.total,
    ownerless_apps: result.apps.ownerless,
    service_principals: result.service_principals.total,
    users: result.users.total,
    groups: result.groups.total,
    credentials: result.credentials.total,
  }
}
const entraOverview = computed(() => route.name === 'inventory-entra')

type Entry = AIMessage & { graph?: AIGraph; graphIdentities?: string[]; workbench?: { id: number; name: string } }
const messages = ref<Entry[]>([])
const draft = ref('')
const error = ref('')
const busy = ref(false)
const attachContext = ref(true)
const suggestion = computed(() => {
  if (graph.value && attachContext.value) return 'Which permissions should I review first for this object?'
  if (entraOverview.value && attachContext.value) return 'What stands out in these Entra ID totals?'
  return 'How can I tell if a bot has too much access?'
})
const composer = ref<HTMLInputElement | null>(null)
const transcript = ref<HTMLElement | null>(null)
let active: AbortController | null = null

function isCurrentGraph(seed: AIGraph) {
  const current = graph.value
  return current?.kind === seed.kind && current.id === seed.id && current.platform_id === seed.platform_id
}

function graphLink(seed: AIGraph) {
  return {
    name: 'explore',
    query: { ...(isCurrentGraph(seed) ? route.query : {}), ...seed, lens: 'access' },
  }
}

function workbenchLink(id: number) {
  return { name: 'workbench', query: { saved: String(id) } }
}

function stop() {
  active?.abort()
  active = null
  busy.value = false
  if (messages.value[messages.value.length - 1]?.text === '') messages.value.pop()
}

function clear() {
  stop()
  messages.value = []
  error.value = ''
  draft.value = ''
  composer.value?.focus()
}

async function send() {
  const message = draft.value.trim()
  if (!message || busy.value) return
  const history = messages.value.filter(entry => entry.text).slice(-8).map(({ role, text }) => ({ role, text: text.slice(0, 8000) }))
  const seed = attachContext.value ? graph.value : undefined
  const overview = attachContext.value ? currentEntraOverview() : undefined
  const startingPage = route.fullPath
  const controller = new AbortController()
  active = controller
  busy.value = true
  error.value = ''
  draft.value = ''
  messages.value.push({ role: 'user', text: message }, { role: 'assistant', text: '' })
  composer.value?.focus()
  const answer = messages.value[messages.value.length - 1]
  try {
    await streamChat({ message, history, page: page.value, graph: seed, entra_overview: overview }, controller.signal, event => {
      if (active !== controller) return
      if (event.type === 'text') answer.text += event.text
      if (event.type === 'graph' && seed) {
        answer.graph = seed
        if (event.show && isCurrentGraph(seed)) void router.push(graphLink(seed))
      }
      if (event.type === 'graph_identities' && event.ids.length) {
        answer.graphIdentities = event.ids
        if (route.fullPath === startingPage) void router.push(addGraphIdentities(route, event.ids))
      }
      if (event.type === 'workbench') {
        answer.workbench = { id: event.query_id, name: event.name }
        if (event.open && route.fullPath === startingPage) void router.push(workbenchLink(event.query_id))
      }
      if (event.type === 'error') error.value = event.text
    })
    if (!answer.text && !error.value && active === controller) error.value = 'AskAI returned an empty response.'
  } catch (e) {
    if (active === controller) error.value = e instanceof Error ? e.message : 'AskAI is unavailable.'
  } finally {
    if (active === controller) stop()
  }
}

watch(() => props.open, async open => {
  if (open) {
    await nextTick()
    composer.value?.focus()
  }
})
watch(messages, () => {
  if (transcript.value) transcript.value.scrollTop = transcript.value.scrollHeight
}, { deep: true, flush: 'post' })
onBeforeUnmount(stop)
</script>
