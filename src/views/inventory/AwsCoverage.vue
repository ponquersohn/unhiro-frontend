<template>
  <div class="h-full overflow-auto space-y-4 pb-10">
    <label v-if="awsPlatforms.length > 1 && !source" class="flex items-center gap-2 text-xs text-slate-400">Platform
      <select v-model="picked" class="input-base !w-auto !py-1.5 !text-xs"><option v-for="p in awsPlatforms" :key="p.id" :value="p.id">{{ p.display_name }}</option></select>
    </label>
    <AppSpinner v-if="isLoading" />
    <p v-else-if="error" class="text-sm text-amber-300" role="alert">Could not load coverage.</p>
    <template v-else-if="data">
      <p class="text-sm text-slate-300">
        <template v-if="!data.accounts">Nothing was read yet.</template>
        <template v-else>{{ data.accounts.toLocaleString() }} {{ data.accounts === 1 ? 'account' : 'accounts' }}, {{ (data.totals.Available ?? 0).toLocaleString() }} of {{ total.toLocaleString() }} parts read completely.</template>
        <span v-if="data.state === 'Running'" class="text-amber-300"> A read is running or was interrupted; the next one continues it.</span>
        <span v-if="data.updated_at" class="text-slate-500"> Last read started {{ formatRelative(data.updated_at) }}.</span>
      </p>
      <p v-if="data.accounts && !data.problems.length" class="card p-6 text-sm text-slate-300">Everything was read.</p>
      <article v-for="p in data.problems" :key="p.state + p.dataset + p.missing" class="card p-4 text-sm">
        <h3 class="text-slate-100">{{ title(p) }}</h3>
        <p class="mt-1 text-xs text-slate-400">{{ advice(p) }}</p>
        <details class="mt-2 text-xs text-slate-400"><summary class="cursor-pointer">{{ p.account_count.toLocaleString() }} {{ p.account_count === 1 ? 'account' : 'accounts' }}, {{ p.regions.join(', ') }}</summary>
          <p class="mt-1 font-mono break-words">{{ p.accounts.join(', ') }}{{ p.account_count > p.accounts.length ? ' …' : '' }}</p>
        </details>
      </article>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuery } from '@tanstack/vue-query'
import { awsApi, type AwsCoverage } from '@/lib/api'
import { useAwsSections, useInventoryPlatforms, useInventorySource } from '@/lib/inventory-source'
import { formatRelative } from '@/lib/utils'
import AppSpinner from '@/components/ui/AppSpinner.vue'

const { awsPlatforms } = useInventoryPlatforms()
const { types } = useAwsSections()
const source = useInventorySource()
const picked = ref<number>()
const platform = computed(() => source.value ?? picked.value ?? awsPlatforms.value[0]?.id)
const { data, isLoading, error } = useQuery({
  queryKey: computed(() => ['aws-coverage', platform.value]), queryFn: () => awsApi.coverage(platform.value!), enabled: computed(() => !!platform.value),
})
const total = computed(() => Object.values(data.value?.totals ?? {}).reduce((sum, n) => sum + n, 0))

type Problem = AwsCoverage['problems'][number]
const DATASETS: Record<string, string> = { account: 'Account', iam: 'Users, roles and policies', credentials: 'Passwords and access keys', providers: 'Identity providers' }
const name = (p: Problem) => DATASETS[p.dataset] ?? types.value?.find((t) => t.key === p.dataset)?.title ?? p.dataset
function title(p: Problem) {
  if (p.state === 'Left') return `${name(p)}: no longer among the accounts to read`
  if (p.dataset === 'account' && p.state !== 'Partial') return 'Account could not be opened'
  return `${name(p)}: ${p.state === 'Denied' ? 'not allowed' : p.state === 'Partial' ? 'read, with gaps' : 'failed'}`
}
function advice(p: Problem) {
  if (p.state === 'Left') return 'What was read before is kept and marked as no longer present.'
  if (p.missing === 'sts:AssumeRole') return 'The role is missing in the account, does not trust the access key’s user, or expects another external ID.'
  if (p.state === 'Failed') return `AWS answered: ${p.missing}. What was read before is kept. The next read tries again.`
  return `Allow ${p.missing}.` + (p.refused ? ` ${p.refused.toLocaleString()} objects are affected.` : ' What was read before is kept.')
}
</script>
