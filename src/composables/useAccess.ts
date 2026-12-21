import { computed, ref } from 'vue'
import { http } from '@/lib/api'

interface User {
  id: number
  display_name: string
  roles: string[]
  capabilities: string[]
  method: string
  csrf?: string
}
const user = ref<User>()
const roles = computed(() => user.value?.roles ?? [])
export const can = (key: string) => user.value?.capabilities.includes(key) ?? false
export function useAccess() {
  return { user, roles, can, canAny: (...keys: string[]) => keys.some(can), canAll: (...keys: string[]) => keys.every(can) }
}
http.interceptors.request.use(config => {
  if (user.value?.csrf) config.headers['X-CSRF-Token'] = user.value.csrf
  return config
})
http.interceptors.response.use(r => r, error => {
  if (error.response?.status === 401 && user.value) location.reload()
  return Promise.reject(error)
})
export async function bootstrap() {
  const {data} = await http.get<User>('/auth/me', { timeout: 10000 })
  if (user.value && JSON.stringify(user.value) !== JSON.stringify(data)) location.reload()
  else user.value = data
}
export async function logout() {
  await http.post('/auth/logout')
  // Not a reload: with single sign-on as the default, that would sign straight back in.
  location.assign('/?signed_out=1')
}
