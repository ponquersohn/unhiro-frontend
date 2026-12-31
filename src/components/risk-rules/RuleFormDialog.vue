<template>
  <AppDialog :model-value="modelValue" :title="rule ? `Edit: ${rule.display_name}` : 'Add risk rule'" max-width="2xl" @update:model-value="close">
    <div class="space-y-5 max-h-[65vh] overflow-y-auto pr-2">
      <AppInput v-model="form.display_name" label="Name" placeholder="Apps without an owner" />
      <label class="block text-xs font-medium text-slate-400">Description
        <textarea v-model="form.description" class="input-base mt-1 h-20 resize-y font-normal" placeholder="What does this rule find, and why does it matter?" />
      </label>
      <label class="block text-xs font-medium text-slate-400">How to fix
        <textarea v-model="form.remediation" class="input-base mt-1 h-16 resize-y font-normal" placeholder="What should someone do about a match?" />
      </label>

      <div class="grid grid-cols-3 gap-4">
        <label class="text-xs font-medium text-slate-400">Severity
          <select v-model="form.risk_level" class="input-base mt-1 capitalize">
            <option v-for="level in LEVELS" :key="level" :value="level">{{ level }}</option>
          </select>
        </label>
        <label class="text-xs font-medium text-slate-400">Score (0–100)
          <input v-model.number="form.score" type="number" min="0" max="100" class="input-base mt-1" />
        </label>
        <label class="text-xs font-medium text-slate-400">Category
          <select v-model="form.risk_category" class="input-base mt-1">
            <option v-for="(label, key) in CATEGORY" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>
      </div>

      <div v-if="!rule" class="grid grid-cols-2 gap-4">
        <AppInput v-model="form.name" label="ID" placeholder="my_custom_rule" hint="Unique. Cannot be changed later." class="col-span-2" />
        <AppInput v-model="form.entity_type" label="Entity type" placeholder="app_registration" hint="Use object for Azure DevOps or choose a target in the path builder" />
        <AppInput v-model="form.platform_type" label="Platform type (optional)" placeholder="entraid, azure or azure_devops" />
      </div>

      <RelationshipPath v-if="modelValue" :platform="form.platform_type" :entity="form.entity_type" :fixed="!!rule" :query="form.condition_query"
        @apply="(target, query) => Object.assign(form, { platform_type: target.platform, entity_type: target.entity, condition_query: query })" />
      <label class="block text-xs font-medium text-slate-400">Query (Cypher)
        <textarea v-model="form.condition_query" spellcheck="false" class="cypher-editor mt-1 !h-56 !resize-y !text-xs font-normal" placeholder="MATCH (n) RETURN n.id AS entity_id, {} AS evidence" />
        <span class="block mt-1 font-normal text-slate-500">Returns one row per match, with <code>entity_id</code>, <code>source_platform_id</code> and <code>evidence</code>.</span>
      </label>

      <!-- Simple values get their own inputs; a changed set of parameters or complex values are edited as JSON. -->
      <fieldset v-if="simpleParams.length" class="grid grid-cols-2 gap-4">
        <label v-for="[key, value] in simpleParams" :key="key" class="text-xs font-medium text-slate-400">{{ paramLabel(key) }}
          <select v-if="typeof value === 'boolean'" v-model="params[key]" class="input-base mt-1"><option :value="true">Yes</option><option :value="false">No</option></select>
          <select v-else-if="LEVELS.includes(String(value))" v-model="params[key]" class="input-base mt-1 capitalize"><option v-for="level in LEVELS" :key="level" :value="level">{{ level }}</option></select>
          <input v-else-if="typeof value === 'number'" v-model.number="params[key]" type="number" class="input-base mt-1" />
          <input v-else v-model="params[key]" class="input-base mt-1" />
        </label>
      </fieldset>
      <label v-else-if="queryParams(form.condition_query).length" class="block text-xs font-medium text-slate-400">Parameters (JSON)
        <textarea v-model="paramsText" spellcheck="false" class="cypher-editor mt-1 !h-24 !resize-y !text-xs font-normal" placeholder="{}" />
        <span class="block mt-1 font-normal text-slate-500">The query needs {{ queryParams(form.condition_query).join(', ') }}.</span>
      </label>

      <details class="text-xs text-slate-400">
        <summary class="cursor-pointer font-medium">Order and tags</summary>
        <div class="mt-3 space-y-4">
          <p v-if="paired" class="text-slate-500">Stage and tags are fixed for this rule. They link its critical and high versions.</p>
          <div v-else class="grid grid-cols-2 gap-4">
            <label class="font-medium">Evaluation stage
              <select v-model="form.evaluation_stage" class="input-base mt-1">
                <option v-for="(_, key) in STAGE" :key="key" :value="key">{{ key }}</option>
              </select>
              <span class="block mt-1 font-normal text-slate-500">{{ STAGE[form.evaluation_stage] }}</span>
            </label>
            <AppInput v-model="tagsText" label="Tags (comma-separated)" placeholder="expired_credential" />
          </div>
          <label class="block font-medium">Run after other rules
            <select v-model="form.requires_rule_ids" multiple class="input-base mt-1 h-28 font-normal">
              <option v-for="r in others" :key="r.id" :value="r.id">{{ r.display_name }}</option>
            </select>
            <span class="block mt-1 font-normal text-slate-500">Hold Ctrl or Cmd to select more than one.</span>
          </label>
        </div>
      </details>
    </div>

    <p v-if="error" class="mt-4 text-xs text-red-400 break-words" role="alert">{{ error }}</p>

    <template #footer>
      <AppButton v-if="rule?.modified" variant="ghost" class="mr-auto" :disabled="saving" title="Bring back the version that comes with Unhiro" @click="restore">Restore original</AppButton>
      <AppButton :disabled="!form.entity_type || !form.condition_query" variant="secondary" title="See what the rule would flag with these changes. Nothing is saved." @click="preview">Test changes</AppButton>
      <AppButton variant="secondary" @click="close(false)">Cancel</AppButton>
      <AppButton :loading="saving" :disabled="!canSave" @click="save">{{ rule ? 'Save' : 'Create' }}</AppButton>
    </template>
  </AppDialog>
  <RuleTestDialog ref="tester" />
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { riskRulesApi, type RiskRule } from '@/lib/api'
import { apiError, CATEGORY, paramLabel, queryParams, STAGE, usedParams } from '@/lib/rules'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import RelationshipPath from './RelationshipPath.vue'
import RuleTestDialog from './RuleTestDialog.vue'

const LEVELS = ['critical', 'high', 'medium', 'low']

/** `rule` = the rule to edit; leave it out to create one. */
const props = defineProps<{ modelValue: boolean; rule?: RiskRule | null }>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean]; saved: [rule: RiskRule] }>()

const qc = useQueryClient()
// Built-in critical/high pairs, which the engine matches by tag and stage.
const paired = computed(() => !!props.rule?.builtin && props.rule.tags_applied.includes('control'))
const { data: rules } = useQuery({ queryKey: ['risk-rules'], queryFn: () => riskRulesApi.listAll() })
const others = computed(() => (rules.value?.items ?? []).filter((r) => r.id !== props.rule?.id))

const blank = () => ({
  name: '', display_name: '', description: '', remediation: '', platform_type: '', entity_type: '',
  evaluation_stage: 'direct', risk_category: 'security', risk_level: 'medium', score: 40 as number | '',
  condition_query: '', requires_rule_ids: [] as string[],
})
const form = reactive(blank())
const params = reactive<Record<string, any>>({})
const tagsText = ref('')
const paramsText = ref('{}')
const error = ref('')
const saving = ref(false)
const tester = ref<InstanceType<typeof RuleTestDialog> | null>(null)

const simpleParams = computed<[string, unknown][]>(() => {
  if (!props.rule) return []
  const used = usedParams(props.rule)
  const same = queryParams(form.condition_query).sort().join() === used.map(([key]) => key).sort().join()
  return same && used.every(([, v]) => ['string', 'number', 'boolean'].includes(typeof v)) ? used : []
})

watch(() => props.modelValue, (open) => {
  if (!open) return
  const r = props.rule
  Object.assign(form, blank())
  for (const key of Object.keys(params)) delete params[key]
  if (r) {
    Object.assign(form, {
      name: r.name, display_name: r.display_name, description: r.description ?? '', remediation: r.remediation ?? '',
      platform_type: r.platform_type ?? '', entity_type: r.entity_type, evaluation_stage: r.evaluation_stage,
      risk_category: r.risk_category, risk_level: r.risk_level, score: r.score, condition_query: r.condition_query,
      requires_rule_ids: [...r.requires_rule_ids],
    })
    Object.assign(params, r.condition_params)
  }
  tagsText.value = r?.tags_applied.join(', ') ?? ''
  paramsText.value = JSON.stringify(r?.condition_params ?? {}, null, 2)
  error.value = ''
}, { immediate: true })

const canSave = computed(() => form.score !== '' && Boolean(form.name.trim() && form.display_name.trim() && form.entity_type.trim() && form.condition_query.trim()))

function close(value = false) {
  emit('update:modelValue', value)
}

/** The edited parameters, or null (with an error shown) when they are not valid. */
function readParams(): Record<string, unknown> | null {
  error.value = ''
  if (simpleParams.value.length) {
    if (Object.values(params).some((v) => v === '')) {
      error.value = 'Fill in every parameter.'
      return null
    }
    return { ...params }
  }
  try {
    const parsed = JSON.parse(paramsText.value.trim() || '{}')
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
    error.value = 'Parameters must be a JSON object.'
  } catch (err) {
    error.value = `Parameters are not valid JSON: ${(err as Error).message}`
  }
  return null
}

function preview() {
  const condition_params = readParams()
  if (condition_params) tester.value?.run(props.rule ?? { id: 'draft', display_name: form.display_name || 'Draft rule' }, {
    condition_query: form.condition_query, condition_params, platform_type: form.platform_type, entity_type: form.entity_type,
  })
}

async function save() {
  const condition_params = readParams()
  if (!condition_params) return
  const data = {
    display_name: form.display_name.trim(),
    description: form.description.trim() || null,
    remediation: form.remediation.trim() || null,
    risk_level: form.risk_level,
    score: form.score as number,
    risk_category: form.risk_category,
    evaluation_stage: form.evaluation_stage,
    condition_query: form.condition_query,
    condition_params,
    tags_applied: tagsText.value.split(',').map((t) => t.trim()).filter(Boolean),
    requires_rule_ids: form.requires_rule_ids,
  }
  await submit(() =>
    props.rule
      ? riskRulesApi.update(props.rule.id, data)
      : riskRulesApi.create({ ...data, name: form.name.trim(), entity_type: form.entity_type.trim(), platform_type: form.platform_type.trim() || null }),
  )
}

async function restore() {
  if (props.rule && confirm('Restore the original rule? This undoes all changes to its texts, query and settings. It stays on or off as it is now.')) {
    await submit(() => riskRulesApi.restore(props.rule!.id))
  }
}

async function submit(request: () => Promise<RiskRule>) {
  saving.value = true
  try {
    const saved = await request()
    qc.invalidateQueries({ queryKey: ['risk-rules'] })
    emit('saved', saved)
    close()
  } catch (err) {
    error.value = apiError(err)
  } finally {
    saving.value = false
  }
}
</script>
