// Graph explorer contract — mirrors app/services/graph/elements.py.
import type { EntityKind, EntityRef } from '@/lib/entities'

export type Side = 'access' | 'exposure'
export type Lens = 'overview' | 'access' | 'exposure'
export type LayoutName = 'columns' | 'radial' | 'force'

export interface GroupInfo {
  anchor: string
  relation: string
  outgoing: boolean
  kind: string
  key: string | null
  count: number
  loaded: number
  risk_counts: Record<string, number>
  approximate?: boolean
}

export interface GraphNodeData {
  id: string // Neo4j elementId, or "grp:…" for a group
  kind: EntityKind | 'group'
  label: string
  type_label: string
  ref?: EntityRef
  risk_level?: string | null
  risk_score?: number | null
  props?: Record<string, unknown>
  persona_kind?: string
  side?: Side
  parent?: string
  group?: GroupInfo
  // Client-side placement.
  col?: number
  anchor?: string
}

export interface GraphEdgeData {
  id: string
  source: string
  target: string
  relation: string
  label: string
  derived: boolean
  dormant: boolean
  risk_level?: string | null
  props?: Record<string, unknown>
}

export interface GraphElements {
  nodes: { data: GraphNodeData }[]
  edges: { data: GraphEdgeData }[]
  truncated?: boolean
}

export interface SummaryEntry {
  anchor: string
  relation: string
  outgoing: boolean
  side: Side
  label: string
  kind: string
  key: string | null
  count: number
  group_id: string | null
}

export interface SeedResponse extends GraphElements {
  seed: string
  card: string | null
}

export interface ExpandResponse extends GraphElements {
  summary: SummaryEntry[]
}

export interface GroupPage extends GraphElements {
  group: string
  total: number | null
  offset: number
  limit: number
}

export interface SeedRef {
  kind: EntityKind
  id: string
  platform_id?: number | null
}
