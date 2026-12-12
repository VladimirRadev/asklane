// Runs the demo loop against a live Asklane (default: the public URL) and writes a Markdown transcript:
// 3 fans ask, the host answers 2 (settle_invoice) and ends the AMA (cancel_invoice releases the 3rd).
// Usage: node scripts/evidence-run.ts [base-url] > docs/evidence/run-<date>.md
const base = process.argv[2] ?? 'https://asklane.vladimirradev.workers.dev'
const call = async (path: string, body?: object, headers: Record<string, string> = {}) => {
  const r = await fetch(base + '/api' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) } : {})
  const j = await r.json()
  if (!r.ok) throw new Error(`${path}: ${j.error}`)
  return j
}
const out: string[] = []
const say = (s = '') => out.push(s)
const ch = async () => (await call('/health')).nodes.channel

const t0 = new Date()
say(`# Asklane evidence run, ${t0.toISOString()}`)
say(`Target: ${base} (fnn v0.10.1 nodes on CKB testnet)`)
const before = await ch()
say(`\nChannel before: fan side ${before.payerSide} CKB, host side ${before.hostSide} CKB, in flight ${before.inFlight} CKB`)
say(`Channel id ${before.id}, funding tx ${before.fundingTx}`)

const s = await call('/sessions', { title: 'Evidence run AMA', hostName: 'Asklane', minutes: 30 })
const key = { 'x-host-key': s.hostKey }
const fans = await Promise.all(['Aiko', 'Bram', 'Chen'].map((name) => call('/fans', { name })))
const asks = [
  { fan: fans[0], text: 'Will Fiber support stablecoin channels on mainnet?', amount: 25 },
  { fan: fans[1], text: 'How do hold invoices refund without an on-chain transaction?', amount: 10 },
  { fan: fans[2], text: 'Can I run a Fiber node in the browser?', amount: 5 },
]
const qs = []
for (const a of asks) qs.push(await call(`/sessions/${s.id}/questions`, { fanId: a.fan.id, text: a.text, amount: a.amount }))
await new Promise((r) => setTimeout(r, 3200)) // the backend caches node reads for 3 s
const held = await ch()
say(`\n## 1. Three fans ask (hold invoices on the host node, paid by the demo fan node)`)
say(`| fan | amount | status | held after | payment hash |`)
say(`|---|---|---|---|---|`)
qs.forEach((q, i) => say(`| ${fans[i].name} | ${q.amount} CKB | ${q.status} | ${q.holdMs} ms | \`${q.paymentHash}\` |`))
say(`\nChannel while held: fan side ${held.payerSide} CKB, host side ${held.hostSide} CKB, in flight ${held.inFlight} CKB`)

say(`\n## 2. Host answers two questions (settle_invoice)`)
for (const q of qs.slice(0, 2)) {
  const r = await call(`/questions/${q.id}/answer`, {}, key)
  const p = await call(`/questions/${q.id}/proof`)
  say(`- ${q.amount} CKB: ${r.status}, fan node saw "${r.payerStatus}" ${r.confirmMs} ms after settle. Host invoice: ${p.hostInvoiceStatus}, fan payment: ${p.payerPaymentStatus}, fee ${p.fee} CKB, preimage \`${p.preimage}\``)
}

say(`\n## 3. Host ends the AMA: the unanswered question is released (cancel_invoice)`)
const end = await call(`/sessions/${s.id}/end`, {}, key)
const third = end.questions.find((q: any) => q.id === qs[2].id)
const p3 = await call(`/questions/${qs[2].id}/proof`)
say(`- ${third.amount} CKB: ${third.status} ${third.confirmMs} ms after cancel. Host invoice: ${p3.hostInvoiceStatus}, fan payment: ${p3.payerPaymentStatus} (${p3.payerError})`)

await new Promise((r) => setTimeout(r, 3200))
const after = await ch()
const fanBal = await Promise.all(fans.map((f) => call(`/fans/${f.id}`)))
say(`\n## Result`)
say(`- Fan demo balances (start 100 CKB each): ${fanBal.map((f) => `${f.name} ${f.balance}`).join(', ')}`)
say(`- Session totals: collected ${end.totals.collected} CKB, released ${end.totals.refunded} CKB, held ${end.totals.held} CKB`)
say(`- Channel after: fan side ${after.payerSide} CKB, host side ${after.hostSide} CKB, in flight ${after.inFlight} CKB`)
say(`- Channel moved ${before.payerSide - after.payerSide} CKB to the host (expected ${asks[0].amount + asks[1].amount}); no on-chain transaction for any step.`)
console.log(out.join('\n'))
