// Asklane core: a fan's question carries a Fiber hold-invoice payment. The host node holds the TLC
// until the host answers (settle_invoice with the preimage) or skips / ends the AMA (cancel_invoice,
// the payer's channel balance is released, no on-chain refund needed).
import { createHash, randomBytes } from 'node:crypto'
import { type Rpc, ckbToHex, hexToCkb, SHANNONS } from './fnn.ts'

export type Status = 'paying' | 'held' | 'answered' | 'released' | 'failed'
type Session = { id: string; title: string; hostName: string; hostKeyHash: string; createdAt: number; endsAt: number; endedAt?: number }
type Fan = { id: string; name: string; balance: number; createdAt: number }
type Question = {
  id: string; sessionId: string; fanId: string; fanName: string; text: string; amount: number; status: Status
  paymentHash: string; preimage: string; invoice?: string; askedAt: number; heldAt?: number; resolvedAt?: number
  confirmedAt?: number; payerStatus?: string; error?: string
}
type State = { sessions: Record<string, Session>; fans: Record<string, Fan>; questions: Record<string, Question> }
export type Store = { load(): State | null; save(st: State): void }

export const LIMITS = { startBalance: 100, maxAmount: 100, maxOpenPerFan: 5, maxText: 280, minMinutes: 5, maxMinutes: 240 }
const HOLD_EXPIRY_MS = 16 * 3600_000 // fnn v0.10.1 minimum final_expiry_delta for an invoice
const MAX_HELD_MS = 12 * 3600_000 // release long before the 16 h TLC expiry, even if the host forgets
const REFILL_BELOW = 500n * SHANNONS // demo only: move CKB back from host to payer side of the channel

const sha256 = (b: Buffer | string) => createHash('sha256').update(b).digest('hex')
const id = (n = 6) => randomBytes(n).toString('base64url')
const fail = (msg: string): never => { throw Object.assign(new Error(msg), { status: 400 }) }

export function createAsklane(o: { host: Rpc; fans: Rpc; store?: Store; now?: () => number; sleep?: (ms: number) => Promise<void> }) {
  const { host, fans } = o
  const now = o.now ?? Date.now
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const st: State = o.store?.load() ?? { sessions: {}, fans: {}, questions: {} }
  const save = () => o.store?.save(st)
  const busy = new Set<string>()

  const session = (sid: string) => st.sessions[sid] ?? fail('unknown session')
  const isOver = (s: Session) => s.endedAt !== undefined || now() >= s.endsAt
  const checkHost = (s: Session, key: string) => { if (sha256(String(key)) !== s.hostKeyHash) fail('wrong host key') }

  const publicQ = (q: Question) => ({
    id: q.id, text: q.text, fanName: q.fanName, amount: q.amount, status: q.status, paymentHash: q.paymentHash,
    askedAt: q.askedAt, heldAt: q.heldAt, resolvedAt: q.resolvedAt, confirmedAt: q.confirmedAt, payerStatus: q.payerStatus,
    holdMs: q.heldAt && q.heldAt - q.askedAt, confirmMs: q.confirmedAt && q.resolvedAt && q.confirmedAt - q.resolvedAt,
    preimage: q.status === 'answered' ? q.preimage : undefined, error: q.error,
  })
  const byQueue = (a: Question, b: Question) => b.amount - a.amount || a.askedAt - b.askedAt
  const sum = (qs: Question[], s: Status[]) => qs.filter((q) => s.includes(q.status)).reduce((t, q) => t + q.amount, 0)

  // Poll until the payer node reports a final state (Success after settle, Failed after cancel).
  async function confirmPayer(q: Question) {
    for (let i = 0; i < 40; i++) {
      const p = await fans('get_payment', { payment_hash: q.paymentHash }).catch(() => null)
      if (p && (p.status === 'Success' || p.status === 'Failed')) { q.payerStatus = p.status; q.confirmedAt = now(); return }
      await sleep(250)
    }
  }

  async function resolve(qid: string, key: string | null, action: 'answer' | 'skip') {
    const q = st.questions[qid] ?? fail('unknown question')
    if (key !== null) checkHost(session(q.sessionId), key)
    if (busy.has(qid)) fail('question is being processed')
    if (q.status !== 'held') fail(`question is ${q.status}`)
    busy.add(qid)
    try {
      q.resolvedAt = now()
      if (action === 'answer') await host('settle_invoice', { payment_hash: q.paymentHash, payment_preimage: q.preimage })
      else await host('cancel_invoice', { payment_hash: q.paymentHash })
      q.status = action === 'answer' ? 'answered' : 'released'
      if (action === 'skip') st.fans[q.fanId].balance += q.amount
      save()
      await confirmPayer(q)
      save()
      return publicQ(q)
    } finally { busy.delete(qid) }
  }

  let nodeCache: { at: number; v: unknown } | undefined

  return {
    createSession(p: { title?: string; hostName?: string; minutes?: number }) {
      const title = String(p.title ?? '').trim(), hostName = String(p.hostName ?? '').trim()
      const minutes = p.minutes ?? 60
      if (!title || title.length > 80) fail('title must be 1-80 characters')
      if (!hostName || hostName.length > 40) fail('host name must be 1-40 characters')
      if (!Number.isInteger(minutes) || minutes < LIMITS.minMinutes || minutes > LIMITS.maxMinutes) fail('length must be 5-240 minutes')
      const hostKey = id(18)
      const s: Session = { id: id(), title, hostName, hostKeyHash: sha256(hostKey), createdAt: now(), endsAt: now() + minutes * 60_000 }
      st.sessions[s.id] = s
      save()
      return { id: s.id, hostKey, endsAt: s.endsAt }
    },

    createFan(p: { name?: string }) {
      const name = String(p.name ?? '').trim().slice(0, 24) || `Fan ${1000 + randomBytes(2).readUInt16BE() % 9000}`
      const f: Fan = { id: id(16), name, balance: LIMITS.startBalance, createdAt: now() }
      st.fans[f.id] = f
      save()
      return { id: f.id, name: f.name, balance: f.balance }
    },

    async ask(p: { sessionId: string; fanId: string; text: string; amount: number }) {
      const s = session(p.sessionId)
      if (isOver(s)) fail('this AMA has ended')
      const fan = st.fans[p.fanId] ?? fail('unknown fan')
      const text = String(p.text ?? '').trim()
      if (!text || text.length > LIMITS.maxText) fail('question must be 1-280 characters')
      const amount = p.amount
      if (!Number.isInteger(amount) || amount < 1 || amount > LIMITS.maxAmount) fail('amount must be a whole number of CKB from 1 to 100')
      if (fan.balance < amount) fail('not enough demo balance')
      const open = Object.values(st.questions).filter((q) => q.sessionId === s.id && q.fanId === fan.id && ['paying', 'held'].includes(q.status))
      if (open.length >= LIMITS.maxOpenPerFan) fail('you already have 5 open questions in this AMA')

      const pre = randomBytes(32)
      const q: Question = {
        id: id(), sessionId: s.id, fanId: fan.id, fanName: fan.name, text, amount, status: 'paying',
        paymentHash: '0x' + sha256(pre), preimage: '0x' + pre.toString('hex'), askedAt: now(),
      }
      st.questions[q.id] = q
      fan.balance -= amount
      save()
      try {
        const inv = await host('new_invoice', {
          amount: ckbToHex(amount), currency: 'Fibt', description: `Asklane: ${text.slice(0, 60)}`,
          payment_hash: q.paymentHash, hash_algorithm: 'sha256', expiry: '0x258', final_expiry_delta: '0x' + HOLD_EXPIRY_MS.toString(16),
        })
        q.invoice = inv.invoice_address
        await fans('send_payment', { invoice: q.invoice })
        for (let i = 0; i < 80 && q.status === 'paying'; i++) {
          const inv = await host('get_invoice', { payment_hash: q.paymentHash })
          if (inv.status === 'Received') { q.status = 'held'; q.heldAt = now(); break }
          const pay = await fans('get_payment', { payment_hash: q.paymentHash }).catch(() => null)
          if (pay?.status === 'Failed') throw new Error(pay.failed_error ?? 'payment failed')
          await sleep(250)
        }
        if (q.status !== 'held') throw new Error('payment did not arrive within 20 s')
      } catch (e) {
        q.status = 'failed'; q.error = (e as Error).message; q.resolvedAt = now()
        fan.balance += amount
        await host('cancel_invoice', { payment_hash: q.paymentHash }).catch(() => {})
      }
      save()
      return { ...publicQ(q), invoice: q.invoice }
    },

    answer: (qid: string, key: string) => resolve(qid, key, 'answer'),
    skip: (qid: string, key: string) => resolve(qid, key, 'skip'),

    async endSession(sid: string, key: string) {
      const s = session(sid)
      checkHost(s, key)
      s.endedAt ??= now()
      save()
      for (const q of Object.values(st.questions)) {
        if (q.sessionId === sid && q.status === 'held') await resolve(q.id, null, 'skip').catch(() => {})
      }
      return this.sessionView(sid)
    },

    checkHostKey(sid: string, key: string) { checkHost(session(sid), key); return true },

    sessionView(sid: string) {
      const s = session(sid)
      const qs = Object.values(st.questions).filter((q) => q.sessionId === sid).sort(byQueue)
      return {
        id: s.id, title: s.title, hostName: s.hostName, createdAt: s.createdAt, endsAt: s.endsAt, endedAt: s.endedAt,
        status: isOver(s) ? 'ended' : 'live', questions: qs.map(publicQ),
        totals: { held: sum(qs, ['paying', 'held']), collected: sum(qs, ['answered']), refunded: sum(qs, ['released']) },
      }
    },

    fanView(fid: string) {
      const f = st.fans[fid] ?? fail('unknown fan')
      const qs = Object.values(st.questions).filter((q) => q.fanId === fid).sort((a, b) => b.askedAt - a.askedAt)
      return { id: f.id, name: f.name, balance: f.balance, questions: qs.map((q) => ({ ...publicQ(q), sessionId: q.sessionId })) }
    },

    // Measured over every question this backend has handled (real testnet RPC timings in production).
    stats() {
      const qs = Object.values(st.questions)
      const median = (xs: number[]) => { const s = xs.sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : null }
      const n = (s: Status) => qs.filter((q) => q.status === s).length
      return {
        sessions: Object.keys(st.sessions).length, questions: qs.length, held: n('held'), answered: n('answered'),
        released: n('released'), failed: n('failed'), ckbCollected: sum(qs, ['answered']), ckbRefunded: sum(qs, ['released']),
        medianHoldMs: median(qs.flatMap((q) => (q.heldAt ? [q.heldAt - q.askedAt] : []))),
        medianConfirmMs: median(qs.flatMap((q) => (q.confirmedAt && q.resolvedAt ? [q.confirmedAt - q.resolvedAt] : []))),
      }
    },

    // Live read of both nodes for one question: the proof a judge can check.
    async proof(qid: string) {
      const q = st.questions[qid] ?? fail('unknown question')
      const [inv, pay] = await Promise.all([
        host('get_invoice', { payment_hash: q.paymentHash }).catch((e: Error) => ({ status: 'error: ' + e.message })),
        fans('get_payment', { payment_hash: q.paymentHash }).catch((e: Error) => ({ status: 'error: ' + e.message })),
      ])
      return {
        paymentHash: q.paymentHash, hostInvoiceStatus: inv.status, payerPaymentStatus: pay.status,
        payerError: pay.failed_error ?? undefined, fee: pay.fee ? hexToCkb(pay.fee) : undefined,
        preimage: q.status === 'answered' ? q.preimage : undefined, invoice: q.invoice,
      }
    },

    async nodes() {
      if (nodeCache && now() - nodeCache.at < 3000) return nodeCache.v
      const [hi, fi, ch] = await Promise.all([host('node_info'), fans('node_info'), fans('list_channels', {})])
      const c = ch.channels.find((x: any) => x.state?.state_name === 'ChannelReady')
      const v = {
        host: { version: hi.version, pubkey: hi.pubkey }, fans: { version: fi.version, pubkey: fi.pubkey },
        channel: c && {
          id: c.channel_id, fundingTx: c.channel_outpoint.slice(0, 66), state: c.state.state_name,
          payerSide: hexToCkb(c.local_balance), hostSide: hexToCkb(c.remote_balance), inFlight: hexToCkb(c.offered_tlc_balance),
        },
      }
      nodeCache = { at: now(), v }
      return v
    },

    async sweep() {
      for (const s of Object.values(st.sessions)) if (s.endedAt === undefined && now() >= s.endsAt) s.endedAt = s.endsAt
      for (const q of Object.values(st.questions)) {
        if (q.status !== 'held') continue
        if (isOver(st.sessions[q.sessionId]) || now() - (q.heldAt ?? q.askedAt) > MAX_HELD_MS) await resolve(q.id, null, 'skip').catch(() => {})
      }
      save()
      // shortcut: refills the first ready channel only; the demo has exactly one payer->host channel.
      const ch = (await fans('list_channels', {}).catch(() => null))?.channels?.find((x: any) => x.state?.state_name === 'ChannelReady')
      if (!ch || BigInt(ch.local_balance) >= REFILL_BELOW || BigInt(ch.remote_balance) < 2n * REFILL_BELOW) return
      const amount = BigInt(ch.remote_balance) - 200n * SHANNONS
      const inv = await fans('new_invoice', { amount: '0x' + amount.toString(16), currency: 'Fibt', description: 'Asklane demo refill', expiry: '0x258' })
      await host('send_payment', { invoice: inv.invoice_address }).catch(() => {})
    },
  }
}
export type Asklane = ReturnType<typeof createAsklane>
