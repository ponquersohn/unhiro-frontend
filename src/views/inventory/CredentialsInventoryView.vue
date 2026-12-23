<template>
  <InventoryTable entity-kind="credentials" :column-defs="columnDefs" :row-id="(r) => r.key_id" :fetch-page="fetchPage" :fetch-detail="(r) => entraCredentialsApi.get(r.key_id)" :detail-title="(r) => r.display_name || r.key_id" search-placeholder="Search credentials…" :filters="{ expiration_status: expirationFilter }">
    <template #toolbar>
      <select v-model="expirationFilter" aria-label="Credential expiration" class="bg-surface-50 border border-slate-700/60 rounded-lg text-xs text-slate-200 px-2 py-1.5">
        <option value="all">All expiry states</option><option value="active">Active</option><option value="expiring_soon">Expiring soon</option><option value="expired">Expired</option>
      </select>
    </template>
    <template #detail="{ detail }">
      <dl v-if="detail" class="space-y-1.5 text-xs">
        <Field label="Type" :value="detail.credential_type" />
        <Field label="Key ID" :value="detail.key_id" mono />
        <Field label="App" :value="detail.app_display_name" />
        <Field label="Expires" :value="expiryLabel(detail.end_datetime)" />
        <Field label="Thumbprint" :value="detail.thumbprint" mono />
        <Field label="Hint" :value="detail.hint" />
      </dl>
    </template>
  </InventoryTable>
</template>

<script setup lang="ts">
import { h, defineComponent, type PropType } from 'vue'
import { useQueryParam } from '@/lib/grid-url'
import type { ColDef } from 'ag-grid-community'
import { entraCredentialsApi, type CredentialRef, type PaginatedResponse } from '@/lib/api'
import { expiryLabel, expiryClass } from '@/lib/expiry'
import InventoryTable from './InventoryTable.vue'
import { Field } from './detail-parts'

const expirationFilter = useQueryParam('expiration', 'all', ['all', 'active', 'expiring_soon', 'expired'] as const)

function fetchPage(params: { page: number; page_size: number; search?: string; expiration_status?: string }): Promise<PaginatedResponse<CredentialRef>> {
  return entraCredentialsApi.list(params as Parameters<typeof entraCredentialsApi.list>[0])
}

const ExpiryCell = defineComponent({
  props: { params: { type: Object as PropType<{ data?: CredentialRef }>, required: true } },
  setup(p) {
    return () => {
      const d = p.params.data
      if (!d) return null
      return h('span', { class: ['font-mono text-xs', expiryClass(d.end_datetime)] }, expiryLabel(d.end_datetime))
    }
  },
})

const columnDefs: ColDef<CredentialRef>[] = [
  {
    headerName: 'Credential',
    field: 'display_name',
    flex: 2,
    minWidth: 200,
    cellRenderer: defineComponent({
      props: { params: { type: Object as PropType<{ data?: CredentialRef }>, required: true } },
      setup(p) {
        return () => {
          const d = p.params.data
          if (!d) return null
          return h('div', { class: 'flex flex-col leading-tight py-1' }, [
            h('span', { class: 'text-sm text-slate-200 truncate' }, d.display_name || d.key_id),
            h('span', { class: 'text-xs text-slate-500 font-mono truncate' }, d.key_id),
          ])
        }
      },
    }),
  },
  { headerName: 'Type', field: 'credential_type', width: 130 },
  { headerName: 'App', field: 'app_display_name', flex: 1, minWidth: 160, cellClass: 'text-slate-400' },
  { headerName: 'Expiry', field: 'end_datetime', width: 160, cellRenderer: ExpiryCell },
]
</script>
