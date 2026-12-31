// Tiny presentational helpers shared by the inventory detail drawers.
import { defineComponent, h, type PropType } from 'vue'
import RiskBadge from '@/components/ui/RiskBadge.vue'

export const RiskCell = defineComponent({
  props: { params: { type: Object as PropType<{ value?: string | null }>, required: true } },
  setup: props => () => h(RiskBadge, { level: props.params.value }),
})

// A label/value row inside a <dl>. Renders nothing when the value is empty.
export const Field = defineComponent({
  name: 'DetailField',
  props: {
    label: { type: String, required: true },
    value: { type: [String, Number, Boolean] as PropType<string | number | boolean | null | undefined>, default: undefined },
    mono: { type: Boolean, default: false },
  },
  setup(props) {
    return () => {
      if (props.value === undefined || props.value === null || props.value === '') return null
      return h('div', { class: 'flex items-baseline justify-between gap-3' }, [
        h('dt', { class: 'text-slate-500 shrink-0' }, props.label),
        h(
          'dd',
          { class: ['truncate text-right text-slate-300', props.mono ? 'font-mono' : ''], title: String(props.value) },
          String(props.value),
        ),
      ])
    }
  },
})

// A titled list section; children are <li> rows passed via the default slot.
export const Section = defineComponent({
  name: 'DetailSection',
  props: { label: { type: String, required: true } },
  setup(props, { slots }) {
    return () =>
      h('section', {}, [
        h('h4', { class: 'text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2' }, props.label),
        h('ul', { class: 'space-y-1.5 text-xs' }, slots.default?.()),
      ])
  },
})

const DATE = /^\d{4}-\d\d-\d\dT\d\d:\d\d/
const attributeText = (value: unknown): string =>
  typeof value === 'string' && DATE.test(value)
    ? new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : Array.isArray(value)
      ? value.map(attributeText).join(' · ')
      : typeof value === 'boolean'
        ? (value ? 'Yes' : 'No')
        : String(value)

// Additional Entra attributes, labelled with their Graph names.
export const Attributes = defineComponent({
  name: 'DetailAttributes',
  props: { items: { type: Array as PropType<{ name: string; value: unknown }[] | undefined>, default: undefined } },
  setup(props) {
    return () => {
      if (!props.items?.length) return null
      return h('section', {}, [
        h('h4', { class: 'text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2' }, `Attributes (${props.items.length})`),
        h('dl', { class: 'space-y-1.5' }, props.items.map((item) => {
          const text = attributeText(item.value)
          return h('div', { key: item.name, class: 'flex items-baseline justify-between gap-3' }, [
            h('dt', { class: 'text-slate-500 truncate min-w-0', title: item.name }, item.name),
            h('dd', { class: 'truncate text-right text-slate-300 max-w-[60%]', title: text }, text),
          ])
        })),
      ])
    }
  },
})
