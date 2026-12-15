import type { IncomingMessage, ServerResponse } from 'node:http'
import { createHash } from 'node:crypto'
import { statSync } from 'node:fs'
import { join } from 'node:path'
import { catalog } from './catalog.ts'
import { castle } from './data/schloss.ts'

export function application(root: string) {
  return catalog([castle], (name) => (statSync(join(root, name), { throwIfNoEntry: false })?.size ?? 0) > 0)
}

export function api(records: ReadonlyMap<string, string>) {
  const etags = new Map(
    [...records].map(([key, json]) => [key, '"' + createHash('sha256').update(json).digest('hex') + '"']),
  )
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const path = (req.url ?? '/').split('?')[0]
    if (!path.startsWith('/api/')) return next()
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    const key = path.slice(1)
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' })
      return res.end(JSON.stringify({ error: 'method_not_allowed' }))
    }
    const body = records.get(key)
    if (!body) {
      res.statusCode = 404
      return res.end(JSON.stringify({ error: 'not_found' }))
    }
    const tag = etags.get(key)!
    res.setHeader('ETag', tag)
    res.setHeader('Cache-Control', 'public, no-cache')
    if (req.headers['if-none-match'] === tag) {
      res.statusCode = 304
      return res.end()
    }
    res.setHeader('Content-Length', Buffer.byteLength(body))
    res.end(req.method === 'HEAD' ? undefined : body)
  }
}
