// Client-side table export (CSV / JSON) shared by DataGrid, ExportMenu and the
// ad-hoc tables (workbench results, entity detail, dashboard panels).

export type ExportFormat = 'csv' | 'json' | 'jsonl'

export interface ExportColumn<T = any> {
  header: string
  value: (row: T) => unknown
}

export interface ExportData<T = any> {
  rows: T[]
  // CSV columns. When omitted, every key seen across the rows becomes a column.
  columns?: ExportColumn<T>[]
  // JSON payload override (defaults to `rows`).
  json?: unknown
  // True when the export stopped at the row cap — surfaced to the user.
  truncated?: boolean
  // Overrides the default "capped" message (e.g. the connected-items cap).
  notice?: string
}

export interface ExportProgress {
  rows: number
  total?: number
  // e.g. 'Rows' while paging, 'Details' while fetching connected items.
  phase?: string
}

export interface ExportOptions {
  // Fetch each row's detail and add connected items (permissions, owners, credentials…).
  enrich: boolean
  // CSV column ids picked in the export menu (see ExportColumnChoice). Undefined = source defaults.
  columns?: string[]
}

/** A column the user can tick in the export menu's column picker. */
export interface ExportColumnChoice {
  id: string
  label: string
  // Ticked when the user has no saved selection for this table.
  default: boolean
  // 'table' = a grid column; 'field' = a raw row field not shown in the grid.
  group: 'table' | 'field'
}

export type ExportSource<T = any> = (ctx: { signal: AbortSignal; progress: (p: ExportProgress) => void; options: ExportOptions }) => Promise<ExportData<T>>

/**
 * Per-row "connected items" enrichment for exports. `fetch` loads the row's detail;
 * the result is attached as `row.connected` (full fidelity in JSON/JSONL) and the
 * CSV gets `columns` — flat summaries computed from that detail.
 */
export interface ExportEnricher<T = any, D = any> {
  label: string
  fetch: (row: T) => Promise<D>
  columns: ExportColumn<{ connected?: D }>[]
  maxRows?: number
}

/** Default ceiling for enriched exports (one detail request per row). */
export const MAX_ENRICH_ROWS = 10_000

/** Run `fn` over items with bounded concurrency, reporting progress; stops early on abort. */
export async function mapLimit<I, O>(items: I[], limit: number, fn: (item: I) => Promise<O>, signal: AbortSignal, onProgress?: (done: number) => void): Promise<O[]> {
  const out = new Array<O>(items.length)
  let next = 0
  let done = 0
  async function worker() {
    while (next < items.length && !signal.aborted) {
      const i = next++
      out[i] = await fn(items[i])
      onProgress?.(++done)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

/** Attach `connected` detail to rows (capped) and extend the CSV columns. */
export async function enrichRows<T extends Record<string, any>>(
  data: ExportData<T>,
  enricher: ExportEnricher<T>,
  ctx: { signal: AbortSignal; progress: (p: ExportProgress) => void },
): Promise<ExportData<any>> {
  const cap = enricher.maxRows ?? MAX_ENRICH_ROWS
  const rows = data.rows.slice(0, cap)
  ctx.progress({ rows: 0, total: rows.length, phase: 'Details' })
  const enriched = await mapLimit(
    rows,
    8,
    async (row) => {
      try {
        return { ...row, connected: await enricher.fetch(row) }
      } catch {
        return { ...row, connected: { error: 'Failed to load connected items' } }
      }
    },
    ctx.signal,
    (done) => ctx.progress({ rows: done, total: rows.length, phase: 'Details' }),
  )
  const capped = data.rows.length > cap
  return {
    rows: enriched,
    columns: [...(data.columns ?? inferColumns(rows)), ...(enricher.columns as ExportColumn<any>[])],
    // Keep the caller's JSON shaping for the base fields, re-attaching `connected`.
    json: Array.isArray(data.json) ? (data.json as any[]).slice(0, cap).map((j, i) => ({ ...j, connected: enriched[i]?.connected })) : enriched,
    truncated: capped || data.truncated,
    notice: capped ? `Connected items are limited to the first ${cap.toLocaleString()} rows — narrow the filters, or export without connected items for all rows.` : data.notice,
  }
}

/** Hard ceiling for paged (server-side) exports, so a 400k-row table can't hang the tab. */
export const MAX_EXPORT_ROWS = 100_000

/** Read a dotted path (`a.b.c`) off an object. */
export function getPath(obj: any, path: string): unknown {
  return path.split('.').reduce((acc, key) => (acc == null ? acc : acc[key]), obj)
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (Array.isArray(value)) return value.map((v) => (typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v))).join('; ')
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

function csvEscape(text: string): string {
  // Neutralise spreadsheet formula injection (=, +, -, @ at the start of a cell).
  const safe = /^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text) ? `'${text}` : text
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

export function inferColumns<T extends Record<string, any>>(rows: T[]): ExportColumn<T>[] {
  const keys: string[] = []
  const seen = new Set<string>()
  for (const row of rows) for (const k of Object.keys(row ?? {})) if (!seen.has(k)) { seen.add(k); keys.push(k) }
  return keys.map((k) => ({ header: k, value: (row: T) => row?.[k] }))
}

export function toCsv<T>(rows: T[], columns: ExportColumn<T>[]): string {
  const lines = [columns.map((c) => csvEscape(c.header)).join(',')]
  for (const row of rows) lines.push(columns.map((c) => csvEscape(cellText(c.value(row)))).join(','))
  return lines.join('\r\n')
}

export function downloadFile(filename: string, content: string, mime: string) {
  // BOM so Excel opens UTF-8 CSVs (non-ASCII names) correctly.
  const blob = new Blob([mime.startsWith('text/csv') ? '﻿' + content : content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function stamp() {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`
}

export function safeFilename(name: string) {
  return (name || 'export').trim().replace(/[^\w.-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'export'
}

export function exportData<T extends Record<string, any>>(format: ExportFormat, name: string, data: ExportData<T>) {
  const base = `${safeFilename(name)}-${stamp()}`
  const payload = data.json ?? data.rows
  if (format === 'json') {
    downloadFile(`${base}.json`, JSON.stringify(payload, null, 2), 'application/json')
  } else if (format === 'jsonl') {
    // One JSON object per line (NDJSON) — streams into jq, BigQuery, Splunk, pandas…
    const lines = Array.isArray(payload) ? payload.map((r) => JSON.stringify(r)) : [JSON.stringify(payload)]
    downloadFile(`${base}.jsonl`, lines.join('\n') + '\n', 'application/x-ndjson')
  } else {
    downloadFile(`${base}.csv`, toCsv(data.rows, data.columns ?? inferColumns(data.rows)), 'text/csv;charset=utf-8')
  }
}

/** Build an ExportSource for an in-memory array (no paging). */
export function staticSource<T>(rows: () => T[], columns?: ExportColumn<T>[]): ExportSource<T> {
  return async () => ({ rows: rows(), columns })
}
