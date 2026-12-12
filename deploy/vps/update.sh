#!/usr/bin/env bash
# Perbarui PINTARA di VPS: ambil kode terbaru, build, lalu mulai ulang layanan.
set -euo pipefail

cd /opt/pintara/app
sudo -u pintara git fetch --quiet origin main
sudo -u pintara git reset --hard --quiet origin/main
# Variabel NEXT_PUBLIC_* ditanam saat build, jadi berkas env harus dimuat di sini.
sudo -u pintara bash -c 'set -a; . /opt/pintara/.env.production; set +a; npm ci --no-audit --no-fund && npm run build'
systemctl restart pintara
sleep 5
curl -fsS -o /dev/null -w "PINTARA lokal: HTTP %{http_code}\n" http://127.0.0.1:3100/login
