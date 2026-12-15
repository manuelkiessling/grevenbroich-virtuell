import { createServer } from 'node:http'
import { readdirSync, createReadStream, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { application, api } from './http.ts'

const root = 'dist'
const handle = api(application(root))
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css',
  '.bin': 'application/octet-stream',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
}
const files = new Set(
  readdirSync(root, { recursive: true })
    .map(String)
    .filter((f) => mime[extname(f)]),
)
const server = createServer((req, res) =>
  handle(req, res, () => {
    const path = (req.url ?? '/').split('?')[0]
    const key = path === '/' ? 'index.html' : path.slice(1)
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' })
      return res.end()
    }
    if (!files.has(key)) {
      res.writeHead(404)
      return res.end()
    }
    const file = join(root, key)
    res.writeHead(200, {
      'Content-Type': mime[extname(key)],
      'Content-Length': statSync(file).size,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': key.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    })
    if (req.method === 'HEAD') return res.end()
    createReadStream(file)
      .on('error', () => res.destroy())
      .pipe(res)
  }),
)
const port = Number(process.env.PORT ?? 4173)
server.listen(port, process.env.HOST ?? '127.0.0.1', () =>
  console.log('Grevenbroich virtuell · Port ' + port),
)
