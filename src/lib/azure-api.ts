export async function azureRequest(platformId: number, path: string, method = 'GET', body?: unknown) {
  const url = new URL('/api/v1/azure/' + path, location.origin)
  url.searchParams.set('platform_id', String(platformId))
  const raw = typeof body === 'string'
  const response = await fetch(url, {
    method,
    headers: { 'Content-Type': raw ? 'text/plain' : 'application/json' },
    cache: 'no-store',
    body: raw ? body : JSON.stringify(body),
  })
  if (!response.ok) throw Error('Azure request failed (' + response.status + '). Check platform and credentials.')
  return response.json()
}
