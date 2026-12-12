import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createAsklane } from '../server/asklane.ts'
import { handler } from '../server/http.ts'
import { fakeFiber } from './fake-fiber.ts'

async function serve(limits?: Record<string, number>) {
  const f = fakeFiber()
  const app = createAsklane({ host: f.host, fans: f.fans, sleep: async () => {} })
  const srv = createServer(handler(app, { webDir: new URL('../web/', import.meta.url).pathname, limits }))
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${(srv.address() as any).port}`
  const call = async (method: string, path: string, body?: object, headers: Record<string, string> = {}) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) })
    return { status: r.status, body: await r.json().catch(() => null) }
  }
  return { call, close: () => srv.close(), base }
}

test('full loop over HTTP: create AMA, ask, answer, skip, end', async (t) => {
  const { call, close } = await serve()
  t.after(close)
  const s = (await call('POST', '/api/sessions', { title: 'CKB AMA', hostName: 'Ana', minutes: 30 })).body
  const fan = (await call('POST', '/api/fans', { name: 'Bo' })).body
  const ask = (text: string, amount: number) => call('POST', `/api/sessions/${s.id}/questions`, { fanId: fan.id, text, amount })
  const q1 = (await ask('first', 10)).body
  const q2 = (await ask('second', 5)).body
  assert.equal(q1.status, 'held')
  const key = { 'x-host-key': s.hostKey }
  assert.equal((await call('POST', `/api/questions/${q1.id}/answer`, {}, { 'x-host-key': 'bad' })).status, 400)
  assert.equal((await call('POST', `/api/questions/${q1.id}/answer`, {}, key)).body.status, 'answered')
  assert.equal((await call('POST', `/api/questions/${q2.id}/skip`, {}, key)).body.status, 'released')
  const proof = (await call('GET', `/api/questions/${q1.id}/proof`)).body
  assert.deepEqual([proof.hostInvoiceStatus, proof.payerPaymentStatus], ['Paid', 'Success'])
  assert.equal((await call('GET', `/api/fans/${fan.id}`)).body.balance, 90)
  const ended = (await call('POST', `/api/sessions/${s.id}/end`, {}, key)).body
  assert.equal(ended.status, 'ended')
  assert.equal((await call('GET', '/api/stats')).body.answered, 1)
})

test('errors are JSON with a status, unknown routes are 404, bodies are capped', async (t) => {
  const { call, close, base } = await serve()
  t.after(close)
  assert.equal((await call('GET', '/api/sessions/nope')).status, 400)
  assert.equal((await call('GET', '/api/nothing')).status, 404)
  const big = await fetch(base + '/api/fans', { method: 'POST', body: 'x'.repeat(20_000) })
  assert.equal(big.status, 413)
})

test('rate limit per client address', async (t) => {
  const { call, close } = await serve({ fans: 2 })
  t.after(close)
  assert.equal((await call('POST', '/api/fans', {})).status, 200)
  assert.equal((await call('POST', '/api/fans', {})).status, 200)
  assert.equal((await call('POST', '/api/fans', {})).status, 429)
})

test('static files are served and paths cannot escape the web folder', async (t) => {
  const { close, base } = await serve()
  t.after(close)
  assert.equal((await fetch(base + '/')).status, 200)
  assert.equal((await fetch(base + '/..%2fpackage.json')).status, 404)
  assert.equal((await fetch(base + '/../server/asklane.ts')).status, 404)
})
