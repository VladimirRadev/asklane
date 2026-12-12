// In-memory stand-in for two fnn v0.10.1 nodes (host receives, fans pays) with the hold-invoice
// behaviour measured on testnet on 12 Dec 2026: pay -> invoice "Received" + payment "Inflight";
// settle -> "Paid" + "Success"; cancel -> "Cancelled" + "Failed" (InvoiceCancelled).
import { createHash } from 'node:crypto'
import type { Rpc } from '../server/fnn.ts'

const sha256 = (hex: string) => '0x' + createHash('sha256').update(Buffer.from(hex.slice(2), 'hex')).digest('hex')

export function fakeFiber() {
  const invoices = new Map<string, { amount: bigint; status: string }>()
  const payments = new Map<string, { status: string; error?: string; preimage?: string }>()
  const ch = { fans: 1900n * 10n ** 8n, host: 0n }
  const f = { failNextPayment: false, calls: [] as string[], invoices, payments, ch }

  const host: Rpc = async (method, p: any = {}) => {
    f.calls.push('host.' + method)
    switch (method) {
      case 'new_invoice':
        invoices.set(p.payment_hash, { amount: BigInt(p.amount), status: 'Open' })
        return { invoice_address: 'fibt-fake-' + p.payment_hash.slice(2, 18) + p.payment_hash.slice(2), invoice: {} }
      case 'get_invoice': {
        const i = invoices.get(p.payment_hash)
        if (!i) throw new Error('invoice not found')
        return { status: i.status }
      }
      case 'settle_invoice': {
        const i = invoices.get(p.payment_hash)
        if (!i || i.status !== 'Received') throw new Error('invoice not held')
        if (sha256(p.payment_preimage) !== p.payment_hash) throw new Error('Hash mismatch')
        i.status = 'Paid'; ch.fans -= i.amount; ch.host += i.amount
        payments.set(p.payment_hash, { status: 'Success', preimage: p.payment_preimage })
        return {}
      }
      case 'cancel_invoice': {
        const i = invoices.get(p.payment_hash)
        if (!i || !['Open', 'Received'].includes(i.status)) throw new Error('cannot cancel')
        if (i.status === 'Received') payments.set(p.payment_hash, { status: 'Failed', error: 'InvoiceCancelled' })
        i.status = 'Cancelled'
        return { status: 'Cancelled' }
      }
      case 'send_payment': {
        const i = [...fansInvoices.values()].find((x) => x.address === p.invoice)
        if (!i || ch.host < i.amount) throw new Error('no route')
        ch.host -= i.amount; ch.fans += i.amount; i.paid = true
        return { status: 'Success' }
      }
      case 'list_channels':
        return { channels: [channel(ch.host, ch.fans)] }
      case 'node_info':
        return { version: '0.10.1', pubkey: '03host', peers_count: '0x1' }
    }
    throw new Error('fake host: no ' + method)
  }

  const fansInvoices = new Map<string, { address: string; amount: bigint; paid: boolean }>()
  const fans: Rpc = async (method, p: any = {}) => {
    f.calls.push('fans.' + method)
    switch (method) {
      case 'send_payment': {
        const hash = '0x' + String(p.invoice).slice(-64)
        const i = invoices.get(hash)
        if (!i || i.status !== 'Open') throw new Error('invoice not payable')
        if (f.failNextPayment) {
          f.failNextPayment = false
          payments.set(hash, { status: 'Failed', error: 'no path found' })
          return { status: 'Created' }
        }
        i.status = 'Received'
        payments.set(hash, { status: 'Inflight' })
        return { status: 'Created', payment_hash: hash }
      }
      case 'get_payment': {
        const x = payments.get(p.payment_hash)
        if (!x) throw new Error('payment not found')
        return { status: x.status, failed_error: x.error ?? null, payment_preimage: x.preimage ?? null }
      }
      case 'new_invoice': {
        const address = 'fibt-refill-' + fansInvoices.size
        fansInvoices.set(address, { address, amount: BigInt(p.amount), paid: false })
        return { invoice_address: address }
      }
      case 'list_channels':
        return { channels: [channel(ch.fans, ch.host)] }
      case 'node_info':
        return { version: '0.10.1', pubkey: '02fans', peers_count: '0x1' }
    }
    throw new Error('fake fans: no ' + method)
  }
  const held = () => [...invoices.values()].filter((i) => i.status === 'Received').reduce((s, i) => s + i.amount, 0n)
  const channel = (local: bigint, remote: bigint) => ({
    channel_id: '0xchan', channel_outpoint: '0xfunding00000000', state: { state_name: 'ChannelReady' },
    local_balance: '0x' + local.toString(16), remote_balance: '0x' + remote.toString(16),
    offered_tlc_balance: '0x' + held().toString(16), received_tlc_balance: '0x0',
  })
  return Object.assign(f, { host, fans })
}
