import axios from 'axios'
import type { EntityKind, EntityRef } from './entities'
import type { GraphElements } from './graph/types'
export interface EntityRelationship { entity: EntityRef; relation: string; label: string; outgoing: boolean; properties: Record<string, any> }
export interface RelationshipPage { items: EntityRelationship[]; total: number; offset: number; limit: number }
export interface EntityFinding { id: string; rule_id?: string; rule_name: string; rule_display?: string; risk_category?: string; risk_level: string; score: number; evidence: Record<string, any>; evaluated_at?: string }
export interface FindingGraph extends GraphElements { has_path: boolean }
export interface EntityDetail {
  reach?: { outgoing: boolean; incoming: boolean }
  entity: EntityRef | null
  choices: EntityRef[]
  findings: EntityFinding[]
  owners: EntityRef[]
  identities?: EntityRef[]
  resources?: EntityRef[]
  relationship_summary: { relation: string; outgoing: boolean; count: number }[]
  relationships: RelationshipPage
  access: {
    requested: EntityRef[]; requested_total: number
    granted: { permission: EntityRef; principal: EntityRef; grant_type: string; risk_level?: string; reason?: string | null; resource?: EntityRef | null }[]; granted_total: number
    delegations: { grant: EntityRef; permission: EntityRef; user: EntityRef | null; client: EntityRef; resource: EntityRef; roles: EntityRef[]; risk_level: string; reason: string; roles_complete: boolean }[]; delegations_total: number
  }
}
const http = axios.create({ baseURL: '/api/v1/entraid', timeout: 60000 })
export const entityApi = {
  detail: (kind: EntityKind, id: string, platformId?: number) => http.get<EntityDetail>('/entity-details', { params: { kind, id, platform_id: platformId } }).then(r => r.data),
  findingGraph: (kind: EntityKind, id: string, findingId: string, platformId?: number) => http.get<FindingGraph>('/entity-finding-graph', { params: { kind, id, finding_id: findingId, platform_id: platformId } }).then(r => r.data),
  relationships: (kind: EntityKind, id: string, platformId?: number, params: { offset?: number; limit?: number; search?: string; relation?: string } = {}) => http.get<RelationshipPage>('/entity-relationships', { params: { kind, id, platform_id: platformId, ...params } }).then(r => r.data),
}
