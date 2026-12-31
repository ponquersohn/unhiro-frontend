<template>
  <section v-if="definition?.access?.length" class="space-y-3 rounded-lg border border-slate-700/60 bg-surface p-4" aria-label="Access needed">
    <div class="flex items-center justify-between gap-3">
      <h3 class="section-heading">Access needed</h3>
      <div class="flex gap-2">
        <button type="button" class="toolbar-action" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button>
        <RouterLink v-if="linked" :to="`/docs/platforms/${definition.platform_type}`" target="_blank" class="toolbar-action">Setup guide ↗</RouterLink>
      </div>
    </div>
    <ul class="space-y-2.5">
      <li v-for="item in definition.access" :key="item.name" class="text-xs">
        <span class="font-medium text-slate-200 break-words">{{ item.name }}</span>
        <span v-if="!item.required" class="ml-2 rounded bg-surface-100 px-1.5 py-0.5 text-[11px] text-slate-400">Optional</span>
        <span class="mt-0.5 block text-slate-400">{{ item.purpose }}</span>
      </li>
    </ul>
    <p v-if="definition.access_note" class="text-xs text-slate-400">{{ definition.access_note }}</p>
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import type { CatalogPlatform } from '@/lib/api'
import { copyText } from '@/lib/clipboard'

/** What the platform's credential must be allowed to do. The backend's platform definition says it. */
const props = defineProps<{ definition?: CatalogPlatform; linked?: boolean }>()
const copied = ref(false)
watch(() => props.definition?.platform_type, () => { copied.value = false })
async function copy() {
  const d = props.definition
  if (!d) return
  const lines = d.access.map((a) => `- ${a.name}${a.required ? '' : ' (optional)'}: ${a.purpose}`)
  copied.value = await copyText([`Access Unhiro needs for ${d.display_name}:`, ...lines, d.access_note].filter(Boolean).join('\n'))
}
</script>
