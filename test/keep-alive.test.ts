import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const KA = new URL('../scripts/keep-alive.sh', import.meta.url).pathname

// Sources keep-alive.sh (functions only) with a fake HOME whose .local/bin holds a stub cloudflared,
// so the real cloudflared and Cloudflare's quick-tunnel quota are never touched.
function run(cloudflared: string, body: string) {
  const home = mkdtempSync(join(tmpdir(), 'asklane-ka-'))
  const bin = join(home, '.local/bin')
  mkdirSync(bin, { recursive: true })
  writeFileSync(join(bin, 'cloudflared'), `#!/usr/bin/env bash\necho x >> "$HOME/cloudflared.calls"\n${cloudflared}\n`, { mode: 0o755 })
  const r = spawnSync('bash', ['-c', `source "$KA"\n${body}`], {
    env: { ...process.env, KA, HOME: home, ASKLANE_STATE: join(home, 'state') }, encoding: 'utf8', timeout: 60_000,
  })
  const read = (f: string) => { try { return readFileSync(join(home, f), 'utf8') } catch { return '' } }
  const out = { status: r.status, stdout: r.stdout, stderr: r.stderr, log: read('state/keep-alive.log'), calls: read('cloudflared.calls').split('\n').filter(Boolean).length }
  rmSync(home, { recursive: true, force: true })
  return out
}

test('a 429 from cloudflared backs off 5, 10, 20, 30, 30 min; a healthy public check resets it', () => {
  const r = run(`echo 'ERR quick tunnel provisioning failed with status 429: [10000] Tunnelstore request failed'; exit 1`, `
    curl() { :; }                      # public health fails
    start_tunnel; start_tunnel         # the second call falls inside the backoff: no new cloudflared
    for i in 1 2 3 4; do tunnel_retry_at=0; start_tunnel; done
    curl() { echo '{"ok":true}'; }; check_public
    tunnel_retry_at=0; start_tunnel`)
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.calls, 6)
  assert.deepEqual([...r.log.matchAll(/next attempt in (\d+) min/g)].map((m) => Number(m[1])), [5, 10, 20, 30, 30, 5])
})

test('a fresh tunnel is not replaced during its 20-minute grace period, and is after it', () => {
  const r = run(`echo 'INF |  https://fresh-test-tunnel.trycloudflare.com  |'; exec sleep 60`, `
    curl() { :; }                      # public health fails
    start_tunnel; pid=$(cat "$STATE/tunnel.pid")
    for i in 1 2 3 4 5 6; do check_public; done
    [ -f "$STATE/tunnel.pid" ] && kill -0 "$pid" && echo "kept in grace"
    tunnel_started=$((tunnel_started - 600)); check_public   # 10 min: the hostname may still be NXDOMAIN
    [ -f "$STATE/tunnel.pid" ] && echo "kept at 10 min"
    tunnel_started=$((tunnel_started - 600)); check_public
    [ -f "$STATE/tunnel.pid" ] || echo "replaced after grace"
    kill "$pid" 2>/dev/null; true`)
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.calls, 1)
  assert.match(r.stdout, /kept in grace\nkept at 10 min\nreplaced after grace/)
  assert.match(r.log, /public health check failed \(6 in a row\)/) // failures count during the grace...
  assert.equal(r.log.match(/replacing the tunnel/g)?.length, 1) // ...but only the post-grace check replaces it
})

test('a failed request to the quick-tunnel API is not a tunnel URL and backs off too', () => {
  const r = run(`echo 'ERR failed to request quick Tunnel: Post "https://api.trycloudflare.com/tunnel": context deadline exceeded'; exit 1`, `
    start_tunnel; start_tunnel
    echo "url=[$(tunnel_url)]"`)
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.calls, 1)
  assert.match(r.stdout, /url=\[\]/)
  assert.doesNotMatch(r.log, /tunnel started/)
  assert.match(r.log, /next attempt in 5 min/)
})

test('a restarted keep-alive keeps the grace of a tunnel that is already running', () => {
  const r = run(`echo 'INF |  https://fresh-test-tunnel.trycloudflare.com  |'; exec sleep 60`, `
    curl() { :; }
    start_tunnel; pid=$(cat "$STATE/tunnel.pid")
    source "$KA"                       # a new keep-alive process reads the same state
    for i in 1 2 3 4 5; do check_public; done
    [ -f "$STATE/tunnel.pid" ] && echo "kept after restart"
    kill "$pid" 2>/dev/null; true`)
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /kept after restart/)
})
