<template>
  <div v-if="sources.length" class="flex flex-wrap items-center gap-2" role="group" aria-label="Live data">
    <button
      v-for="source in sources"
      :key="source.key"
      type="button"
      :title="source.description"
      class="toolbar-action whitespace-nowrap"
      @click="open = source"
    >
      <component :is="icons[source.key] ?? Radio" class="w-3.5 h-3.5 text-slate-500" />{{ source.label }}
    </button>
    <LiveDetailsModal v-if="open" :key="open.key" :source="open" :user="user" :name="name" @close="open = null" />
  </div>
</template>

<script setup lang="ts">
import { ref, watch, type Component } from 'vue'
import { Database, IdCard, Radio } from 'lucide-vue-next'
import type { LiveSourceInfo } from '@/lib/api'
import { useLiveSources, type LiveUser } from '@/composables/useLiveDetails'
import LiveDetailsModal from './LiveDetailsModal.vue'

const props = defineProps<{ user: LiveUser; name: string }>()
const sources = useLiveSources(() => props.user)
const icons: Record<string, Component> = { entra: IdCard, cyera: Database }
const open = ref<LiveSourceInfo | null>(null)
watch(() => props.user.objectId, () => { open.value = null })
</script>
