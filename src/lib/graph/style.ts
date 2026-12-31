// One visual language for every graph: fill = risk, icon = kind, edge style =
// how real the access is (granted / requested-only / derived control).
import type { StylesheetJson } from 'cytoscape'
import { entityKinds } from '@/lib/entities'
import { iconUri } from './icons'

import { RISK_COLORS } from '@/lib/risk'

export const RISK_COLOR = RISK_COLORS
export const NO_RISK_COLOR = '#475569'
export const RISK_LEVELS = ['critical', 'high', 'medium', 'low'] as const

export function riskColor(level?: string | null): string {
  return RISK_COLOR[level ?? ''] ?? NO_RISK_COLOR
}

export function kindLabel(kind: string, plural = false): string {
  if (kind === 'group') return plural ? 'Groups of objects' : 'Group of objects'
  const meta = entityKinds[kind as keyof typeof entityKinds]
  return meta ? (plural ? meta.plural : meta.label) : kind
}

const EDGE = '#475569'
const TEXT = '#cbd5e1'
const CANVAS = '#0f172a'

export function graphStyle(): StylesheetJson {
  return [
    {
      selector: 'node',
      style: {
        'background-color': 'data(fill)',
        'background-image': 'data(icon)',
        'background-width': '55%',
        'background-height': '55%',
        'border-width': 2,
        'border-color': CANVAS,
        label: 'data(label)',
        color: TEXT,
        'font-size': '11px',
        'text-valign': 'bottom',
        'text-halign': 'center',
        'text-margin-y': 5,
        'text-max-width': '140px',
        'text-wrap': 'ellipsis',
        width: 30,
        height: 30,
      },
    },
    { selector: 'node.seed', style: { width: 42, height: 42, 'border-color': '#a5b4fc', 'border-width': 3, 'font-size': '12px', 'font-weight': 'bold' } },
    // Group stand-ins: a pill with the bucket name and count.
    {
      selector: 'node[kind = "group"]',
      style: {
        shape: 'round-rectangle',
        width: 'data(w)',
        height: 30,
        'background-color': '#1e293b',
        'background-image': 'none',
        'border-width': 2,
        'border-style': 'dashed',
        'border-color': 'data(fill)',
        'text-valign': 'center',
        'text-margin-y': 0,
        'text-max-width': '220px',
        color: '#e2e8f0',
      },
    },
    // Compound parents: the identity card and opened groups.
    {
      selector: ':parent',
      style: {
        shape: 'round-rectangle',
        'background-image': 'none',
        'background-color': '#1e293b',
        'background-opacity': 0.55,
        'border-width': 1.5,
        'border-style': 'solid',
        'border-color': '#6366f1',
        'text-valign': 'top',
        'text-halign': 'center',
        'text-margin-y': -4,
        padding: '14px',
        color: '#c7d2fe',
        'font-size': '12px',
      },
    },
    { selector: 'node[kind = "group"]:parent', style: { 'border-style': 'dashed', 'border-color': 'data(fill)', color: '#e2e8f0' } },
    {
      selector: 'edge',
      style: {
        width: 1.5,
        'line-color': EDGE,
        'target-arrow-color': EDGE,
        'target-arrow-shape': 'triangle',
        'arrow-scale': 0.8,
        'curve-style': 'bezier',
        'font-size': '10px',
        color: '#94a3b8',
        'text-rotation': 'autorotate',
        'text-background-opacity': 1,
        'text-background-color': CANVAS,
        'text-background-padding': '2px',
      },
    },
    { selector: 'edge[risk_level = "critical"]', style: { 'line-color': RISK_COLOR.critical, 'target-arrow-color': RISK_COLOR.critical } },
    { selector: 'edge[risk_level = "high"]', style: { 'line-color': RISK_COLOR.high, 'target-arrow-color': RISK_COLOR.high } },
    { selector: 'edge[?dormant]', style: { 'line-style': 'dashed', 'line-color': '#f59e0b', 'target-arrow-color': '#f59e0b', opacity: 0.8 } },
    { selector: 'edge[?derived][family = "Control"]', style: { width: 2.5, 'line-color': '#f87171', 'target-arrow-color': '#f87171' } },
    // Edges to members of an opened group are implied by the group box.
    { selector: 'edge.in-group', style: { display: 'none' } },
    { selector: 'edge.labelled, edge.highlight, edge.pinned', style: { label: 'data(label)' } },
    { selector: 'edge.highlight, edge.pinned', style: { display: 'element', width: 2.5, color: '#e2e8f0', 'z-index': 10 } },
    { selector: '.dim', style: { opacity: 0.15 } },
    { selector: 'node.match', style: { 'border-color': '#facc15', 'border-width': 3 } },
    { selector: 'node:selected', style: { 'border-color': '#818cf8', 'border-width': 4 } },
    { selector: 'edge:selected', style: { width: 3.5, label: 'data(label)', display: 'element', color: '#e2e8f0' } },
  ] as StylesheetJson
}

/** Data fields Cytoscape styles read, derived from the contract. */
export function nodeVisuals(kind: string, risk?: string | null, label = '') {
  return {
    fill: riskColor(risk),
    icon: kind === 'group' ? 'none' : iconUri(kind),
    // Group pills are sized to their text (capped; longer labels ellipsize).
    w: kind === 'group' ? Math.min(240, 24 + label.length * 6.4) : 30,
  }
}
