<template>
  <AppDialog :model-value="!!task" :title="task ? `${taskLabel(task.task_definition_name)} · ${platformName}` : ''" max-width="2xl" @update:model-value="emit('close')">
    <div v-if="task" class="space-y-5">
      <p class="text-xs text-slate-400">{{ taskDescription(task.task_definition_name) }}</p>
      <label class="flex items-start gap-3 text-sm text-slate-200">
        <input v-model="form.enabled" type="checkbox" class="mt-0.5 accent-brand" />
        <span>Enabled<span class="block text-xs text-slate-400">A disabled task cannot be started, by hand or by its schedule.</span></span>
      </label>
      <ScheduleField v-model="form.schedule" />
      <label class="control-label block">Credential
        <select v-model="form.credential_id" class="input-base mt-1 font-normal">
          <option :value="null">None</option>
          <option v-for="c in credentials?.items" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
        <span v-if="shared" class="block mt-1 text-xs font-normal text-slate-400">This platform uses one credential for all its tasks. Saving the platform sets it again.</span>
      </label>
      <p v-if="error" class="text-xs text-red-400" role="alert">{{ error }}</p>
    </div>
    <template #footer>
      <AppButton variant="ghost" class="mr-auto !text-red-400" :disabled="busy" @click="remove">Delete task</AppButton>
      <AppButton variant="secondary" @click="emit('close')">Cancel</AppButton>
      <AppButton :loading="busy" @click="save">Save</AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { credentialsApi, tasksApi, type Task } from '@/lib/api'
import { apiError } from '@/lib/rules'
import { useCatalog } from '@/lib/tasks'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import ScheduleField from './ScheduleField.vue'

/** `shared`: the platform assigns one credential to all its tasks. */
const props = defineProps<{ task: Task | null; platformName: string; shared: boolean }>()
const emit = defineEmits<{ close: [] }>()
const qc = useQueryClient()
const { taskLabel, taskDescription } = useCatalog()
const { data: credentials } = useQuery({ queryKey: ['credentials'], queryFn: () => credentialsApi.list({ page_size: 100 }) })

const form = reactive({ enabled: true, schedule: null as string | null, credential_id: null as number | null })
const busy = ref(false), error = ref('')
// By id: the list refreshes in the background and must not undo edits.
watch(() => props.task?.id, () => {
  error.value = ''
  if (props.task) Object.assign(form, { enabled: props.task.enabled, schedule: props.task.schedule ?? null, credential_id: props.task.credential_id ?? null })
}, { immediate: true })

async function run(action: () => Promise<unknown>) {
  busy.value = true
  error.value = ''
  try {
    await action()
    qc.invalidateQueries({ queryKey: ['tasks'] })
    emit('close')
  } catch (e) {
    error.value = apiError(e)
  } finally {
    busy.value = false
  }
}
const save = () => run(() => {
  const { recent_runs: _, ...task } = props.task!
  return tasksApi.update(task.id, { ...task, ...form })
})
const remove = () => {
  if (confirm('Delete this task? Its runs and logs are deleted too.')) run(() => tasksApi.remove(props.task!.id))
}
</script>
