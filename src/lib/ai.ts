import { useAccess } from '@/composables/useAccess'
import { http } from './api'

export type ConnectionType = 'gateway' | 'direct'

export interface AIConnection {
  provider: 'anthropic'
  connection_type: ConnectionType
  credential_id: number
}

export interface AISettings {
  connection_types: ConnectionType[]
  gateway_url: string | null
  assignment: AIAssignment | null
  configured: boolean
}

export interface AIAssignment extends AIConnection {
  model_id: string
}

export interface AIModel {
  id: string
  name: string
}

export interface AIMessage {
  role: 'user' | 'assistant'
  text: string
}

export interface AIGraph {
  kind: string
  id: string
  platform_id?: number
}

export interface AIEntraOverview {
  scope: 'all_sources' | 'selected_source'
  app_registrations: number
  ownerless_apps: number
  service_principals: number
  users: number
  groups: number
  credentials: number
}

type AIEvent =
  | { type: 'text' | 'error'; text: string }
  | { type: 'graph'; show: boolean }
  | { type: 'graph_identities'; ids: string[] }
  | { type: 'workbench'; query_id: number; name: string; open: boolean }

const settingsPath = '/settings/askai'

export const aiApi = {
  settings: () => http.get<AISettings>(settingsPath).then(({ data }) => data),
  save: (assignment: AIAssignment) => http.put<AIAssignment>(settingsPath, assignment).then(({ data }) => data),
  disable: () => http.delete(settingsPath),
  models: (connection: AIConnection) => http.post<AIModel[]>(settingsPath + '/models', connection).then(({ data }) => data),
}

export async function streamChat(
  body: { message: string; history: AIMessage[]; page: string; graph?: AIGraph; entra_overview?: AIEntraOverview },
  signal: AbortSignal,
  onEvent: (event: AIEvent) => void,
) {
  const csrf = useAccess().user.value?.csrf
  const response = await fetch('/api/v1/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-CSRF-Token': csrf } : {}) },
    body: JSON.stringify(body),
    signal,
  })
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    const detail = typeof data?.detail === 'string' ? data.detail : null
    if (response.status === 403) throw new Error('You do not have permission to use AskAI.')
    throw new Error(detail || 'AskAI is unavailable.')
  }
  if (!response.body) throw new Error('AskAI returned an empty response.')

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      const lines = (buffer + value).split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        if (line) onEvent(JSON.parse(line))
      }
    }
    if (buffer.trim()) onEvent(JSON.parse(buffer))
  } finally {
    reader.releaseLock()
  }
}
