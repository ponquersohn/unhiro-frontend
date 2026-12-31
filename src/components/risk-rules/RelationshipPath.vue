<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { http } from '@/lib/api'
import { composePath, type PathCatalog, type Step, type Target } from '@/lib/rule-path'

const props = defineProps<{ platform: string; entity: string; fixed: boolean; query: string }>()
const emit = defineEmits<{ apply: [target: Target, query: string] }>()
const { data, isLoading, error } = useQuery({
  queryKey: ['risk-paths'],
  queryFn: async () => (await http.get<PathCatalog>('/risk/relationships')).data,
  staleTime: Infinity,
})
const selected = ref<Target>()
const target = computed(() => selected.value ?? data.value?.targets.find(t => t.entity === props.entity && t.platform === props.platform)
  ?? (!props.fixed ? data.value?.targets.find(t => t.platform === 'azure_devops') : undefined))
const steps = ref<Step[]>([{ type: 'ADO_AUTHORIZED', reverse: false }])
const preview = computed(() => target.value ? composePath(target.value, steps.value) : '')
function apply() {
  if (target.value && (!props.query.trim() || confirm('Replace the Cypher in the editor with this path?'))) {
    emit('apply', target.value, preview.value)
  }
}
</script>

<template>
  <details class="rounded-lg border border-slate-700 p-3 text-xs text-slate-300">
    <summary class="cursor-pointer font-medium">Build a relationship path</summary>
    <p v-if="isLoading">Loading relationships…</p>
    <p v-else-if="error || !target" class="mt-2 text-amber-300">Path builder unavailable for this target. You can edit the query directly.</p>
    <div v-else-if="data" class="mt-3 space-y-3">
      <label class="block">Flag each matching
        <select class="input-base mt-1" :value="data.targets.indexOf(target)" :disabled="fixed"
          @change="selected = data.targets[Number(($event.target as HTMLSelectElement).value)]">
          <option v-for="(t,i) in data.targets" :key="i" :value="i">{{ t.platform || 'global' }} · {{ t.entity }}</option>
        </select>
      </label>
      <div v-for="(step,i) in steps" :key="i" class="flex flex-wrap gap-2 items-center">
        <button type="button" class="toolbar-action" :aria-label="'Reverse step ' + (i+1)" @click="step.reverse = !step.reverse">
          {{ step.reverse ? '← In' : 'Out →' }}
        </button>
        <select v-model="step.type" class="input-base !w-auto flex-1 min-w-0" :aria-label="'Relationship ' + (i+1)">
          <option v-for="r in data.relationships" :key="r.type" :value="r.type">{{ r.type }} · {{ r.kinds.join(' / ') }}</option>
        </select>
        <button type="button" :disabled="steps.length === 1" class="toolbar-action" @click="steps.splice(i,1)">Remove</button>
        <select v-if="step.type === 'ADO_AZURE_ACCESS'" v-model="step.capability" aria-label="Azure access" class="input-base">
          <option :value="undefined">Any Azure capability</option>
          <option v-for="cap in data.capabilities" :key="cap">{{ cap }}</option>
        </select>
      </div>
      <button type="button" class="toolbar-action" @click="steps.push({ type: 'ADO_AZURE_ACCESS', reverse: false })">+ Add step</button>
      <pre class="whitespace-pre-wrap break-words text-slate-400">{{ preview }}</pre>
      <button type="button" class="toolbar-action" @click="apply">Use this Cypher</button>
    </div>
  </details>
</template>
