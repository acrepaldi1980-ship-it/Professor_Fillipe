// Every API route, called as a visitor (no login): none may answer 5xx, protected ones must refuse with 401/403, answers must be JSON (or the file/stream the route promises).
// Usage: APP_URL=http://localhost:3100 node tests/e2e/api-visitor.mjs
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
const BASE = process.env.APP_URL ?? "http://localhost:3100";
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const SAMPLE = { "...path": "x", path: "x", id: "00000000-0000-4000-8000-000000000000", sessionId: "00000000-0000-4000-8000-000000000000", ref: "JHN.3.16", strong: "G26" };
const routes = walk("app/api").filter((f) => f.endsWith("route.ts")).map((f) => "/" + f.replace(/^app\//, "").replace(/\/route\.ts$/, "").replace(/\[\.\.\.(\w+)\]/g, (_, n) => SAMPLE[`...${n}`] ?? "x").replace(/\[(\w+)\]/g, (_, n) => SAMPLE[n] ?? "x"));
const bad = []; let n = 0;
const PUBLIC_OK = /\/(health|sources|config|plans|lexicon|bible|reader|visuals|graph|study\/(atlas|kids\/status|theology|characters|historians|josephus|paths))/;
for (const url of routes) {
  for (const method of ["GET", "POST", "PUT", "DELETE"]) {
    n++;
    const res = await fetch(`${BASE}${url}`, { method, headers: { "content-type": "application/json" }, body: method === "GET" ? undefined : "{}", redirect: "manual" }).catch((e) => ({ status: 0, err: e }));
    const tag = `${method} ${url}`;
    if (res.status === 0) { bad.push(`${tag}: no response`); continue; }
    if (res.status >= 500) bad.push(`${tag}: ${res.status}`);
    if (method !== "GET" && res.status < 300 && !PUBLIC_OK.test(url) && !/webhooks|events|feedback|consents|warmup|analytics/.test(url)) bad.push(`${tag}: a visitor got ${res.status}`);
    const ct = res.headers.get("content-type") ?? "";
    if (res.status >= 400 && res.status < 500 && !/json|text|octet|xml|audio|image/.test(ct) && res.status !== 405 && res.status !== 404) bad.push(`${tag}: ${res.status} with content-type "${ct}"`);
  }
}
console.log(`${n} calls on ${routes.length} routes, ${bad.length} problems`);
[...new Set(bad)].slice(0, 60).forEach((b) => console.log("  -", b));
process.exit(bad.length ? 1 : 0);
