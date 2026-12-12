// HTTP API + static files. In production the Cloudflare Worker serves web/ and proxies /api/* here.
import type { IncomingMessage, ServerResponse } from 'node:http'
import { readFile } from 'node:fs/promises'
import { join, normalize, extname } from 'node:path'
import type { Asklane } from './asklane.ts'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.mp4': 'video/mp4', '.webp': 'image/webp',
}
const WINDOW_MS = 10 * 60_000
const DEFAULT_LIMITS: Record<string, number> = { sessions: 10, fans: 20, questions: 40, resolve: 200 }

export function handler(app: Asklane, o: { webDir: string; proxyKey?: string; limits?: Record<string, number> }) {
  const limits = { ...DEFAULT_LIMITS, ...o.limits }
  const hits = new Map<string, { n: number; at: number }>()
  const limited = (ip: string, bucket: string) => {
    const k = ip + '|' + bucket, now = Date.now(), h = hits.get(k)
    if (!h || now - h.at > WINDOW_MS) { hits.set(k, { n: 1, at: now }); return false }
    return ++h.n > limits[bucket]
  }

  return async (req: IncomingMessage, res: ServerResponse) => {
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
      res.end(JSON.stringify(body))
    }
    try {
      const url = new URL(req.url ?? '/', 'http://x')
      const p = url.pathname
      if (!p.startsWith('/api/')) return await serveStatic(o.webDir, p, res)

      // The Worker passes the visitor's address; trust it only with the shared proxy key.
      const viaProxy = o.proxyKey && req.headers['x-proxy-key'] === o.proxyKey
      const ip = (viaProxy && String(req.headers['x-client-ip'] ?? '')) || req.socket.remoteAddress || '?'
      const body = req.method === 'POST' ? await readJson(req) : {}
      const key = String(req.headers['x-host-key'] ?? '')
      const m = (re: RegExp) => p.match(re)
      const rate = (bucket: string) => { if (limited(ip, bucket)) throw Object.assign(new Error('too many requests, try again in a few minutes'), { status: 429 }) }
      let r: RegExpMatchArray | null

      if (req.method === 'GET' && p === '/api/health') {
        const nodes = await app.nodes().catch((e: Error) => ({ error: e.message }))
        return send(200, { ok: !(nodes as any).error, nodes })
      }
      if (req.method === 'GET' && p === '/api/stats') return send(200, app.stats())
      if (req.method === 'POST' && p === '/api/sessions') { rate('sessions'); return send(200, app.createSession(body)) }
      if (req.method === 'POST' && p === '/api/fans') { rate('fans'); return send(200, app.createFan(body)) }
      if (req.method === 'GET' && (r = m(/^\/api\/sessions\/([\w-]+)$/))) return send(200, app.sessionView(r[1]))
      if (req.method === 'POST' && (r = m(/^\/api\/sessions\/([\w-]+)\/host-check$/))) return send(200, { ok: app.checkHostKey(r[1], key) })
      if (req.method === 'POST' && (r = m(/^\/api\/sessions\/([\w-]+)\/end$/))) { rate('resolve'); return send(200, await app.endSession(r[1], key)) }
      if (req.method === 'POST' && (r = m(/^\/api\/sessions\/([\w-]+)\/questions$/))) {
        rate('questions')
        return send(200, await app.ask({ sessionId: r[1], fanId: body.fanId, text: body.text, amount: body.amount }))
      }
      if (req.method === 'GET' && (r = m(/^\/api\/fans\/([\w-]+)$/))) return send(200, app.fanView(r[1]))
      if (req.method === 'POST' && (r = m(/^\/api\/questions\/([\w-]+)\/(answer|skip)$/))) {
        rate('resolve')
        return send(200, r[2] === 'answer' ? await app.answer(r[1], key) : await app.skip(r[1], key))
      }
      if (req.method === 'GET' && (r = m(/^\/api\/questions\/([\w-]+)\/proof$/))) return send(200, await app.proof(r[1]))
      return send(404, { error: 'not found' })
    } catch (e) {
      const err = e as Error & { status?: number }
      if (!err.status) console.error(new Date().toISOString(), req.method, req.url, err.message)
      send(err.status ?? 500, { error: err.status ? err.message : 'node error: ' + err.message })
    }
  }
}

async function readJson(req: IncomingMessage): Promise<any> {
  let raw = ''
  for await (const chunk of req) {
    raw += chunk
    if (raw.length > 8192) throw Object.assign(new Error('request body too large'), { status: 413 })
  }
  try { return raw ? JSON.parse(raw) : {} } catch { throw Object.assign(new Error('body must be JSON'), { status: 400 }) }
}

async function serveStatic(webDir: string, path: string, res: ServerResponse) {
  const rel = normalize(decodeURIComponent(path === '/' ? '/index.html' : path)).replace(/^(\.\.[/\\])+/, '')
  const file = join(webDir, rel)
  if (!file.startsWith(normalize(webDir)) || rel.includes('..')) { res.writeHead(404).end('not found'); return }
  try {
    const data = await readFile(file)
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' })
    res.end(data)
  } catch { res.writeHead(404).end('not found') }
}
