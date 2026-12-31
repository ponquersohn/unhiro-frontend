<template>
  <div class="space-y-6">
    <section class="space-y-3">
      <h3 class="section-heading">1. Create read-only access in AWS</h3>
      <p class="text-xs text-slate-400">
        {{ config.accounts === 'organization' ? 'For the whole organization.' : config.accounts === 'list' ? 'For the accounts you list.' : 'For one account.' }}
        Change this under Collection. Unhiro can describe resources and policies; reading contents, such as the value of a secret, is denied.
      </p>
      <p v-if="setupError" class="text-xs text-amber-300" role="alert">{{ setupError }}</p>
      <details v-for="(step, i) in setup?.steps ?? []" :key="step.title" class="rounded-lg border border-slate-700/60 bg-surface" :open="i === 0 && creating">
        <summary class="cursor-pointer px-3 py-2 text-sm text-slate-200">{{ step.title }}</summary>
        <div class="space-y-2 px-3 pb-3">
          <p class="text-xs text-slate-400">{{ step.text }}</p>
          <pre class="max-h-56 overflow-auto rounded bg-slate-950/60 p-3 text-[11px] leading-relaxed text-slate-300">{{ step.code }}</pre>
          <div class="flex gap-2">
            <button type="button" class="toolbar-action" @click="copy(step.title, step.code)">{{ copied === step.title ? 'Copied' : 'Copy' }}</button>
            <button v-if="step.file" type="button" class="toolbar-action" @click="download(step.file, step.code)">Download {{ step.file }}</button>
          </div>
        </div>
      </details>
    </section>

    <section class="space-y-3">
      <h3 class="section-heading">2. Enter the access key</h3>
      <label v-if="credentials.length" class="control-label block">Credential
        <select class="input-base mt-1 font-normal" :value="credentialId ?? ''" @change="emit('update:credentialId', Number(($event.target as HTMLSelectElement).value) || null)">
          <option value="">Enter a new key</option>
          <option v-for="c in credentials" :key="c.id" :value="c.id">{{ c.name }}</option>
        </select>
      </label>
      <template v-if="!credentialId">
        <AppInput :model-value="accessKey.access_key_id" label="Access key ID" placeholder="AKIA…" autocomplete="off" spellcheck="false" @update:model-value="edit('access_key_id', $event)" />
        <AppInput :model-value="accessKey.secret_access_key" label="Secret access key" type="password" autocomplete="new-password" hint="Stored encrypted when you save." @update:model-value="edit('secret_access_key', $event)" />
        <AppInput v-if="accessKey.access_key_id.trim().startsWith('ASIA')" :model-value="accessKey.session_token" label="Session token" type="password" autocomplete="off" hint="This is a temporary key. It stops working when it expires." @update:model-value="edit('session_token', $event)" />
      </template>
    </section>

    <section class="space-y-3">
      <h3 class="section-heading">3. Test</h3>
      <AppButton variant="secondary" size="sm" :loading="testing" :disabled="!ready" @click="test">Test connection</AppButton>
      <p v-if="testError" class="text-xs text-red-400 break-words" role="alert">{{ testError }}</p>
      <div v-if="result" class="space-y-2 text-xs" role="status">
        <p class="text-slate-300">Signed in as <code class="break-all">{{ result.identity }}</code></p>
        <p v-if="result.problem" class="text-amber-300">{{ result.problem }}</p>
        <p v-else class="text-slate-300">{{ result.accounts.toLocaleString() }} {{ result.accounts === 1 ? 'account' : 'accounts' }} to read<span v-if="result.sample.length < result.accounts">; {{ result.sample.length }} of them tried here</span>.</p>
        <p v-if="!result.limits_known" class="text-slate-400">Organization policies (SCPs) can't be read with this key, so Unhiro can't tell what they take away. Access may look wider than it is.</p>
        <ul class="space-y-1.5">
          <li v-for="a in result.sample" :key="a.account_id" class="rounded bg-surface px-2.5 py-2">
            <p :class="a.ok && !a.missing.length && !a.problem ? 'text-emerald-400' : 'text-amber-300'">{{ a.name ? `${a.name} (${a.account_id})` : a.account_id }}: {{ verdict(a) }}</p>
            <p v-if="a.problem && a.ok" class="mt-1 text-slate-300">{{ a.problem }}</p>
            <p v-if="a.checked && a.missing.length" class="mt-1 font-mono text-slate-400 break-words">{{ a.missing.join(', ') }}</p>
            <p v-if="a.reads_contents.length" class="mt-1 text-amber-300">This key can read contents: {{ a.reads_contents.join(', ') }}. Unhiro never does, but the key doesn't need it. Step 1 denies it.</p>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>

<script lang="ts">
export interface AccessKey { access_key_id: string; secret_access_key: string; session_token: string }
</script>
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { awsApi, type AwsProbe, type AwsSetup, type CatalogPlatform, type Credential } from '@/lib/api'
import { copyText } from '@/lib/clipboard'
import { payload, type Config } from '@/lib/platforms'
import { apiError } from '@/lib/rules'
import AppButton from '@/components/ui/AppButton.vue'
import AppInput from '@/components/ui/AppInput.vue'

/** What to create in AWS for the chosen settings, the key, and a test of both. */
const props = defineProps<{ config: Config; definition?: CatalogPlatform; credentials: Credential[]; credentialId: number | null; accessKey: AccessKey }>()
const emit = defineEmits<{ 'update:config': [Config]; 'update:credentialId': [number | null]; 'update:accessKey': [AccessKey] }>()

const creating = props.credentialId == null
const setup = ref<AwsSetup | null>(null), setupError = ref('')
const wanted = computed(() => JSON.stringify([props.config.accounts ?? 'one', props.config.role_name ?? '', props.config.external_id ?? null]))
let version = 0, timer: ReturnType<typeof setTimeout> | undefined
watch(wanted, (value, old) => {
  clearTimeout(timer)
  timer = setTimeout(async () => {
    const request = ++version
    const [accounts, role_name, external_id] = JSON.parse(value)
    try {
      const found = await awsApi.setup({ accounts, role_name, external_id: external_id ?? undefined })
      if (request !== version) return
      setup.value = found
      setupError.value = ''
      // The commands and what is saved must agree.
      if (found.role_name !== role_name || found.external_id !== external_id)
        emit('update:config', { ...props.config, role_name: found.role_name, external_id: found.external_id })
    } catch (e) {
      if (request === version) { setup.value = null; setupError.value = apiError(e) }
    }
  }, old ? 400 : 0)
}, { immediate: true })

const edit = (key: keyof AccessKey, value: string) => emit('update:accessKey', { ...props.accessKey, [key]: value })
const ready = computed(() => !!props.credentialId || !!(props.accessKey.access_key_id.trim() && props.accessKey.secret_access_key.trim()))
const testing = ref(false), testError = ref(''), result = ref<AwsProbe | null>(null)
// A result is about what was tried; it is out of date once that changes.
watch(() => JSON.stringify([props.config, props.credentialId, props.accessKey]), () => { result.value = null; testError.value = '' })
async function test() {
  testing.value = true
  testError.value = ''
  result.value = null
  const key = props.accessKey
  try {
    result.value = await awsApi.test({
      config: payload(props.definition, props.config),
      ...(props.credentialId ? { credential_id: props.credentialId } : { credential: {
        name: 'test', enabled: true, credential_type: 'aws_access_key', access_key_id: key.access_key_id.trim(),
        secret_access_key: key.secret_access_key.trim(), session_token: key.session_token.trim() || undefined,
      } }),
    })
  } catch (e) {
    testError.value = apiError(e)
  } finally {
    testing.value = false
  }
}
const verdict = (a: AwsProbe['sample'][number]) =>
  !a.ok ? a.problem : !a.checked ? 'opens. Its permissions could not be checked in advance' : a.missing.length ? 'opens, but these permissions are missing' : 'ready'

const copied = ref('')
async function copy(title: string, code: string) {
  if (await copyText(code)) copied.value = title
}
function download(name: string, text: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
  link.download = name
  link.click()
  URL.revokeObjectURL(link.href)
}
</script>
