// Publishes the app to Vercel through the REST API (no Git connection needed): creates the project if missing,
// sets environment variables, uploads the tracked files and creates a production deployment.
// Secrets come from .env.local (never printed) and the Vercel token is injected by the network proxy.
// Usage: node scripts/deploy-vercel.mjs [--env-only] [--no-wait]
import { createHash, randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execSync } from "node:child_process";
import { readFileSync, existsSync, writeFileSync } from "node:fs";

const API = "https://api.vercel.com";
const NAME = process.env.VERCEL_PROJECT ?? "professor-filipe";
const H = { Authorization: "Bearer proxy-injected" };

const envFile = Object.fromEntries(
  readFileSync(".env.local", "utf8").split("\n").filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);

async function v(path, init = {}) {
  const res = await fetch(`${API}${path}`, { ...init, headers: { ...H, ...(init.headers ?? {}) } });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not json */ }
  if (!res.ok) throw new Error(`${init.method ?? "GET"} ${path} -> ${res.status} ${(json?.error?.message ?? text).slice(0, 300)}`);
  return json;
}
const post = (path, body, extra = {}) => v(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), ...extra });

async function ensureProject() {
  try {
    return await v(`/v9/projects/${NAME}`);
  } catch (e) {
    if (!/404/.test(e.message)) throw e;
    console.log("creating project", NAME);
    return post("/v11/projects", { name: NAME, framework: "nextjs" });
  }
}

async function setEnv(project) {
  // The encryption key for production is generated once and kept only in Vercel.
  const existing = await v(`/v9/projects/${project.id}/env`);
  const has = (k) => existing.envs.some((e) => e.key === k);
  const vars = [
    ["NEXT_PUBLIC_SUPABASE_URL", envFile.NEXT_PUBLIC_SUPABASE_URL, "plain"],
    ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", envFile.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, "plain"],
    ["NEXT_PUBLIC_APP_VERSION", "0.1.0", "plain"],
    ["GROQ_API_KEY", envFile.GROQ_API_KEY, "sensitive"],
    ["REFERENCE_DATABASE_URL", envFile.REFERENCE_DATABASE_URL, "sensitive"],
    ["REFERENCE_DATABASE_URL_3", envFile.REFERENCE_DATABASE_URL_3, "sensitive"],
    ["CACHE_DATABASE_URL", envFile.CACHE_DATABASE_URL, "sensitive"],
    ["RADIO_DATABASE_URL", envFile.RADIO_DATABASE_URL, "sensitive"],
    ["KIDS_DATABASE_URL", envFile.KIDS_DATABASE_URL, "sensitive"],
    ["KIDS_TEST_USERS", envFile.KIDS_TEST_USERS, "plain"],
    ["KIDS_ENABLED", envFile.KIDS_ENABLED, "plain"],
    ["CORE_SEARCH", envFile.CORE_SEARCH ?? "supabase", "plain"],
    ["GEMINI_API_KEY", envFile.GEMINI_API_KEY, "sensitive"],
    ["VOICE_PROVIDER", envFile.VOICE_PROVIDER ?? "gemini", "plain"],
    ["REMOTE_TTS_URL", envFile.REMOTE_TTS_URL, "plain"],
    ["REMOTE_TTS_TOKEN", envFile.REMOTE_TTS_TOKEN, "sensitive"],
    ["REMOTE_TTS_TIMEOUT_MS", envFile.REMOTE_TTS_TIMEOUT_MS, "plain"],
    // billing: the server secret that lets webhooks write access rights (only its SHA-256 is in the database)
    ["BILLING_SERVER_SECRET", envFile.BILLING_SERVER_SECRET, "sensitive"],
    ["PAYMENT_PROVIDER", envFile.PAYMENT_PROVIDER ?? "simulated", "plain"],
    ["PAYMENT_WEBHOOK_TOKEN", envFile.PAYMENT_WEBHOOK_TOKEN, "sensitive"],
    ["ASAAS_API_KEY", envFile.ASAAS_API_KEY, "sensitive"],
    ["ASAAS_ENV", envFile.ASAAS_ENV, "plain"],
    // optional ElevenLabs key (male voice "George") as a second server voice; add VOICE_API_KEY=... to .env.local to enable it
    ["VOICE_API_KEY", envFile.VOICE_API_KEY, "sensitive"],
    // reminders (spec 8.15): Web Push keys and the secret the hourly sender must present (set once; kept in Vercel)
    ["VAPID_PUBLIC_KEY", envFile.VAPID_PUBLIC_KEY, "plain"],
    ["VAPID_PRIVATE_KEY", envFile.VAPID_PRIVATE_KEY, "sensitive"],
    ["CRON_SECRET", envFile.CRON_SECRET, "sensitive"],
    ["TEACHER_LLM_PROVIDER", "groq", "plain"],
    ["TRANSFORMERS_CACHE_DIR", "/tmp/hf-cache", "plain"],
  ];
  // free AI providers (LLM router): any key/model setting in .env.local goes to Vercel and is refreshed on every deploy
  const LLM_RE = /^(GROQ|CEREBRAS|OPENROUTER|MISTRAL|SAMBANOVA|NVIDIA|GITHUB_MODELS|GEMINI_LLM)_(API_KEYS?|TOKENS?|MODELS)$|^LLM_(EXTRA|ONLY)$/;
  for (const [k, val] of Object.entries(envFile)) if (LLM_RE.test(k) && k !== "GROQ_API_KEY") vars.push([k, val, /MODELS|ONLY/.test(k) ? "plain" : "sensitive"]);
  if (!has("FIELD_ENCRYPTION_KEY")) vars.push(["FIELD_ENCRYPTION_KEY", randomBytes(32).toString("base64"), "sensitive"]);
  const body = vars.filter(([k, val]) => val && (!has(k) || LLM_RE.test(k) || k.startsWith("NEXT_PUBLIC") || k === "GROQ_API_KEY" || k === "REFERENCE_DATABASE_URL" || k === "CACHE_DATABASE_URL" || k === "RADIO_DATABASE_URL" || k === "KIDS_DATABASE_URL" || k === "KIDS_TEST_USERS" || k === "KIDS_ENABLED" || k === "CORE_SEARCH" || k === "GEMINI_API_KEY" || k === "VOICE_PROVIDER" || k.startsWith("REMOTE_TTS") || k === "VOICE_API_KEY" || k === "BILLING_SERVER_SECRET" || k === "PAYMENT_PROVIDER" || k === "PAYMENT_WEBHOOK_TOKEN" || k === "ASAAS_API_KEY" || k === "ASAAS_ENV")).map(([key, value, type]) => ({ key, value, type, target: ["production", "preview"] }));
  await post(`/v10/projects/${project.id}/env?upsert=true`, body);
  console.log("env vars set:", body.map((b) => b.key).join(", "));
}

const SENT_FILE = join(tmpdir(), "pf-deploy-sent.json");
const sent = existsSync(SENT_FILE) ? JSON.parse(readFileSync(SENT_FILE, "utf8")) : {};

async function deploy() {
  const files = execSync("git ls-files", { encoding: "utf8" }).split("\n").filter(Boolean).filter((f) => existsSync(f) && !f.startsWith("data/") && !f.startsWith("docs/") && !f.startsWith("evals/reports/") && !f.startsWith(".github/"));
  // The embedding model is bundled with the deployment (not in git: too large); see lib/knowledge/embeddings.ts.
  const extra = existsSync("models") ? execSync("find models -type f", { encoding: "utf8" }).split("\n").filter(Boolean) : [];
  const entries = [];
  for (const f of [...files, ...extra]) {
    const buf = readFileSync(f);
    const sha = createHash("sha1").update(buf).digest("hex");
    entries.push({ file: f, sha, size: buf.length });
    // Files already uploaded in the last hours are skipped, and 429 (rate limit) is retried with the delay Vercel asks for.
    if (sent[sha] && Date.now() - sent[sha] < 6 * 3600_000) continue;
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(`${API}/v2/files`, { method: "POST", headers: { ...H, "x-vercel-digest": sha, "Content-Type": "application/octet-stream", "Content-Length": String(buf.length) }, body: buf });
      if (res.ok || res.status === 409) { sent[sha] = Date.now(); writeFileSync(SENT_FILE, JSON.stringify(sent)); break; }
      if (res.status === 429 && attempt < 12) { await new Promise((r) => setTimeout(r, Math.min(60, Number(res.headers.get("retry-after")) || 15) * 1000)); continue; }
      throw new Error(`upload ${f} -> ${res.status}`);
    }
  }
  console.log("files uploaded:", entries.length);
  const d = await post("/v13/deployments?forceNew=1&skipAutoDetectionConfirmation=1", {
    name: NAME,
    project: NAME,
    target: "production",
    files: entries,
    projectSettings: { framework: "nextjs", nodeVersion: "22.x", installCommand: "npm install", buildCommand: "npm run build" },
  });
  console.log("deployment", d.id, d.url);
  return d;
}

async function wait(id) {
  for (let i = 0; i < 90; i++) {
    const d = await v(`/v13/deployments/${id}`);
    if (["READY", "ERROR", "CANCELED"].includes(d.readyState)) return d;
    if (i % 4 === 0) console.log("  state:", d.readyState);
    await new Promise((r) => setTimeout(r, 10_000));
  }
  throw new Error("timeout waiting for deployment");
}

async function buildLog(id) {
  const ev = await v(`/v3/deployments/${id}/events?limit=-1`);
  return ev.filter((e) => e.type === "stdout" || e.type === "stderr").map((e) => e.payload?.text ?? "").filter(Boolean).slice(-40).join("\n");
}

(async () => {
  const project = await ensureProject();
  await setEnv(project);
  if (process.argv.includes("--env-only")) return;
  const d = await deploy();
  if (process.argv.includes("--no-wait")) return;
  const done = await wait(d.id);
  console.log("final state:", done.readyState);
  if (done.readyState !== "READY") {
    console.log(await buildLog(d.id));
    process.exit(1);
  }
  const aliases = (done.alias ?? []).filter(Boolean);
  console.log("URL:", aliases.length ? `https://${aliases[0]}` : `https://${done.url}`, "| all aliases:", aliases.join(", "));
})().catch((e) => { console.error("DEPLOY ERROR:", e.message); process.exit(1); });
