<template>
  <div class="space-y-6">
    <fieldset v-for="section in sections" :key="section.name" class="space-y-4">
      <legend v-if="section.name" class="section-heading mb-3">{{ section.name }}</legend>
      <template v-for="s in section.items" :key="s.key">
        <label v-if="s.kind === 'boolean'" class="flex items-start gap-3 text-sm text-slate-200">
          <input type="checkbox" class="mt-0.5 accent-brand" :checked="!!modelValue[s.key]" :disabled="locked(s)" @change="set(s.key, checked($event))" />
          <span>{{ s.title }}<span v-if="s.description" class="block text-xs text-slate-400">{{ s.description }}</span></span>
        </label>
        <label v-else class="control-label block">{{ s.title }}<span v-if="s.ui?.required" class="text-slate-400"> (required)</span>
          <select v-if="s.kind === 'enum'" class="input-base mt-1 font-normal" :value="modelValue[s.key]" :disabled="locked(s)" @change="set(s.key, value($event))">
            <option v-for="option in s.enum" :key="option" :value="option">{{ s.ui?.labels?.[option] ?? (option.length <= 3 ? option.toUpperCase() : option) }}</option>
          </select>
          <select v-else-if="s.kind === 'platform'" class="input-base mt-1 font-normal" :value="modelValue[s.key] ?? ''" :disabled="locked(s)" @change="set(s.key, Number(value($event)) || null)">
            <option value="">Select…</option>
            <option v-for="p in platforms.filter((p) => p.platform_type === s.ui?.platform_type)" :key="p.id" :value="p.id">{{ p.display_name }}</option>
          </select>
          <textarea v-else-if="s.kind === 'array'" class="input-base mt-1 h-28 font-mono !text-xs font-normal" spellcheck="false" :value="(modelValue[s.key] as string[] ?? []).join('\n')" :disabled="locked(s)" @change="set(s.key, value($event).split(s.key === 'projects' ? /[\n,]+/ : /[\s,]+/).map(v => v.trim()).filter(Boolean))" />
          <input v-else-if="s.kind === 'integer' || s.kind === 'number'" type="number" class="input-base mt-1 font-normal" :min="s.minimum" :max="s.maximum" :value="modelValue[s.key]" :disabled="locked(s)" @input="set(s.key, value($event) === '' ? s.default ?? null : Number(value($event)))" />
          <input v-else class="input-base mt-1 font-normal" :value="modelValue[s.key] ?? ''" :disabled="locked(s)" @input="set(s.key, value($event))" />
          <span v-if="s.description" class="block mt-1 text-xs font-normal text-slate-400">{{ s.description }}</span>
        </label>
      </template>
    </fieldset>
    <p v-if="!sections.length" class="text-sm text-slate-400">This platform has no settings.</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { CatalogPlatform, Platform } from '@/lib/api'
import { isVisible, settings, type Config, type Setting } from '@/lib/platforms'

/** Every setting in the platform's schema. `creating` unlocks the ones fixed after creation. */
const props = defineProps<{ definition?: CatalogPlatform; modelValue: Config; platforms: Platform[]; creating: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [value: Config] }>()

const sections = computed(() => {
  const groups = new Map<string, Setting[]>()
  for (const s of settings(props.definition).filter((s) => isVisible(s, props.modelValue))) {
    const name = s.ui?.section ?? ''
    groups.set(name, [...(groups.get(name) ?? []), s])
  }
  return [...groups].map(([name, items]) => ({ name, items }))
})
// A platform from before a setting was required may still lack it.
const locked = (s: Setting) => !props.creating && !!s.ui?.immutable && !!props.definition && original(s.key)
const initial = { ...props.modelValue }
const original = (key: string) => initial[key] != null && initial[key] !== ''

const value = (e: Event) => (e.target as HTMLInputElement).value
const checked = (e: Event) => (e.target as HTMLInputElement).checked
const set = (key: string, v: unknown) => emit('update:modelValue', { ...props.modelValue, [key]: v })
</script>
