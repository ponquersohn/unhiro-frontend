<template>
  <div v-if="hasEvidence" class="mt-4 space-y-4 text-xs">
    <div v-if="resources.length">
      <h3 class="text-xs uppercase tracking-wider text-slate-500 mb-2">Affected resources</h3>
      <div class="grid gap-2 sm:grid-cols-2">
        <div v-for="(item, i) in resources" :key="i" class="rounded-lg border border-slate-700/50 bg-surface px-3 py-3">
          <p class="font-medium text-slate-200">{{ item.name || item.arm_id || 'Resource' }}</p>
          <p v-if="item.role" class="mt-1 text-indigo-300">{{ item.role }}</p>
          <p v-if="item.holder" class="mt-1 text-slate-400">Held by {{ item.holder }}<span v-if="item.through"> via {{ item.through }}</span></p>
          <p v-if="item.coverage" class="mt-2 text-slate-500">Coverage: {{ item.coverage }}</p>
        </div>
      </div>
    </div>
    <div v-if="groups.length">
      <h3 class="text-xs uppercase tracking-wider text-slate-500 mb-2">Security groups</h3>
      <div class="flex flex-wrap gap-2"><span v-for="group in groups" :key="group" class="rounded-md bg-indigo-400/10 px-2.5 py-1 text-indigo-200">{{ group }}</span></div>
    </div>
    <div v-if="permissions.length">
      <h3 class="text-xs uppercase tracking-wider text-slate-500 mb-2">Permissions</h3>
      <div class="grid gap-2 sm:grid-cols-2">
        <div v-for="(item, i) in permissions" :key="i" class="rounded-lg border border-slate-700/50 bg-surface px-3 py-3">
          <p class="font-medium text-slate-200">{{ item.permission || 'Permission' }}</p>
          <p class="mt-1 text-slate-400">{{ [item.api, item.permission_type].filter(Boolean).join(' · ') }}</p>
          <p v-if="item.reasons?.length" class="mt-1 text-slate-500">{{ item.reasons.join(' · ') }}</p>
        </div>
      </div>
    </div>
    <div v-if="sources.length">
      <h3 class="text-xs uppercase tracking-wider text-slate-500 mb-2">Sources</h3>
      <div v-for="(item, i) in sources" :key="i" class="rounded-lg border border-slate-700/50 bg-surface px-3 py-3">
        <p class="font-medium text-slate-200">{{ item.name || item.id || 'Source' }}</p>
        <p class="mt-1 text-slate-400">{{ [item.relationship, item.confidence].filter(Boolean).join(' · ') }}</p>
      </div>
    </div>
    <dl v-if="facts.length" class="grid gap-x-8 gap-y-3 sm:grid-cols-2">
      <div v-for="[key, value] in facts" :key="key"><dt class="text-xs text-slate-500 mb-1">{{ humanize(key) }}</dt><dd class="text-slate-200 break-words">{{ format(value) }}</dd></div>
    </dl>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { humanize } from '@/lib/entities'

const props = defineProps<{ evidence: Record<string, any> | null | undefined }>()
const data = computed(() => props.evidence ?? {})
const list = (key: string) => Array.isArray(data.value[key]) ? data.value[key] : []
const resources = computed(() => list('resources').filter((x: any) => x && typeof x === 'object'))
const groups = computed<string[]>(() => list('security_groups').filter((x: any) => typeof x === 'string'))
const permissions = computed(() => list('permissions').filter((x: any) => x && typeof x === 'object'))
const sources = computed(() => list('sources').filter((x: any) => x && typeof x === 'object'))
const facts = computed(() => Object.entries(data.value).filter(([key, value]) => !['resources', 'security_groups', 'permissions', 'sources'].includes(key) && value != null && value !== ''))
const hasEvidence = computed(() => resources.value.length || groups.value.length || permissions.value.length || sources.value.length || facts.value.length)
function format(value: any): string {
  if (Array.isArray(value)) return value.map(format).join(' · ')
  if (value && typeof value === 'object') return Object.entries(value).map(([key, item]) => `${humanize(key)}: ${format(item)}`).join(' · ')
  return String(value)
}
</script>
