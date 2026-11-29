// A browser context with a fake signed-in session and the service worker blocked, so a test can mock the API with page.route (no real account needed).
import { createRequire } from "node:module";
const require = createRequire((process.env.GLOBAL_NM ?? "/opt/node22/lib/node_modules") + "/x.js");
export const { chromium } = require("playwright");
export const BASE = process.env.APP_URL ?? "http://localhost:3100";
const REF = process.env.SUPABASE_PROJECT_REF ?? "hltyhkydytetdatgyvux";
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
export const UID = "00000000-0000-4000-8000-000000000001";
export async function signedInContext(browser, viewport = { width: 390, height: 800 }) {
  const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: UID, aud: "authenticated", role: "authenticated", exp: Math.floor(Date.now() / 1000) + 86400 })}.x`;
  const session = { access_token: jwt, refresh_token: "r", expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, token_type: "bearer", user: { id: UID, aud: "authenticated", role: "authenticated", email: "t@example.test", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };
  const ctx = await browser.newContext({ viewport, locale: "pt-BR", serviceWorkers: "block" });
  const seed = await ctx.newPage();
  await seed.goto(`${BASE}/termos`, { waitUntil: "networkidle" });
  await seed.evaluate(async ({ k, v }) => { await new Promise((res, rej) => { const r = indexedDB.open("professor-filipe", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => { const tx = r.result.transaction("kv", "readwrite"); tx.objectStore("kv").put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(); }; r.onerror = () => rej(); }); }, { k: `sb-${REF}-auth-token`, v: JSON.stringify(session) });
  await seed.close();
  return ctx;
}
export const ME = { onboarding: { needsConsent: false, needsReligiousChoice: false, needsInterview: false }, profile: { preferred_name: "Teste" } };
