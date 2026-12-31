<template>
  <AppDialog v-model="open" :title="`Test: ${name}`" max-width="2xl">
    <div class="space-y-4">
      <p class="text-xs leading-relaxed text-slate-400">
        A test runs this rule right now on the data already collected, and shows what it would flag{{ unsaved ? ' with your unsaved changes' : '' }}.
        Nothing is saved: matches and risk scores stay as they are until the next evaluation.
      </p>
      <div v-if="running" class="text-center">
        <AppSpinner />
        <p class="text-xs text-slate-500">This can take up to a minute for rules that follow Azure access.</p>
      </div>
      <p v-else-if="error" class="text-sm text-red-300 break-words">The test failed. {{ error }}</p>
      <template v-else-if="result">
        <p class="text-sm font-medium text-slate-200">
          {{ result.matches === 0 ? 'It would flag nothing.' : result.matches >= LIMIT ? `It would flag ${LIMIT} objects or more. Here are the first ${LIMIT}.` : `It would flag ${result.matches} ${result.matches === 1 ? 'object' : 'objects'}.` }}
        </p>
        <ul v-if="result.sample.length" class="max-h-72 overflow-y-auto rounded-lg bg-surface divide-y divide-slate-700/40 text-xs">
          <li v-for="(item, i) in result.sample" :key="i" class="px-3 py-2 grid grid-cols-2 gap-4 items-baseline">
            <EntityLink v-if="item.entity" :entity="item.entity" icon />
            <span v-else class="truncate text-slate-200">{{ item.name }}</span>
            <span class="truncate text-slate-400" :title="item.reason">{{ item.reason }}</span>
          </li>
        </ul>
      </template>
    </div>
    <template #footer>
      <AppButton variant="secondary" @click="open = false">Close</AppButton>
    </template>
  </AppDialog>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { riskRulesApi, type RiskRule, type RiskRuleTestResult } from '@/lib/api'
import { apiError } from '@/lib/rules'
import AppButton from '@/components/ui/AppButton.vue'
import AppDialog from '@/components/ui/AppDialog.vue'
import EntityLink from '@/components/entity/EntityLink.vue'
import AppSpinner from '@/components/ui/AppSpinner.vue'

const LIMIT = 20 // The backend returns at most this many rows.
const open = ref(false)
const running = ref(false)
const name = ref('')
const unsaved = ref(false)
const error = ref('')
const result = ref<RiskRuleTestResult | null>(null)

let version = 0
async function run(rule: Pick<RiskRule, 'id' | 'display_name'>, draft?: { platform_type?: string; entity_type?: string; condition_query?: string; condition_params?: Record<string, unknown> }) {
  const request = ++version
  name.value = rule.display_name
  unsaved.value = !!draft
  result.value = null
  error.value = ''
  running.value = open.value = true
  try {
    const data = await riskRulesApi.test(rule.id, draft)
    if (request === version) result.value = data
  } catch (err) {
    if (request === version) error.value = apiError(err)
  } finally {
    if (request === version) running.value = false
  }
}
defineExpose({ run })
</script>
