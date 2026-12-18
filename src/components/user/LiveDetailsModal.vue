<template>
  <AppDialog :model-value="true" :title="`${source.label} · ${name}`" max-width="2xl" @update:model-value="emit('close')">
    <div class="max-h-[65vh] overflow-y-auto -mx-2 px-2" aria-live="polite">
      <div v-if="loading && !result" class="py-14 text-center text-sm text-slate-400">
        <AppSpinner class="mx-auto mb-3" />{{ source.key === 'cyera' ? 'Asking Cyera. This usually takes 10–20 seconds.' : 'Loading…' }}
      </div>
      <div v-else-if="!result" class="py-14 text-center text-sm">
        <p class="text-amber-300 mb-3">{{ error }}</p>
        <button type="button" class="text-indigo-300 hover:underline" @click="retry()">Try again</button>
      </div>
      <component :is="views[source.key] ?? LiveGeneric" v-else :data="result.data" :platform-id="user.platformId" />
    </div>
    <template v-if="result" #footer>
      <p class="mr-auto self-center text-xs" :class="error ? 'text-amber-300' : 'text-slate-500'" :title="formatDate(result.fetched_at)">
        {{ error ? `${error}. Showing data from ${formatRelative(result.fetched_at)}.` : `Read ${formatRelative(result.fetched_at)}. Kept for an hour, then removed.` }}
      </p>
      <AppButton variant="secondary" size="sm" :loading="loading" @click="refresh">Refresh</AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, type Component } from 'vue'
import type { LiveSourceInfo } from '@/lib/api'
import { formatDate, formatRelative } from '@/lib/utils'
import { useLiveDetails, type LiveUser } from '@/composables/useLiveDetails'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import LiveCyera from './LiveCyera.vue'
import LiveEntra from './LiveEntra.vue'
import LiveGeneric from './LiveGeneric.vue'

const props = defineProps<{ source: LiveSourceInfo; user: LiveUser; name: string }>()
const emit = defineEmits<{ close: [] }>()
// A new source works without UI changes: it gets the generic view until it has its own.
const views: Record<string, Component> = { entra: LiveEntra, cyera: LiveCyera }
const { result, loading, error, refresh, retry } = useLiveDetails(props.source.key, props.user)

// Capture phase, so Escape closes this dialog and not the panel behind it.
function onKey(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  event.stopImmediatePropagation()
  emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
</script>
