<script setup lang="ts">
import { isAxiosError } from 'axios'
import { computed, ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { http } from '@/lib/api'
import { bootstrap, useAccess, logout } from '@/composables/useAccess'
import { ArrowRight, RefreshCw } from 'lucide-vue-next'
import UnhiroLogo from '@/components/brand/UnhiroLogo.vue'
import WorkspaceScene from '@/components/brand/WorkspaceScene.vue'
import disconnected from '@/assets/illustrations/disconnected.webp'
import hero from '@/assets/illustrations/hero.webp'
import locked from '@/assets/illustrations/locked.webp'

const { user, can } = useAccess()
const route = useRoute(), router = useRouter()
const ready = ref(false), entra = ref(false), entraLabel = ref('Sign in with Microsoft'), error = ref('')
const previewLogin = ref(false)
const username = ref(''), password = ref('')
const unavailable = ref(false)
const apiStatus = ref<number>()
const previewDenied = ref(false)
const canReturnToDashboard = computed(() => previewDenied.value || !!user.value?.capabilities.length)

const LOGIN_ERRORS: Record<string, string> = {
  no_access: 'Your account has no access to Unhiro. Ask an administrator to give you a role.',
  cancelled: 'Sign-in was cancelled.',
  expired: 'Your sign-in took too long or was started again in another tab. Try again.',
  failed: 'Single sign-on failed. Try again, or ask an administrator.',
}
const arrival = new URLSearchParams(location.search)
const loginError = arrival.get('login_error')
/** The visitor asked for the form, or was just sent back to it. */
const showForm = arrival.get('local_logon') === 'true' || loginError !== null || arrival.has('signed_out')
/** One automatic attempt per tab in this time, so a rejected session cannot loop. */
const SSO_RETRY_MS = 2 * 60_000

// Going back from the provider can restore this page as it was left: redirecting.
addEventListener('pageshow', event => { if (event.persisted && !user.value) ready.value = true })
onMounted(() => {
  if (loginError !== null || arrival.has('signed_out')) {
    router.isReady().then(() => {
      const { login_error: _error, signed_out: _out, ...query } = route.query
      return router.replace({ path: route.path, query, hash: route.hash })
    })
  }
  const preview = new URLSearchParams(location.search).get('preview')
  if (preview === 'login') {
    previewLogin.value = true
    ready.value = true
  } else if (preview === 'api-unavailable') {
    unavailable.value = true
    ready.value = true
  } else if (preview === 'access-denied') {
    previewDenied.value = true
    ready.value = true
  } else connect()
})
function retryConnection() {
  const url = new URL(location.href)
  if (url.searchParams.get('preview') === 'api-unavailable') {
    url.searchParams.delete('preview')
    history.replaceState(history.state, '', url.pathname + url.search + url.hash)
  }
  connect()
}
async function connect() {
  let leaving = false
  ready.value = false
  unavailable.value = false
  try {
    await bootstrap()
    sessionStorage.removeItem('ssoAttempt')
    const target = sessionStorage.getItem('returnTo')
    sessionStorage.removeItem('returnTo')
    if (target && new URL(target, location.origin).origin === location.origin && target !== location.pathname + location.search) location.replace(target)
    setInterval(() => bootstrap().catch(() => {}), 60000)
  } catch (err) {
    if (!isAxiosError(err) || err.response?.status !== 401) {
      apiStatus.value = isAxiosError(err) ? err.response?.status : undefined
      unavailable.value = true
      return
    }
    try {
      const found = (await http.get('/auth/providers', { timeout: 10000 })).data
      entra.value = found.entra
      if (found.entra_label) entraLabel.value = found.entra_label
      if (loginError !== null) error.value = LOGIN_ERRORS[loginError] ?? LOGIN_ERRORS.failed
      const recent = Date.now() - Number(sessionStorage.getItem('ssoAttempt')) < SSO_RETRY_MS
      if (found.entra_default && !showForm && !recent) {
        sessionStorage.setItem('ssoAttempt', String(Date.now()))
        leaving = true
        microsoft()
      }
    }
    catch { error.value = 'Authentication service unavailable' }
  } finally { ready.value = !leaving }
}
async function login() {
  try {
    await http.post('/auth/login', { username: username.value, password: password.value })
    location.reload()
  } catch { error.value = 'Sign-in failed. Try again.' }
  finally { password.value = '' }
}
function microsoft() {
  // After a failed attempt, keep the page the visitor first asked for.
  if (loginError === null || !sessionStorage.getItem('returnTo')) sessionStorage.setItem('returnTo', location.pathname + location.search + location.hash)
  location.assign('/api/v1/auth/login/entra')
}
</script>
<template>
  <div v-if="!ready" class="grid min-h-screen place-items-center bg-[#060b19]">
    <div role="status" class="flex flex-col items-center gap-4">
      <UnhiroLogo class="text-2xl" />
      <span class="text-sm text-slate-400">Connecting…</span>
    </div>
  </div>

  <WorkspaceScene
    v-else-if="unavailable"
    :artwork="disconnected"
    :status="apiStatus ? 'API unavailable · ' + apiStatus : 'API unavailable'"
    title="Cape on."
    accent="Connection off."
    description="We couldn’t reach the Unhiro API. Give it a moment, then try reconnecting."
  >
    <button class="scene-action" type="button" @click="retryConnection">
      <RefreshCw class="size-4" aria-hidden="true" /> Try again
    </button>
  </WorkspaceScene>

  <WorkspaceScene v-else-if="previewLogin || (!user && !previewDenied)" :artwork="hero">
    <form class="w-full max-w-[25rem] space-y-5" @submit.prevent="login">
      <h1 class="pb-2 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">Sign in to Unhiro</h1>
      <p v-if="error" role="alert" class="rounded-lg border border-red-300/30 bg-red-950/60 p-3 text-sm text-red-100">{{ error }}</p>
      <template v-if="entra">
        <button type="button" class="btn-secondary flex min-h-12 w-full items-center justify-center gap-3" @click="microsoft">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
            <path fill="#f35325" d="M0 0h8.5v8.5H0Z" /><path fill="#81bc06" d="M9.5 0H18v8.5H9.5Z" />
            <path fill="#05a6f0" d="M0 9.5h8.5V18H0Z" /><path fill="#ffba08" d="M9.5 9.5H18V18H9.5Z" />
          </svg>
          {{ entraLabel }}
        </button>
        <div class="flex items-center gap-3 text-xs text-slate-300">
          <hr class="flex-1 border-white/20" /> or <hr class="flex-1 border-white/20" />
        </div>
      </template>
      <label class="block text-sm font-medium">Username
        <input v-model="username" autocomplete="username" required class="input-base mt-2 h-12 border-slate-500 bg-slate-950/70" />
      </label>
      <label class="block text-sm font-medium">Password
        <input v-model="password" type="password" autocomplete="current-password" required class="input-base mt-2 h-12 border-slate-500 bg-slate-950/70" />
      </label>
      <button type="submit" class="scene-action w-full">Sign in <ArrowRight class="size-5" aria-hidden="true" /></button>
    </form>
  </WorkspaceScene>

  <WorkspaceScene
    v-else-if="previewDenied || !user?.capabilities.length || (route.path.startsWith('/settings') && !can('platforms.view')) || (route.path.startsWith('/workbench') && !can('workbench.execute'))"
    :artwork="locked"
    status="Access denied"
    title="Even heroes"
    accent="need permission."
    description="Your account can’t open this page. If you need access, ask an administrator to check your role."
  >
    <div class="flex flex-wrap items-center gap-6">
      <a v-if="canReturnToDashboard" href="/" class="scene-action">Go to dashboard <ArrowRight class="size-4" aria-hidden="true" /></a>
      <button type="button" :class="canReturnToDashboard ? 'text-sm font-semibold hover:underline' : 'scene-action'" @click="logout">Sign out</button>
    </div>
  </WorkspaceScene>

  <RouterView v-else />
</template>
