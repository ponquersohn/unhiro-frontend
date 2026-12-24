import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { VueQueryPlugin } from '@tanstack/vue-query'
import router from './router'
import App from './App.vue'
import './assets/main.css'

// After a deploy, a page opened earlier asks for chunks that no longer exist: load the new
// version once. The timestamp stops a reload loop if the chunk is missing for another reason.
const RELOADED = 'unhiro:chunk-reload'
const TARGET = 'unhiro:chunk-target'
// The page being opened: a failed chunk stops the navigation, so the address bar still shows the old one.
let opening: string | null = null
router.beforeEach((to) => {
  opening = to.fullPath
})
router.afterEach(() => {
  opening = null
})
function reloadForNewVersion(event?: Event) {
  const last = Number(sessionStorage.getItem(RELOADED) || 0)
  if (Date.now() - last < 60_000) return
  event?.preventDefault()
  sessionStorage.setItem(RELOADED, String(Date.now()))
  if (opening) sessionStorage.setItem(TARGET, opening)
  window.location.reload()
}
window.addEventListener('vite:preloadError', reloadForNewVersion)
router.onError((error) => {
  if (/dynamically imported module|Importing a module script failed|module script/i.test(String(error?.message ?? error))) {
    reloadForNewVersion()
  }
})

const app = createApp(App)

app.use(createPinia())
app.use(router)
app.use(VueQueryPlugin, {
  queryClientConfig: {
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: 1,
      },
    },
  },
})

app.mount('#app')

// Reloaded for a new version while opening a page: go where the user was going.
const target = sessionStorage.getItem(TARGET)
if (target) {
  sessionStorage.removeItem(TARGET)
  router.isReady().then(() => router.replace(target).catch(() => {}))
}
