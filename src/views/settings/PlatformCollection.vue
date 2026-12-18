<template>
  <div class="space-y-3 text-sm text-slate-300">
    <div class="flex flex-wrap gap-2 items-center">
      <input
        class="input-base"
        type="password"
        autocomplete="off"
        v-model="token"
        @input="reference = ''"
        :placeholder="reference ? 'Temporary token ready' : graph ? 'Graph token' : 'ARM token'"
      />
      <button
        class="rounded-lg border border-slate-700 px-3 py-2 hover:bg-surface disabled:opacity-50"
        :disabled="busy"
        @click="run(true)"
      >
        Test connection
      </button>
      <button
        class="rounded-lg border border-slate-700 px-3 py-2 hover:bg-surface disabled:opacity-50"
        :disabled="busy || (!graph && !allSubscriptions && !selection.length)"
        @click="run(false)"
      >
        Start collection
      </button>
      <button
        class="rounded-lg border border-slate-700 px-3 py-2 hover:bg-surface disabled:opacity-50"
        v-if="expired"
        :disabled="busy || !token"
        @click="run(false, expired.scan)"
      >
        Resume interrupted scan
      </button>
      <button
        class="rounded-lg border border-slate-700 px-3 py-2 hover:bg-surface disabled:opacity-50"
        v-if="job"
        @click="cancel"
      >
        Cancel
      </button>
      <span class="text-xs text-slate-400">{{
        reference || token ? 'One collection per token' : 'Leave blank to use assigned credentials'
      }}</span>
    </div>
    <label v-if="!graph" class="block text-xs"><input type="checkbox" v-model="allSubscriptions" /> Collect all enabled subscriptions in this tenant</label>
    <p v-if="!graph && !report && allSubscriptions" class="text-xs">All enabled subscriptions will be resolved when collection starts.</p>
    <p v-if="!graph && !report && !allSubscriptions && selection.length" class="text-xs">
      {{ selection.length }} saved subscriptions selected. Test the connection to review or change them.
    </p>
    <div v-if="report" class="space-y-2">
      <p>
        Tenant {{ report.tenant }}
        <span v-if="!graph">· {{ report.discovered }} subscriptions · Management groups {{ report.hierarchy }}</span>
      </p>
      <div v-if="!graph && !allSubscriptions && report.subscriptions" class="flex items-center gap-3 text-xs">
        <button
          class="rounded-lg border border-slate-700 px-3 py-2 hover:bg-surface disabled:opacity-50"
          type="button"
          @click="selection = Object.keys(report.subscriptions)"
        >
          Select all
        </button>
        <button
          class="rounded-lg border border-slate-700 px-3 py-2 hover:bg-surface disabled:opacity-50"
          type="button"
          @click="selection = []"
        >
          Clear selection
        </button>
        <span>{{ selection.length }} selected</span>
      </div>
      <div class="max-h-56 overflow-auto">
        <label v-for="(sub, id) in report.subscriptions" :key="id" class="flex gap-2 py-2 items-start">
          <input v-if="!allSubscriptions" type="checkbox" v-model="selection" :value="id" />
          <span class="min-w-44">{{ sub.name }}</span>
          <span class="flex flex-wrap gap-2 text-xs"
            ><span
              v-for="(state, dataset) in sub.datasets"
              :key="dataset"
              :class="state === 'Available' ? 'text-teal-300' : 'text-amber-300'"
              >{{ dataset }} · {{ state }}<span v-if="report.dataset_errors?.[id]?.[dataset]"> ({{ report.dataset_errors[id][dataset] }})</span></span
            ></span
          >
        </label>
      </div>
    </div>
    <p v-if="message" role="status" class="text-amber-300">{{ message }}</p>
  </div>
</template>
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { platformsApi, type Platform } from '@/lib/api'
import { azureRequest } from '@/lib/azure-api'
import { useQueryClient } from '@tanstack/vue-query'
const props = defineProps<{ platform: Platform }>()
const qc = useQueryClient()
const current = computed(() => props.platform)
const api = azureRequest.bind(null, props.platform.id)
const graph = computed(() => current.value?.platform_type === 'entraid')
const token = ref(''),
  reference = ref(''),
  message = ref(''),
  job = ref(''),
  busy = ref(false)
const report = ref<any>(),
  coverage = ref<any[]>([]),
  selection = ref<string[]>([...((props.platform.config.subscriptions as string[]) || [])])
const allSubscriptions = ref(Boolean(props.platform.config.all_subscriptions))
const expired = computed(() => coverage.value.find((r) => r.state === 'Expired'))
async function load() {
  if (!graph.value) coverage.value = await api('coverage')
}
onMounted(() => load().catch((e) => (message.value = String(e))))
let disposed = false
onUnmounted(() => {
  disposed = true
  token.value = reference.value = ''
})
async function run(probe: boolean, resume?: string) {
  busy.value = true
  try {
    const p = current.value!
    if (!graph.value && !probe) {
      await platformsApi.update(p.id, {
        display_name: p.display_name,
        platform_type: 'azure',
        config: { ...p.config, all_subscriptions: allSubscriptions.value, subscriptions: allSubscriptions.value ? [] : selection.value },
      })
      await qc.invalidateQueries({ queryKey: ['platforms'] })
    }
    if (token.value) {
      reference.value = (await api('auth/temporary', 'POST', token.value.trim())).reference
      token.value = ''
    }
    job.value = (
      await api(probe ? 'test-connection' : 'collect', 'POST', {
        reference: reference.value || undefined,
        resume,
      })
    ).job
    if (!probe) reference.value = ''
    while (job.value && !disposed) {
      const result = await api('jobs/' + job.value)
      message.value = result.progress
        ? result.progress.message + ' · ' + Math.round(result.progress.progress) + '%'
        : result.state
      if (result.state === 'SUCCESS') {
        report.value = result.result
        await load()
        break
      }
      if (['FAILURE', 'REVOKED'].includes(result.state)) {
        await load()
        message.value = 'Collection interrupted. Check coverage and replace expired tokens.'
        break
      }
      await new Promise((resolve) => setTimeout(resolve, 2000))
    }
  } catch (e) {
    message.value = String(e)
  } finally {
    busy.value = false
    job.value = ''
  }
}
async function cancel() {
  await api('jobs/' + job.value, 'DELETE')
  job.value = ''
  message.value = 'Cancellation requested'
}
</script>
