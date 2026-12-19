<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition-opacity duration-150"
      enter-from-class="opacity-0"
      leave-active-class="transition-opacity duration-150"
      leave-to-class="opacity-0"
    >
      <div
        v-if="modelValue"
        class="fixed inset-0 z-50 flex items-center justify-center p-4"
        @click.self="!persistent && $emit('update:modelValue', false)"
        @keydown="onKeydown"
      >
        <!-- Backdrop -->
        <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" @click="!persistent && $emit('update:modelValue', false)" />

        <!-- Panel -->
        <div
          ref="panel"
          role="dialog"
          aria-modal="true"
          :aria-labelledby="titleId"
          tabindex="-1"
          :class="cn('relative bg-surface-50 border border-slate-700 rounded-2xl shadow-2xl w-full max-h-[calc(100vh-2rem)] overflow-y-auto', maxWidthClass)"
        >
          <!-- Header -->
          <div class="flex items-center justify-between px-6 py-4 border-b border-slate-700">
            <h2 :id="titleId" class="text-base font-semibold text-slate-100">{{ title }}</h2>
            <button
              v-if="!persistent"
              type="button"
              class="icon-action"
              aria-label="Close dialog"
              @click="$emit('update:modelValue', false)"
            >
              <XIcon class="w-5 h-5" />
            </button>
          </div>

          <!-- Content -->
          <div class="px-6 py-4">
            <slot />
          </div>

          <!-- Footer -->
          <div v-if="$slots.footer" class="px-6 py-4 border-t border-slate-700 flex justify-end gap-3">
            <slot name="footer" />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { XIcon } from 'lucide-vue-next'
import { cn } from '@/lib/utils'

const props = withDefaults(
  defineProps<{
    modelValue: boolean
    title: string
    maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '4xl' | '6xl'
    persistent?: boolean
  }>(),
  { maxWidth: 'md' },
)

const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const titleId = useId()
const panel = ref<HTMLElement | null>(null)
let previousFocus: HTMLElement | null = null

watch(() => props.modelValue, async (open) => {
  if (open) {
    previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    await nextTick()
    const first = panel.value?.querySelector<HTMLElement>('input, select, textarea') ?? panel.value?.querySelector<HTMLElement>('button, a[href], [tabindex]:not([tabindex="-1"])')
    ;(first ?? panel.value)?.focus()
  } else {
    previousFocus?.focus()
  }
})

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && !props.persistent) { emit('update:modelValue', false); return }
  if (event.key !== 'Tab' || !panel.value) return
  const items = [...panel.value.querySelectorAll<HTMLElement>('input:not(:disabled), select:not(:disabled), textarea:not(:disabled), button:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])')]
  if (!items.length) { event.preventDefault(); panel.value.focus(); return }
  const first = items[0], last = items[items.length - 1]
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
}

onBeforeUnmount(() => previousFocus?.focus())

const maxWidthClass = computed(
  () =>
    ({
      sm: 'max-w-sm',
      md: 'max-w-md',
      lg: 'max-w-lg',
      xl: 'max-w-xl',
      '2xl': 'max-w-2xl',
      '4xl': 'max-w-4xl',
      '6xl': 'max-w-6xl',
    })[props.maxWidth],
)
</script>
