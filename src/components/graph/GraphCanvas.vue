<template>
  <div ref="container" class="h-full w-full rounded-lg bg-surface" />
</template>

<script setup lang="ts">
// Pure renderer: elements in, interactions out. Keeps one Cytoscape instance and
// diffs element changes into it, so expanding never resets the view.
import { onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import cytoscape, { type Core, type ElementDefinition } from 'cytoscape'
import { graphStyle } from '@/lib/graph/style'
import { layoutOptions } from '@/lib/graph/layouts'
import type { LayoutName } from '@/lib/graph/types'

export type Selection = { type: 'node' | 'edge'; id: string } | null

const props = withDefaults(defineProps<{
  elements: ElementDefinition[]
  layout: LayoutName
  spacing?: number
  /** Changes when the node set changes; re-runs the layout. */
  structure: number
  search?: string
  selected?: Selection
}>(), { spacing: 1, search: '', selected: null })

const emit = defineEmits<{
  (e: 'select', selection: Selection): void
  (e: 'expand', id: string): void
}>()

const container = ref<HTMLElement | null>(null)
const cy = shallowRef<Core | null>(null)
let firstLayout = true

function sync(elements: ElementDefinition[]) {
  const graph = cy.value
  if (!graph) return
  const wanted = new Map(elements.map(e => [String(e.data.id), e]))
  graph.batch(() => {
    graph.elements().forEach(ele => {
      if (!wanted.has(ele.id())) graph.remove(ele)
    })
    // Parents first so children can attach to them.
    const fresh = elements
      .filter(e => graph.getElementById(String(e.data.id)).empty())
      .sort((a, b) => Number(a.group === 'edges') - Number(b.group === 'edges') || Number(!!a.data.parent) - Number(!!b.data.parent))
    if (fresh.length) graph.add(fresh)
    for (const def of elements) {
      const ele = graph.getElementById(String(def.data.id))
      if (ele.empty()) continue
      if (ele.isNode() && (ele.data('parent') ?? null) !== (def.data.parent ?? null)) {
        ele.move({ parent: def.data.parent ?? null })
      }
      const { id: _id, parent: _parent, source: _source, target: _target, ...rest } = def.data
      ele.data(rest)
      ele.classes(def.classes ?? '')
    }
  })
  applySearch()
  applySelection()
}

/** Select the chosen element and keep its relations visible, including edges a group box hides. */
function applySelection() {
  const graph = cy.value
  if (!graph) return
  const selection = props.selected
  graph.batch(() => {
    graph.elements().unselect()
    graph.edges().removeClass('pinned')
    if (!selection) return
    const ele = graph.getElementById(selection.id)
    if (ele.empty()) return
    ele.select()
    if (ele.isNode()) ele.connectedEdges().addClass('pinned')
  })
}

function runLayout(fitAfter = false) {
  const graph = cy.value
  if (!graph || graph.nodes().empty()) return
  graph.resize()
  const layout = graph.layout(layoutOptions(graph, props.layout, props.spacing))
  layout.one('layoutstop', () => {
    if (fitAfter || firstLayout || !inView()) fit()
    firstLayout = false
  })
  layout.run()
}

/** True when every visible element is inside the viewport. */
function inView() {
  const graph = cy.value
  if (!graph) return true
  const view = graph.extent()
  const box = graph.elements(':visible').boundingBox({})
  return box.x1 >= view.x1 && box.x2 <= view.x2 && box.y1 >= view.y1 && box.y2 <= view.y2
}

function fit() {
  const graph = cy.value
  if (!graph) return
  graph.fit(undefined, 40)
  if (graph.zoom() > 1.4) graph.zoom(1.4).center()
}

function applySearch() {
  const graph = cy.value
  if (!graph) return
  const term = props.search.trim().toLowerCase()
  graph.batch(() => {
    graph.nodes().removeClass('match')
    graph.elements().removeClass('dim')
    if (!term) return
    const hits = graph.nodes().filter(n => String(n.data('label') ?? '').toLowerCase().includes(term))
    hits.addClass('match')
    graph.elements().difference(hits.union(hits.ancestors())).addClass('dim')
  })
}

function highlight(target: any) {
  const graph = cy.value
  if (!graph || props.search.trim()) return
  const related = target.isNode()
    ? target.closedNeighborhood().union(target.ancestors()).union(target.descendants())
    : target.union(target.connectedNodes())
  graph.elements().difference(related).difference(related.ancestors()).addClass('dim')
  ;(target.isNode() ? target.connectedEdges() : target).addClass('highlight')
}

function clearHighlight() {
  const graph = cy.value
  if (!graph) return
  graph.elements().removeClass('highlight')
  if (!props.search.trim()) graph.elements().removeClass('dim')
}

onMounted(() => {
  cy.value = cytoscape({
    container: container.value,
    style: graphStyle(),
    wheelSensitivity: 0.3,
    maxZoom: 3,
    minZoom: 0.05,
    boxSelectionEnabled: false,
    selectionType: 'single',
  })
  const graph = cy.value
  graph.on('mouseover', 'node, edge', evt => highlight(evt.target))
  graph.on('mouseout', 'node, edge', clearHighlight)
  graph.on('tap', 'node', evt => emit('select', { type: 'node', id: evt.target.id() }))
  graph.on('tap', 'edge', evt => emit('select', { type: 'edge', id: evt.target.id() }))
  graph.on('tap', evt => { if (evt.target === graph) emit('select', null) })
  graph.on('dbltap', 'node', evt => emit('expand', evt.target.id()))
  sync(props.elements)
  runLayout(true)
  observer.observe(container.value!)
})

const observer = new ResizeObserver(() => cy.value?.resize())

watch(() => props.elements, elements => sync(elements))
watch(() => props.structure, () => runLayout())
watch(() => [props.layout, props.spacing], () => runLayout(true))
watch(() => props.search, applySearch)
watch(() => props.selected, applySelection)

onBeforeUnmount(() => {
  observer.disconnect()
  cy.value?.destroy()
})

defineExpose({
  fit,
  relayout: () => runLayout(true),
  center: (id: string) => {
    const ele = cy.value?.getElementById(id)
    if (ele?.nonempty()) cy.value!.animate({ center: { eles: ele }, duration: 200 })
  },
})
</script>
