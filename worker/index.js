// Serves web/ from Cloudflare and forwards /api/* to the Asklane backend on the node PC (via a Cloudflare tunnel).
// ORIGIN and PROXY_KEY are set at deploy time by scripts/keep-alive.sh whenever the tunnel address changes.
const offline = () => Response.json({ error: 'The demo Fiber nodes are offline right now.', offline: true }, { status: 503 })

export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req)
    if (!env.ORIGIN) return offline()
    const headers = new Headers({
      'content-type': req.headers.get('content-type') ?? 'application/json',
      'x-proxy-key': env.PROXY_KEY ?? '',
      'x-client-ip': req.headers.get('cf-connecting-ip') ?? '',
    })
    if (req.headers.has('x-host-key')) headers.set('x-host-key', req.headers.get('x-host-key'))
    try {
      const r = await fetch(env.ORIGIN + url.pathname + url.search, {
        method: req.method, headers, body: req.method === 'POST' ? await req.text() : undefined, signal: AbortSignal.timeout(30_000),
      })
      if (r.status === 502 || r.status === 530 || r.status >= 520) return offline() // tunnel or PC down
      return new Response(r.body, { status: r.status, headers: { 'content-type': r.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store' } })
    } catch { return offline() }
  },
}
