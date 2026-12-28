<template>
  <div class="space-y-5">
    <div v-if="capabilities.length > 1" class="flex flex-wrap gap-1" role="group" aria-label="Which access">
      <button v-for="c in capabilities" :key="c.key" type="button" class="toolbar-action" :aria-pressed="active === c.key" :class="active === c.key && '!text-brand-400 !border-brand-500/60'" @click="chosen = c.key">Who {{ c.title }}</button>
    </div>
    <div v-if="isLoading" class="card p-10"><AppSpinner /></div>
    <div v-else-if="error" class="card p-10 text-center text-sm text-amber-300" role="alert">Could not work out access. <button class="underline" @click="refetch()">Try again</button></div>
    <template v-else-if="data">
      <p v-if="!data.limits_known" class="rounded-lg border border-slate-700/60 bg-surface-50 px-4 py-3 text-xs text-slate-300">
        The policies of the organization (SCPs) could not be read. They can only take access away, so some of what is listed may not work in practice.
      </p>

      <template v-if="data.view === 'who_can'">
        <section class="card p-5">
          <h2 class="mb-4 flex items-center gap-2 text-sm font-medium text-slate-200">Who {{ data.title }}<span class="ml-auto text-xs text-slate-500">{{ data.total.toLocaleString() }}{{ data.limited ? '+' : '' }}</span></h2>
          <AwsEntries :entries="data.entries" :platform-id="platformId" empty="No user or role that Unhiro read has this access." />
          <p v-if="data.limited" class="mt-3 text-xs text-amber-300">Only the first {{ data.entries.length }} are shown.</p>
        </section>
        <section v-if="data.openings.length" class="card p-5">
          <h2 class="mb-4 flex items-center gap-2 text-sm font-medium text-slate-200">Also named in the resource's own policy</h2>
          <Openings :items="data.openings" />
        </section>
        <section v-if="data.trusted.length" class="card p-5">
          <h2 class="mb-4 flex items-center gap-2 text-sm font-medium text-slate-200">Who can use the roles above</h2>
          <p class="mb-3 text-xs text-slate-400">Services, federated sign-in and other accounts that these roles trust. Users and roles that can become one of them are in the first list.</p>
          <Openings :items="data.trusted" />
        </section>
      </template>

      <template v-else>
        <section class="card p-5">
          <h2 class="mb-4 flex items-center gap-2 text-sm font-medium text-slate-200">Resources it can use<span class="ml-auto text-xs text-slate-500">{{ data.resources_total.toLocaleString() }}</span></h2>
          <AwsEntries :entries="data.resources" :platform-id="platformId" empty="None of the resources Unhiro reads." />
          <p v-if="data.resources_total > data.resources.length" class="mt-3 text-xs text-amber-300">Only the first {{ data.resources.length }} are shown.</p>
        </section>
        <section class="card p-5">
          <h2 class="mb-4 flex items-center gap-2 text-sm font-medium text-slate-200">Roles it can become<span class="ml-auto text-xs text-slate-500">{{ data.roles_total.toLocaleString() }}</span></h2>
          <p class="mb-3 text-xs text-slate-400">It can then do everything that role can. Open the role to see what that is.</p>
          <AwsEntries :entries="data.roles" :platform-id="platformId" empty="None." />
          <p v-if="data.roles_total > data.roles.length" class="mt-3 text-xs text-amber-300">Only the first {{ data.roles.length }} are shown.</p>
        </section>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, ref, type PropType } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { awsApi, type AwsOpening } from '@/lib/api'
import AppSpinner from '@/components/ui/AppSpinner.vue'
import AwsEntries from './AwsEntries.vue'

const props = defineProps<{ id: string; platformId: number; type: string }>()
const { data: types } = useQuery({ queryKey: ['aws-types'], queryFn: awsApi.types, staleTime: Infinity })
const capabilities = computed(() => types.value?.find((t) => t.key === props.type)?.capabilities ?? [])
const chosen = ref('')
const active = computed(() => chosen.value || capabilities.value[0]?.key)
const { data, isLoading, error, refetch } = useQuery({
  queryKey: computed(() => ['aws-access', props.platformId, props.id, chosen.value]),
  queryFn: () => awsApi.access(props.id, props.platformId, chosen.value || undefined),
  staleTime: 60_000,
})

const KIND: Record<string, string> = {
  anyone: 'Every AWS account', service: 'AWS service', account: 'AWS account', deleted: 'Deleted user or role',
  'web identity': 'Web identity', 'identity provider': 'Identity provider', 'role session': 'Role session', role: 'Role', user: 'User',
}
const conditions = (o: AwsOpening) => o.unconditional ? 'No condition'
  : 'Only if ' + [...new Set(o.conditions.flatMap((c) => Object.values(c)).flatMap((block) => Object.keys(block as object)))].join(', ') + ' match'
const Openings = defineComponent({
  props: { items: { type: Array as PropType<AwsOpening[]>, required: true } },
  setup: (p) => () => h('ul', { class: 'divide-y divide-slate-700/40 text-xs' }, p.items.map((o) =>
    h('li', { key: o.arn + (o.role?.arn ?? ''), class: 'py-2.5 flex flex-wrap items-baseline gap-x-3 gap-y-1' }, [
      h('span', { class: 'text-slate-200 break-all' }, o.account_name || o.name),
      h('span', { class: 'text-slate-500' }, KIND[o.principal_kind] ?? o.principal_kind),
      o.external_account_id && o.same_organization === false ? h('span', { class: 'text-amber-300' }, 'Not known to be in this organization') : null,
      o.role ? h('span', { class: 'text-slate-400' }, `can use ${o.role.name}`) : null,
      h('span', { class: ['sm:ml-auto', o.unconditional ? 'text-slate-500' : 'text-slate-400'] }, conditions(o)),
    ]))),
})
</script>
