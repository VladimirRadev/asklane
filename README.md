# Asklane: pay only if your question is answered

Paid questions for live AMAs, built on [Fiber Network](https://www.fiber.world) (CKB testnet).
A fan attaches CKB to a question. The payment is **held** in a Fiber channel with a hold invoice.
The host answers: the payment settles and the host has the CKB in about 0.3 s.
The host skips it, or the AMA ends: the invoice is cancelled and the fan's CKB never leaves the fan's channel. No refund transaction, no fee.

- **Live demo:** https://asklane.vladimirradev.workers.dev
- **Video (2:31):** https://youtu.be/CV-qdD_t0WI (the full loop on testnet: 3 fans, 2 answered, 1 released; also in [docs/asklane-demo.mp4](docs/asklane-demo.mp4))
- **Hackathon:** Show Me the Use Case: Fiber Network Product Hackathon (Nervos Community Catalyst, December 2026)

## Judges' 2-minute test

1. Open https://asklane.vladimirradev.workers.dev, type your name and press **Start AMA**. You land on your host page.
2. Press **Open the fan page in a new tab** (or open the fan link on your phone). Ask a question with 25 CKB.
   The fan page shows "held in the channel after 0.3 s". Your demo wallet drops from 100 to 75 CKB.
3. Ask a second question with 5 CKB. On the host page the queue is sorted by amount: the 25 CKB question is first.
4. On the host page press **Answered · collect 25 CKB**. Open **Payment proof** under it: the host node reports the invoice as `Paid`,
   the fan node reports the payment as `Success`, and your browser checks that `sha256(preimage) = payment hash`.
5. Press **End AMA and release the rest**. The 5 CKB question turns `Released`; the fan page shows the wallet back at 75 CKB.
   The proof shows host invoice `Cancelled`, fan payment `Failed (InvoiceCancelled)`.
6. The **Fiber nodes behind this page** panel shows the real channel balances move by exactly the answered amounts.

Each visitor gets 100 test CKB of demo credit. The nodes run on the author's PC; if the panel says offline, the video shows the same flow.

## How it works

```mermaid
sequenceDiagram
  participant F as Fan page
  participant A as Asklane backend
  participant H as Host fnn node
  participant P as Fan fnn node (demo wallet)
  F->>A: ask(question, 25 CKB)
  A->>A: preimage = 32 random bytes, hash = sha256(preimage)
  A->>H: new_invoice(amount, payment_hash = hash)  (hold invoice: node does not know the preimage)
  A->>P: send_payment(invoice)
  P-->>H: HTLC over the direct channel
  H-->>A: get_invoice -> "Received" (held, about 0.3 s)
  alt host presses Answered
    A->>H: settle_invoice(hash, preimage)
    H-->>P: preimage, payment "Success"
  else host skips, ends the AMA, or the timer runs out
    A->>H: cancel_invoice(hash)
    H-->>P: HTLC failed, payment "Failed (InvoiceCancelled)", balance unchanged
  end
```

```mermaid
flowchart LR
  subgraph Cloudflare
    W[Worker: static pages + /api proxy<br/>asklane.vladimirradev.workers.dev]
  end
  subgraph NodePC ["Author's PC, WSL2"]
    T[cloudflared quick tunnel] --> B[Asklane backend<br/>Node 24 TypeScript, port 8790]
    B -- JSON-RPC 127.0.0.1:8227 --> HN[fnn v0.10.1 host node]
    B -- JSON-RPC 127.0.0.1:8237 --> FN[fnn v0.10.1 demo fan node]
    FN == 2,000 CKB channel ==> HN
    K[keep-alive.sh every 30 s] -.restarts.-> B & T & HN & FN
  end
  W --> T
  HN & FN --> CKB[(CKB testnet)]
```

- **Why a hold invoice:** `new_invoice` with a `payment_hash` (and no preimage) makes the host node accept the HTLC and wait.
  Only the party that knows the preimage can complete it. Cancelling fails the HTLC back to the payer inside the channel.
- **Queue:** questions are sorted by held amount, then by time. A fan can hold at most 5 open questions per AMA, 1 to 100 CKB each.
- **Safety timer:** invoices use `final_expiry_delta` = 16 h (the fnn minimum). Asklane releases every held question when the AMA ends
  (5 to 240 minutes) and in any case after 12 h, so no HTLC gets near its expiry.
- **Demo liquidity loop:** when the fan side of the channel drops below 500 CKB, the backend pays the host side back to the fan node
  (`fans.new_invoice` + `host.send_payment`). This exists only because both demo nodes are ours.

## What is real and what is mocked

| Part | Status |
|---|---|
| Two fnn v0.10.1 nodes on CKB testnet, 2,000 CKB public channel opened on chain | Real ([funding tx](https://testnet.explorer.nervos.org/transaction/0xc0e68580373ded52526c152bf5f5cdf9f8651ed80c53172437e2929c278fab3b), block 23,358,228) |
| Every question = a hold invoice on the host node + a Fiber payment from the fan node | Real |
| Answer = `settle_invoice`, skip / end = `cancel_invoice`, proof = live `get_invoice` + `get_payment` | Real |
| Fan wallets | **Mocked (custodial demo).** One demo fan node pays for every visitor; each visitor has 100 test CKB of credit in Asklane's ledger |
| Host node | **Run by Asklane in the demo.** In production the host connects their own node (see roadmap) |
| Telegram / X Spaces / Discord integration | Not built; the host shares the fan link by hand |
| Payouts in stablecoins (RUSD) | Not built; the testnet RUSD faucet is broken ([fiber#1826](https://github.com/nervosnetwork/fiber/issues/1826)) |

## Measured on testnet (12 Dec 2026)

From [docs/evidence/run-2026-12-12.md](docs/evidence/run-2026-12-12.md) (public URL, 3 fans, 2 answered, 1 released) and the live `/api/stats`:

| Step | Time |
|---|---|
| Fan presses Ask until the host node reports the invoice `Received` (held) | 305-339 ms |
| Host presses Answered until the fan node reports `Success` | 274-295 ms |
| Host ends the AMA until the fan node reports `Failed (InvoiceCancelled)` | 263 ms |
| Routing fee on the direct channel | 0 CKB |

The day-1 gate transcript, with every JSON-RPC request and response, is in [docs/evidence/day1-hold-invoice-gate.md](docs/evidence/day1-hold-invoice-gate.md).

## Run it yourself

Requirements: Linux x86_64, Node 24+, two fnn v0.10.1 nodes. No npm dependencies.

```bash
# 1. nodes: download fnn_v0.10.1-x86_64-linux-portable.tar.gz, check its SHA-256 against the GitHub release digest
#    (a60206ba5f7056ba939cb889c9468f9892f9279c4e735ff3cdd555a692586bd7), copy config/testnet/config.yml into
#    two folders, give the second node other ports (fiber 8238, rpc 8237), put a 64-hex-char key in <dir>/ckb/key
FIBER_SECRET_KEY_PASSWORD=... ./fnn -c host/config.yml -d host
# 2. fund both lock scripts from https://faucet.nervos.org, connect_peer fans -> host, open_channel (>= 500 CKB)
# 3. backend
npm test            # 17 tests on an in-memory fake of the two nodes
HOST_RPC=http://127.0.0.1:8227 FANS_RPC=http://127.0.0.1:8237 npm start   # http://127.0.0.1:8790
```

`scripts/keep-alive.sh` keeps the public demo up (nodes, backend, tunnel, Worker origin); crontab: `@reboot sleep 75 && setsid nohup <repo>/scripts/keep-alive.sh`.

## Security notes

- Preimages are created on the backend and stored in a state file with mode 0600; a preimage is shown only after its question is answered.
- The host key travels in the URL fragment (`#k=`), which browsers do not send to servers; the backend stores only its SHA-256.
- fnn RPC listens on 127.0.0.1 only; the public Worker reaches the backend through the tunnel and passes the visitor IP with a shared key for rate limits
  (10 AMAs, 20 fan wallets, 40 questions per IP per 10 minutes).
- All user text is rendered with `textContent`. Request bodies are capped at 8 KB.
- Nodes run with `store_sync_writes: true` so a power loss cannot drop the last channel update.

## Roadmap

1. **Fan pays from their own wallet:** an in-browser Fiber node with `@nervosnetwork/fiber-js` 0.10.1 opens a channel to the host and pays the same hold invoice; Asklane never touches fan funds.
2. **Host brings their own node:** the host's node creates the invoices and keeps the preimages, so Asklane is only the queue.
3. **Telegram bot** that posts the fan link and the answered/released result into the AMA chat.
4. **Stablecoin questions** (RUSD channels) once the testnet faucet works.

## Repository layout

```
server/   asklane.ts (core), fnn.ts (JSON-RPC client), http.ts (API + static), main.ts (wiring)
web/      index.html, host.html, ask.html, common.js, app.css (no build step)
worker/   Cloudflare Worker: serves web/, proxies /api
scripts/  keep-alive.sh, evidence-run.ts
test/     node:test suites + fake fnn pair
docs/evidence/  testnet transcripts
```

MIT licence. Author: Vladimir Radev ([@VladimirRadev07](https://x.com/VladimirRadev07)).
