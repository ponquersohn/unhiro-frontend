<template>
  <div class="space-y-6">
    <!-- Header + ops health strip -->
    <div class="dashboard-hero flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="page-title">Identity overview</h1>
        <p class="page-subtitle text-slate-200">People, workloads, and risk findings across your platforms</p>
      </div>
      <div v-if="can('workers.view')" class="flex flex-wrap items-center gap-3 rounded-lg bg-slate-950/75 px-3 py-2 text-xs text-slate-200">
        <span class="flex items-center gap-1.5">
          <span :class="['w-1.5 h-1.5 rounded-full', stats?.active_workers ? 'bg-green-400' : 'bg-slate-600']" />
          {{ stats?.active_workers ?? 0 }} workers
        </span>
        <span class="flex items-center gap-1.5">
          <span class="w-1.5 h-1.5 rounded-full bg-amber-400" />
          {{ stats?.by_status?.['STARTED'] ?? 0 }} tasks running
        </span>
        <RouterLink to="/settings/workers" class="text-blue-300 hover:text-blue-200">View workers →</RouterLink>
      </div>
    </div>

    <!-- Top stat cards: identity-centric -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
      <StatCard
        label="Total Identities"
        :value="totalIdentities"
        :loading="identityCountsLoading"
        :icon="UsersIcon"
        icon-bg="bg-brand/10"
        icon-color="text-brand-400"
        :sub="connectedPlatforms ? `across ${connectedPlatforms} platforms` : undefined"
      />
      <StatCard
        label="Risk Findings"
        :value="totalFindings"
        :loading="riskLoading"
        :icon="ShieldAlertIcon"
        icon-bg="bg-red-500/10"
        icon-color="text-red-400"
        :sub="criticalAndHigh ? `${criticalAndHigh} critical or high` : 'no critical or high'"
      />
      <StatCard
        label="Graph objects"
        :value="totalNodes"
        :loading="nodeCountsLoading"
        :icon="LayersIcon"
        icon-bg="bg-amber-500/10"
        icon-color="text-amber-400"
        :sub="nodeTypeCount ? `${nodeTypeCount} object types` : undefined"
      />
      <StatCard
        label="Active Rules"
        :value="enabledRules"
        :loading="rulesLoading"
        :icon="GavelIcon"
        icon-bg="bg-slate-700"
        icon-color="text-slate-400"
        :sub="rules ? `${rules.total} total` : undefined"
      />
    </div>

    <!-- Risk distribution + top risky entities -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <!-- Risk distribution donut -->
      <AppCard>
        <div class="flex items-center justify-between mb-4">
          <h3 class="text-sm font-semibold text-slate-200">Risk distribution</h3>
          <RouterLink to="/settings/risk-rules" class="text-xs text-brand-400 hover:text-brand-300">rules →</RouterLink>
        </div>
        <AppSpinner v-if="riskLoading" />
        <div v-else-if="totalFindings === 0" class="py-12 text-center text-sm text-slate-500">
          No findings yet
        </div>
        <div v-else class="flex flex-col gap-5">
          <!-- SVG donut -->
          <svg viewBox="0 0 42 42" class="w-36 h-36 shrink-0 mx-auto" role="img" :aria-label="`${totalFindings.toLocaleString()} findings by severity`">
            <circle cx="21" cy="21" r="15.915" fill="transparent" stroke="#1e293b" stroke-width="6" />
            <circle
              v-for="(seg, i) in donutSegments"
              :key="seg.level"
              cx="21"
              cy="21"
              r="15.915"
              fill="transparent"
              :stroke="seg.color"
              stroke-width="6"
              :stroke-dasharray="`${seg.length} ${100 - seg.length}`"
              :stroke-dashoffset="100 - seg.offset"
              transform="rotate(-90 21 21)"
            />
            <text x="21" y="22" text-anchor="middle" class="fill-slate-100 font-semibold" style="font-size: 7px">
              {{ totalFindings.toLocaleString() }}
            </text>
            <text x="21" y="28" text-anchor="middle" class="fill-slate-500" style="font-size: 3px">findings</text>
          </svg>
          <div class="w-full space-y-3">
            <div v-for="seg in donutSegments" :key="seg.level" class="space-y-1 text-xs">
              <div class="flex items-center gap-2">
                <span class="w-2 h-2 rounded-full" :style="{ backgroundColor: seg.color }" />
                <span class="text-slate-300 capitalize">{{ seg.level }}</span>
                <span class="ml-auto text-slate-200 font-mono tabular-nums">{{ seg.count.toLocaleString() }}</span>
                <span class="w-10 text-right text-slate-400 tabular-nums">{{ Math.round(seg.length) }}%</span>
              </div>
              <div class="h-1.5 rounded-full bg-surface overflow-hidden"><div class="h-full rounded-full" :style="{ width: `${seg.length}%`, backgroundColor: seg.color }" /></div>
            </div>
          </div>
        </div>
      </AppCard>

      <!-- Top risky entities -->
      <AppCard class="lg:col-span-2">
        <div class="flex items-center justify-between mb-4">
          <h3 class="text-sm font-semibold text-slate-200">Top risky identities</h3>
          <div class="flex items-center gap-3"><ExportMenu compact :source="topEntitiesExport" filename="dashboard-top-risky-identities" /><RouterLink to="/identities" class="text-xs text-brand-400 hover:text-brand-300">identities →</RouterLink></div>
        </div>
        <AppSpinner v-if="riskLoading" />
        <ul v-else-if="riskSummary?.top_risky_entities?.length" class="space-y-1">
          <li
            v-for="e in riskSummary.top_risky_entities.slice(0, 7)"
            :key="e.entity_id"
            class="flex items-center justify-between py-1.5 px-2 rounded hover:bg-surface-100"
          >
            <div class="min-w-0 flex items-center gap-3">
              <AppBadge :variant="riskVariant(e.risk_level)" size="sm">{{ e.risk_level }}</AppBadge>
              <div class="min-w-0">
                <EntityLink v-if="entityFromGraph(e.entity_label, { display_name: e.name }, e.entity_id)" :entity="entityFromGraph(e.entity_label, { display_name: e.name }, e.entity_id)!" />
                <span v-else class="text-sm text-slate-200 truncate">{{ e.name }}</span>
                <p class="text-xs text-slate-500 font-mono truncate">{{ e.entity_label }} · {{ e.entity_id }}</p>
              </div>
            </div>
            <span class="text-xs text-slate-400 font-mono shrink-0">{{ e.finding_count }} findings</span>
          </li>
        </ul>
        <div v-else class="py-8 text-center text-sm text-slate-500">No high-risk identities</div>
      </AppCard>
    </div>

    <!-- Identities by platform + node-type breakdown -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <AppCard>
        <div class="flex items-center justify-between mb-4">
          <h3 class="text-sm font-semibold text-slate-200">Identities by platform</h3>
          <div class="flex items-center gap-3"><ExportMenu compact :source="platformExport" filename="dashboard-identities-by-platform" /><RouterLink to="/settings/platforms" class="text-xs text-brand-400 hover:text-brand-300">platforms →</RouterLink></div>
        </div>
        <AppSpinner v-if="identityCountsLoading" />
        <ul v-else-if="identityByPlatform.length" class="space-y-2">
          <li v-for="row in identityByPlatform" :key="row.label" class="space-y-1">
            <div class="flex items-center justify-between text-xs">
              <span class="text-slate-300">{{ row.label }}</span>
              <span class="text-slate-500 font-mono">{{ row.count }}</span>
            </div>
            <div class="h-1.5 bg-surface rounded overflow-hidden">
              <div class="h-full bg-brand" :style="{ width: row.pct + '%' }" />
            </div>
          </li>
        </ul>
        <div v-else class="py-8 text-center text-sm text-slate-500">No identities discovered</div>
      </AppCard>

      <AppCard>
        <div class="flex items-center justify-between mb-4">
          <h3 class="text-sm font-semibold text-slate-200">Graph objects by type</h3>
          <div class="flex items-center gap-3"><ExportMenu compact :source="nodeTypesExport" filename="dashboard-graph-objects-by-type" /><span class="text-xs text-slate-500 font-mono">{{ totalNodes }} total</span></div>
        </div>
        <AppSpinner v-if="nodeCountsLoading" />
        <ul v-else-if="nodesByType.length" class="space-y-2">
          <li v-for="row in nodesByType" :key="row.label" class="space-y-1">
            <div class="flex items-center justify-between text-xs">
              <span class="text-slate-300 font-mono">{{ row.label }}</span>
              <span class="text-slate-500 font-mono">{{ row.count }}</span>
            </div>
            <div class="h-1.5 bg-surface rounded overflow-hidden">
              <div class="h-full bg-amber-400" :style="{ width: row.pct + '%' }" />
            </div>
          </li>
        </ul>
        <div v-else class="py-8 text-center text-sm text-slate-500">No objects yet</div>
      </AppCard>
    </div>

    <!-- Top firing rules + recent findings -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <AppCard>
        <div class="flex items-center justify-between mb-4">
          <h3 class="text-sm font-semibold text-slate-200">Top firing rules</h3>
          <div class="flex items-center gap-3"><ExportMenu compact :source="topRulesExport" filename="dashboard-top-firing-rules" /><RouterLink to="/settings/risk-rules" class="text-xs text-brand-400 hover:text-brand-300">rules →</RouterLink></div>
        </div>
        <AppSpinner v-if="riskLoading" />
        <ul v-else-if="riskSummary?.top_firing_rules?.length" class="space-y-2">
          <li
            v-for="r in riskSummary.top_firing_rules.slice(0, 6)"
            :key="r.rule_name"
            class="flex items-center justify-between py-1.5"
          >
            <div class="min-w-0 flex items-center gap-3">
              <AppBadge :variant="riskVariant(r.risk_level)" size="sm">{{ r.risk_level }}</AppBadge>
              <div class="min-w-0">
                <p class="text-sm text-slate-200 truncate">{{ r.rule_display || r.rule_name }}</p>
                <p class="text-xs text-slate-500 font-mono truncate">{{ r.rule_name }}</p>
              </div>
            </div>
            <span class="text-xs text-slate-400 font-mono shrink-0">{{ r.entity_count }}</span>
          </li>
        </ul>
        <div v-else class="py-8 text-center text-sm text-slate-500">No rules have fired</div>
      </AppCard>

      <AppCard>
        <div class="flex items-center justify-between mb-4">
          <h3 class="text-sm font-semibold text-slate-200">Recent findings</h3>
          <div class="flex items-center gap-3"><ExportMenu compact :source="findingsExport" filename="dashboard-recent-findings" /><span class="text-xs text-slate-500">last 8</span></div>
        </div>
        <AppSpinner v-if="findingsLoading" />
        <ul v-else-if="findings?.length" class="space-y-1">
          <li
            v-for="f in findings.slice(0, 8)"
            :key="f.id"
            class="flex items-center justify-between py-1.5 px-2 rounded hover:bg-surface-100"
          >
            <div class="min-w-0 flex items-center gap-3">
              <AppBadge :variant="riskVariant(f.risk_level)" size="sm">{{ f.risk_level }}</AppBadge>
              <div class="min-w-0">
                <p class="text-sm text-slate-200 truncate">{{ f.rule_name }}</p>
                <p class="text-xs text-slate-500 font-mono truncate">{{ f.entity_label }} · {{ f.entity_id }}</p>
              </div>
            </div>
            <span class="text-xs text-slate-500 shrink-0">{{ formatRelative(f.evaluated_at) }}</span>
          </li>
        </ul>
        <div v-else class="py-8 text-center text-sm text-slate-500">No recent findings</div>
      </AppCard>
    </div>
  </div>
</template>

<script setup lang="ts">
import EntityLink from '@/components/entity/EntityLink.vue'
import { entityFromGraph } from '@/lib/entities'
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { can } from '@/composables/useAccess'
import { UsersIcon, ShieldAlertIcon, LayersIcon, GavelIcon } from 'lucide-vue-next'
import {
  workersApi,
  riskApi,
  riskRulesApi,
  dashboardApi,
} from '@/lib/api'
import { formatRelative } from '@/lib/utils'
import { RISK_COLORS } from '@/lib/risk'
import StatCard from '@/components/ui/StatCard.vue'
import AppCard from '@/components/ui/AppCard.vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import ExportMenu from '@/components/ui/ExportMenu.vue'
import { staticSource } from '@/lib/export'

// ─── Ops strip (minimized) ────────────────────────────────────────────────
const { data: stats } = useQuery({
  queryKey: ['worker-stats'],
  queryFn: workersApi.stats,
  enabled: () => can('workers.view'),
  refetchInterval: 15_000,
})

// ─── Risk summary ─────────────────────────────────────────────────────────
const { data: riskSummary, isLoading: riskLoading } = useQuery({
  queryKey: ['risk-summary'],
  queryFn: riskApi.summary,
  refetchInterval: 30_000,
})

const { data: findings, isLoading: findingsLoading } = useQuery({
  queryKey: ['risk-findings-recent'],
  queryFn: () => riskApi.listFindings({ limit: 20 }),
  refetchInterval: 30_000,
})

const { data: rules, isLoading: rulesLoading } = useQuery({
  queryKey: ['risk-rules'],
  queryFn: () => riskRulesApi.listAll(),
})

const enabledRules = computed(() => rules.value?.items.filter((r) => r.enabled).length ?? 0)

// ─── Identity counts ──────────────────────────────────────────────────────
const { data: identityCounts, isLoading: identityCountsLoading } = useQuery({
  queryKey: ['dashboard-identity-by-platform'],
  queryFn: () => dashboardApi.identitiesByPlatform(),
  refetchInterval: 60_000,
})

const { data: nodeCounts, isLoading: nodeCountsLoading } = useQuery({
  queryKey: ['dashboard-nodes-by-type'],
  queryFn: () => dashboardApi.nodesByType(),
  refetchInterval: 60_000,
})

const identityByPlatform = computed(() => {
  const data = (identityCounts.value ?? []).filter((r) => r.count > 0)
  const max = Math.max(1, ...data.map((d) => d.count))
  return data.map((d) => ({ ...d, pct: Math.round((d.count / max) * 100) }))
})

const nodesByType = computed(() => {
  const data = (nodeCounts.value ?? []).filter((r) => r.count > 0)
  const max = Math.max(1, ...data.map((d) => d.count))
  return data.map((d) => ({ ...d, pct: Math.round((d.count / max) * 100) }))
})

const totalIdentities = computed(() =>
  identityByPlatform.value.reduce((sum, r) => sum + r.count, 0),
)
const connectedPlatforms = computed(() => identityByPlatform.value.length)
const totalNodes = computed(() =>
  nodesByType.value.reduce((sum, r) => sum + r.count, 0),
)
const nodeTypeCount = computed(() => nodesByType.value.length)

// ─── Risk donut ──────────────────────────────────────────────────────────
const RISK_ORDER = ['critical', 'high', 'medium', 'low']

const totalFindings = computed(() => {
  const counts = riskSummary.value?.counts_by_level ?? {}
  return Object.values(counts).reduce((s, n) => s + n, 0)
})

const criticalAndHigh = computed(() => {
  const counts = riskSummary.value?.counts_by_level ?? {}
  return (counts.critical ?? 0) + (counts.high ?? 0)
})

const donutSegments = computed(() => {
  const counts = riskSummary.value?.counts_by_level ?? {}
  const total = totalFindings.value
  if (!total) return []
  let offset = 0
  const segs: { level: string; count: number; length: number; offset: number; color: string }[] = []
  for (const level of RISK_ORDER) {
    const count = counts[level] ?? 0
    if (!count) continue
    const length = (count / total) * 100
    segs.push({ level, count, length, offset, color: RISK_COLORS[level] ?? '#64748b' })
    offset += length
  }
  return segs
})

function riskVariant(level: string): 'danger' | 'warning' | 'info' | 'muted' {
  if (level === 'critical') return 'danger'
  if (level === 'high') return 'warning'
  if (level === 'medium') return 'info'
  return 'muted'
}

// ── Panel exports (full lists behind each panel, not just the visible top-N) ──
const topEntitiesExport = staticSource(() => riskSummary.value?.top_risky_entities ?? [])
const topRulesExport = staticSource(() => riskSummary.value?.top_firing_rules ?? [])
const findingsExport = staticSource(() => findings.value ?? [])
const platformExport = staticSource(() => identityByPlatform.value.map(({ label, count }) => ({ platform: label, count })))
const nodeTypesExport = staticSource(() => nodesByType.value.map(({ label, count }) => ({ type: label, count })))
</script>
