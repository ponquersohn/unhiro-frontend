<template>
  <div class="flex-1 min-h-0 overflow-auto">
    <div class="flex flex-col gap-8 pb-10">
      <div class="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiTile v-for="(icon, key) in primary" :key="key" :label="devOpsSections[key]"
          :value="count(key)" :icon="icon" :to="tab(key)" :alert="warning(key)" />
      </div>
      <div class="grid lg:grid-cols-5 gap-3">
        <OvCard class="lg:col-span-3" title="What needs attention" hint="Risk rules that matched objects in this inventory, worst first.">
          <FindingsList :findings="data.findings" />
        </OvCard>
        <OvCard class="lg:col-span-2" title="Risk by object type" hint="Objects grouped by their highest risk level.">
          <SeverityStrip v-if="riskRows.length" :rows="riskRows" />
          <p v-else class="text-xs text-slate-400">No scored objects in this inventory.</p>
        </OvCard>
      </div>
      <OvSection title="Organizations, policies and pipeline resources" :icon="Workflow"
        :to="{ path: '/reports/cicd-access', query: { platform } }" link-label="CI/CD Access">
        <div class="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3">
          <KpiTile v-for="(icon, key) in resources" :key="key" :label="devOpsSections[key]"
            :value="count(key)" :icon="icon" :to="tab(key)" :alert="warning(key)" />
        </div>
      </OvSection>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Building2, Cable, FolderGit2, GitBranch, ListChecks, Server, SlidersHorizontal, UserRound, UsersRound, Workflow, Monitor } from 'lucide-vue-next'
import type { DevOpsOverview } from '@/lib/api'
import { devOpsSections, useInventorySource } from '@/lib/inventory-source'
import FindingsList from '@/components/overview/FindingsList.vue'
import KpiTile from '@/components/overview/KpiTile.vue'
import OvCard from '@/components/overview/OvCard.vue'
import OvSection from '@/components/overview/OvSection.vue'
import SeverityStrip from '@/components/overview/SeverityStrip.vue'

const props = defineProps<{ data: DevOpsOverview }>()
const platform = useInventorySource()
const tab = (section: string) => ({ path: '/inventory/devops', query: { section, platform: platform.value } })
const primary = { project: FolderGit2, identity: UserRound, group: UsersRound, repository: GitBranch, pipeline: Workflow }
const resources = { organization: Building2, policy: ListChecks, connection: Cable, variables: SlidersHorizontal, environment: Monitor, pool: Server }
const warning = (key: string) => props.data.coverage.some(c => c.warnings.some(w => w.startsWith(key + ' · '))) ? 'Incomplete coverage' : undefined
const count = (key: string) => props.data.counts[key] ?? (warning(key) ? null : 0)
const riskRows = computed(() => Object.entries(props.data.risk).map(([key, counts]) =>
  ({ key, label: devOpsSections[key], counts, to: tab(key) })))
</script>
