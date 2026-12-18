import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useAppStore = defineStore('app', () => {
  const sidebarCollapsed = ref(false)
  const backendOnline = ref<boolean | null>(null)

  function toggleSidebar() {
    sidebarCollapsed.value = !sidebarCollapsed.value
  }

  function setBackendStatus(online: boolean) {
    backendOnline.value = online
  }

  return { sidebarCollapsed, backendOnline, toggleSidebar, setBackendStatus }
})
