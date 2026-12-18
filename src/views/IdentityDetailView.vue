<template>
  <div class="h-full min-h-0 flex flex-col gap-4">
    <!-- Top bar -->
    <div class="flex items-center gap-3 shrink-0">
      <AppButton variant="secondary" size="sm" @click="goBack">
        <ArrowLeftIcon class="w-3.5 h-3.5" />
        Back
      </AppButton>
      <RouterLink
        :to="{ name: 'identities' }"
        class="text-sm text-slate-500 hover:text-slate-300"
      >
        Identities
      </RouterLink>
      <ChevronRightIcon class="w-3.5 h-3.5 text-slate-600" />
      <span class="text-sm text-slate-300 truncate">{{ row?.display_name || entityId }}</span>
    </div>

    <!-- Loading / not-found -->
    <div v-if="loading && !row" class="flex-1 grid place-items-center">
      <AppSpinner />
    </div>
    <div v-else-if="!row" class="flex-1 grid place-items-center">
      <div class="text-center">
        <p class="text-slate-400">Identity not found.</p>
        <p class="text-xs text-slate-600 font-mono mt-1">{{ kind }} · {{ entityId }}</p>
      </div>
    </div>

    <!-- Detail -->
    <div v-else class="flex-1 min-h-0 overflow-y-auto pr-1">
      <!-- Header banner (spans the full width) -->
      <div class="card p-5 mb-5">
        <div class="flex items-start justify-between gap-4">
          <div class="flex items-start gap-4 min-w-0 flex-1">
            <div
              class="w-12 h-12 rounded-xl flex items-center justify-center shrink-0"
              :class="row.kind === 'workload' ? 'bg-purple-500/15' : 'bg-brand/10'"
            >
              <component
                :is="row.kind === 'workload' ? BoxIcon : UserIcon"
                class="w-6 h-6"
                :class="row.kind === 'workload' ? 'text-purple-300' : 'text-brand-400'"
              />
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-2 mb-1.5 flex-wrap">
                <span
                  :class="[
                    'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
                    kindBadgeClass(row.kind),
                  ]"
                >
                  {{ kindLabel(row.kind) }}
                </span>
                <AppBadge :variant="riskVariant(row.risk_level)" size="sm">
                  {{ row.risk_level || 'unscored' }}
                </AppBadge>
                <span class="text-xs text-slate-500 font-mono">score {{ row.risk_score ?? 0 }}</span>
              </div>
              <h1 class="text-2xl font-semibold text-slate-100 break-words" :title="row.display_name || row.id">
                {{ row.display_name || row.id }}
              </h1>
              <p class="text-xs text-slate-500 font-mono break-all mt-1" :title="row.id">{{ row.id }}</p>
            </div>
          </div>
          <div class="flex items-center gap-2 shrink-0">
            <RouterLink :to="exploreLocation('personas', row.id)" class="btn-secondary inline-flex items-center gap-1.5 !px-3 !py-1.5 text-xs">
              <NetworkIcon class="w-3.5 h-3.5" />
              Graph
            </RouterLink>
          </div>
        </div>

        <!-- Quick stats strip -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
          <div class="rounded-lg bg-surface px-3 py-2">
            <p class="text-xs text-slate-500">Findings</p>
            <p class="text-lg font-semibold text-slate-100">{{ row.findings?.length ?? 0 }}</p>
          </div>
          <div class="rounded-lg bg-surface px-3 py-2">
            <p class="text-xs text-slate-500">{{ row.kind === 'person' ? 'Accounts' : 'Service principals' }}</p>
            <p class="text-lg font-semibold text-slate-100">{{ row.details?.linked_sps?.length ?? 0 }}</p>
          </div>
          <div class="rounded-lg bg-surface px-3 py-2">
            <p class="text-xs text-slate-500">Permissions</p>
            <p class="text-lg font-semibold text-slate-100">{{ row.details?.permissions?.length ?? 0 }}</p>
          </div>
          <div class="rounded-lg bg-surface px-3 py-2">
            <p class="text-xs text-slate-500">Linked identities</p>
            <p class="text-lg font-semibold text-slate-100">{{ row.personas?.length ?? 0 }}</p>
          </div>
        </div>
      </div>

      <!-- Body (masonry of section cards) -->
      <IdentityDetailContent
        :row="row"
        layout="page"
        :findings-loading="findingsLoading"
        :details-loading="detailsLoading"
      />
    </div>

  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeftIcon, ChevronRightIcon, NetworkIcon, UserIcon, BoxIcon } from 'lucide-vue-next'
import {
  identitiesApi,
  riskApi,
  type IdentityKind as ApiIdentityKind,
  type RiskFinding,
} from '@/lib/api'
import {
  rowFromSummary,
  loadDetails,
  kindLabel,
  kindBadgeClass,
  type IdentityKind,
  type IdentityRow,
} from '@/lib/identity'
import { riskVariant } from '@/lib/risk'
import AppButton from '@/components/ui/AppButton.vue'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import IdentityDetailContent from '@/components/identity/IdentityDetailContent.vue'
import { exploreLocation } from '@/lib/entities'

const route = useRoute()
const router = useRouter()

const kind = computed(() => route.params.kind as IdentityKind)
const entityId = computed(() => route.params.id as string)

const row = ref<IdentityRow | null>(null)
const loading = ref(false)
const findingsLoading = ref(false)
const detailsLoading = ref(false)

function goBack() {
  if (window.history.length > 1) router.back()
  else router.push({ name: 'identities' })
}

// Resolve the Persona summary from the list endpoint (it searches on `p.id`),
// then hydrate with the detail payload + findings — same data the drawer shows.
async function load() {
  const k = kind.value
  const id = entityId.value
  if (!k || !id) return
  loading.value = true
  row.value = null
  try {
    const result = await identitiesApi.list({
      kinds: [k as ApiIdentityKind],
      search: id.toLowerCase(),
      limit: 50,
    })
    const match = result.items.find((s) => s.id === id) ?? null
    if (!match) {
      row.value = null
      return
    }
    const base = rowFromSummary(match)
    row.value = base

    findingsLoading.value = true
    detailsLoading.value = true
    const personaIds = (base.personas ?? []).map((p) => p.id).filter(Boolean)
    const ids = Array.from(new Set([id, ...personaIds]))
    const [findingsLists, details] = await Promise.all([
      Promise.all(ids.map((eid) => riskApi.entityFindings(eid).catch(() => [] as RiskFinding[]))),
      loadDetails(k, id).catch(() => null),
    ])
    const merged = new Map<string, RiskFinding>()
    for (const list of findingsLists) for (const f of list) merged.set(f.id, f)
    // Guard against a route change mid-flight.
    if (row.value && row.value.id === id) {
      row.value.findings = Array.from(merged.values())
      if (details) row.value.details = details
    }
  } catch {
    row.value = null
  } finally {
    loading.value = false
    findingsLoading.value = false
    detailsLoading.value = false
  }
}

watch([kind, entityId], load, { immediate: true })

watch(
  () => row.value?.display_name,
  (name) => {
    document.title = name ? `${name} — Unhiro` : 'Identity — Unhiro'
  },
)
</script>
