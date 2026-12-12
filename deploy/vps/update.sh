#!/usr/bin/env bash
# Build di Codespace lalu kirim ke VPS; VPS (RAM 2 GB, tanpa git) hanya menjalankan.
# Pemakaian: deploy/vps/update.sh   (butuh /opt/pintara/.env.production di VPS)
set -euo pipefail

HOST="${PINTARA_HOST:-root@103.151.145.85}"
PORT="${PINTARA_PORT:-2122}"
KEY="${PINTARA_KEY:-$HOME/.ssh/pintara_vps}"
SSH=(ssh -i "$KEY" -p "$PORT" -o BatchMode=yes "$HOST")
RELEASE="$(date -u +%Y%m%d%H%M%S)"

cd "$(dirname "$0")/../.."
"${SSH[@]}" "cat /opt/pintara/.env.production" > /tmp/pintara.env
trap 'rm -f /tmp/pintara.env' EXIT

rm -rf .next
# NEXT_PUBLIC_* ditanam saat build, jadi env produksi dimuat di sini.
(set -a; . /tmp/pintara.env; set +a; npm run build)

"${SSH[@]}" "mkdir -p /opt/pintara/releases/$RELEASE"
rsync -az --delete -e "ssh -i $KEY -p $PORT -o BatchMode=yes" \
  --exclude .git --exclude node_modules --exclude .next/cache --exclude 'contoh validator /' \
  --exclude '.env*' --exclude backup --exclude e2e --exclude test-results --exclude playwright-report \
  ./ "$HOST:/opt/pintara/releases/$RELEASE/"

"${SSH[@]}" bash -s "$RELEASE" <<'REMOTE'
set -euo pipefail
cd "/opt/pintara/releases/$1"
npm ci --omit=dev --no-audit --no-fund >/dev/null
chown -R pintara:pintara "/opt/pintara/releases/$1"
ln -sfn "/opt/pintara/releases/$1" /opt/pintara/current
systemctl restart pintara
for i in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3100/login || true)
  [[ "$code" == "200" ]] && break
  sleep 2
done
echo "PINTARA lokal: HTTP $code"
ls -1dt /opt/pintara/releases/* | tail -n +4 | xargs -r rm -rf
REMOTE
