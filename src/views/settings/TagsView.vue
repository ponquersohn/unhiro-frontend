<template>
  <div class="space-y-6">
    <section class="space-y-3">
      <div class="flex flex-wrap items-center gap-3">
        <h3 class="text-sm font-semibold text-slate-200">Tag rules</h3>
        <span class="text-xs text-slate-500">Applied before the risk rules in every evaluation, and right after a rule changes.</span>
        <div class="flex-1" />
        <span v-if="applied" class="text-xs text-slate-400" role="status">Queued. Tags update in a minute.</span>
        <AppButton v-if="canManage" size="sm" variant="secondary" :loading="applying" @click="apply">Apply now</AppButton>
        <AppButton v-if="canManage" size="sm" @click="open(null)"><PlusIcon class="w-4 h-4" /> Add rule</AppButton>
      </div>
      <div class="card !p-0 overflow-x-auto">
        <table class="w-full text-xs">
          <thead class="text-left text-slate-500">
            <tr class="border-b border-slate-700/60">
              <th class="px-4 py-2 font-medium">Rule</th>
              <th class="px-4 py-2 font-medium">Objects</th>
              <th class="px-4 py-2 font-medium">Tag</th>
              <th class="px-4 py-2 font-medium">Condition</th>
              <th class="px-4 py-2 font-medium">Status</th>
              <th class="px-4 py-2" />
            </tr>
          </thead>
          <tbody>
            <tr v-if="rulesLoading"><td colspan="6" class="px-4 py-6"><AppSpinner /></td></tr>
            <tr v-else-if="!rules?.length"><td colspan="6" class="px-4 py-6 text-slate-500">No tag rules yet.</td></tr>
            <tr v-for="r in rules" :key="r.id" class="border-b border-slate-800 last:border-0 align-top">
              <td class="px-4 py-2.5 max-w-md">
                <div class="flex items-center gap-2">
                  <button type="button" class="text-sm text-slate-200 hover:text-brand-400 text-left" @click="open(r)">{{ r.display_name }}</button>
                  <span v-if="r.builtin" class="px-1.5 py-0.5 rounded bg-slate-800 text-slate-500">built-in</span>
                  <span v-if="r.builtin && r.customized_fields.length" class="px-1.5 py-0.5 rounded bg-slate-800 text-amber-400/80">changed</span>
                </div>
                <p v-if="r.description" class="text-slate-500 mt-0.5 line-clamp-2" :title="r.description">{{ r.description }}</p>
              </td>
              <td class="px-4 py-2.5 text-slate-400 whitespace-nowrap">{{ kindName(r.entity_kind) }}</td>
              <td class="px-4 py-2.5"><code class="font-mono text-slate-300">{{ r.tag_template }}</code></td>
              <td class="px-4 py-2.5 text-slate-400 whitespace-nowrap">{{ r.condition_type === 'cypher' ? 'Cypher' : `${r.conditions.length} condition${r.conditions.length === 1 ? '' : 's'}` }}</td>
              <td class="px-4 py-2.5">
                <button
                  type="button"
                  :class="['px-2 py-0.5 rounded-full font-medium', r.enabled ? 'bg-green-500/20 text-green-400' : 'bg-slate-800 text-slate-500']"
                  :disabled="!canManage"
                  :title="canManage ? (r.enabled ? 'Switch off' : 'Switch on') : undefined"
                  @click="toggle(r)"
                >{{ r.enabled ? 'on' : 'off' }}</button>
              </td>
              <td class="px-4 py-2.5 text-right whitespace-nowrap">
                <button type="button" class="icon-action" :title="canManage ? 'Edit rule' : 'View rule'" @click="open(r)"><PencilIcon class="w-3.5 h-3.5" /></button>
                <button v-if="canManage && !r.builtin" type="button" class="icon-action text-red-400" title="Delete rule" @click="remove(r)"><Trash2Icon class="w-3.5 h-3.5" /></button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-if="error" class="text-xs text-red-400" role="alert">{{ error }}</p>
    </section>

    <section class="space-y-3">
      <div class="flex items-center gap-3">
        <h3 class="text-sm font-semibold text-slate-200">Tags in use</h3>
        <span class="text-xs text-slate-500">Filter the Tags column of an inventory list to see the objects.</span>
      </div>
      <div class="card !p-0 overflow-x-auto">
        <table class="w-full text-xs">
          <thead class="text-left text-slate-500">
            <tr class="border-b border-slate-700/60">
              <th class="px-4 py-2 font-medium">Tag</th>
              <th class="px-4 py-2 font-medium">Objects</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="tagsLoading"><td colspan="2" class="px-4 py-6"><AppSpinner /></td></tr>
            <tr v-else-if="!inUse.length"><td colspan="2" class="px-4 py-6 text-slate-500">No tags yet.</td></tr>
            <tr v-for="row in inUse" :key="row.tag" class="border-b border-slate-800 last:border-0">
              <td class="px-4 py-2"><TagChip :tag="row.tag" /></td>
              <td class="px-4 py-2 text-slate-400">
                <span v-for="(k, i) in row.kinds" :key="k.kind">{{ i ? ' · ' : '' }}{{ k.count.toLocaleString() }} {{ kindName(k.kind).toLowerCase() }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <TagRuleDialog v-model="showForm" :rule="editing" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery, useQueryClient } from '@tanstack/vue-query'
import { PencilIcon, PlusIcon, Trash2Icon } from 'lucide-vue-next'
import { tagsApi, type TagKind, type TagRule } from '@/lib/api'
import { can } from '@/composables/useAccess'
import { apiError } from '@/lib/rules'
import AppButton from '@/components/ui/AppButton.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import TagRuleDialog from '@/components/tags/TagRuleDialog.vue'
import { TagChip } from '@/components/tags/tags'

const qc = useQueryClient()
const canManage = can('tags.rules.manage')
const canCypher = can('tags.rules.cypher')

const { data: rules, isLoading: rulesLoading } = useQuery({ queryKey: ['tag-rules'], queryFn: tagsApi.rules })
const { data: tags, isLoading: tagsLoading } = useQuery({ queryKey: ['tags-in-use'], queryFn: tagsApi.list, refetchInterval: 30_000 })
const { data: catalog } = useQuery({ queryKey: ['tag-catalog'], queryFn: tagsApi.catalog, staleTime: Infinity })

const kindName = (kind: TagKind) => catalog.value?.kinds.find((k) => k.kind === kind)?.name ?? kind
const inUse = computed(() => {
  const byTag = new Map<string, { tag: string; kinds: { kind: TagKind; count: number }[] }>()
  for (const t of tags.value ?? []) {
    if (!byTag.has(t.tag)) byTag.set(t.tag, { tag: t.tag, kinds: [] })
    byTag.get(t.tag)!.kinds.push({ kind: t.kind, count: t.count })
  }
  return [...byTag.values()]
})

const showForm = ref(false)
const editing = ref<TagRule | null>(null)
function open(rule: TagRule | null) {
  editing.value = rule
  showForm.value = true
}

const error = ref('')
async function run(request: () => Promise<unknown>) {
  error.value = ''
  try {
    await request()
    await qc.invalidateQueries({ queryKey: ['tag-rules'] })
  } catch (err) {
    error.value = apiError(err)
  }
}
const toggle = (r: TagRule) => canManage && run(() => tagsApi.update(r.id, { enabled: !r.enabled }))
function remove(r: TagRule) {
  if (r.condition_type === 'cypher' && !canCypher) {
    error.value = 'Deleting a Cypher rule needs the “Write Cypher Tag Rules” capability.'
    return
  }
  if (confirm(`Delete tag rule "${r.display_name}"? Its tags are removed at the next apply.`)) run(() => tagsApi.remove(r.id))
}

const applying = ref(false)
const applied = ref(false)
async function apply() {
  applying.value = true
  await run(() => tagsApi.apply())
  applying.value = false
  applied.value = !error.value
}
</script>
