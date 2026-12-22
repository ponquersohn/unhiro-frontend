<template>
  <InventoryTable entity-kind="groups" :column-defs="columnDefs" :row-id="(r) => r.object_id" :fetch-page="(p) => groupsApi.list(p)" :fetch-detail="(r) => groupsApi.get(r.object_id, r.source_platform_id)" :detail-title="(r) => r.display_name || r.object_id" search-placeholder="Search groups by name or mail…">
    <template #detail="{ detail }">
      <div v-if="detail" class="space-y-5 text-xs">
        <dl class="space-y-1.5">
          <Field label="Object ID" :value="detail.object_id" mono />
          <Field label="Mail" :value="detail.mail" />
          <Field label="Mail enabled" :value="detail.mail_enabled ? 'yes' : 'no'" />
          <Field label="Security enabled" :value="detail.security_enabled ? 'yes' : 'no'" />
        </dl>
        <Section v-if="detail.owned_apps?.length" :label="`Owns apps (${detail.owned_apps_count ?? detail.owned_apps.length})`">
          <li v-for="a in detail.owned_apps" :key="a.app_id" class="rounded bg-surface px-2.5 py-1.5 flex items-center justify-between gap-2">
            <span class="truncate">{{ a.display_name || a.app_id }}</span>
            <RiskBadge :level="a.risk_level" />
          </li>
        </Section>
        <Attributes :items="detail.attributes" />
      </div>
    </template>
  </InventoryTable>
</template>

<script setup lang="ts">
import type { ColDef } from 'ag-grid-community'
import { groupsApi, type GroupSummary } from '@/lib/api'
import InventoryTable from './InventoryTable.vue'
import RiskBadge from '@/components/ui/RiskBadge.vue'
import { Attributes, Field, Section } from './detail-parts'

const columnDefs: ColDef<GroupSummary>[] = [
  { headerName: 'Group', field: 'display_name', flex: 2, minWidth: 200 },
  { headerName: 'Mail', field: 'mail', flex: 1, minWidth: 180, cellClass: 'text-slate-400' },
  { headerName: 'Object ID', field: 'object_id', flex: 1, minWidth: 180, cellClass: 'font-mono text-slate-500 text-xs' },
  { headerName: 'Direct risk', field: 'direct_risk_level', hide: true, sortable: true, filter: 'agTextColumnFilter', width: 145 },
  { headerName: 'Inherited risk', field: 'inherited_risk_level', hide: true, sortable: true, filter: 'agTextColumnFilter', width: 145 },
  { headerName: 'Exposure risk', field: 'exposure_risk_level', hide: true, sortable: true, filter: 'agTextColumnFilter', width: 145 },
  { headerName: 'Assessment coverage', field: 'risk_coverage', hide: true, sortable: true, filter: 'agTextColumnFilter', width: 145 },
  { headerName: 'Overall risk', field: 'risk_level', hide: true, sortable: true, filter: 'agTextColumnFilter', width: 145 },
]
</script>
