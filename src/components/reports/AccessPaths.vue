<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { XIcon } from 'lucide-vue-next'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import { entityHref } from '@/lib/entities'
import { http } from '@/lib/api'
import { access, color } from './model'

type Path = {
  grant: string
  grant_id?: string
  role_id?: string
  permissions?: string
  type: string
  scope: string
  scope_kind: string
  scope_arm_id: string | null
  via: string
  nested: boolean
  status: string
  access: string[]
  capabilities: string[]
  resources: number
  resource_names: string[]
  targets?: { uid: string; platform_id: number }[]
  evidence?: { family: string; relationship_kind: string; native_kind: string; detail: string; certainty: string; count: number; indices: number[] }[]
}
type Principal = Record<string, any>
const props = defineProps<{ slug: string; principalKey: string; name: string; entityId?: string; group?: boolean; viewParams?: Record<string, string>; family?: string; certainty?: string }>()
defineEmits<{ close: [] }>()
const kind = computed(() => access[props.slug])
const counted = (n: number) => n.toLocaleString() + ' ' + (n === 1 ? kind.value.noun : kind.value.plural)
const LIMIT = 200
const { data, isError, refetch } = useQuery({
  queryKey: ['accessPaths', () => props.slug, () => props.principalKey, () => props.family, () => props.certainty, () => props.viewParams],
  queryFn: async ({ signal }) =>
    (
      await http.get<{ principal: Principal; paths: Path[] }>('/reports/' + props.slug + '/paths', {
        params: { ...props.viewParams, key: props.principalKey, limit: LIMIT, family: props.family, certainty: props.certainty },
        signal,
      })
    ).data,
})
const open = ref<number | null>(null)
watch(
  () => props.principalKey,
  () => (open.value = null),
)
const capability = (c: string) => c.replace(/^can_/, '').replace(/_/g, ' ')
</script>
<template>
  <aside class="blade">
    <header class="flex items-start gap-3 px-4 py-3 border-b border-slate-700/60">
      <div class="flex-1 min-w-0">
        <h3 class="truncate text-sm font-semibold text-slate-100" :title="name">{{ name }}</h3>
        <p v-if="data" class="text-xs">
          {{ data.principal.kind }} · {{ data.principal.paths }} path{{ data.principal.paths === 1 ? '' : 's' }} ·
          {{ counted(data.principal[kind.total]) }}
        </p>
      </div>
      <button class="icon-action" type="button" aria-label="Close paths" title="Close" @click="$emit('close')">
        <XIcon class="w-4 h-4" />
      </button>
    </header>
    <div class="flex-1 overflow-y-auto px-4 py-3 space-y-3">
      <AppSpinner v-if="!data && !isError" />
      <div v-else-if="isError" class="text-sm">
        Paths unavailable. <button class="toolbar-action mt-2" @click="refetch()">Retry</button>
      </div>
      <template v-else-if="data">
        <dl class="grid grid-cols-2 gap-2 text-xs">
          <div v-for="[level, field] in kind.levels" :key="field" class="rounded-lg bg-slate-800/50 px-3 py-2">
            <dt class="first-letter:uppercase">{{ level }}</dt>
            <dd class="text-base font-semibold text-slate-100">{{ counted(data.principal[field]) }}</dd>
          </div>
        </dl>
        <p class="text-xs">
          {{ viewParams?.view === 'grants' ? 'Counts show resources in scope. Certainty describes the grant itself. Check Effective access for usable permissions.' : kind.note }}
        </p>
        <article v-for="(p, i) in data.paths" :key="i" class="rounded-lg border border-slate-700/60 p-3 space-y-2">
          <div class="flex items-start gap-2">
            <div class="flex-1 min-w-0">
              <h4 class="text-sm font-medium text-slate-100">{{ p.grant }}</h4>
              <p class="text-xs truncate" :title="p.scope_arm_id || p.scope">
                {{ p.type === 'role assignment' ? 'at ' + p.scope_kind : 'on' }} {{ p.scope }}
              </p>
            </div>
            <span v-if="p.status !== 'active'" class="chip text-amber-300 border-amber-700/60">{{ p.status }}</span>
          </div>
          <div class="flex flex-wrap gap-1">
            <span v-for="a in p.access" :key="a" class="chip" :style="{ borderColor: color(a), color: color(a) }">{{
              a
            }}</span>
          </div>
          <div v-if="p.evidence" class="flex flex-wrap gap-2 text-xs">
            <span v-for="status in new Set(p.evidence.map(e => e.certainty))" :key="status"
              :class="status === 'Confirmed' ? 'text-emerald-400' : 'text-amber-300'">{{ status }}</span>
          </div>
          <p class="text-xs">
            {{ p.via === 'direct' ? 'Granted directly' : 'Through group ' + p.via + (p.nested ? ' (nested)' : '') }}
          </p>
          <button type="button" class="text-xs text-indigo-300" @click="open = open === i ? null : i">
            {{ counted(p.resources) }} {{ open === i ? '▴' : '▾' }}
          </button>
          <div v-if="open === i" class="text-xs space-y-1">
            <p v-if="p.scope_arm_id" class="break-all">{{ p.scope_arm_id }}</p>
            <p v-if="p.grant_id" class="break-all">Grant ID · {{ p.grant_id }}</p>
            <p v-if="p.role_id" class="break-all">Role definition · {{ p.role_id }}</p>
            <p v-if="p.permissions" class="break-all">{{ p.permissions }}</p>
            <template v-if="p.evidence">
              <details v-for="(proof, proofIndex) in p.evidence" :key="proofIndex" class="py-1">
                <summary class="cursor-pointer">{{ proof.family }} · {{ capability(proof.native_kind.split('.')[1]) }} · {{ proof.certainty }} ({{ proof.count }})</summary>
                <p class="break-all mt-1">{{ proof.detail }}</p>
                <p class="break-all">{{ proof.relationship_kind }} · {{ proof.native_kind }}</p>
                <p class="max-h-24 overflow-auto">{{ proof.indices.map(j => p.resource_names[j]).join(', ') }}</p>
              </details>
            </template>
            <p v-else class="text-slate-400">{{ p.capabilities.map(capability).join(', ') }}</p>
            <ul class="max-h-48 overflow-y-auto columns-2 gap-3">
              <li v-for="(v, j) in p.resource_names" :key="j" class="truncate" :title="v">
                <RouterLink v-if="p.targets?.[j]?.uid" class="text-indigo-300 hover:underline"
                  :to="entityHref('azure', p.targets[j].uid, p.targets[j].platform_id) + '#incoming'">{{ v }}</RouterLink>
                <template v-else>{{ v }}</template>
              </li>
            </ul>
            <p v-if="p.resources > p.resource_names.length">
              First {{ p.resource_names.length }} shown. Export all paths for the full list.
            </p>
          </div>
        </article>
      </template>
    </div>
    <footer v-if="entityId" class="px-4 py-3 border-t border-slate-700/60">
      <RouterLink
        :to="group ? entityHref('groups', entityId, data?.principal.platform_id) : { name: 'entity-detail', params: { entityKind: 'personas', entityId } }"
        class="toolbar-action w-full justify-center"
        >{{ group ? 'Open group' : 'Open identity' }}</RouterLink
      >
    </footer>
  </aside>
</template>
<style scoped>
.blade {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border: 1px solid #334155;
  border-radius: 12px;
  background: var(--ui-panel);
}
.chip {
  border: 1px solid #475569;
  border-radius: 999px;
  padding: 1px 8px;
  font-size: 11px;
}
p,
dt {
  color: var(--ui-muted);
}
</style>
