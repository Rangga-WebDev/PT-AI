// Cadangan isi tabel lewat Supabase REST memakai service key (tanpa password DB).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const out = process.argv[2];
const tables = readFileSync(process.argv[3], "utf8").trim().split("\n");
mkdirSync(out, { recursive: true });
const headers = (schema) => ({ apikey: key, Authorization: `Bearer ${key}`, "Accept-Profile": schema, Prefer: "count=exact" });

const summary = {};
for (const full of tables) {
  const [schema, table] = full.split(".");
  const rows = [];
  let total = null;
  try {
    for (let from = 0; ; from += 1000) {
      const res = await fetch(`${url}/rest/v1/${table}?select=*`, { headers: { ...headers(schema), Range: `${from}-${from + 999}` } });
      if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 120)}`);
      total = Number(res.headers.get("content-range")?.split("/")[1] ?? NaN);
      const page = await res.json();
      rows.push(...page);
      if (page.length < 1000) break;
    }
    writeFileSync(`${out}/${full}.json`, JSON.stringify(rows));
    summary[full] = { rows: rows.length, server_count: total, ok: rows.length === total };
  } catch (error) {
    summary[full] = { error: String(error.message ?? error) };
  }
}

const users = [];
for (let page = 1; ; page++) {
  const res = await fetch(`${url}/auth/v1/admin/users?page=${page}&per_page=1000`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
  const body = await res.json();
  users.push(...(body.users ?? []));
  if (!body.users || body.users.length < 1000) break;
}
writeFileSync(`${out}/auth.users.json`, JSON.stringify(users));
summary["auth.users"] = { rows: users.length };

writeFileSync(`${out}/_summary.json`, JSON.stringify(summary, null, 2));
const failed = Object.entries(summary).filter(([, v]) => v.error || v.ok === false);
console.log(`Tabel: ${Object.keys(summary).length}, baris total: ${Object.values(summary).reduce((n, v) => n + (v.rows ?? 0), 0)}, gagal/tidak cocok: ${failed.length}`);
for (const [name, v] of failed) console.log(" -", name, v.error ?? `rows ${v.rows} != ${v.server_count}`);
