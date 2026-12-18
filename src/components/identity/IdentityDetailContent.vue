<template>
  <div :class="rootClass">
    <!-- Properties (entity-specific) -->
    <section>
      <h4 class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Properties</h4>
      <dl class="space-y-1.5 text-xs">
        <div v-for="prop in displayedProps" :key="prop.label" class="flex items-baseline justify-between gap-3">
          <dt class="text-slate-500 shrink-0">{{ prop.label }}</dt>
          <dd class="font-mono text-slate-300 truncate text-right" :title="String(prop.value)">
            <span v-if="prop.kind === 'bool'" :class="prop.value ? 'text-green-400' : 'text-slate-500'">
              {{ prop.value ? 'yes' : 'no' }}
            </span>
            <span v-else>{{ prop.value }}</span>
          </dd>
        </div>
      </dl>
    </section>

    <!-- App registration (the definition arm) — workloads only -->
    <section v-if="registration">
      <h4 class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">App registration</h4>
      <div class="rounded-md bg-surface px-3 py-2 space-y-1.5 text-xs">
        <p class="text-sm text-slate-200 truncate">{{ registration.display_name || registration.app_id }}</p>
        <dl class="space-y-1">
          <div v-if="registration.sign_in_audience" class="flex justify-between gap-3">
            <dt class="text-slate-500">Audience</dt>
            <dd class="font-mono text-slate-300 truncate text-right">{{ registration.sign_in_audience }}</dd>
          </div>
          <div v-if="registration.publisher_domain" class="flex justify-between gap-3">
            <dt class="text-slate-500">Publisher</dt>
            <dd class="font-mono text-slate-300 truncate text-right">{{ registration.publisher_domain }}</dd>
          </div>
          <div v-if="registration.home_tenant_id" class="flex justify-between gap-3">
            <dt class="text-slate-500">Home tenant</dt>
            <dd class="font-mono text-slate-300 truncate text-right">{{ registration.home_tenant_id }}</dd>
          </div>
        </dl>
      </div>
    </section>

    <!-- Per-tenant Service Principals (the instance arm) -->
    <section v-if="row.details?.linked_sps?.length">
      <h4 class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
        {{ row.kind === 'person' ? 'Accounts' : 'Service principals' }}
        <span class="font-mono text-slate-600">{{ row.details.linked_sps.length }}</span>
      </h4>
      <ul class="space-y-1.5">
        <li v-for="sp in row.details.linked_sps" :key="sp.object_id" class="rounded-md bg-surface px-3 py-2">
          <div class="flex items-center justify-between gap-2">
            <p class="text-sm text-slate-200 truncate flex-1">{{ sp.display_name }}</p>
            <a
              v-if="accountPortalUrl(row.kind, sp, registration?.app_id)"
              :href="accountPortalUrl(row.kind, sp, registration?.app_id) ?? undefined"
              target="_blank"
              rel="noopener noreferrer"
              title="Open in Azure portal"
              class="shrink-0 text-slate-500 hover:text-sky-300"
            ><CloudIcon class="w-3.5 h-3.5" /></a>
            <span
              v-if="sp.account_enabled === false"
              class="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-slate-800 text-slate-500"
            >disabled</span>
          </div>
          <p class="text-xs text-slate-500 font-mono truncate">{{ sp.object_id }}</p>
          <p v-if="sp.service_principal_type" class="text-xs text-slate-500 mt-0.5">{{ sp.service_principal_type }}</p>
        </li>
      </ul>
    </section>

    <!-- Owners -->
    <section v-if="row.details?.owners?.length">
      <h4 class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
        Owners <span class="font-mono text-slate-600">{{ row.details.owners.length }}</span>
      </h4>
      <ul class="space-y-1.5">
        <li v-for="o in row.details.owners" :key="o.id" class="rounded-md bg-surface px-3 py-2 flex items-center gap-2.5">
          <div class="w-7 h-7 rounded-md bg-brand/10 flex items-center justify-center shrink-0">
            <UserIcon class="w-3.5 h-3.5 text-brand-400" />
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-sm text-slate-200 truncate">{{ o.display_name || o.upn || o.id }}</p>
            <p v-if="o.upn" class="text-xs text-slate-500 font-mono truncate">{{ o.upn }}</p>
          </div>
        </li>
      </ul>
    </section>

    <!-- Secrets (with expiry warnings) -->
    <section v-if="row.details?.secrets?.length">
      <h4 class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
        Client secrets <span class="font-mono text-slate-600">{{ row.details.secrets.length }}</span>
      </h4>
      <ul class="space-y-1.5">
        <li v-for="s in row.details.secrets" :key="s.key_id" class="rounded-md bg-surface px-3 py-2">
          <div class="flex items-center justify-between gap-2 mb-0.5">
            <span class="text-sm text-slate-200 truncate">{{ s.display_name || s.hint || s.key_id }}</span>
            <span :class="['text-xs font-mono', expiryClass(s.end_datetime)]">{{ expiryLabel(s.end_datetime) }}</span>
          </div>
          <p class="text-xs text-slate-500 font-mono truncate">{{ s.key_id }}</p>
        </li>
      </ul>
    </section>

    <!-- Certificates -->
    <section v-if="row.details?.certificates?.length">
      <h4 class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
        Certificates <span class="font-mono text-slate-600">{{ row.details.certificates.length }}</span>
      </h4>
      <ul class="space-y-1.5">
        <li v-for="c in row.details.certificates" :key="c.key_id" class="rounded-md bg-surface px-3 py-2">
          <div class="flex items-center justify-between gap-2 mb-0.5">
            <span class="text-sm text-slate-200 truncate">{{ c.display_name || c.key_id }}</span>
            <span :class="['text-xs font-mono', expiryClass(c.end_datetime)]">{{ expiryLabel(c.end_datetime) }}</span>
          </div>
          <p class="text-xs text-slate-500 font-mono truncate">{{ c.key_id }}</p>
        </li>
      </ul>
    </section>

    <!-- Granted permissions (realized on the service principal) -->
    <section v-if="granted.length">
      <h4 class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
        Granted permissions
        <span class="font-mono text-slate-600">{{ granted.length }}</span>
        <span class="text-xs text-slate-600 normal-case font-normal">· realized on the service principal</span>
      </h4>
      <ul class="space-y-1.5">
        <li v-for="p in granted" :key="p.id" class="rounded-md bg-surface px-3 py-2">
          <div class="flex items-center justify-between gap-2">
            <p class="text-sm text-slate-200 font-mono truncate flex-1">{{ p.api_name }} · {{ p.name }}</p>
            <AppBadge v-if="p.risk_level" :variant="riskVariant(p.risk_level)" size="sm">{{ p.risk_level }}</AppBadge>
          </div>
          <span class="text-xs text-slate-500">{{ p.permission_type }}</span>
        </li>
      </ul>
    </section>

    <!-- Requested permissions (declared on the app registration). Ones
         requested but not granted are dormant attack surface. -->
    <section v-if="requested.length">
      <h4 class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
        Requested permissions
        <span class="font-mono text-slate-600">{{ requested.length }}</span>
        <span class="text-xs text-slate-600 normal-case font-normal">· declared on the app registration</span>
      </h4>
      <ul class="space-y-1.5">
        <li
          v-for="p in requested"
          :key="p.id"
          :class="['rounded-md px-3 py-2', p.granted ? 'bg-surface' : 'bg-amber-500/5 border border-amber-500/20']"
        >
          <div class="flex items-center justify-between gap-2">
            <p class="text-sm text-slate-200 font-mono truncate flex-1">{{ p.api_name }} · {{ p.name }}</p>
            <AppBadge v-if="p.risk_level" :variant="riskVariant(p.risk_level)" size="sm">{{ p.risk_level }}</AppBadge>
          </div>
          <div class="flex items-center gap-2 mt-0.5">
            <span class="text-xs text-slate-500">{{ p.permission_type }}</span>
            <span v-if="p.granted" class="text-xs text-green-400">· granted</span>
            <span v-else class="text-xs text-amber-400">· dormant (not granted)</span>
          </div>
        </li>
      </ul>
    </section>

    <!-- Linked identities (the Persona's HAS_IDENTITY children) -->
    <section v-if="row.personas?.length">
      <h4 class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
        Linked identities <span class="font-mono text-slate-600">{{ row.personas.length }}</span>
      </h4>
      <ul class="space-y-1.5">
        <li v-for="(p, i) in row.personas" :key="i" class="rounded-md bg-surface px-3 py-2 flex items-center gap-2.5">
          <div class="w-7 h-7 rounded-md bg-brand/10 flex items-center justify-center shrink-0">
            <UserIcon class="w-3.5 h-3.5 text-brand-400" />
          </div>
          <div class="min-w-0 flex-1">
            <p class="text-sm text-slate-200 truncate">{{ p.display_name || p.upn || p.id }}</p>
            <p class="text-xs text-slate-500 font-mono truncate">{{ p.label }}</p>
          </div>
        </li>
      </ul>
    </section>

    <!-- Findings -->
    <section>
      <h4 class="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
        Findings
        <span class="font-mono text-slate-600">{{ row.findings?.length ?? 0 }}</span>
      </h4>
      <AppSpinner v-if="findingsLoading" />
      <ul v-else-if="row.findings?.length" class="space-y-1.5">
        <li v-for="f in row.findings" :key="f.id" class="rounded-md bg-surface px-3 py-2">
          <div class="flex items-center justify-between mb-0.5">
            <AppBadge :variant="riskVariant(f.risk_level)" size="sm">{{ f.risk_level }}</AppBadge>
            <span class="text-xs text-slate-500 font-mono">+{{ f.score }}</span>
          </div>
          <p class="text-sm text-slate-200">{{ f.rule_name }}</p>
          <p v-if="f.evaluated_at" class="text-xs text-slate-500 mt-0.5">{{ formatRelative(f.evaluated_at) }}</p>
        </li>
      </ul>
      <p v-else class="text-sm text-slate-500">No risk findings</p>
    </section>

    <AppSpinner v-if="detailsLoading" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { UserIcon, CloudIcon } from 'lucide-vue-next'
import { accountPortalUrl } from '@/lib/azure-portal'
import { formatRelative } from '@/lib/utils'
import { riskVariant } from '@/lib/risk'
import { expiryLabel, expiryClass } from '@/lib/expiry'
import {
  displayedPropsFor,
  grantedPermissions,
  requestedPermissions,
  type IdentityRow,
} from '@/lib/identity'
import AppBadge from '@/components/ui/AppBadge.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'

const props = withDefaults(
  defineProps<{
    row: IdentityRow
    findingsLoading?: boolean
    detailsLoading?: boolean
    // 'drawer' — narrow single column (default, used by the inline panel).
    // 'page'   — masonry of cards that fills a wide dedicated page.
    layout?: 'drawer' | 'page'
  }>(),
  { layout: 'drawer' },
)

// In page mode each <section> becomes a self-contained card and they flow into
// a responsive multi-column masonry, so the page fills the width instead of
// rendering as one cramped strip. Drawer mode keeps the simple stacked column.
const rootClass = computed(() =>
  props.layout === 'page'
    ? 'columns-1 lg:columns-2 2xl:columns-3 gap-5 [&>section]:break-inside-avoid [&>section]:mb-5 [&>section]:bg-surface-50 [&>section]:border [&>section]:border-slate-700/60 [&>section]:rounded-xl [&>section]:p-4'
    : 'space-y-5',
)

const displayedProps = computed(() => displayedPropsFor(props.row))
const registration = computed(() => props.row.details?.registration ?? null)
const granted = computed(() => grantedPermissions(props.row))
const requested = computed(() => requestedPermissions(props.row))
</script>
