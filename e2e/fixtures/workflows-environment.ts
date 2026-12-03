/** @format */

const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]"]);

function parseLocal(value: string, protocols: string[], label: string): URL {
  let url: URL;
  try { url = new URL(value); } catch { throw new Error(`${label}: invalid local URL (value withheld).`); }
  if (!LOOPBACK.has(url.hostname) || !protocols.includes(url.protocol)) {
    throw new Error(`${label}: only loopback hosts are allowed; cloud and forwarded URLs are refused.`);
  }
  if (url.search || url.hash) throw new Error(`${label}: URL query/fragment is not allowed.`);
  return url;
}

export function workflowBaseURL(): string {
  const url = parseLocal(process.env.E2E_WORKFLOWS_BASE_URL ?? "http://127.0.0.1:3000", ["http:"], "Workflow app");
  if (url.username || url.password || url.pathname !== "/") throw new Error("Workflow app requires a plain local origin.");
  return url.origin;
}

export function localWorkflowEnvironment() {
  if (process.env.E2E_WORKFLOWS_LOCAL !== "1") {
    throw new Error("Set E2E_WORKFLOWS_LOCAL=1 only for disposable LOCAL workflow fixtures.");
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const database = process.env.E2E_WORKFLOWS_DB_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const password = process.env.E2E_WORKFLOWS_PASSWORD;
  if (!url || !database || !key || !anonKey || !password || password.length < 12) {
    throw new Error("Workflow fixtures require local Supabase URL/keys, E2E_WORKFLOWS_DB_URL and E2E_WORKFLOWS_PASSWORD (12+ characters) from the environment.");
  }
  const supabase = parseLocal(url, ["http:"], "Workflow Supabase");
  if (supabase.username || supabase.password || supabase.pathname !== "/") throw new Error("Supabase requires a plain local origin.");
  parseLocal(database, ["postgres:", "postgresql:"], "Workflow database");
  if (process.env.PINTARA_E2E_TEST !== "1" || process.env.AI_PROVIDER_MODE !== "mandiri") {
    throw new Error("Workflows require PINTARA_E2E_TEST=1 and AI_PROVIDER_MODE=mandiri; fake is not mandiri.");
  }
  return { url: supabase.origin, database, key, anonKey, password, baseURL: workflowBaseURL() };
}