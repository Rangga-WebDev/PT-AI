#!/usr/bin/env bash
# Jalankan di VPS sebagai root:
#   curl -fsSL https://raw.githubusercontent.com/Rangga-WebDev/PT-AI/main/deploy/vps/install-on-vps.sh | bash
# Langkah: cadangkan data Supabase -> unduh kode -> build terbatas memori -> jalankan di port 3100.
set -euo pipefail

REPO=Rangga-WebDev/PT-AI
RAW="https://raw.githubusercontent.com/$REPO/main/deploy/vps"
ENV_FILE=/opt/pintara/.env.production
TS=$(date -u +%Y%m%d-%H%M%S)
RELEASE=/opt/pintara/releases/$TS

[[ -f $ENV_FILE ]] || { echo "Jalankan /root/pintara-setup-env.sh terlebih dahulu." >&2; exit 1; }

echo "== 1/5 Cadangan data =="
mkdir -p -m 700 /root/pintara-backup
curl -fsSL "$RAW/backup-export.mjs" -o /root/pintara-backup/export.mjs
curl -fsSL "$RAW/backup-tables.txt" -o /root/pintara-backup/tables.txt
(set -a; . "$ENV_FILE"; set +a; cd /root/pintara-backup && node export.mjs "/root/pintara-backup/$TS" tables.txt)
du -sh "/root/pintara-backup/$TS"

echo "== 2/5 Unduh kode =="
mkdir -p "$RELEASE"
curl -fsSL "https://codeload.github.com/$REPO/tar.gz/refs/heads/main" | tar -xz --strip-components=1 -C "$RELEASE"
# e2e/ tetap ada: pemeriksaan TypeScript saat build ikut memuat fixture-nya.
chown -R pintara:pintara "$RELEASE"

echo "== 3/5 Build (dibatasi 1.5 GB agar JAFUNG tidak terganggu) =="
mkdir -p /opt/pintara/.npm && chown pintara:pintara /opt/pintara/.npm
systemd-run --quiet --wait --pipe --collect --uid=pintara --gid=pintara \
  -p MemoryMax=1500M -p CPUWeight=20 -p Nice=10 \
  -p EnvironmentFile="$ENV_FILE" -E HOME=/opt/pintara -E npm_config_cache=/opt/pintara/.npm \
  -E NODE_OPTIONS=--max-old-space-size=1280 -E NEXT_TELEMETRY_DISABLED=1 \
  --working-directory="$RELEASE" \
  /bin/bash -c 'npm ci --no-audit --no-fund && npm run build && npm prune --omit=dev --no-audit --no-fund'

echo "== 4/5 Jalankan =="
ln -sfn "$RELEASE" /opt/pintara/current
systemctl enable --quiet pintara
systemctl restart pintara
code=000
for _ in $(seq 1 30); do
  code=$(curl -s -o /dev/null -w "%{http_code}" -H "Host: pintara.bkd.unismuh.ac.id" http://127.0.0.1/login || true)
  [[ $code == 200 ]] && break
  sleep 2
done
echo "PINTARA lewat nginx: HTTP $code"
echo "JAFUNG: HTTP $(curl -s -o /dev/null -w "%{http_code}" -H "Host: jafung.bkd.unismuh.ac.id" http://127.0.0.1/)"

echo "== 5/5 Jadwal pemeliharaan harian =="
cat > /etc/cron.d/pintara <<'CRON'
0 18 * * * pintara /bin/bash -c 'set -a; . /opt/pintara/.env.production; curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" http://127.0.0.1:3100/api/maintenance >/dev/null'
CRON
chmod 644 /etc/cron.d/pintara
ls -1dt /opt/pintara/releases/* | tail -n +4 | xargs -r rm -rf
echo "Selesai. Release: $TS"
