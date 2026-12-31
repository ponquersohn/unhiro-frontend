<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { refDebounced } from '@vueuse/core'
import type { EntityRef } from '@/lib/entities'
import { http } from '@/lib/api'
import { accessFamilies, accessCertainties, type ReachPage } from '@/lib/reach'
import ReachEntries from './ReachEntries.vue'

const props = defineProps<{ entity: EntityRef; outgoing: boolean; initialProvider?: string }>()
const provider = ref(props.initialProvider || '')
const family = ref('')
const certainty = ref('')
const search = ref('')
const term = refDebounced(search, 300)
const offset = ref(0)
const limit = 25
watch([provider, family, certainty, term], () => { offset.value = 0 })
const params = computed(() => ({
  kind: props.entity.kind, id: props.entity.id, platform_id: props.entity.platform_id,
  outgoing: props.outgoing, family: family.value, provider: provider.value,
  certainty: certainty.value, search: term.value, offset: offset.value, limit,
}))
const { data, isLoading, error, refetch } = useQuery({
  queryKey: ['reach', params],
  queryFn: async ({ signal }) => (await http.get<ReachPage>('/reach', { params: params.value, signal })).data,
})
</script>

<template>
  <section class="card p-4 space-y-3">
    <div class="flex flex-wrap gap-2 text-xs">
      <input v-model="search" class="input-base !w-auto grow" aria-label="Search access" placeholder="Find by name or ID…" />
      <select v-model="provider" class="input-base !w-auto" aria-label="Platform">
        <option value="">All platforms</option>
        <option v-for="(label, key) in data?.providers" :key="key" :value="key">{{ label }}</option>
      </select>
      <select v-model="family" class="input-base !w-auto" aria-label="Access family">
        <option value="">All access</option><option v-for="f in accessFamilies" :key="f">{{ f }}</option>
      </select>
      <select v-model="certainty" class="input-base !w-auto" aria-label="Certainty">
        <option value="">All certainty levels</option><option v-for="c in accessCertainties" :key="c">{{ c }}</option>
      </select>
    </div>
    <p v-if="isLoading" class="text-sm text-slate-400">Checking access…</p>
    <p v-else-if="error" class="text-amber-300 text-sm">Access unavailable. <button class="underline" @click="refetch()">Retry</button></p>
    <template v-else-if="data">
      <ReachEntries :page="data" :outgoing="outgoing" />
      <div v-if="offset || data.total > limit" class="flex items-center gap-3 text-xs">
        <button class="toolbar-action" :disabled="!offset" @click="offset -= limit">Previous</button>
        {{ offset + 1 }}–{{ offset + data.items.length }} of {{ data.total }}{{ data.truncated ? '+' : '' }}
        <button class="toolbar-action" :disabled="offset + limit >= data.total" @click="offset += limit">Next</button>
      </div>
    </template>
  </section>
</template>
