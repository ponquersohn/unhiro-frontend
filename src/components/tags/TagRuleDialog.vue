<template>
  <AppDialog :model-value="modelValue" :title="rule ? `Edit: ${rule.display_name}` : 'Add tag rule'" max-width="2xl" @update:model-value="close">
    <div class="space-y-5 max-h-[65vh] overflow-y-auto pr-2">
      <AppInput v-model="form.display_name" label="Name" placeholder="Production subscriptions" :disabled="readOnly" />
      <label class="block text-xs font-medium text-slate-400">Description
        <textarea v-model="form.description" class="input-base mt-1 h-16 resize-y font-normal" placeholder="What does this tag mean?" :disabled="readOnly" />
      </label>

      <div class="grid grid-cols-2 gap-4">
        <label class="text-xs font-medium text-slate-400">Tag these objects
          <select v-model="form.entity_kind" class="input-base mt-1" :disabled="readOnly">
            <option v-for="k in catalog?.kinds" :key="k.kind" :value="k.kind">{{ k.name }}</option>
          </select>
        </label>
        <label class="text-xs font-medium text-slate-400">Condition
          <select v-model="form.condition_type" class="input-base mt-1" :disabled="readOnly || !canCypher">
            <option value="match">Attribute conditions</option>
            <option value="cypher">Cypher query</option>
          </select>
          <span v-if="!canCypher" class="block mt-1 font-normal text-slate-500">Cypher needs the “Write Cypher Tag Rules” capability.</span>
        </label>
      </div>

      <fieldset v-if="form.condition_type === 'match'" class="space-y-2">
        <legend class="text-xs font-medium text-slate-400 mb-1">All of these must hold <span class="font-normal text-slate-500">(none: every object of this kind)</span></legend>
        <div v-for="(c, i) in form.conditions" :key="i" class="flex items-center gap-2">
          <input v-model="c.attribute" class="input-base flex-1 min-w-0 font-mono !text-xs" placeholder="attribute" list="tag-attributes" aria-label="Attribute" :disabled="readOnly" />
          <select v-model="c.operator" class="input-base w-48" aria-label="Operator" :disabled="readOnly">
            <option v-for="o in catalog?.operators" :key="o.operator" :value="o.operator">{{ o.name }}</option>
          </select>
          <input v-if="!NO_VALUE.includes(c.operator)" v-model="c.value" class="input-base flex-1 min-w-0 !text-xs" :placeholder="c.operator === 'one_of' ? 'a, b, c' : c.operator.endsWith('_days') ? 'days' : 'value'" aria-label="Value" :disabled="readOnly" />
          <span v-else class="flex-1" />
          <button v-if="!readOnly" type="button" class="icon-action" aria-label="Remove condition" @click="form.conditions.splice(i, 1)"><XIcon class="w-4 h-4" /></button>
        </div>
        <datalist id="tag-attributes"><option v-for="a in attributes" :key="a" :value="a" /></datalist>
        <button v-if="!readOnly" type="button" class="toolbar-action" @click="form.conditions.push({ attribute: '', operator: 'equals', value: '' })">Add condition</button>
        <p class="text-xs text-slate-500">Text comparisons ignore case. A condition on a list attribute holds when any item does.</p>
      </fieldset>

      <label v-else class="block text-xs font-medium text-slate-400">Query (Cypher, read-only)
        <textarea v-model="form.condition_query" spellcheck="false" class="cypher-editor mt-1 !h-48 !resize-y !text-xs font-normal" :disabled="readOnly" :placeholder="cypherPlaceholder" />
        <span class="block mt-1 font-normal text-slate-500">Return <code>entity_id</code> ({{ idField }}), <code>platform_id</code>, and any columns the tag uses.</span>
      </label>

      <AppInput v-model="form.tag_template" label="Tag" placeholder="env:prod or dept:{department}" :disabled="readOnly"
        hint="key or key:value. {name} fills in an attribute (or a query column); a list gives one tag per item, an empty value none." />

      <div v-if="result" class="rounded bg-surface px-3 py-2 text-xs space-y-2">
        <p class="text-slate-300">Would tag <strong>{{ result.entities.toLocaleString() }}</strong> objects with {{ result.distinct_tags.toLocaleString() }} different tags.</p>
        <div class="flex flex-wrap gap-1.5">
          <TagChip v-for="t in result.tags" :key="t.tag" :tag="t.tag"><span class="opacity-70">{{ t.count.toLocaleString() }}</span></TagChip>
        </div>
      </div>
    </div>

    <p v-if="error" class="mt-4 text-xs text-red-400 break-words" role="alert">{{ error }}</p>

    <template #footer>
      <AppButton v-if="rule?.builtin && rule.customized_fields.length && canManage" variant="ghost" class="mr-auto" :disabled="saving" @click="restore">Restore original</AppButton>
      <AppButton variant="secondary" :loading="previewing" :disabled="!complete || readOnly" title="Count what the rule would tag. Nothing is saved." @click="preview">Preview</AppButton>
      <AppButton variant="secondary" @click="close(false)">{{ readOnly ? 'Close' : 'Cancel' }}</AppButton>
      <AppButton v-if="!readOnly" :loading="saving" :disabled="!complete" @click="save">{{ rule ? 'Save' : 'Create' }}</AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { XIcon } from 'lucide-vue-next'
import { tagsApi, type TagCondition, type TagPreview, type TagRule, type TagRuleInput, type TagKind } from '@/lib/api'
import { can } from '@/composables/useAccess'
import { apiError } from '@/lib/rules'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import { TagChip } from './tags'

const NO_VALUE = ['exists', 'missing', 'is_true', 'is_false']

const props = defineProps<{ modelValue: boolean; rule?: TagRule | null }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
const qc = useQueryClient()

const canManage = can('tags.rules.manage')
const canCypher = can('tags.rules.cypher')
// A Cypher rule can only be changed by someone who may write Cypher.
const readOnly = computed(() => !canManage || (props.rule?.condition_type === 'cypher' && !canCypher))

const { data: catalog } = useQuery({ queryKey: ['tag-catalog'], queryFn: tagsApi.catalog, staleTime: Infinity })

const blank = () => ({
  display_name: '', description: '', entity_kind: 'apps' as TagKind, condition_type: 'match' as 'match' | 'cypher',
  conditions: [] as TagCondition[], condition_query: '', tag_template: '',
})
const form = reactive(blank())
const error = ref('')
const saving = ref(false)
const previewing = ref(false)
const result = ref<TagPreview | null>(null)

const kindRef = computed(() => form.entity_kind)
const { data: attributes } = useQuery({ queryKey: ['tag-attributes', kindRef], queryFn: () => tagsApi.attributes(kindRef.value), staleTime: 300_000 })
const kindInfo = computed(() => catalog.value?.kinds.find((k) => k.kind === form.entity_kind))
const idField = computed(() => kindInfo.value?.id_field ?? 'id')
const cypherPlaceholder = computed(() => `MATCH (e:${kindInfo.value?.label ?? 'Label'}) WHERE …\nRETURN e.${idField.value} AS entity_id, e.source_platform_id AS platform_id`)

watch(() => props.modelValue, (open) => {
  if (!open) return
  Object.assign(form, blank())
  const r = props.rule
  if (r) {
    Object.assign(form, {
      display_name: r.display_name, description: r.description ?? '', entity_kind: r.entity_kind,
      condition_type: r.condition_type, conditions: r.conditions.map((c) => ({ ...c, value: Array.isArray(c.value) ? c.value.join(', ') : c.value ?? '' })),
      condition_query: r.condition_query ?? '', tag_template: r.tag_template,
    })
  }
  error.value = ''
  result.value = null
}, { immediate: true })
watch(() => [form.entity_kind, form.condition_type, form.conditions, form.condition_query, form.tag_template], () => { result.value = null }, { deep: true })

const complete = computed(() =>
  Boolean(form.display_name.trim() && form.tag_template.trim()) &&
  (form.condition_type === 'match' ? form.conditions.every((c) => c.attribute.trim()) : Boolean(form.condition_query.trim())),
)

function data(): TagRuleInput {
  return {
    display_name: form.display_name.trim(),
    description: form.description.trim() || null,
    entity_kind: form.entity_kind,
    condition_type: form.condition_type,
    conditions: form.condition_type === 'match'
      ? form.conditions.map((c) => ({ attribute: c.attribute.trim(), operator: c.operator, value: NO_VALUE.includes(c.operator) ? null : c.value }))
      : [],
    condition_query: form.condition_type === 'cypher' ? form.condition_query : null,
    tag_template: form.tag_template.trim(),
    enabled: props.rule?.enabled ?? true,
  }
}

function close(value = false) {
  emit('update:modelValue', value)
}

async function preview() {
  previewing.value = true
  error.value = ''
  try {
    result.value = await tagsApi.preview(data())
  } catch (err) {
    error.value = apiError(err)
  } finally {
    previewing.value = false
  }
}

async function submit(request: () => Promise<unknown>) {
  saving.value = true
  error.value = ''
  try {
    await request()
    qc.invalidateQueries({ queryKey: ['tag-rules'] })
    close()
  } catch (err) {
    error.value = apiError(err)
  } finally {
    saving.value = false
  }
}

const save = () => submit(() => (props.rule ? tagsApi.update(props.rule.id, data()) : tagsApi.create(data())))
function restore() {
  if (props.rule && confirm('Restore the original rule? This undoes your changes to it.')) submit(() => tagsApi.restore(props.rule!.id))
}
</script>
