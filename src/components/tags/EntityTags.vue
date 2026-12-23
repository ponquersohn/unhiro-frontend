<template>
  <section>
    <h4 class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Tags<span v-if="items?.length"> ({{ items.length }})</span></h4>
    <p v-if="loadError" class="text-xs text-slate-500">Tags could not be loaded.</p>
    <div v-else class="flex flex-wrap items-center gap-1.5">
      <TagChip v-for="item in items" :key="item.tag" :tag="item.tag" :title="describe(item)">
        <button
          v-if="editable && isManual(item)"
          type="button"
          class="opacity-60 hover:opacity-100"
          :aria-label="`Remove tag ${item.tag}`"
          :disabled="busy"
          @click="change({ remove: [item.tag] })"
        >×</button>
      </TagChip>
      <span v-if="items && !items.length && !editable" class="text-xs text-slate-600">None</span>
      <form v-if="editable" class="inline-flex" @submit.prevent="add">
        <input
          v-model="draft"
          class="input-base !py-0.5 !px-2 !text-xs w-36"
          placeholder="Add tag, e.g. env:prod"
          aria-label="Add tag"
          maxlength="100"
          :disabled="busy"
        />
      </form>
    </div>
    <p v-if="error" class="mt-1 text-xs text-red-400" role="alert">{{ error }}</p>
  </section>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { tagsApi, type EntityTag, type TagKind } from '@/lib/api'
import { can } from '@/composables/useAccess'
import { apiError } from '@/lib/rules'
import { TagChip } from './tags'

const props = defineProps<{ kind: TagKind; id: string; platformId?: number | null }>()
const emit = defineEmits<{ changed: [tags: string[]] }>()

const items = ref<EntityTag[] | null>(null)
const loadError = ref(false)
const error = ref('')
const draft = ref('')
const busy = ref(false)
const editable = can('tags.manage')

const isManual = (item: EntityTag) => item.sources.some((s) => s.type === 'manual')
const describe = (item: EntityTag) =>
  item.sources.map((s) => (s.type === 'manual' ? 'Added by hand' : `From rule: ${s.display_name ?? s.rule}`)).join('\n')

let version = 0
watch(() => [props.kind, props.id, props.platformId], async () => {
  const request = ++version
  items.value = null
  loadError.value = false
  error.value = ''
  try {
    const result = await tagsApi.entity(props.kind, props.id, props.platformId)
    if (request === version) items.value = result
  } catch {
    if (request === version) loadError.value = true
  }
}, { immediate: true })

async function change(update: { add?: string[]; remove?: string[] }) {
  busy.value = true
  error.value = ''
  try {
    items.value = await tagsApi.change(props.kind, props.id, props.platformId, update)
    emit('changed', items.value.map((i) => i.tag))
    return true
  } catch (err) {
    error.value = apiError(err)
    return false
  } finally {
    busy.value = false
  }
}

async function add() {
  const tag = draft.value.trim()
  if (tag && (await change({ add: [tag] }))) draft.value = ''
}
</script>
