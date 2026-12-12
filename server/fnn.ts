// Minimal JSON-RPC client for an fnn v0.10.1 node (RPC bound to 127.0.0.1 only).
export type Rpc = (method: string, params?: object) => Promise<any>

export function fnnRpc(url: string, timeoutMs = 15_000): Rpc {
  let id = 0
  return async (method, params = {}) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params: [params] }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    const body = await res.json()
    if (body.error) throw new Error(`${method}: ${body.error.message ?? JSON.stringify(body.error)}`)
    return body.result
  }
}

export const SHANNONS = 100_000_000n
export const ckbToHex = (ckb: number) => '0x' + (BigInt(ckb) * SHANNONS).toString(16)
export const hexToCkb = (hex: string) => Number(BigInt(hex)) / 1e8
