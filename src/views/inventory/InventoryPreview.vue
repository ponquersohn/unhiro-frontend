<template>
  <div v-if="detail?.entity" class="space-y-5 text-xs">
    <div class="flex items-center justify-between gap-3">
      <span class="text-slate-500">Overall risk</span>
      <RiskBadge :level="detail.entity.risk_level" />
    </div>
    <Section v-if="detail.findings.length" label="Findings">
      <li v-for="finding in detail.findings" :key="finding.id" class="rounded bg-surface px-2.5 py-1.5 flex items-center justify-between gap-2">
        <span>{{ finding.rule_display || finding.rule_name }}</span>
        <RiskBadge :level="finding.risk_level" />
      </li>
    </Section>
    <dl class="space-y-1.5">
      <Field v-for="[key, value] in fields(detail.entity.properties ?? {})" :key="key" :label="label(key)" :value="value" />
    </dl>
    <RouterLink class="toolbar-action" :to="exploreLocation(detail.entity.kind, detail.entity.id, detail.entity.platform_id)">Explore graph ↗</RouterLink>
  </div>
</template>

<script setup lang="ts">
import RiskBadge from '@/components/ui/RiskBadge.vue'
import { exploreLocation } from '@/lib/entities'
import type { EntityDetail } from '@/lib/entity-api'
import { Field, Section } from './detail-parts'

defineProps<{
  detail: EntityDetail | null
  fields: (properties: Record<string, unknown>) => ReadonlyArray<readonly [string, string]>
  label: (key: string) => string
}>()
</script>
