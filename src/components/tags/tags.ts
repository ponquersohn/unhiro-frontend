// Tag chips: one colour per tag key, so `audience:…` tags look alike everywhere.
import { defineComponent, h, type PropType } from 'vue'
import type { TagKind } from '@/lib/api'
import type { EntityKind } from '@/lib/entities'

const COLOURS = [
  'bg-sky-500/15 text-sky-300 border-sky-500/30',
  'bg-violet-500/15 text-violet-300 border-violet-500/30',
  'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  'bg-amber-500/15 text-amber-300 border-amber-500/30',
  'bg-rose-500/15 text-rose-300 border-rose-500/30',
  'bg-teal-500/15 text-teal-300 border-teal-500/30',
  'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  'bg-lime-500/15 text-lime-300 border-lime-500/30',
]

export function tagClass(tag: string): string {
  const key = tag.split(':')[0]
  let hash = 0
  for (const c of key) hash = (hash * 31 + c.charCodeAt(0)) >>> 0
  return COLOURS[hash % COLOURS.length]
}

export const TAG_KINDS: TagKind[] = ['users', 'groups', 'service-principals', 'apps', 'azure', 'directory', 'aws', 'azure_devops', 'personas']
export const isTagKind = (kind?: EntityKind | string | null): kind is TagKind => !!kind && (TAG_KINDS as string[]).includes(kind)

export const TagChip = defineComponent({
  name: 'TagChip',
  props: { tag: { type: String, required: true }, title: { type: String, default: undefined } },
  setup(props, { slots }) {
    return () =>
      h('span', { class: ['inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] font-mono leading-none whitespace-nowrap', tagClass(props.tag)], title: props.title ?? props.tag }, [
        props.tag,
        slots.default?.(),
      ])
  },
})

// AG Grid cell for a list of tags.
export const TagsCell = defineComponent({
  name: 'TagsCell',
  props: { params: { type: Object as PropType<{ value?: string[] | null }>, required: true } },
  setup(props) {
    return () => {
      const tags = props.params.value || []
      if (!tags.length) return h('span', { class: 'text-slate-600' }, '—')
      return h('div', { class: 'flex items-center gap-1 overflow-hidden h-full', title: tags.join('\n') }, tags.map((t) => h(TagChip, { key: t, tag: t })))
    }
  },
})

/** As the backend stores tags (tagging.normalize): `Env: Prod` → `env:prod`; '' when nothing usable is left. */
export function normalizeTag(text: string): string {
  const clean = text.trim().toLowerCase().replace(/[^a-z0-9._:/@-]+/g, '-')
  const at = clean.indexOf(':')
  const strip = (s: string) => s.replace(/^-+|-+$/g, '')
  const key = strip(at < 0 ? clean : clean.slice(0, at))
  const value = at < 0 ? '' : strip(clean.slice(at + 1))
  if (!key || (at >= 0 && !value)) return ''
  const tag = at < 0 ? key : `${key}:${value}`
  return tag.length <= 100 ? tag : ''
}
