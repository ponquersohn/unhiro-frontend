<template>
  <div class="h-full min-h-0 flex flex-col gap-6">
    <div>
      <h1 class="page-title">Platform documentation</h1>
      <p class="page-subtitle">What each platform needs, how to connect it, and what Unhiro checks</p>
    </div>
    <div class="grid flex-1 min-h-0 gap-6 md:grid-cols-[13rem_1fr]">
      <nav class="flex gap-1 overflow-x-auto md:flex-col" aria-label="Platforms">
        <RouterLink v-for="p in documented" :key="p.platform_type" :to="`/docs/platforms/${p.platform_type}`"
          class="rounded-lg px-3 py-2 text-sm whitespace-nowrap transition-colors"
          :class="p.platform_type === current?.platform_type ? 'bg-brand-500/15 text-brand-400 font-medium' : 'text-slate-300 hover:bg-surface-100'">{{ p.display_name }}</RouterLink>
      </nav>
      <div class="min-h-0 overflow-y-auto pr-2">
        <p v-if="isLoading" class="text-sm text-slate-400">Loading…</p>
        <p v-else-if="error" class="text-sm text-red-400" role="alert">{{ apiError(error) }}</p>
        <p v-else-if="!current" class="text-sm text-slate-400">There is no documentation for this platform.</p>
        <article v-else class="max-w-3xl space-y-8 pb-8">
          <header>
            <h2 class="text-lg font-semibold text-slate-100">{{ current.display_name }}</h2>
            <p class="mt-1 text-sm text-slate-400">{{ current.description }}</p>
          </header>
          <PlatformAccess :definition="current" />
          <AskAIMarkdown class="text-sm" :text="current.guide" />
          <section v-if="fields.length" class="space-y-3">
            <h3 class="section-heading">Settings</h3>
            <dl class="space-y-3 text-sm">
              <div v-for="f in fields" :key="f.key">
                <dt class="text-slate-200">{{ f.title }}<span v-if="f.ui?.required" class="text-slate-400"> (required)</span></dt>
                <dd v-if="f.description" class="text-xs text-slate-400">{{ f.description }}</dd>
              </div>
            </dl>
          </section>
          <section v-if="rules?.length" class="space-y-3">
            <h3 class="section-heading">Built-in risk rules</h3>
            <ul class="space-y-3">
              <li v-for="r in rules" :key="r.id" class="text-sm">
                <div class="flex flex-wrap items-center gap-2">
                  <RiskBadge :level="r.risk_level" />
                  <RouterLink :to="entityHref('rules', r.id)" class="text-slate-200 hover:text-brand-400 hover:underline">{{ r.display_name }}</RouterLink>
                  <span v-if="!r.enabled" class="text-xs text-slate-500">Switched off</span>
                </div>
                <p v-if="r.description" class="mt-1 text-xs text-slate-400">{{ r.description }}</p>
              </li>
            </ul>
          </section>
        </article>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { useQuery } from '@tanstack/vue-query'
import { platformsApi, riskRulesApi } from '@/lib/api'
import { entityHref } from '@/lib/entities'
import { settings } from '@/lib/platforms'
import { apiError } from '@/lib/rules'
import { can } from '@/composables/useAccess'
import AskAIMarkdown from '@/components/ai/AskAIMarkdown.vue'
import PlatformAccess from '@/components/platforms/PlatformAccess.vue'
import RiskBadge from '@/components/ui/RiskBadge.vue'

/** Built from the platform catalog and the risk rules, so it always describes this installation. */
const route = useRoute()
const { data: catalog, isLoading, error } = useQuery({ queryKey: ['platform-catalog'], queryFn: platformsApi.catalog, staleTime: Infinity })
const documented = computed(() => Object.values(catalog.value ?? {}).filter((p) => p.guide))
const current = computed(() => route.params.type ? documented.value.find((p) => p.platform_type === route.params.type) : documented.value[0])
const fields = computed(() => settings(current.value).filter((s) => s.title))

const LEVELS = ['critical', 'high', 'medium', 'low']
const { data: all } = useQuery({ queryKey: ['platform-docs-rules'], queryFn: riskRulesApi.listAll, enabled: computed(() => can('risk.rules.view')) })
const rules = computed(() => all.value
  ?.items.filter((r) => r.builtin && r.platform_type === current.value?.platform_type)
  .sort((a, b) => LEVELS.indexOf(a.risk_level) - LEVELS.indexOf(b.risk_level) || a.display_name.localeCompare(b.display_name)))
</script>
