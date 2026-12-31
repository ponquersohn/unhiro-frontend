import type { EntityRef } from './entities'
import type { AwsEntry, AwsOpening } from './api'

export interface Evidence {
  native_kind: string
  certainty: 'Confirmed' | 'Potential' | 'Unknown'
  detail: string
  scope: string
  principal: string
  via?: string[]
  role?: string
  grant?: string
  eligible?: boolean
  conditional?: boolean
  decision?: AwsEntry
}
export interface ReachItem {
  entity: EntityRef
  family: string
  relationship_kind: string
  label: string
  evidence: Evidence[]
}
export interface ReachPage {
  providers?: Record<string, string>
  items: ReachItem[]
  warnings: string[]
  openings: (AwsOpening & { capability: string })[]
  total: number
  truncated: boolean
}
export const accessFamilies = ['Control', 'Write', 'Read', 'Discovery', 'Operation']
export const accessCertainties = ['Confirmed', 'Potential', 'Unknown']

