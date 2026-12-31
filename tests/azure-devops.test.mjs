import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { createServer } from 'vite'

const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, watch: null } })
after(() => server.close())
const { composePath } = await server.ssrLoadModule('/src/lib/rule-path.ts')
const { entityFromGraph, entityHref } = await server.ssrLoadModule('/src/lib/entities.ts')

test('a pipeline path can be refined to a specific Azure capability', () => {
  const cypher = composePath({ label: 'ADOObject', key: 'uid' }, [
    { type: 'ADO_AUTHORIZED', reverse: false },
    { type: 'ADO_AZURE_ACCESS', reverse: false, capability: 'CAN_MANAGE_ACCESS' },
  ])
  assert.match(cypher, /ADO_AUTHORIZED\]->\(n1\)-\[r2:ADO_AZURE_ACCESS \{kind: 'CAN_MANAGE_ACCESS'\}/)
  assert.match(cypher, /n.uid AS entity_id, n.source_platform_id AS source_platform_id/)
  assert.match(cypher, /gates: .* AS evidence/)
})

test('inbound paths retain the target identifier', () => {
  const cypher = composePath({ label: 'EntraIDUser', key: 'object_id' }, [{ type: 'ADO_ACCOUNT', reverse: true }])
  assert.match(cypher, /\(n:EntraIDUser\)<-\[r1:ADO_ACCOUNT\]-\(n1\)/)
  assert.match(cypher, /n.object_id AS entity_id/)
})

test('a graph object opens the correct DevOps source', () => {
  const node = entityFromGraph(['ADOPipeline', 'ADOObject'], { uid: 'demo', display_name: 'Build', source_platform_id: 7 })
  assert.equal(node.name, 'Build')
  assert.equal(entityHref(node.kind, node.id, node.platform_id), '/entities/azure_devops/demo?platform_id=7')
})

test('DevOps inventory keeps the grid filters, sort and source across pages', async () => {
  const { http, devOpsApi } = await server.ssrLoadModule('/src/lib/api.ts')
  const row = { uid: 'demo', display_name: 'Build', source_platform_id: 7 }
  const filters = {
    kind: 'pipeline', platform_id: 7, search: 'build', sort: 'display_name', sort_order: 'desc',
    filter_model: JSON.stringify({ queue_status: { filterType: 'text', type: 'equals', filter: 'enabled' } }),
  }
  const original = http.get
  try {
    http.get = async (path, { params }) => {
      assert.equal(path, '/azure-devops/inventory')
      assert.deepEqual(params, { ...filters, offset: 200, limit: 100 })
      return { data: { total: 201, items: [{ properties: row }] } }
    }
    const result = await devOpsApi.list({ ...filters, page: 3, page_size: 100 })
    assert.deepEqual(result, { items: [row], total: 201, page: 3, page_size: 100, total_pages: 3 })
  } finally {
    http.get = original
  }
})
