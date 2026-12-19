<template>
  <ol class="font-mono text-xs leading-5">
    <li
      v-for="line in lines"
      :key="line.id"
      class="flex gap-3 px-3 py-0.5 border-l-2 hover:bg-surface-50/70"
      :class="STYLE[line.level]?.row ?? 'border-transparent'"
      :title="line.source ?? undefined"
    >
      <time class="shrink-0 text-slate-500 tabular-nums" :datetime="line.created_at">{{ stamp(line.created_at) }}</time>
      <span class="shrink-0 w-14" :class="STYLE[line.level]?.text ?? 'text-slate-500'">{{ line.level }}</span>
      <slot name="origin" :line="line" />
      <span class="min-w-0 break-words text-slate-200"><template v-for="(part, i) in split(line.message)" :key="i"><mark v-if="part.hit" class="bg-amber-400/30 text-amber-100 rounded-sm">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template></span>
    </li>
  </ol>
</template>

<script setup lang="ts" generic="T extends LogLine">
import type { LogLine } from '@/lib/api'

const props = defineProps<{ lines: T[]; search?: string; withDate?: boolean }>()
defineSlots<{ origin(props: { line: T }): unknown }>()

const STYLE: Record<string, { row: string; text: string }> = {
  WARNING: { row: 'border-amber-500/70', text: 'text-amber-400' },
  ERROR: { row: 'border-red-500 bg-red-500/10', text: 'text-red-400' },
  CRITICAL: { row: 'border-red-500 bg-red-500/10', text: 'text-red-400' },
}
const stamp = (value: string) =>
  new Date(value).toLocaleString('en-GB', { ...(props.withDate ? { day: '2-digit', month: 'short' } : {}), hour: '2-digit', minute: '2-digit', second: '2-digit' } as Intl.DateTimeFormatOptions)

function split(text: string) {
  const needle = props.search?.trim().toLowerCase()
  if (!needle) return [{ text, hit: false }]
  const parts: { text: string; hit: boolean }[] = []
  const lower = text.toLowerCase()
  let from = 0
  for (let at = lower.indexOf(needle); at >= 0; at = lower.indexOf(needle, from)) {
    parts.push({ text: text.slice(from, at), hit: false }, { text: text.slice(at, at + needle.length), hit: true })
    from = at + needle.length
  }
  return [...parts, { text: text.slice(from), hit: false }]
}
</script>
