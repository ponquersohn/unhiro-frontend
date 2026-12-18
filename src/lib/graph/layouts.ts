import type { Core, LayoutOptions, NodeSingular } from 'cytoscape'
import type { LayoutName } from './types'

type Point = { x: number; y: number }

const RISK_RANK: Record<string, number> = { critical: 4, high: 3, medium: 2, low: 1 }

function rank(node: NodeSingular) {
  return RISK_RANK[node.data('risk_level') ?? ''] ?? 0
}

/**
 * Directional columns: exposure to the left of the seed, access to the right,
 * one column per hop. Within a column each unit (a node, or a compound with its
 * children) sits as close as possible to the node it was expanded from, highest
 * risk first.
 */
export function columnPositions(cy: Core, spacing = 1): Map<string, Point> {
  const colWidth = 330 * spacing
  const row = 64 * spacing
  const childRow = 50 * spacing
  const subCol = 160 * spacing // compounds with many members use two sub-columns
  const gap = 22 * spacing
  // Compound chrome: title above the box, padding, and the last child's label.
  const chrome = 72 * spacing
  const positions = new Map<string, Point>()
  const placed = new Map<string, number>() // node id → y centre (also compounds)

  const units = cy.nodes().filter(n => n.visible() && n.parent().empty())
  const byCol = new Map<number, NodeSingular[]>()
  units.forEach(unit => {
    const col = Number(unit.data('col') ?? 0)
    byCol.set(col, [...(byCol.get(col) ?? []), unit])
  })
  const cols = [...byCol.keys()].sort((a, b) => Math.abs(a) - Math.abs(b) || a - b)

  const anchorY = (node: NodeSingular) => {
    const anchor = node.data('anchor') as string | undefined
    if (!anchor) return 0
    if (placed.has(anchor)) return placed.get(anchor)!
    // An anchor inside a compound (card member, group member) not yet placed
    // falls back to its compound's position.
    const parentId = cy.getElementById(anchor).data('parent') as string | undefined
    return parentId && placed.has(parentId) ? placed.get(parentId)! : 0
  }
  const subCols = (kids: number) => (kids > 8 ? 2 : 1)
  const height = (unit: NodeSingular) => {
    const kids = unit.children().filter(n => n.visible()).length
    return kids ? Math.ceil(kids / subCols(kids)) * childRow + chrome : row
  }

  for (const col of cols) {
    const items = byCol.get(col)!
      .map(unit => ({ unit, want: anchorY(unit), h: height(unit), y: 0 }))
      .sort((a, b) => a.want - b.want || rank(b.unit) - rank(a.unit)
        || String(a.unit.data('label')).localeCompare(String(b.unit.data('label'))))
    // Greedy: each unit as close to its anchor as the one above allows…
    let bottom = -Infinity
    for (const item of items) {
      const top = Math.max(item.want - item.h / 2, bottom + gap)
      item.y = top + item.h / 2
      bottom = top + item.h
    }
    // …then recentre the column on its anchors.
    const shift = items.reduce((s, i) => s + i.want - i.y, 0) / Math.max(1, items.length)
    for (const item of items) {
      const y = item.y + shift
      const x = col * colWidth
      placed.set(item.unit.id(), y)
      const kids = item.unit.children().filter(n => n.visible())
      if (kids.empty()) {
        positions.set(item.unit.id(), { x, y })
        continue
      }
      const sorted = kids.toArray().sort((a, b) => rank(b as NodeSingular) - rank(a as NodeSingular)
        || String(a.data('label')).localeCompare(String(b.data('label'))))
      const top = y - item.h / 2 + 44 * spacing
      const across = subCols(sorted.length)
      sorted.forEach((kid, i) => {
        // Fill row by row so the highest-risk members stay at the top.
        const offset = across === 1 ? 0 : ((i % across) - (across - 1) / 2) * subCol
        const p = { x: x + offset, y: top + Math.floor(i / across) * childRow }
        positions.set(kid.id(), p)
        placed.set(kid.id(), p.y)
      })
    }
  }
  return positions
}

export function layoutOptions(cy: Core, name: LayoutName, spacing: number): LayoutOptions {
  if (name === 'columns' && cy.nodes().some(n => n.data('col') !== undefined)) {
    const positions = columnPositions(cy, spacing)
    return {
      name: 'preset',
      positions: (node: NodeSingular) => positions.get(node.id()) ?? node.position(),
      animate: cy.nodes().length < 400,
      animationDuration: 220,
      fit: false,
    } as LayoutOptions
  }
  if (name === 'radial') {
    return {
      name: 'concentric',
      concentric: (node: NodeSingular) => 100 - Math.abs(Number(node.data('col') ?? 1)),
      levelWidth: () => 1,
      minNodeSpacing: 30 * spacing,
      spacingFactor: spacing,
      animate: false,
      fit: false,
    } as LayoutOptions
  }
  return {
    name: 'cose',
    animate: false,
    fit: false,
    nodeRepulsion: () => 9000 * spacing,
    idealEdgeLength: () => 90 * spacing,
    nestingFactor: 0.9,
    randomize: false,
  } as LayoutOptions
}
