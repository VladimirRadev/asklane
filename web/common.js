// Shared helpers. All user text goes through textContent (el()), never innerHTML.
export const $ = (s) => document.querySelector(s)

export async function api(path, body, headers = {}) {
  const r = await fetch('/api' + path, body === undefined ? { headers } : {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
  })
  const data = await r.json().catch(() => ({ error: `server answered ${r.status}` }))
  if (!r.ok) throw new Error(data.error || `server answered ${r.status}`)
  return data
}

export function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
    else if (k === 'class') e.className = v
    else e.setAttribute(k, v === true ? '' : v)
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k instanceof Node ? k : String(k))
  return e
}

export function toast(msg, err = false) {
  const t = el('div', { class: 'toast' + (err ? ' err' : ''), role: 'status' }, msg)
  document.body.append(t)
  setTimeout(() => t.remove(), err ? 5000 : 2600)
}

export const LABEL = { paying: 'Sending', held: 'Held', answered: 'Paid', released: 'Released', failed: 'Failed' }
export const pill = (status, text) => el('span', { class: `pill s-${status}` }, text ?? LABEL[status] ?? status)
export const ckb = (n) => `${Number(n).toLocaleString('en-US')} CKB`
export const secs = (ms) => (ms == null ? '' : `${(ms / 1000).toFixed(2)} s`)
export const short = (h) => (h ? `${h.slice(0, 10)}…${h.slice(-6)}` : '')

export function ago(t) {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000))
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)}m ago` : `${Math.floor(s / 3600)}h ago`
}
export function left(t) {
  const s = Math.max(0, Math.round((t - Date.now()) / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

// Checks in the browser that the revealed preimage really hashes to the payment hash of the held payment.
export async function verifyPreimage(preimage, hash) {
  const bytes = new Uint8Array(preimage.slice(2).match(/../g).map((h) => parseInt(h, 16)))
  const d = await crypto.subtle.digest('SHA-256', bytes)
  return '0x' + [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('') === hash
}

// openSet keeps a proof open across the page's re-renders.
export function proofBox(q, openSet = new Set()) {
  const box = el('details', { class: 'proof' }, el('summary', {}, 'Payment proof (live from both Fiber nodes)'))
  box.addEventListener('toggle', async () => {
    box.open ? openSet.add(q.id) : openSet.delete(q.id)
    if (!box.open || box.dataset.loaded) return
    box.dataset.loaded = '1'
    try {
      const p = await api(`/questions/${q.id}/proof`)
      const rows = [
        ['Payment hash', el('span', { class: 'mono' }, p.paymentHash)],
        ['Host node invoice', p.hostInvoiceStatus],
        ['Fan node payment', p.payerPaymentStatus + (p.payerError ? ` (${p.payerError})` : '')],
        ['Routing fee', p.fee == null ? '-' : ckb(p.fee)],
      ]
      if (p.preimage) {
        const ok = await verifyPreimage(p.preimage, p.paymentHash)
        rows.push(['Preimage', el('span', { class: 'mono' }, p.preimage)])
        rows.push(['Check in your browser', el('span', { class: ok ? 'ok' : '' }, ok ? 'sha256(preimage) = payment hash ✓' : 'mismatch')])
      }
      box.append(el('dl', {}, rows.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])))
    } catch (e) { box.append(el('p', {}, e.message)) }
  })
  if (openSet.has(q.id)) box.open = true
  return box
}

export async function nodePanel(target) {
  try {
    const h = await api('/health')
    const c = h.nodes.channel
    target.replaceChildren(
      el('div', { class: 'row between' }, el('h3', {}, 'Fiber nodes behind this page'), el('span', {}, el('span', { class: 'dot' }), 'online · CKB testnet')),
      el('dl', { class: 'hint', style: 'display:grid;grid-template-columns:max-content 1fr;gap:4px 12px;margin:8px 0 0' },
        el('dt', {}, 'Host node'), el('dd', { class: 'mono', style: 'margin:0' }, `fnn ${h.nodes.host.version} · ${short(h.nodes.host.pubkey)}`),
        el('dt', {}, 'Demo fan node'), el('dd', { class: 'mono', style: 'margin:0' }, `fnn ${h.nodes.fans.version} · ${short(h.nodes.fans.pubkey)}`),
        c && [
          el('dt', {}, 'Channel'), el('dd', { style: 'margin:0' }, `${c.state}: fan side ${ckb(c.payerSide)} · host side ${ckb(c.hostSide)} · held in flight ${ckb(c.inFlight)}`),
          el('dt', {}, 'Funding tx'), el('dd', { style: 'margin:0' }, el('a', { class: 'mono', href: `https://testnet.explorer.nervos.org/transaction/${c.fundingTx}`, target: '_blank', rel: 'noopener' }, short(c.fundingTx))),
        ]),
    )
  } catch {
    target.replaceChildren(el('div', {}, el('span', { class: 'dot off' }), 'The demo Fiber nodes are offline right now. The video in the README shows the full flow.'))
  }
}

export const LOGO = `<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#16181b"/><path d="M8 10.5A3.5 3.5 0 0 1 11.5 7h9A3.5 3.5 0 0 1 24 10.5v6a3.5 3.5 0 0 1-3.5 3.5H15l-4.6 4.2c-.5.4-1.2.1-1.2-.6V20A3.5 3.5 0 0 1 8 16.5z" fill="#fff"/><path d="M17.2 9.6 13 14.6h3l-1.2 3.8 4.4-5.2h-3.1z" fill="#0f9d58"/></svg>`
for (const b of document.querySelectorAll('.brand')) b.insertAdjacentHTML('afterbegin', LOGO)
