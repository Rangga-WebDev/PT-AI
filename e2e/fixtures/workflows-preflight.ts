/** @format */

import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { localWorkflowEnvironment } from "./workflows-environment";

/** Fail before creating any actors or sending login credentials to a reused app.
 * Ubuntu /proc verifies the actual listener, not merely the test runner's env.
 * No server is launched here; an unverifiable/proxied listener is refused.
 */
export default async function workflowPreflight() {
  const env = localWorkflowEnvironment();
  const port = new URL(env.baseURL).port || "80";
  let pids: string[];
  try {
    let listing = "";
    try { listing = execFileSync("lsof", ["-t", `-iTCP:${port}`, "-sTCP:LISTEN"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); }
    catch { /* Some dev containers expose socket ownership through ss but not lsof. */ }
    pids = [...new Set(listing.split(/\s+/).filter(Boolean))];
    if (!pids.length) {
      const sockets = execFileSync("ss", ["-lntp", `sport = :${port}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      pids = [...new Set([...sockets.matchAll(/\bpid=(\d+)\b/g)].map((match) => match[1]!))];
    }
    if (!pids.length || pids.some((pid) => !/^\d+$/.test(pid))) throw new Error();
  } catch {
    throw new Error("Start the LOCAL app separately with the documented workflow environment. No inspectable app listener found (lsof or ss required).");
  }
  for (const pid of pids) {
    let server: Record<string, string>;
    try {
      server = Object.fromEntries((await readFile(`/proc/${pid}/environ`, "utf8")).split("\0").filter(Boolean).map((entry) => {
        const index = entry.indexOf("=");
        return [entry.slice(0, index), entry.slice(index + 1)];
      }));
    } catch { throw new Error("Cannot verify the local app listener environment; refusing reused server."); }
    const required = {
      NEXT_PUBLIC_SUPABASE_URL: env.url,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: env.anonKey,
      SUPABASE_SERVICE_ROLE_KEY: env.key,
      PINTARA_E2E_TEST: "1",
      AI_PROVIDER_MODE: "mandiri",
    };
    for (const [name, value] of Object.entries(required)) {
      const actual = name === "NEXT_PUBLIC_SUPABASE_URL" ? server[name]?.replace(/\/$/, "") : server[name];
      if (actual !== value) throw new Error(`Local app ${name} does not match workflow requirements. Restart it explicitly; values withheld.`);
    }
  }
}