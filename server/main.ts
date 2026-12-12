// Asklane backend: talks to two local fnn v0.10.1 nodes (host receives, demo fans pay).
// Env: PORT (8790), HOST_RPC (http://127.0.0.1:8227), FANS_RPC (http://127.0.0.1:8237),
//      DATA_FILE (~/.asklane/state.json, holds preimages: mode 0600), PROXY_KEY (shared with the Worker).
import { createServer } from 'node:http'
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { homedir } from 'node:os'
import { createAsklane } from './asklane.ts'
import { fnnRpc } from './fnn.ts'
import { handler } from './http.ts'

const env = process.env
const dataFile = env.DATA_FILE ?? `${homedir()}/.asklane/state.json`
mkdirSync(dirname(dataFile), { recursive: true, mode: 0o700 })
const store = {
  load: () => { try { return JSON.parse(readFileSync(dataFile, 'utf8')) } catch { return null } },
  save: (st: unknown) => { writeFileSync(dataFile + '.tmp', JSON.stringify(st), { mode: 0o600 }); renameSync(dataFile + '.tmp', dataFile) },
}
const app = createAsklane({
  host: fnnRpc(env.HOST_RPC ?? 'http://127.0.0.1:8227'),
  fans: fnnRpc(env.FANS_RPC ?? 'http://127.0.0.1:8237'),
  store,
})
const port = Number(env.PORT ?? 8790)
createServer(handler(app, { webDir: new URL('../web/', import.meta.url).pathname, proxyKey: env.PROXY_KEY }))
  .listen(port, '127.0.0.1', () => console.log(new Date().toISOString(), `asklane on http://127.0.0.1:${port}`))

let sweeping = false
setInterval(async () => {
  if (sweeping) return
  sweeping = true
  try { await app.sweep() } catch (e) { console.error(new Date().toISOString(), 'sweep:', (e as Error).message) } finally { sweeping = false }
}, 15_000)
