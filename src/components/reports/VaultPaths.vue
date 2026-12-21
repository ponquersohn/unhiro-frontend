<script setup lang="ts">
import { ref, watch } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { XIcon } from 'lucide-vue-next'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import { http } from '@/lib/api'
import { color } from './model'

type Path = {
  grant: string
  type: string
  scope: string
  scope_kind: string
  scope_arm_id: string | null
  via: string
  nested: boolean
  status: string
  access: string[]
  capabilities: string[]
  vaults: number
  vault_names: string[]
}
type Principal = Record<string, any>
const props = defineProps<{ principalKey: string; name: string; entityId?: string }>()
defineEmits<{ close: [] }>()
const LIMIT = 200
const { data, isError, refetch } = useQuery({
  queryKey: ['vaultPaths', () => props.principalKey],
  queryFn: async ({ signal }) =>
    (
      await http.get<{ principal: Principal; paths: Path[] }>('/reports/key-vault-access/paths', {
        params: { key: props.principalKey, vaults: LIMIT },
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
          {{ data.principal.vaults.toLocaleString() }} vault{{ data.principal.vaults === 1 ? '' : 's' }}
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
          <div v-for="[label, field] in [
            ['Control', 'control_vaults'],
            ['Change', 'change_vaults'],
            ['Read secrets', 'read_vaults'],
            ['List secrets', 'list_vaults'],
          ]" :key="field" class="rounded-lg bg-slate-800/50 px-3 py-2">
            <dt>{{ label }}</dt>
            <dd class="text-base font-semibold text-slate-100">{{ data.principal[field].toLocaleString() }} vaults</dd>
          </div>
        </dl>
        <p class="text-xs">
          Control means it can change the vault's access or settings, and so give itself any access below.
        </p>
        <article v-for="(p, i) in data.paths" :key="i" class="rounded-lg border border-slate-700/60 p-3 space-y-2">
          <div class="flex items-start gap-2">
            <div class="flex-1 min-w-0">
              <h4 class="text-sm font-medium text-slate-100">{{ p.grant }}</h4>
              <p class="text-xs truncate" :title="p.scope_arm_id || p.scope">
                {{ p.type === 'access policy' ? 'on' : 'at ' + p.scope_kind }} {{ p.scope }}
              </p>
            </div>
            <span v-if="p.status !== 'active'" class="chip text-amber-300 border-amber-700/60">{{ p.status }}</span>
          </div>
          <div class="flex flex-wrap gap-1">
            <span v-for="a in p.access" :key="a" class="chip" :style="{ borderColor: color(a), color: color(a) }">{{
              a
            }}</span>
          </div>
          <p class="text-xs">
            {{ p.via === 'direct' ? 'Granted directly' : 'Through group ' + p.via + (p.nested ? ' (nested)' : '') }}
          </p>
          <button type="button" class="text-xs text-indigo-300" @click="open = open === i ? null : i">
            {{ p.vaults.toLocaleString() }} vault{{ p.vaults === 1 ? '' : 's' }} {{ open === i ? '▴' : '▾' }}
          </button>
          <div v-if="open === i" class="text-xs space-y-1">
            <p class="text-slate-400">{{ p.capabilities.map(capability).join(', ') }}</p>
            <ul class="max-h-48 overflow-y-auto columns-2 gap-3">
              <li v-for="v in p.vault_names" :key="v" class="truncate" :title="v">{{ v }}</li>
            </ul>
            <p v-if="p.vaults > p.vault_names.length">
              First {{ p.vault_names.length }} shown. Export all paths for the full list.
            </p>
          </div>
        </article>
      </template>
    </div>
    <footer v-if="entityId" class="px-4 py-3 border-t border-slate-700/60">
      <RouterLink
        :to="{ name: 'entity-detail', params: { entityKind: 'personas', entityId } }"
        class="toolbar-action w-full justify-center"
        >Open identity</RouterLink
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
