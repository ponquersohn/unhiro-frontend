// The settings form of a platform is built from the schema in the platform catalog,
// so a setting added to an integration shows up without a change here.
import type { CatalogPlatform, SettingSchema } from '@/lib/api'

export type Config = Record<string, unknown>
export type Setting = SettingSchema & { key: string; kind: string }

export function settings(platform?: CatalogPlatform): Setting[] {
  return Object.entries(platform?.config_schema.properties ?? {})
    .filter(([, spec]) => !spec.ui?.hidden)
    .map(([key, spec]) => ({
      ...spec,
      key,
      kind: spec.enum ? 'enum' : spec.ui?.platform_type ? 'platform' : spec.type ?? spec.anyOf?.find((t) => t.type !== 'null')?.type ?? 'string',
    }))
}

export function defaults(platform?: CatalogPlatform): Config {
  return Object.fromEntries(settings(platform).map((s) => [s.key, s.kind === 'array' ? [] : s.default ?? null]))
}

export const isVisible = (setting: Setting, config: Config) =>
  Object.entries(setting.ui?.when ?? {}).every(([key, value]) => config[key] === value)

export function missing(platform: CatalogPlatform | undefined, config: Config): string[] {
  return settings(platform)
    .filter((s) => s.ui?.required && isVisible(s, config))
    .filter((s) => { const v = config[s.key]; return Array.isArray(v) ? !v.length : v == null || String(v).trim() === '' })
    .map((s) => s.title ?? s.key)
}

/** What to send: a list that is switched off must be empty. */
export function payload(platform: CatalogPlatform | undefined, config: Config): Config {
  const hidden = settings(platform).filter((s) => s.kind === 'array' && !isVisible(s, config))
  // Left out, a setting without a default gets the one the server makes for it.
  const unset = settings(platform).filter((s) => s.type === 'string' && s.default === undefined && config[s.key] == null)
  const sent = Object.fromEntries(Object.entries(config).filter(([key]) => !unset.some((s) => s.key === key)))
  return { ...sent, ...Object.fromEntries(hidden.map((s) => [s.key, []])) }
}
