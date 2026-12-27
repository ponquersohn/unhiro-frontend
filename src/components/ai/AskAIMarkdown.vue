<template>
  <div class="askai-markdown overflow-x-auto break-words leading-relaxed text-slate-100" v-html="html" @click="followInternalLink"></div>
</template>

<script lang="ts">
import MarkdownIt from 'markdown-it'

// Model text can contain untrusted markup. Images could also make remote requests.
const markdown = new MarkdownIt({ html: false }).disable('image')
</script>

<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'

const props = defineProps<{ text: string }>()
const html = computed(() => markdown.render(props.text))
const router = useRouter()

function followInternalLink(event: MouseEvent) {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
  const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null
  if (link?.origin !== window.location.origin || !router.resolve(link.pathname).matched.length) return
  event.preventDefault()
  void router.push(link.pathname + link.search + link.hash)
}
</script>

<style scoped>
.askai-markdown {
  overflow-wrap: anywhere;
}

.askai-markdown :deep(h1),
.askai-markdown :deep(h2),
.askai-markdown :deep(h3),
.askai-markdown :deep(h4),
.askai-markdown :deep(h5),
.askai-markdown :deep(h6) {
  @apply mb-1 mt-3 font-semibold text-slate-100;
}

.askai-markdown :deep(h1),
.askai-markdown :deep(h2) {
  @apply text-base;
}

.askai-markdown :deep(p),
.askai-markdown :deep(ul),
.askai-markdown :deep(ol),
.askai-markdown :deep(blockquote),
.askai-markdown :deep(pre),
.askai-markdown :deep(table) {
  @apply my-2;
}

.askai-markdown :deep(ul) {
  @apply list-disc pl-5;
}

.askai-markdown :deep(ol) {
  @apply list-decimal pl-5;
}

.askai-markdown :deep(a) {
  @apply text-brand-400 underline underline-offset-2;
}

.askai-markdown :deep(blockquote) {
  @apply border-l-2 border-slate-600 pl-3 text-slate-300;
}

.askai-markdown :deep(hr) {
  @apply my-3 border-slate-700;
}

.askai-markdown :deep(code) {
  @apply rounded bg-surface px-1 py-0.5 text-xs text-slate-200;
}

.askai-markdown :deep(pre) {
  @apply overflow-x-auto rounded-lg bg-surface p-3;
}

.askai-markdown :deep(pre code) {
  @apply bg-transparent p-0;
}

.askai-markdown :deep(table) {
  @apply border-collapse text-left;
}

.askai-markdown :deep(th),
.askai-markdown :deep(td) {
  @apply border border-slate-700 px-2 py-1;
}

.askai-markdown :deep(th) {
  @apply bg-surface font-medium;
}

.askai-markdown :deep(> :first-child) {
  margin-top: 0;
}

.askai-markdown :deep(> :last-child) {
  margin-bottom: 0;
}
</style>
