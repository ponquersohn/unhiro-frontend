export interface Target { platform: string; entity: string; label: string; key: string }
export interface Step { type: string; reverse: boolean; capability?: string }
export interface PathCatalog {
  targets: Target[]
  relationships: { type: string; kinds: string[] }[]
  capabilities: string[]
}

export function composePath(target: Target, steps: Step[]) {
  const pattern = steps.map(({ type, reverse, capability }, i) => {
    const filter = type === 'ADO_AZURE_ACCESS' && capability ? ` {kind: '${capability}'}` : ''
    const edge = `[r${i + 1}:${type}${filter}]`
    return (reverse ? `<-${edge}-` : `-${edge}->`) + `(n${i + 1})`
  }).join('')
  return [
    `MATCH path=(n:${target.label})${pattern}`,
    'WHERE all(x IN nodes(path) WHERE coalesce(x.coverage, "") <> "Stale")',
    `RETURN n.${target.key} AS entity_id, n.source_platform_id AS source_platform_id,`,
    '       {path: [x IN nodes(path) | coalesce(x.display_name,x.name,x.uid,x.object_id,x.id)],',
    '        steps: [r IN relationships(path) | {type:type(r), capability:r.capability, confidence:r.confidence}],',
    '        gates: [x IN nodes(path) WHERE x.gate IS NOT NULL | x.gate]} AS evidence',
  ].join('\n')
}
