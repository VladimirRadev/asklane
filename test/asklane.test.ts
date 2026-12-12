import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createAsklane } from '../server/asklane.ts'
import { fakeFiber } from './fake-fiber.ts'

const setup = (t0 = 1_000_000) => {
  const f = fakeFiber()
  let now = t0
  const app = createAsklane({ host: f.host, fans: f.fans, now: () => now, sleep: async () => {} })
  const s = app.createSession({ title: 'Fiber AMA', hostName: 'Ana', minutes: 60 })
  const fan = app.createFan({ name: 'Bo' })
  return { f, app, s, fan, tick: (ms: number) => { now += ms } }
}

test('ask puts the payment on hold in the channel and deducts the demo balance', async () => {
  const { f, app, s, fan } = setup()
  const q = await app.ask({ sessionId: s.id, fanId: fan.id, text: 'When mainnet?', amount: 10 })
  assert.equal(q.status, 'held')
  assert.equal(f.invoices.get(q.paymentHash)!.status, 'Received')
  assert.equal(f.payments.get(q.paymentHash)!.status, 'Inflight')
  assert.equal(app.fanView(fan.id).balance, 90)
  assert.equal(app.sessionView(s.id).totals.held, 10)
})

test('answer settles: host is paid, payer sees Success, preimage proves payment', async () => {
  const { f, app, s, fan } = setup()
  const q = await app.ask({ sessionId: s.id, fanId: fan.id, text: 'Q1', amount: 10 })
  const a = await app.answer(q.id, s.hostKey)
  assert.equal(a.status, 'answered')
  assert.equal(f.payments.get(q.paymentHash)!.status, 'Success')
  const pub = app.sessionView(s.id).questions[0]
  const proof = '0x' + createHash('sha256').update(Buffer.from(pub.preimage!.slice(2), 'hex')).digest('hex')
  assert.equal(proof, q.paymentHash)
  assert.equal(app.fanView(fan.id).balance, 90)
  assert.deepEqual(app.sessionView(s.id).totals, { held: 0, collected: 10, refunded: 0 })
})

test('skip cancels the held payment and refunds the fan', async () => {
  const { f, app, s, fan } = setup()
  const q = await app.ask({ sessionId: s.id, fanId: fan.id, text: 'Q1', amount: 25 })
  const r = await app.skip(q.id, s.hostKey)
  assert.equal(r.status, 'released')
  assert.equal(f.payments.get(q.paymentHash)!.error, 'InvoiceCancelled')
  assert.equal(app.fanView(fan.id).balance, 100)
  assert.equal(app.sessionView(s.id).totals.refunded, 25)
})

test('preimage stays secret while the payment is held', async () => {
  const { app, s, fan } = setup()
  await app.ask({ sessionId: s.id, fanId: fan.id, text: 'Q1', amount: 5 })
  const v = app.sessionView(s.id)
  assert.equal(v.questions[0].preimage, undefined)
  assert.ok(!JSON.stringify(v).includes(s.hostKey))
  assert.ok(!JSON.stringify(v).includes(fan.id))
})

test('ending the session releases every unanswered question, keeps answered ones', async () => {
  const { app, s, fan } = setup()
  const q1 = await app.ask({ sessionId: s.id, fanId: fan.id, text: 'Q1', amount: 10 })
  await app.ask({ sessionId: s.id, fanId: fan.id, text: 'Q2', amount: 20 })
  await app.ask({ sessionId: s.id, fanId: fan.id, text: 'Q3', amount: 30 })
  await app.answer(q1.id, s.hostKey)
  await app.endSession(s.id, s.hostKey)
  const v = app.sessionView(s.id)
  assert.equal(v.status, 'ended')
  assert.deepEqual(v.questions.map((q) => q.status).sort(), ['answered', 'released', 'released'])
  assert.equal(app.fanView(fan.id).balance, 90)
  await assert.rejects(app.ask({ sessionId: s.id, fanId: fan.id, text: 'late', amount: 5 }), /ended/)
})

test('the queue is sorted by amount, then by time asked', async () => {
  const { app, s, fan, tick } = setup()
  await app.ask({ sessionId: s.id, fanId: fan.id, text: 'small', amount: 5 }); tick(1000)
  await app.ask({ sessionId: s.id, fanId: fan.id, text: 'big', amount: 30 }); tick(1000)
  await app.ask({ sessionId: s.id, fanId: fan.id, text: 'small later', amount: 5 })
  assert.deepEqual(app.sessionView(s.id).questions.map((q) => q.text), ['big', 'small', 'small later'])
})

test('input checks: amount range, text, balance, host key, double resolve', async () => {
  const { app, s, fan } = setup()
  const ask = (text: string, amount: number) => app.ask({ sessionId: s.id, fanId: fan.id, text, amount })
  await assert.rejects(ask('x', 0), /amount/)
  await assert.rejects(ask('x', 101), /amount/)
  await assert.rejects(ask('x', 2.5), /amount/)
  await assert.rejects(ask('   ', 5), /question/)
  await assert.rejects(ask('x'.repeat(281), 5), /question/)
  await assert.rejects(app.ask({ sessionId: s.id, fanId: 'nope', text: 'x', amount: 5 }), /fan/)
  const q = await ask('ok', 100)
  await assert.rejects(ask('broke', 1), /balance/)
  await assert.rejects(app.answer(q.id, 'wrong-key'), /host key/)
  await app.skip(q.id, s.hostKey)
  await assert.rejects(app.answer(q.id, s.hostKey), /released/)
})

test('a payment that fails to arrive refunds the fan and cancels the invoice', async () => {
  const { f, app, s, fan } = setup()
  f.failNextPayment = true
  const q = await app.ask({ sessionId: s.id, fanId: fan.id, text: 'Q', amount: 10 })
  assert.equal(q.status, 'failed')
  assert.equal(app.fanView(fan.id).balance, 100)
  assert.equal(f.invoices.get(q.paymentHash)!.status, 'Cancelled')
})

test('sweep auto-releases held questions after the session end time', async () => {
  const { app, s, fan, tick } = setup()
  await app.ask({ sessionId: s.id, fanId: fan.id, text: 'Q', amount: 10 })
  tick(61 * 60_000)
  await app.sweep()
  assert.equal(app.sessionView(s.id).questions[0].status, 'released')
  assert.equal(app.fanView(fan.id).balance, 100)
})

test('sweep refills the demo payer channel from the host side when it runs low', async () => {
  const { f, app } = setup()
  f.ch.fans = 100n * 10n ** 8n; f.ch.host = 1800n * 10n ** 8n
  await app.sweep()
  assert.ok(f.ch.fans > 1000n * 10n ** 8n, 'fans side refilled')
  assert.ok(f.calls.includes('host.send_payment'))
})

test('a fan can hold at most 5 open questions per session', async () => {
  const { app, s, fan } = setup()
  for (let i = 0; i < 5; i++) await app.ask({ sessionId: s.id, fanId: fan.id, text: 'Q' + i, amount: 1 })
  await assert.rejects(app.ask({ sessionId: s.id, fanId: fan.id, text: 'Q6', amount: 1 }), /5 open/)
})

test('state survives a restart through the store', async () => {
  const f = fakeFiber()
  let saved = ''
  const store = { load: () => (saved ? JSON.parse(saved) : null), save: (st: unknown) => { saved = JSON.stringify(st) } }
  const a1 = createAsklane({ host: f.host, fans: f.fans, store, sleep: async () => {} })
  const s = a1.createSession({ title: 'T', hostName: 'H', minutes: 30 })
  const fan = a1.createFan({ name: 'F' })
  const q = await a1.ask({ sessionId: s.id, fanId: fan.id, text: 'Q', amount: 7 })
  const a2 = createAsklane({ host: f.host, fans: f.fans, store, sleep: async () => {} })
  assert.equal((await a2.answer(q.id, s.hostKey)).status, 'answered')
})

test('stats counts outcomes and reports median hold and confirm times', async () => {
  const f = fakeFiber()
  let now = 0
  // every RPC round trip advances the fake clock by 100 ms
  const tickRpc = (rpc: typeof f.host) => (async (m: string, p?: object) => { now += 100; return rpc(m, p) }) as typeof f.host
  const app = createAsklane({ host: tickRpc(f.host), fans: tickRpc(f.fans), now: () => now, sleep: async () => {} })
  const s = app.createSession({ title: 'T', hostName: 'H', minutes: 60 })
  const fan = app.createFan({})
  const q1 = await app.ask({ sessionId: s.id, fanId: fan.id, text: 'a', amount: 3 })
  const q2 = await app.ask({ sessionId: s.id, fanId: fan.id, text: 'b', amount: 4 })
  await app.answer(q1.id, s.hostKey)
  await app.skip(q2.id, s.hostKey)
  const st = app.stats()
  assert.equal(st.questions, 2)
  assert.equal(st.answered, 1)
  assert.equal(st.released, 1)
  assert.equal(st.ckbCollected, 3)
  assert.equal(st.ckbRefunded, 4)
  assert.equal(st.medianHoldMs, 300)
  assert.equal(st.medianConfirmMs, 200)
})
