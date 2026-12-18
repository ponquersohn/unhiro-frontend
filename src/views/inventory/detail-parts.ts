// Tiny presentational helpers shared by the inventory detail drawers.
import { defineComponent, h, type PropType } from 'vue'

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
