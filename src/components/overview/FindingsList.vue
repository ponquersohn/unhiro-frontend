<template>
  <div class="flex flex-col">
    <div v-if="!findings.length" class="flex items-center gap-3 rounded-lg bg-emerald-500/5 ring-1 ring-emerald-500/20 px-4 py-3 text-xs text-slate-300">
      <ShieldCheck class="w-4 h-4 text-emerald-400 shrink-0" />
      No open findings for this source.
    </div>
    <RouterLink
      v-for="f in shown"
      :key="(f.rule_id || f.rule) + f.risk_level"
      :to="f.rule_id ? entityHref('rules', f.rule_id) : '/settings/risk-rules'"
      class="group grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2 px-2 -mx-2 rounded-md hover:bg-slate-700/30"
    >
      <span class="inline-flex items-center gap-1.5 text-xs font-medium capitalize text-slate-200">
        <component :is="iconOf(f.risk_level)" class="w-3.5 h-3.5 shrink-0" :style="{ color: SEVERITY[f.risk_level] || SEVERITY.unknown }" />
        {{ f.risk_level }}
      </span>
      <span class="truncate text-xs text-slate-200 group-hover:text-white">{{ f.rule }}</span>
      <span class="text-xs tabular-nums text-slate-300">{{ full(f.objects) }} <span class="text-slate-500">{{ unit }}</span></span>
      <span class="col-start-2 col-span-2 h-1 rounded-full bg-slate-700/40 overflow-hidden">
        <span class="block h-full rounded-full" :style="{ width: Math.max(0.6, (f.objects / max) * 100) + '%', background: SEVERITY[f.risk_level] || SEVERITY.unknown }" />
      </span>
    </RouterLink>
    <button v-if="findings.length > limit" type="button" class="self-start mt-2 text-xs text-brand-400 hover:text-brand-300" @click="expanded = !expanded">
      {{ expanded ? 'Show fewer' : `Show all ${findings.length} rules` }}
    </button>
  </div>
</template>
<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { AlertOctagon, AlertTriangle, CircleAlert, Info, ShieldCheck } from 'lucide-vue-next'
import { entityHref } from '@/lib/entities'
import { full, SEVERITY } from './palette'

export interface FindingRow {
  rule_id?: string | null
  rule: string
  risk_level: string
  objects: number
}
const props = withDefaults(defineProps<{ findings: FindingRow[]; limit?: number; unit?: string }>(), { limit: 8, unit: 'objects' })
const expanded = ref(false)
const shown = computed(() => (expanded.value ? props.findings : props.findings.slice(0, props.limit)))
const max = computed(() => Math.max(1, ...props.findings.map((f) => f.objects)))
const iconOf = (level: string) => ({ critical: AlertOctagon, high: AlertTriangle, medium: CircleAlert }[level] ?? Info)
</script>
