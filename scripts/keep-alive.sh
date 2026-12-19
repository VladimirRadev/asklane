#!/usr/bin/env bash
# Keeps the public Asklane demo alive on the node PC. Every 30 s it checks, and restarts what is down:
#   two fnn v0.10.1 nodes (host, fans) and their peer link, the backend (port 8790), a Cloudflare quick
#   tunnel to the backend, the Worker's ORIGIN (redeployed when the tunnel address changes), and the
#   public health URL (4 failures in a row, tunnel older than 20 min -> new tunnel;
#   a failed quick-tunnel request, e.g. a 429, backs off 5/10/20/30 min).
# Start detached:  nohup scripts/keep-alive.sh >/dev/null 2>&1 &     (crontab: @reboot, see README)
# Redeploy the Worker now (after editing web/):  scripts/keep-alive.sh deploy
set -u
REPO=$(cd "$(dirname "$0")/.." && pwd)
FIBER_HOME=${FIBER_HOME:-$HOME/work/fiber}
STATE=${ASKLANE_STATE:-$HOME/.asklane}
SECRETS=${ASKLANE_SECRETS:-$HOME/.config/hackathons/fiber}
WRANGLER=${WRANGLER:-$FIBER_HOME/tools/node_modules/.bin/wrangler}
PUBLIC_URL=${PUBLIC_URL:-https://asklane.vladimirradev.workers.dev}
HOST_P2P=${HOST_P2P:-/ip4/127.0.0.1/tcp/8228/p2p/QmeQUfRvpfN3piE2RBYH5LpvZ546SLNnP2xwTTdmQuaXvk}
HOST_PUBKEY=${HOST_PUBKEY:-038af85f61db1445bf307f9ee1c30cc3aa3ae4a70285a8d501869e2ccd35151958}
export PATH="$HOME/.local/bin:$PATH" NO_PROXY=127.0.0.1,localhost
SETSID=$(command -v setsid || true) # Linux only; macOS: nohup alone
mkdir -p "$STATE"
log() { echo "$(date -u +%FT%TZ) $*" >> "$STATE/keep-alive.log"; }
rpc() { curl -s --max-time 5 --noproxy '*' -H 'content-type: application/json' -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"$2\",\"params\":[${3:-{\}}]}" "http://127.0.0.1:$1"; }
# api./login. appear in cloudflared's error lines, never as a quick tunnel's own hostname
tunnel_url() { grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' "$STATE/tunnel.log" 2>/dev/null | grep -vE '^https://(api|login)\.' | head -1; }

deploy_worker() { # $1 = tunnel url
  if (cd "$REPO" && "$WRANGLER" deploy --var "ORIGIN:$1" --var "PROXY_KEY:$(cat "$SECRETS/proxy-key")" >> "$STATE/deploy.log" 2>&1); then
    echo "$1" > "$STATE/worker-origin"; log "worker origin -> $1"
  else log "worker deploy FAILED (see deploy.log)"; fi
}
if [ "${1:-}" = deploy ]; then deploy_worker "$(tunnel_url)"; exit; fi

start_node() { # name rpc-port
  rpc "$2" node_info | grep -q '"result"' && return
  pgrep -f "fnn -c $FIBER_HOME/$1/config.yml" >/dev/null && return # starting up
  log "starting fnn $1"
  (cd "$FIBER_HOME/$1" && FIBER_SECRET_KEY_PASSWORD="$(cat "$SECRETS/key-password")" RUST_LOG=warn,fnn=info \
    $SETSID nohup "$FIBER_HOME/bin/fnn" -c "$FIBER_HOME/$1/config.yml" -d "$FIBER_HOME/$1" >> "$FIBER_HOME/$1/fnn.log" 2>&1 < /dev/null &)
}

start_server() {
  curl -s --max-time 5 http://127.0.0.1:8790/api/stats | grep -q questions && return
  [ -f "$STATE/server.pid" ] && kill "$(cat "$STATE/server.pid")" 2>/dev/null
  log "starting backend"
  (cd "$REPO" && PROXY_KEY="$(cat "$SECRETS/proxy-key")" DATA_FILE="$STATE/state.json" $SETSID nohup node server/main.ts >> "$STATE/server.log" 2>&1 < /dev/null & echo $! > "$STATE/server.pid")
}

# a restarted keep-alive keeps the grace of a tunnel that is already running
tunnel_started=$(stat -c %Y "$STATE/tunnel.pid" 2>/dev/null || stat -f %m "$STATE/tunnel.pid" 2>/dev/null || echo 0) tunnel_backoff=0 tunnel_retry_at=0
start_tunnel() {
  [ -f "$STATE/tunnel.pid" ] && kill -0 "$(cat "$STATE/tunnel.pid")" 2>/dev/null && return
  [ "$(date +%s)" -lt "$tunnel_retry_at" ] && return # backing off after a 429
  : > "$STATE/tunnel.log"
  ($SETSID nohup cloudflared tunnel --no-autoupdate --url http://127.0.0.1:8790 >> "$STATE/tunnel.log" 2>&1 < /dev/null & echo $! > "$STATE/tunnel.pid")
  local refused='quick[ -]tunnel provisioning|failed to [a-z]+ quick[ -]tunnel' # cloudflared 2026.12 wording
  for _ in $(seq 30); do [ -n "$(tunnel_url)" ] && break; grep -qiE "$refused" "$STATE/tunnel.log" && break; sleep 1; done
  if grep -qiE "$refused" "$STATE/tunnel.log"; then # refused (429 = rate limit) or unreachable: wait 5, 10, 20, then 30 min
    kill "$(cat "$STATE/tunnel.pid")" 2>/dev/null; rm -f "$STATE/tunnel.pid"
    tunnel_backoff=$((tunnel_backoff ? tunnel_backoff * 2 : 300)); [ $tunnel_backoff -gt 1800 ] && tunnel_backoff=1800
    tunnel_retry_at=$(($(date +%s) + tunnel_backoff))
    # the reason is read first: bash 3.2 (macOS /bin/bash) mis-parses $(... "(...)" ...) inside a double-quoted string
    local why; why=$(grep -oiE "($refused).{0,80}" "$STATE/tunnel.log" | head -1)
    log "quick tunnel failed ($why), next attempt in $((tunnel_backoff / 60)) min"; return
  fi
  tunnel_started=$(date +%s)
  log "tunnel started: $(tunnel_url)"
}

sync_worker() {
  local url; url=$(tunnel_url)
  [ -z "$url" ] || [ "$url" = "$(cat "$STATE/worker-origin" 2>/dev/null)" ] && return
  # DoH: the PC's Windows resolver caches a brand-new trycloudflare name as missing for a minute or more
  curl -s --max-time 10 --doh-url https://1.1.1.1/dns-query "$url/api/stats" | grep -q questions || return
  deploy_worker "$url"
}

fails=0
check_public() {
  if curl -s --max-time 15 "$PUBLIC_URL/api/health" | grep -q '"ok":true'; then fails=0 tunnel_backoff=0; return; fi
  fails=$((fails + 1)); log "public health check failed ($fails in a row)"
  # a new quick tunnel's hostname can stay NXDOMAIN for ~10 min (seen 15 Dec 2026): give it 20 min before replacing it
  if [ $fails -ge 4 ] && [ -f "$STATE/tunnel.pid" ] && [ $(($(date +%s) - tunnel_started)) -ge 1200 ]; then log "replacing the tunnel"; kill "$(cat "$STATE/tunnel.pid")" 2>/dev/null; rm -f "$STATE/tunnel.pid"; fails=0; fi
}

[ "${BASH_SOURCE[0]}" = "$0" ] || return 0 # sourced by test/keep-alive.test.ts: functions only
pidf=$STATE/keep-alive.pid
if [ -f "$pidf" ] && ps -p "$(cat "$pidf")" -o command= 2>/dev/null | grep -q keep-alive; then echo "keep-alive already running as PID $(cat "$pidf")"; exit 0; fi
echo $$ > "$pidf"

log "keep-alive started (PID $$)"
while true; do
  start_node host 8227
  start_node fans 8237
  rpc 8237 list_peers | grep -q "$HOST_PUBKEY" || { rpc 8237 node_info | grep -q result && rpc 8237 connect_peer "{\"address\":\"$HOST_P2P\"}" >/dev/null && log "reconnected fans -> host"; }
  start_server
  start_tunnel
  sync_worker
  check_public
  sleep 30
done
