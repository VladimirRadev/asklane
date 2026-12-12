#!/usr/bin/env bash
# hold-test.sh <settle|cancel> : hold invoice on host, fans pays, then settle or cancel; logs every RPC to gate/transcript.md
set -euo pipefail
mode=$1; R=$HOME/work/fiber/rpcl.sh
J() { python3 -c "import json,sys;d=json.load(sys.stdin);r=d.get('result');print($1)"; }
bal() { $HOME/work/fiber/rpc.sh fans list_channels '{}' | J "' '.join(f\"local={int(c['local_balance'],16)/1e8} remote={int(c['remote_balance'],16)/1e8} offered_tlc={int(c['offered_tlc_balance'],16)/1e8} received_tlc={int(c['received_tlc_balance'],16)/1e8}\" for c in r['channels'])"; }
pre=0x$(openssl rand -hex 32); hash=0x$(python3 -c "import hashlib;print(hashlib.sha256(bytes.fromhex('${pre#0x}')).hexdigest())")
echo "## $(date -u +%FT%TZ) hold-test $mode  payment_hash=$hash" >> $HOME/work/fiber/gate/transcript.md
echo "fans channel before: $(bal)"
inv=$($R host new_invoice "{\"amount\":\"0x3b9aca00\",\"currency\":\"Fibt\",\"description\":\"gate test $mode\",\"payment_hash\":\"$hash\",\"hash_algorithm\":\"sha256\",\"expiry\":\"0xe10\",\"final_expiry_delta\":\"0x36ee800\"}" | J "r['invoice_address']")
echo "invoice: ${inv:0:40}..."
t0=$(date +%s%3N)
$R fans send_payment "{\"invoice\":\"$inv\"}" | J "r['status']"
for i in $(seq 1 40); do st=$($HOME/work/fiber/rpc.sh host get_invoice "{\"payment_hash\":\"$hash\"}" | J "r['status']"); [ "$st" = Received ] && break; sleep 0.25; done
t1=$(date +%s%3N); echo "host invoice status: $st after $((t1-t0)) ms"
$R host get_invoice "{\"payment_hash\":\"$hash\"}" >/dev/null
echo "payer status while held: $($R fans get_payment "{\"payment_hash\":\"$hash\"}" | J "r['status']")"
echo "fans channel while held: $(bal)"
sleep 5; echo "payer status after 5 s held: $($HOME/work/fiber/rpc.sh fans get_payment "{\"payment_hash\":\"$hash\"}" | J "r['status']")"
t2=$(date +%s%3N)
if [ "$mode" = settle ]; then $R host settle_invoice "{\"payment_hash\":\"$hash\",\"payment_preimage\":\"$pre\"}"; echo; else $R host cancel_invoice "{\"payment_hash\":\"$hash\"}" | J "r['status']"; fi
for i in $(seq 1 60); do ps=$($HOME/work/fiber/rpc.sh fans get_payment "{\"payment_hash\":\"$hash\"}" | J "r['status']"); [ "$ps" = Success -o "$ps" = Failed ] && break; sleep 0.25; done
t3=$(date +%s%3N); echo "payer final status: $ps after $((t3-t2)) ms"
$R fans get_payment "{\"payment_hash\":\"$hash\"}" | J "(r['status'], r.get('failed_error'), r.get('payment_preimage'), int(r['fee'],16))"
echo "host invoice final: $($R host get_invoice "{\"payment_hash\":\"$hash\"}" | J "r['status']")"
sleep 1; echo "fans channel after: $(bal)"
