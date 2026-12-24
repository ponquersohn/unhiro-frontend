<template>
  <input :value="text" :title="text" readonly class="ag-input-field-input ag-text-field-input w-full" aria-label="Tags filter" />
</template>

<script setup lang="ts">
// The Tags filter in a few words; the button beside it opens the filter itself.
import { ref } from 'vue'
import { describeTagFilter, type TagSetModel, type TextModel } from './TagSetFilter.vue'

defineProps<{ params: unknown }>()
const text = ref('')
function onParentModelChanged(model: TagSetModel | TextModel | null) {
  text.value = describeTagFilter(model)
}
defineExpose({ onParentModelChanged })
</script>
