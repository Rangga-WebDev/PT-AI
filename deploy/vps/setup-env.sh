#!/usr/bin/env bash
# Jalankan di VPS sebagai root. Kunci diketik tersembunyi dan hanya disimpan di /opt/pintara/.env.production.
set -euo pipefail

ENV_FILE=/opt/pintara/.env.production
ask() { local value; read -r -s -p "$1: " value; echo >&2; printf '%s' "$value"; }

echo "Ambil nilai dari Supabase Dashboard -> Project Settings -> API (atau Data API / API Keys)."
url=$(read -r -p "Project URL (https://....supabase.co): " v; printf '%s' "$v")
anon=$(ask "anon / publishable key")
service=$(ask "service_role / secret key")
gemini=$(ask "GEMINI_API_KEY (Enter bila tidak ada)")

org=$(curl -fsS "${url%/}/rest/v1/organizations?select=id,name" -H "apikey: $service" -H "Authorization: Bearer $service")
count=$(printf '%s' "$org" | grep -o '"id"' | wc -l)
if [[ "$count" != "1" ]]; then
  echo "Ditemukan $count institusi: $org" >&2
  org_id=$(read -r -p "Salin id institusi tujuan pendaftaran: " v; printf '%s' "$v")
else
  org_id=$(printf '%s' "$org" | sed -E 's/.*"id":"([^"]+)".*/\1/')
fi

umask 077
cat > "$ENV_FILE" <<EOF
NEXT_PUBLIC_SUPABASE_URL=$url
NEXT_PUBLIC_SUPABASE_ANON_KEY=$anon
SUPABASE_SERVICE_ROLE_KEY=$service
GEMINI_API_KEY=$gemini
CRON_SECRET=$(openssl rand -hex 32)
STUDENT_REGISTRATION_ORGANIZATION_ID=$org_id
HOSTING_PROVIDER=self
EOF
chown root:pintara "$ENV_FILE"
chmod 640 "$ENV_FILE"
echo "Tersimpan di $ENV_FILE (institusi: $org_id). Kunci tidak ditampilkan."
