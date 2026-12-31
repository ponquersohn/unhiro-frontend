<template>
  <div class="space-y-4 h-full flex flex-col min-h-0">
    <div class="flex items-center justify-between shrink-0">
      <span class="text-sm text-slate-400">{{ credentials?.total ?? 0 }} credentials</span>
      <AppButton size="sm" @click="showCreate = true">
        <PlusIcon class="w-4 h-4" />
        Add Credential
      </AppButton>
    </div>

    <div class="card !p-0 flex-1 min-h-[400px] overflow-hidden">
      <DataGrid
        export-name="platform-credentials"
        :export-json="redactCredential"
        :column-defs="columnDefs"
        :row-data="credentials?.items ?? []"
        :loading="isLoading"
        :get-row-id="getRowId"
        search-placeholder="Search credentials…"
        empty-message='<span style="color:#64748b">No credentials configured</span>'
      />
    </div>

    <!-- Create credential dialog -->
    <AppDialog v-model="showCreate" title="Add Credential" max-width="lg">
      <div class="space-y-4">
        <AppInput v-model="form.name" label="Name" placeholder="e.g. Contoso Entra ID or corp.example.com" />
        <AppInput v-model="form.description" label="Description (optional)" />

        <label class="control-label block">Type
          <select v-model="form.credential_type" class="input-base mt-1 font-normal"><option value="client_secret">Client ID and secret</option><option value="username_password">Username and password</option><option value="aws_access_key">AWS access key</option><option value="ado_pat">Azure DevOps PAT</option><option value="msi">Managed identity</option><option value="workload_identity">Workload identity</option><option value="token">AskAI · Anthropic key or gateway token</option></select>
        </label>
        <AppInput v-if="!token" v-model="form.id" :label="KINDS[form.credential_type].id" :hint="account ? 'For Active Directory: DOMAIN\\user or user@domain' : undefined" autocomplete="off" />
        <AppInput v-if="aws" v-model="form.token" label="Session token (only for temporary keys)" type="password" autocomplete="off" />
        <AppInput v-if="!federated" v-model="form.secret" :label="KINDS[form.credential_type].secret" type="password" autocomplete="new-password" />
      </div>
      <template #footer>
        <AppButton variant="secondary" @click="showCreate = false">Cancel</AppButton>
        <AppButton :loading="creating" :disabled="!form.name || (!token && form.credential_type !== 'msi' && !form.id) || (!federated && !form.secret.trim())" @click="createCredential">Create</AppButton>
      </template>
    </AppDialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, h, defineComponent, type PropType } from 'vue'
import { useQuery, useMutation, useQueryClient } from '@tanstack/vue-query'
import { PlusIcon, Trash2Icon } from 'lucide-vue-next'
import type { ColDef } from 'ag-grid-community'
import { credentialsApi, type Credential } from '@/lib/api'
import { formatDate } from '@/lib/utils'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import AppInput from '@/components/ui/AppInput.vue'
import DataGrid from '@/components/ui/DataGrid.vue'

// Never let a secret reach an exported file, even if the API stops masking it.
const SECRET_FIELDS = new Set(['client_secret', 'password', 'token', 'private_key','certificate_pem','secret_access_key','session_token'])
function redactCredential(row: Record<string, any>) {
  return Object.fromEntries(Object.entries(row).filter(([k]) => !SECRET_FIELDS.has(k)))
}

const qc = useQueryClient()
const showCreate = ref(false)

const empty = { name: '', description: '', credential_type: 'client_secret', id: '', secret: '', token: '' }
const KINDS: Record<string, { id: string; secret: string }> = {
  client_secret: { id: 'Client ID', secret: 'Client secret' },
  username_password: { id: 'Username', secret: 'Password' },
  aws_access_key: { id: 'Access key ID', secret: 'Secret access key' },
  token: { id: '', secret: 'Anthropic API key or gateway token' },
  ado_pat: { id: '', secret: 'Personal access token' },
  msi: { id: 'Client ID (blank for system-assigned)', secret: '' },
  workload_identity: { id: 'Client ID', secret: '' },
}
const form = reactive({ ...empty })
const token = computed(() => ['token', 'ado_pat'].includes(form.credential_type))
const federated = computed(() => ['msi', 'workload_identity'].includes(form.credential_type))
const account = computed(() => form.credential_type === 'username_password')
const aws = computed(() => form.credential_type === 'aws_access_key')

const { data: credentials, isLoading } = useQuery({
  queryKey: ['credentials'],
  queryFn: () => credentialsApi.list({ page_size: 100 }),
})

const { mutate: doCreate, isPending: creating } = useMutation({
  mutationFn: () => credentialsApi.create({
    name: form.name, description: form.description, credential_type: token.value ? 'token' : form.credential_type, enabled: true,
    ...(federated.value ? { client_id: form.id.trim() || undefined } : token.value ? { token: form.secret.trim(), token_type: form.credential_type === 'ado_pat' ? 'Azure DevOps PAT' : 'Anthropic API key' } : aws.value ? { access_key_id: form.id.trim(), secret_access_key: form.secret.trim(), session_token: form.token.trim() || undefined } : account.value ? { username: form.id, password: form.secret } : { client_id: form.id, client_secret: form.secret }),
  }),
  onSuccess: () => {
    qc.invalidateQueries({ queryKey: ['credentials'] })
    showCreate.value = false
    Object.assign(form, empty)
  },
})

function createCredential() {
  doCreate()
}

const { mutate: doDelete } = useMutation({
  mutationFn: (id: number) => credentialsApi.remove(id),
  onSuccess: () => qc.invalidateQueries({ queryKey: ['credentials'] }),
})

function deleteCredential(c: Credential) {
  if (c.id && confirm(`Delete credential "${c.name}"?`)) doDelete(c.id)
}

const getRowId = (p: { data: Credential }) => String(p.data.id)

const StatusBadge = defineComponent({
  props: { params: { type: Object as PropType<{ value?: boolean }>, required: true } },
  setup(props) {
    return () => {
      const ok = !!props.params.value
      return h(
        'span',
        {
          class: [
            'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
            ok ? 'bg-green-500/20 text-green-400' : 'bg-slate-800 text-slate-500',
          ],
        },
        ok ? 'enabled' : 'disabled',
      )
    }
  },
})

const ActionsCell = defineComponent({
  props: { params: { type: Object as PropType<{ data?: Credential }>, required: true } },
  setup(props) {
    return () =>
      h(
        'button',
        {
          class: 'inline-flex items-center justify-center w-7 h-7 rounded hover:bg-surface-100 text-red-400',
          onClick: (e: Event) => {
            e.stopPropagation()
            const c = props.params.data
            if (c?.id && confirm(`Delete credential "${c.name}"?`)) doDelete(c.id)
          },
        },
        h(Trash2Icon, { class: 'w-3.5 h-3.5' }),
      )
  },
})

const columnDefs: ColDef<Credential>[] = [
  { headerName: 'Name', field: 'name', minWidth: 200, flex: 2, cellClass: 'font-medium text-slate-200' },
  { headerName: 'Client ID, username or key ID', colId: 'client_id', valueGetter: (p) => p.data?.client_id || p.data?.username || p.data?.access_key_id || (p.data?.token_type === 'Anthropic API key' ? 'AskAI · Anthropic' : p.data?.token_type), minWidth: 300, flex: 2, cellClass: 'text-xs font-mono text-slate-400' },
  { headerName: 'Status', field: 'enabled', width: 130, cellRenderer: StatusBadge, filter: 'agTextColumnFilter' },
  {
    headerName: 'Created',
    field: 'created_at',
    width: 160,
    valueFormatter: (p) => (p.value ? formatDate(p.value) : '—'),
    cellClass: 'text-xs text-slate-500',
  },
  { headerName: '', width: 60, cellRenderer: ActionsCell, sortable: false, filter: false, resizable: false },
]
</script>
