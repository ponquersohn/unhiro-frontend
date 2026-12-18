<template>
  <!-- NOT wrapper -->
  <div v-if="isNot" class="rounded-lg border border-rose-500/30 bg-rose-500/5 p-2 space-y-2">
    <div class="flex items-center gap-2 text-xs">
      <span class="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-200 font-semibold tracking-wide">NOT</span>
      <span class="text-slate-500">none of the following is true</span>
      <div class="ml-auto flex items-center gap-1">
        <button type="button" class="node-btn" title="Remove NOT" @click="emit('replace', (node as any).not)">un-negate</button>
        <button v-if="removable" type="button" class="node-btn hover:text-red-300" title="Remove" @click="emit('remove')"><XIcon class="w-3.5 h-3.5" /></button>
      </div>
    </div>
    <ConditionNode :node="(node as any).not" :catalog="catalog" :operators="operators" :depth="depth + 1" :disabled="disabled"
      @replace="(n) => ((node as any).not = n)" @remove="emit('remove')" />
  </div>

  <!-- Group -->
  <div v-else-if="isGroup" :class="['rounded-lg border p-2 space-y-2', depth ? 'border-slate-700/70 bg-slate-900/30' : 'border-transparent p-0']">
    <div class="flex flex-wrap items-center gap-2 text-xs">
      <select :value="groupKey" :disabled="disabled" class="node-select font-semibold" aria-label="Group type" @change="setGroupKey(($event.target as HTMLSelectElement).value as 'all' | 'any')">
        <option value="all">ALL of</option>
        <option value="any">ANY of</option>
      </select>
      <span class="text-slate-500">{{ children.length ? 'the following' : 'nothing yet — always true' }}</span>
      <div v-if="!disabled" class="ml-auto flex items-center gap-1">
        <button type="button" class="node-btn" @click="addFact"><PlusIcon class="w-3 h-3" /> condition</button>
        <button type="button" class="node-btn" @click="addGroup"><PlusIcon class="w-3 h-3" /> group</button>
        <button v-if="depth" type="button" class="node-btn" title="Negate this group" @click="emit('replace', { not: node })">NOT</button>
        <button v-if="removable" type="button" class="node-btn hover:text-red-300" title="Remove group" @click="emit('remove')"><XIcon class="w-3.5 h-3.5" /></button>
      </div>
    </div>
    <div class="space-y-1.5" :class="depth ? 'pl-2 border-l border-slate-700/60' : ''">
      <ConditionNode
        v-for="(child, i) in children"
        :key="i"
        :node="child"
        :catalog="catalog"
        :operators="operators"
        :depth="depth + 1"
        :disabled="disabled"
        removable
        @replace="(n) => children.splice(i, 1, n)"
        @remove="children.splice(i, 1)"
      />
    </div>
  </div>

  <!-- Fact comparison -->
  <div v-else class="flex flex-wrap items-center gap-1.5">
    <select :value="fact.fact" :disabled="disabled" class="node-select min-w-[210px] font-mono" aria-label="Fact" @change="setFact(($event.target as HTMLSelectElement).value)">
      <optgroup v-for="group in factGroups" :key="group.ns" :label="group.ns">
        <option v-for="f in group.facts" :key="f.name" :value="f.name" :title="f.description">{{ f.name }}</option>
      </optgroup>
    </select>
    <select :value="fact.op" :disabled="disabled" class="node-select" aria-label="Operator" @change="setOp(($event.target as HTMLSelectElement).value)">
      <option v-for="op in allowedOps" :key="op" :value="op">{{ OP_LABELS[op] ?? op }}</option>
    </select>
    <template v-if="!UNARY.has(fact.op)">
      <select v-if="def?.type === 'bool'" :value="String(fact.value)" :disabled="disabled" class="node-select" aria-label="Value"
        @change="fact.value = ($event.target as HTMLSelectElement).value === 'true'">
        <option value="true">true</option>
        <option value="false">false</option>
      </select>
      <select v-else-if="def?.allowed_values?.length && !LIST_OPS.has(fact.op)" :value="fact.value as string" :disabled="disabled" class="node-select" aria-label="Value"
        @change="fact.value = ($event.target as HTMLSelectElement).value">
        <option v-for="v in def.allowed_values" :key="v" :value="v">{{ v }}</option>
      </select>
      <input v-else-if="def?.type === 'number' && !LIST_OPS.has(fact.op)" type="number" :value="fact.value as number" :disabled="disabled"
        class="node-input w-24" aria-label="Value" @input="fact.value = Number(($event.target as HTMLInputElement).value)" />
      <input v-else :value="listText" :disabled="disabled" class="node-input flex-1 min-w-[180px] font-mono" aria-label="Value"
        :placeholder="LIST_OPS.has(fact.op) ? 'comma-separated values' : 'value'" :list="def?.allowed_values?.length ? `vals-${uid}` : undefined"
        @change="setText(($event.target as HTMLInputElement).value)" />
      <datalist v-if="def?.allowed_values?.length" :id="`vals-${uid}`"><option v-for="v in def.allowed_values" :key="v" :value="v" /></datalist>
    </template>
    <div v-if="!disabled" class="flex items-center gap-1 ml-auto">
      <button type="button" class="node-btn" title="Negate" @click="emit('replace', { not: node })">NOT</button>
      <button v-if="removable" type="button" class="node-btn hover:text-red-300" title="Remove condition" @click="emit('remove')"><XIcon class="w-3.5 h-3.5" /></button>
    </div>
    <p v-if="def" class="basis-full text-xs text-slate-500 pl-1">{{ def.description }}<span v-if="def.kinds"> · only on {{ def.kinds.join(', ') }} grants</span></p>
    <p v-else-if="fact.fact" class="basis-full text-xs text-amber-400 pl-1">Unknown fact for this platform</p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { PlusIcon, XIcon } from 'lucide-vue-next'
import type { ConditionNode as Node, PermissionFact } from '@/lib/api'

defineOptions({ name: 'ConditionNode' })

const props = withDefaults(
  defineProps<{
    node: Node
    catalog: PermissionFact[]
    operators: Record<string, string[]>
    depth?: number
    removable?: boolean
    disabled?: boolean
  }>(),
  { depth: 0, removable: false, disabled: false },
)
const emit = defineEmits<{ replace: [node: Node]; remove: [] }>()

const UNARY = new Set(['exists', 'not_exists'])
const LIST_OPS = new Set(['in', 'not_in', 'intersects', 'glob'])
const OP_LABELS: Record<string, string> = {
  eq: '=', ne: '≠', in: 'in', not_in: 'not in', contains: 'contains', intersects: 'has any of',
  exists: 'is set', not_exists: 'is not set', gt: '>', gte: '≥', lt: '<', lte: '≤', glob: 'matches',
}
const uid = Math.random().toString(36).slice(2, 8)

const isNot = computed(() => 'not' in props.node)
const isGroup = computed(() => 'all' in props.node || 'any' in props.node)
const groupKey = computed<'all' | 'any'>(() => ('any' in props.node ? 'any' : 'all'))
const children = computed<Node[]>(() => (props.node as any)[groupKey.value] as Node[])
const fact = computed(() => props.node as { fact: string; op: string; value?: unknown })
const def = computed(() => props.catalog.find((f) => f.name === fact.value.fact))
const allowedOps = computed(() => props.operators[def.value?.type ?? 'string'] ?? Object.keys(OP_LABELS))

const factGroups = computed(() => {
  const groups: Record<string, PermissionFact[]> = {}
  for (const f of props.catalog) (groups[f.name.split('.')[0]] ??= []).push(f)
  return Object.entries(groups).map(([ns, facts]) => ({ ns, facts }))
})

const listText = computed(() => {
  const v = fact.value.value
  return Array.isArray(v) ? v.join(', ') : v == null ? '' : String(v)
})

function defaultValue(f: PermissionFact | undefined, op: string): unknown {
  if (UNARY.has(op)) return undefined
  if (LIST_OPS.has(op)) return []
  if (f?.type === 'bool') return true
  if (f?.type === 'number') return 0
  return f?.allowed_values?.[0] ?? ''
}

function setFact(name: string) {
  const f = props.catalog.find((x) => x.name === name)
  const ops = props.operators[f?.type ?? 'string'] ?? []
  const op = ops.includes(fact.value.op) ? fact.value.op : ops[0] ?? 'eq'
  emit('replace', { fact: name, op, ...(UNARY.has(op) ? {} : { value: defaultValue(f, op) }) })
}

function setOp(op: string) {
  const next: any = { fact: fact.value.fact, op }
  if (!UNARY.has(op)) {
    const wasList = LIST_OPS.has(fact.value.op)
    const isList = LIST_OPS.has(op)
    next.value = wasList === isList && fact.value.value !== undefined ? fact.value.value : defaultValue(def.value, op)
  }
  emit('replace', next)
}

function setText(text: string) {
  if (LIST_OPS.has(fact.value.op)) {
    const items = text.split(',').map((t) => t.trim()).filter(Boolean)
    fact.value.value = def.value?.type === 'number' ? items.map(Number) : items
  } else {
    fact.value.value = text
  }
}

function setGroupKey(key: 'all' | 'any') {
  if (key === groupKey.value) return
  emit('replace', { [key]: children.value } as Node)
}

function addFact() {
  const first = props.catalog.find((f) => f.name === 'grant.kind') ?? props.catalog[0]
  const op = (props.operators[first?.type ?? 'string'] ?? ['eq'])[0]
  children.value.push({ fact: first?.name ?? '', op, value: defaultValue(first, op) })
}

function addGroup() {
  children.value.push({ any: [] })
}
</script>

<style scoped>
.node-select {
  @apply bg-surface border border-slate-700/70 rounded-md text-xs text-slate-200 px-1.5 py-1 focus:outline-none focus:border-brand disabled:opacity-60;
}
.node-input {
  @apply bg-surface border border-slate-700/70 rounded-md text-xs text-slate-200 px-2 py-1 focus:outline-none focus:border-brand disabled:opacity-60;
}
.node-btn {
  @apply inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs text-slate-400 hover:text-slate-100 hover:bg-slate-700/50;
}
</style>
