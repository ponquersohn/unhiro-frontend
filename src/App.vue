<script setup lang="ts">
import { isAxiosError } from 'axios'
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { http } from '@/lib/api'
import { bootstrap, useAccess, logout } from '@/composables/useAccess'
import identityChase from '@/assets/illustrations/identity-chase.webp'
import loginNetwork from '@/assets/illustrations/login-network.webp'
const { user, can } = useAccess()
const route = useRoute(), router = useRouter()
const ready = ref(false), entra = ref(false), entraLabel = ref('Sign in with Microsoft'), error = ref('')
const previewLogin = ref(false)
const username = ref(''), password = ref('')
const unavailable = ref(false)
const previewDenied = ref(false)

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
  <div v-if="!ready" class="p-8">Connecting…</div>
  <main v-else-if="unavailable" class="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-[#080d1b] px-5 py-12 text-slate-100">
    <div aria-hidden="true" class="pointer-events-none absolute -left-40 top-0 h-96 w-96 rounded-full bg-indigo-600/20 blur-[100px]" />
    <div aria-hidden="true" class="pointer-events-none absolute -right-32 bottom-0 h-96 w-96 rounded-full bg-cyan-500/10 blur-[100px]" />
    <div class="relative w-full max-w-5xl overflow-hidden rounded-[2rem] border border-indigo-300/15 bg-slate-900/70 shadow-2xl shadow-black/40">
      <div class="grid items-center gap-2 p-6 sm:p-10 lg:grid-cols-[1fr_1.15fr] lg:gap-8 lg:p-14">
        <div class="relative z-10 order-2 lg:order-1">
          <div class="mb-7 inline-flex items-center gap-2 rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-cyan-200">
            <span class="h-2 w-2 rounded-full bg-cyan-300 animate-pulse" /> A little detour
          </div>
          <h1 class="max-w-lg text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">We lost the trail.</h1>
          <p class="mt-5 max-w-md text-lg leading-relaxed text-slate-300">Our detectives are chasing superhuman identities through the network. The Unhiro API is taking a breather.</p>
          <p role="alert" class="mt-4 max-w-md text-sm text-slate-400">We couldn’t connect right now. Give it a moment, then try again.</p>
          <button type="button" class="mt-8 inline-flex items-center justify-center rounded-xl bg-indigo-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-950/50 transition hover:bg-indigo-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300" @click="retryConnection">Try again <span aria-hidden="true" class="ml-2">↗</span></button>
          <p class="mt-8 text-xs uppercase tracking-[0.2em] text-slate-500">Unhiro · Identity investigation in progress</p>
        </div>
        <div class="order-1 lg:order-2">
          <img :src="identityChase" alt="A glowing detective chasing superhero identities through a network maze" class="mx-auto w-full max-w-xl drop-shadow-[0_30px_55px_rgba(54,75,220,0.22)]" />
        </div>
      </div>
    </div>
  </main>
  <main v-else-if="previewLogin || (!user && !previewDenied)" class="relative isolate flex min-h-screen items-center overflow-hidden bg-slate-950 text-slate-100">
    <img :src="loginNetwork" alt="" aria-hidden="true" class="pointer-events-none absolute inset-0 -z-20 h-full w-full object-cover object-[62%_center]" />
    <div aria-hidden="true" class="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-r from-slate-950/95 via-slate-950/75 to-slate-950/10" />
    <div class="w-full max-w-[1440px] mx-auto px-6 py-10 sm:px-12 lg:px-20">
      <form class="w-full max-w-md rounded-2xl border border-slate-500/40 bg-slate-900/80 p-7 sm:p-9 space-y-5 shadow-2xl shadow-black/40 backdrop-blur-xl" @submit.prevent="login">
        <img src="/favicon.svg" alt="" class="h-12 w-12" />
        <div><p class="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300 mb-2">Secure workspace</p><h1 class="text-2xl font-semibold tracking-tight">Sign in to Unhiro</h1><p class="page-subtitle">Identity intelligence workspace</p></div>
        <p v-if="error" role="alert" class="text-sm text-red-300">{{ error }}</p>
        <button v-if="entra" type="button" class="btn-secondary w-full" @click="microsoft">{{ entraLabel }}</button>
        <label class="block control-label">Username<input v-model="username" autocomplete="username" required class="input-base mt-1"></label>
        <label class="block control-label">Password<input v-model="password" type="password" autocomplete="current-password" required class="input-base mt-1"></label>
        <button type="submit" class="btn-primary w-full">Sign in</button>
      </form>
    </div>
  </main>
  <main v-else-if="previewDenied || !user?.capabilities.length || (route.path.startsWith('/settings') && !can('platforms.view')) || (route.path.startsWith('/workbench') && !can('workbench.execute'))" class="min-h-screen grid place-items-center p-6 bg-surface">
    <div class="card p-8 max-w-md w-full space-y-4"><img src="/favicon.svg" alt="" class="h-10 w-10" /><h1 class="page-title">Access denied</h1><p class="text-sm text-slate-400">Your account does not have permission to open this page.</p><div class="flex gap-2"><a class="toolbar-action" href="/">Go to dashboard</a><button class="toolbar-action" @click="logout">Sign out</button></div></div>
  </main>
  <RouterView v-else />
</template>
