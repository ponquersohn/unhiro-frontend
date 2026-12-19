<template>
  <section class="flex flex-col min-h-0">
    <div class="flex flex-wrap items-center gap-2 pb-3">
      <h3 class="section-heading mr-auto">Log</h3>
      <input v-model="search" type="search" class="input-base !w-56 !py-1.5 !text-xs" placeholder="Search this log" aria-label="Search this log" />
      <select v-model="level" class="input-base !w-auto !py-1.5 !text-xs" aria-label="Minimum level">
        <option value="">All levels</option>
        <option value="WARNING">Warnings and errors</option>
        <option value="ERROR">Errors only</option>
      </select>
      <button type="button" class="toolbar-action" :disabled="!lines.length" @click="download"><DownloadIcon class="w-3.5 h-3.5" />Download</button>
    </div>
    <div ref="box" class="h-80 overflow-y-auto rounded-lg border border-slate-700/60 bg-surface py-2" tabindex="0" aria-label="Run log" @scroll="onScroll">
      <p v-if="error" class="px-3 text-xs text-red-400" role="alert">{{ error }}</p>
      <LogLines :lines="lines" :search="appliedSearch" />
      <p v-if="!error && !loading && !lines.length" class="px-3 text-xs text-slate-500">
        {{ appliedSearch || level ? 'No lines match.' : active ? 'Waiting for the first line…' : 'No log was kept for this run. Logs are stored for 30 days.' }}
      </p>
      <p v-if="loading" class="px-3 text-xs text-slate-500">Loading…</p>
      <button v-if="more && !loading" type="button" class="toolbar-action mx-3 mt-2" @click="load">Load more lines</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useDebounce } from '@vueuse/core'
import { DownloadIcon } from 'lucide-vue-next'
import { runsApi, type LogLine } from '@/lib/api'
import { apiError } from '@/lib/rules'
import LogLines from './LogLines.vue'

/** `active` runs are followed until they finish. */
const props = defineProps<{ runId: number; active: boolean }>()

const PAGE = 500
const box = ref<HTMLElement>()
const lines = ref<LogLine[]>([])
const search = ref(''), level = ref('')
const appliedSearch = useDebounce(search, 300)
const loading = ref(false), more = ref(false), error = ref('')
let stick = true
let timer: ReturnType<typeof setTimeout> | undefined
// Answers to an earlier search or run are dropped.
let generation = 0

function onScroll() {
  const el = box.value!
  stick = el.scrollHeight - el.scrollTop - el.clientHeight < 40
}

async function load() {
  clearTimeout(timer)
  const mine = generation
  loading.value = !lines.value.length
  try {
    const page = await runsApi.logs(props.runId, {
      cursor: lines.value[lines.value.length - 1]?.id ?? 0, level: level.value, search: appliedSearch.value, limit: PAGE,
    })
    if (mine !== generation) return
    lines.value.push(...page)
    more.value = page.length === PAGE
    error.value = ''
    if (page.length && props.active && stick) nextTick(() => { if (box.value) box.value.scrollTop = box.value.scrollHeight })
  } catch (e) {
    if (mine !== generation) return
    error.value = apiError(e)
  }
  loading.value = false
  if (props.active) timer = setTimeout(load, 2000)
}

watch([() => props.runId, appliedSearch, level], () => {
  generation++
  lines.value = []
  more.value = false
  stick = true
  load()
}, { immediate: true })
// The last lines are written just after the state changes.
watch(() => props.active, (active) => { if (!active) { clearTimeout(timer); timer = setTimeout(load, 1000) } })
onBeforeUnmount(() => { generation++; clearTimeout(timer) })

function download() {
  const text = lines.value.map((l) => `${l.created_at} ${l.level.padEnd(8)} ${l.message}`).join('\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text + '\n'], { type: 'text/plain' }))
  link.download = `run-${props.runId}.log`
  link.click()
  URL.revokeObjectURL(link.href)
}
</script>
