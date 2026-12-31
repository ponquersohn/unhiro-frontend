<template>
  <div class="flex h-screen overflow-hidden bg-surface">
    <AppSidebar />
    <div class="flex flex-col flex-1 min-w-0 overflow-hidden">
      <AppHeader>
        <button ref="askButton" type="button" class="flex items-center gap-2 rounded-md px-2 py-1 text-sm text-slate-200 hover:bg-surface-100"
          aria-controls="askai-panel" :aria-expanded="askOpen" title="Toggle AskAI with Shift + backtick" @click="toggleAskAI">
          <RobotIcon class="size-6 shrink-0" />
          <span class="max-sm:sr-only">AskAI</span> <kbd class="hidden rounded border border-slate-600 px-1 text-xs text-slate-400 sm:inline">~</kbd>
        </button>
      </AppHeader>
      <main class="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 xl:p-6">
        <RouterView />
      </main>
      <AskAIPanel v-show="askOpen" :open="askOpen" @close="closeAskAI" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue'
import RobotIcon from '@/components/brand/RobotIcon.vue'
import AskAIPanel from '@/components/ai/AskAIPanel.vue'
import { RouterView } from 'vue-router'
import AppSidebar from './AppSidebar.vue'
import AppHeader from './AppHeader.vue'
const askOpen = ref(false)
const askButton = ref<HTMLButtonElement | null>(null)

function closeAskAI() {
  askOpen.value = false
  nextTick(() => askButton.value?.focus())
}

function toggleAskAI() {
  if (askOpen.value) closeAskAI()
  else askOpen.value = true
}

function shortcut(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return

  const target = event.target instanceof Element ? event.target : null
  if (event.key === 'Escape' && askOpen.value && target?.closest('#askai-panel')) {
    event.preventDefault()
    closeAskAI()
    return
  }

  const shiftedBacktick = event.shiftKey && event.code === 'Backquote'
  if (event.key !== '~' && !shiftedBacktick) return
  if (target?.closest('[role="dialog"]')) return

  const editable = target?.closest('input, textarea, select, [contenteditable], [role="textbox"]')
  const askAIComposer = shiftedBacktick && target?.closest('[data-askai-composer]')
  if (editable && !askAIComposer) return

  event.preventDefault()
  toggleAskAI()
}

onMounted(() => window.addEventListener('keydown', shortcut, true))
onUnmounted(() => window.removeEventListener('keydown', shortcut, true))
</script>
