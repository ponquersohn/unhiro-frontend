// State and actions behind every graph: an element store that grows by
// expansion, plus hide/collapse/lens filters. Every user action is recorded as a
// step so a view can be restored from the URL.
import { computed, reactive, ref, shallowReactive } from 'vue'
import type { ElementDefinition } from 'cytoscape'
import { graphApi } from '@/lib/api'
import { nodeVisuals } from '@/lib/graph/style'
import type {
  GraphEdgeData, GraphElements, GraphNodeData, GroupInfo, Lens, SeedRef, SummaryEntry,
} from '@/lib/graph/types'

export type Step =
  | ['e', string] // expand node
  | ['g', string, string?] // load next page of a group (optional search)
  | ['h', string] // hide node
  | ['k', string] // hide kind
  | ['c', string] // collapse node

export const GROUP_PAGE = 25

interface GroupState {
  loaded: number
  total: number | null
  search: string
  loading: boolean
}

export function encodeSteps(steps: Step[]): string {
  if (!steps.length) return ''
  const json = JSON.stringify(steps)
  return btoa(String.fromCharCode(...new TextEncoder().encode(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function decodeSteps(value: unknown): Step[] {
  if (typeof value !== 'string' || !value) return []
  try {
    const b64 = value.replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
    const steps = JSON.parse(new TextDecoder().decode(bytes))
    return Array.isArray(steps) ? steps : []
  } catch {
    return []
  }
}

function errorMessage(err: any): string {
  return err?.response?.data?.detail?.message || err?.response?.data?.detail || err?.message || 'Request failed'
}

export function useGraphExplorer() {
  const families = ref<string[]>([])
  const family = ref('')
  const excludeNative = ref('')
  const certainty = ref('')
  const excludeKind = ref('')
  const warnings = ref<string[]>([])
  let generation = 0
  const nodes = shallowReactive(new Map<string, GraphNodeData>())
  const edges = shallowReactive(new Map<string, GraphEdgeData>())
  const hidden = reactive(new Set<string>())
  const hiddenKinds = reactive(new Set<string>())
  const expanded = reactive(new Set<string>())
  const expanding = reactive(new Set<string>())
  const comparisonNodes = new Set<string>()
  const summaries = reactive(new Map<string, SummaryEntry[]>())
  const groups = reactive(new Map<string, GroupState>())
  const steps = ref<Step[]>([])
  const seedId = ref<string | null>(null)
  const cardId = ref<string | null>(null)
  const lens = ref<Lens>('overview')
  const loading = ref(false)
  const error = ref<string | null>(null)
  const truncated = ref(false)
  /** Bumped when the set of nodes changes (the canvas re-runs its layout). */
  const structure = ref(0)

  function reset() {
    generation++
    warnings.value = []
    nodes.clear(); edges.clear(); hidden.clear(); hiddenKinds.clear()
    expanded.clear(); expanding.clear(); summaries.clear(); groups.clear(); comparisonNodes.clear()
    steps.value = []; seedId.value = null; cardId.value = null
    error.value = null; truncated.value = false
    structure.value++
  }

  function record(step: Step) {
    steps.value = [...steps.value, step]
  }

  function colFor(data: GraphNodeData, anchor?: string): number | undefined {
    if (data.parent && nodes.has(data.parent)) return nodes.get(data.parent)!.col
    if (!anchor) return 0
    const base = nodes.get(anchor)?.col ?? 0
    return base + (data.side === 'access' ? 1 : data.side === 'exposure' ? -1 : 0)
  }

  /** Merge server elements. New nodes remember the node they were expanded from. */
  function merge(result: GraphElements, anchor?: string, placed = true) {
    warnings.value = [...new Set([...warnings.value, ...(result.warnings ?? [])])]
    let added = 0
    // Parents before children.
    const incoming = [...result.nodes].sort((a, b) => Number(!!a.data.parent) - Number(!!b.data.parent))
    for (const { data } of incoming) {
      const existing = nodes.get(data.id)
      if (existing) {
        if (data.group && existing.group) existing.group = { ...existing.group, count: data.group.count }
        continue
      }
      const item: GraphNodeData = { ...data }
      if (item.parent && !nodes.has(item.parent)) delete item.parent
      if (placed) {
        item.anchor = anchor
        item.col = colFor(item, anchor)
      }
      nodes.set(item.id, item)
      added++
    }
    for (const { data } of result.edges) {
      if (!edges.has(data.id) && nodes.has(data.source) && nodes.has(data.target)) edges.set(data.id, data)
    }
    if (added) structure.value++
    return added
  }

  async function seed(ref: SeedRef, replay: Step[] = [], comparisons: string[] = []) {
    reset()
    const current = generation
    loading.value = true
    try {
      const result = await graphApi.seed(ref)
      if (current !== generation) return
      merge(result)
      families.value = result.families ?? []
      seedId.value = result.seed
      cardId.value = result.card
      await expand(result.card ?? result.seed, false)
      for (const id of comparisons) {
        try {
          const comparison = await graphApi.seed({ kind: 'personas', id })
          if (current !== generation) return
          merge(comparison)
          for (const { data } of comparison.nodes) comparisonNodes.add(data.id)
          await expand(comparison.card ?? comparison.seed, false)
        } catch (err) {
          error.value = errorMessage(err)
        }
      }
      for (const step of replay) {
        if (current !== generation) return
        await apply(step)
      }
    } catch (err) {
      if (current === generation) error.value = errorMessage(err)
    } finally {
      if (current === generation) loading.value = false
    }
  }

  function load(elements: GraphElements) {
    reset()
    merge(elements, undefined, false)
    truncated.value = !!elements.truncated
  }

  const filters = computed(() => ({
    family: family.value, exclude_kind: excludeKind.value, exclude_native: excludeNative.value, certainty: certainty.value,
  }))

  async function expand(id: string, track = true) {
    if (expanded.has(id) || expanding.has(id)) return
    const node = nodes.get(id)
    if (node?.kind === 'group') return loadGroup(id)
    expanding.add(id)
    const current = generation
    try {
      const result = await graphApi.expand(id, filters.value)
      if (current !== generation) return
      merge(result, id)
      summaries.set(id, result.summary)
      expanded.add(id)
      hidden.delete(id)
      if (track) record(['e', id])
    } catch (err) {
      if (current === generation) error.value = errorMessage(err)
    } finally {
      if (current === generation) expanding.delete(id)
    }
  }

  async function loadGroup(gid: string, search?: string, track = true) {
    const node = nodes.get(gid)
    if (!node?.group) return
    const state = groups.get(gid) ?? { loaded: 0, total: node.group.count, search: '', loading: false }
    if (state.loading) return
    const term = (search ?? state.search).trim()
    if (term !== state.search) {
      // A new search replaces the loaded members.
      removeChildren(gid)
      state.loaded = 0
      state.search = term
    }
    const current = generation
    state.loading = true
    groups.set(gid, state)
    try {
      const page = await graphApi.group(node.group as GroupInfo, { ...filters.value, offset: state.loaded, limit: GROUP_PAGE, search: term })
      if (current !== generation) return
      merge(page, gid)
      state.loaded += page.nodes.length
      state.total = page.total
      node.group = { ...node.group, loaded: state.loaded }
      structure.value++
      if (track) record(term ? ['g', gid, term] : ['g', gid])
    } catch (err) {
      if (current === generation) error.value = errorMessage(err)
    } finally {
      state.loading = false
      if (current === generation) groups.set(gid, { ...state })
    }
  }

  function removeChildren(parent: string) {
    for (const [id, data] of nodes) if (data.parent === parent) removeNode(id)
    pruneEdges()
    structure.value++
  }

  function removeNode(id: string) {
    nodes.delete(id); expanded.delete(id); summaries.delete(id); groups.delete(id); hidden.delete(id)
  }

  function pruneEdges() {
    for (const [id, e] of edges) if (!nodes.has(e.source) || !nodes.has(e.target)) edges.delete(id)
  }

  /** Remove everything that was reached by expanding this node. */
  function collapse(id: string, track = true) {
    const keep = new Set([seedId.value, cardId.value, ...comparisonNodes])
    const gone = new Set<string>()
    let frontier = [id]
    while (frontier.length) {
      const next: string[] = []
      for (const [nid, data] of nodes) {
        if (!gone.has(nid) && !keep.has(nid) && data.anchor && frontier.includes(data.anchor)) {
          gone.add(nid); next.push(nid)
        }
      }
      frontier = next
    }
    for (const nid of gone) removeNode(nid)
    // Children of a removed group go with it.
    for (const [nid, data] of nodes) if (data.parent && gone.has(data.parent) && !keep.has(nid)) removeNode(nid)
    expanded.delete(id); summaries.delete(id)
    if (nodes.get(id)?.group) {
      groups.delete(id)
      const g = nodes.get(id)!
      g.group = { ...g.group!, loaded: 0 }
    }
    pruneEdges()
    structure.value++
    if (track) record(['c', id])
  }

  function hide(id: string, track = true) {
    hidden.add(id); structure.value++
    if (track) record(['h', id])
  }

  function hideKind(kind: string, track = true) {
    hiddenKinds.add(kind); structure.value++
    if (track) record(['k', kind])
  }

  function showKind(kind: string) {
    hiddenKinds.delete(kind); structure.value++
    steps.value = steps.value.filter(s => !(s[0] === 'k' && s[1] === kind))
  }

  function showAll() {
    hidden.clear(); hiddenKinds.clear(); structure.value++
    steps.value = steps.value.filter(s => s[0] !== 'h' && s[0] !== 'k')
  }

  async function apply(step: Step) {
    if (step[0] === 'e') return expand(step[1], true)
    if (step[0] === 'g') return loadGroup(step[1], step[2], true)
    if (step[0] === 'h') return hide(step[1])
    if (step[0] === 'k') return hideKind(step[1])
    if (step[0] === 'c') return collapse(step[1])
  }

  function kindOf(data: GraphNodeData) {
    return data.kind === 'group' ? data.group?.kind ?? 'group' : data.kind
  }

  function isVisible(data: GraphNodeData): boolean {
    if (hidden.has(data.id) || hiddenKinds.has(kindOf(data))) return false
    if (data.col !== undefined && data.id !== seedId.value && data.id !== cardId.value) {
      if (lens.value === 'access' && data.col < 0) return false
      if (lens.value === 'exposure' && data.col > 0) return false
    }
    if (data.parent) {
      const parent = nodes.get(data.parent)
      if (parent && !isVisible(parent)) return false
    }
    return true
  }

  function displayLabel(data: GraphNodeData): string {
    if (data.kind === 'group' && data.group) {
      const g = data.group
      const total = groups.get(data.id)?.total ?? g.count
      const count = total === null ? `${g.loaded}+` : g.loaded ? `${g.loaded} of ${total.toLocaleString()}` : total.toLocaleString()
      return `${data.label} (${count})`
    }
    return data.label
  }

  const visibleNodes = computed(() => {
    structure.value // eslint-disable-line no-unused-expressions
    return [...nodes.values()].filter(isVisible)
  })

  const elements = computed<ElementDefinition[]>(() => {
    const shown = new Map(visibleNodes.value.map(n => [n.id, n]))
    const parents = new Set([...shown.values()].map(n => n.parent).filter(Boolean))
    const out: ElementDefinition[] = []
    for (const data of shown.values()) {
      const classes = [data.id === seedId.value ? 'seed' : '', parents.has(data.id) ? 'compound' : ''].filter(Boolean).join(' ')
      const label = displayLabel(data)
      out.push({
        group: 'nodes',
        data: {
          ...data,
          label,
          parent: data.parent && shown.has(data.parent) ? data.parent : undefined,
          ...nodeVisuals(data.kind === 'group' ? 'group' : data.kind, data.risk_level, label),
        },
        classes,
      })
    }
    const visibleEdges = [...edges.values()].filter(e => shown.has(e.source) && shown.has(e.target))
    const labelled = visibleEdges.length <= 12
    for (const data of visibleEdges) {
      const s = shown.get(data.source)!, t = shown.get(data.target)!
      const inGroup = (n: GraphNodeData, other: GraphNodeData) =>
        !!n.parent && shown.get(n.parent)?.kind === 'group' && shown.get(n.parent)?.group?.anchor === other.id
      const classes = [inGroup(s, t) || inGroup(t, s) ? 'in-group' : '', labelled ? 'labelled' : ''].filter(Boolean).join(' ')
      out.push({ group: 'edges', data: { ...data }, classes })
    }
    return out
  })

  const kinds = computed(() => {
    structure.value // eslint-disable-line no-unused-expressions
    const counts = new Map<string, number>()
    for (const data of nodes.values()) {
      if (data.kind === 'group') continue
      counts.set(data.kind, (counts.get(data.kind) ?? 0) + 1)
    }
    for (const kind of hiddenKinds) if (!counts.has(kind)) counts.set(kind, 0)
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  })

  return {
    families, family, excludeKind, excludeNative, certainty, filters, warnings, nodes, edges, hidden, hiddenKinds, expanded, expanding, summaries, groups, steps,
    seedId, cardId, lens, loading, error, truncated, structure, elements, kinds, visibleNodes,
    seed, load, expand, loadGroup, collapse, hide, hideKind, showKind, showAll, reset,
  }
}

export type GraphExplorerState = ReturnType<typeof useGraphExplorer>
