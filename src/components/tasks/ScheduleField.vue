<template>
  <div class="space-y-2">
    <div class="flex flex-wrap items-end gap-3">
      <label class="control-label">Schedule
        <select class="input-base block mt-1 !w-44 font-normal" :value="mode" :disabled="disabled" @change="pick(($event.target as HTMLSelectElement).value as Mode)">
          <option value="manual">Only by hand</option>
          <option value="hours">Every few hours</option>
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="custom">Custom (cron)</option>
        </select>
      </label>
      <label v-if="mode === 'hours'" class="control-label">Every
        <select v-model.number="every" class="input-base block mt-1 !w-32 font-normal" :disabled="disabled"><option v-for="h in [1, 2, 3, 4, 6, 8, 12]" :key="h" :value="h">{{ h === 1 ? 'hour' : `${h} hours` }}</option></select>
      </label>
      <label v-if="mode === 'weekly'" class="control-label">Day
        <select v-model.number="day" class="input-base block mt-1 !w-36 font-normal" :disabled="disabled"><option v-for="(name, i) in DAYS" :key="i" :value="i">{{ name }}</option></select>
      </label>
      <label v-if="mode === 'daily' || mode === 'weekly'" class="control-label">Time (UTC)
        <input v-model="time" type="time" required class="input-base block mt-1 !w-32 font-normal" :disabled="disabled" />
      </label>
      <label v-if="mode === 'custom'" class="control-label">Cron expression (UTC)
        <input v-model="custom" class="input-base block mt-1 !w-48 font-mono font-normal" placeholder="0 6 * * 1-5" :disabled="disabled" />
      </label>
    </div>
    <p v-if="modelValue && error" class="text-xs text-red-400" role="alert">{{ error }}</p>
    <p v-else-if="modelValue && next?.length" class="text-xs text-slate-400">Next runs, in your time: {{ next.map((d) => formatDate(d)).join(' · ') }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { useDebounce } from '@vueuse/core'
import { runsApi } from '@/lib/api'
import { apiError } from '@/lib/rules'
import { formatDate } from '@/lib/utils'

type Mode = 'manual' | 'hours' | 'daily' | 'weekly' | 'custom'
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** A five-field cron expression in UTC, or null to run only by hand. */
const props = defineProps<{ modelValue: string | null; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: string | null] }>()

const mode = ref<Mode>('manual')
const every = ref(6), day = ref(1), time = ref('02:00'), custom = ref('')

function read(cron: string | null) {
  custom.value = cron ?? ''
  if (!cron) { mode.value = 'manual'; return }
  const hours = /^0 (?:\*|\*\/(\d+)) \* \* \*$/.exec(cron)
  const at = /^(\d{1,2}) (\d{1,2}) \* \* (\*|[0-6])$/.exec(cron)
  if (hours && [1, 2, 3, 4, 6, 8, 12].includes(Number(hours[1] ?? 1))) {
    mode.value = 'hours'
    every.value = Number(hours[1] ?? 1)
  } else if (at) {
    mode.value = at[3] === '*' ? 'daily' : 'weekly'
    if (at[3] !== '*') day.value = Number(at[3])
    time.value = `${at[2].padStart(2, '0')}:${at[1].padStart(2, '0')}`
  } else mode.value = 'custom'
}

const cron = computed(() => {
  if (mode.value === 'manual') return null
  if (mode.value === 'custom') return custom.value.trim() || null
  if (mode.value === 'hours') return every.value === 1 ? '0 * * * *' : `0 */${every.value} * * *`
  const [h, m] = (time.value || '02:00').split(':').map(Number)
  return `${m} ${h} * * ${mode.value === 'weekly' ? day.value : '*'}`
})
function pick(value: Mode) {
  if (value === 'custom') custom.value = cron.value ?? custom.value
  mode.value = value
}

watch(() => props.modelValue, (value) => { if (value !== cron.value) read(value) }, { immediate: true })
watch(cron, (value) => { if (value !== props.modelValue) emit('update:modelValue', value) })

const asked = useDebounce(computed(() => props.modelValue), 300)
const { data: next, error: failure } = useQuery({
  queryKey: computed(() => ['schedule-preview', asked.value]),
  queryFn: () => runsApi.schedulePreview(asked.value!),
  enabled: computed(() => !!asked.value),
  retry: false,
})
const error = computed(() => (failure.value ? apiError(failure.value) : ''))
</script>
