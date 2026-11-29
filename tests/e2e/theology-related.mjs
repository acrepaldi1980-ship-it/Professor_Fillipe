// Reproduces the Theology topic page in a real browser with the real taxonomy answers (fixture from tests/unit/theology-fixture.test.ts) and a fake signed-in session:
// clicking a related topic must show THAT topic (title, tabs, its own related list), the address must follow, and back must return to the previous topic.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire((process.env.GLOBAL_NM ?? "/opt/node22/lib/node_modules") + "/x.js");
const { chromium } = require("playwright");
const BASE = process.env.APP_URL ?? "http://localhost:3100";
const REF = process.env.SUPABASE_PROJECT_REF ?? "hltyhkydytetdatgyvux";
const fx = JSON.parse(readFileSync("/tmp/theology-fixture.json", "utf8"));
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", exp: Math.floor(Date.now() / 1000) + 86400 })}.x`;
const session = { access_token: jwt, refresh_token: "r", expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, token_type: "bearer", user: { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "t@example.test", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } };
let bad = 0, n = 0; const say = (name, ok, x = "") => { n++; if (!ok) { bad++; console.log(`FAIL ${name} ${x}`); } };

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, locale: "pt-BR", serviceWorkers: "block" });
const seed = await ctx.newPage();
await seed.goto(`${BASE}/termos`, { waitUntil: "networkidle" });
await seed.evaluate(async ({ k, v }) => { await new Promise((res, rej) => { const r = indexedDB.open("professor-filipe", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv"); r.onsuccess = () => { const tx = r.result.transaction("kv", "readwrite"); tx.objectStore("kv").put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(); }; r.onerror = () => rej(); }); }, { k: `sb-${REF}-auth-token`, v: JSON.stringify(session) });
await seed.close();
const p = await ctx.newPage();
const errs = [];
if (process.env.DEBUG_QA) { p.on("console", (m) => console.log("console", m.type(), m.text().slice(0, 200))); p.on("pageerror", (e) => console.log("pageerror", String(e).slice(0, 200))); p.on("response", (r) => { if (/api\/v1/.test(r.url())) console.log("res", r.status(), r.url().slice(-40)); }); p.on("request", (r) => { if (/supabase|\/api\//.test(r.url())) console.log("req", r.method(), r.url().slice(0, 110)); }); p.on("framenavigated", (f) => { if (f === p.mainFrame()) console.log("nav", f.url()); }); }
p.on("pageerror", (e) => errs.push(String(e).slice(0, 160)));
p.on("console", (m) => { if (m.type() === "error" && !/status of (401|403|404)|favicon|manifest/.test(m.text())) errs.push(m.text().slice(0, 160)); });
await p.route("**/api/v1/**", async (route) => {
  const u = new URL(route.request().url());
  const m = u.pathname.match(/\/study\/theology\/topic\/([^/]+)/);
  if (m) { const j = fx[decodeURIComponent(m[1])]; return j ? route.fulfill({ json: j }) : route.fulfill({ status: 404, json: { error: "not_found" } }); }
  const ex = u.pathname.match(/\/study\/theology\/explain\/([^/]+)/);
  if (ex) { const id = decodeURIComponent(ex[1]); const j = fx[id]; return route.fulfill({ json: { article: { intro: `Explicação escrita de ${j.name}: o que é este tema e por que importa para quem estuda teologia com calma.`, sections: [{ heading: "O que é", body: `${j.name} é um tema da teologia sistemática. `.repeat(6), refs: j.verses.slice(0, 1) }], views: [], key_points: ["Primeiro ponto para guardar.", "Segundo ponto para guardar.", "Terceiro ponto para guardar."] }, verses: j.verses.slice(0, 2).map((v) => ({ ref: v, text: `Texto de ${v}.` })), passages: [] } }); }
  if (u.pathname.endsWith("/api/v1/me")) return route.fulfill({ json: { onboarding: { needsConsent: false, needsReligiousChoice: false, needsInterview: false }, profile: { preferred_name: "Teste" } } });
  if (u.pathname.includes("/study/theology/passages")) return route.fulfill({ json: { passages: [{ id: "w:1", work_id: "w", title: "Obra de teste", language: "en", snippet: "In the beginning was the Word", translated: false }] } });
  if (u.pathname.includes("/study/theology/translate")) return route.fulfill({ json: { id: "w:1", work_id: "w", title: "Obra de teste", language: "en", original: "In the beginning was the Word, and the Word was with God.", text: "In the beginning was the Word, and the Word was with God.", translated: false, from_language: "en", translation_failed: true } });
  return route.fulfill({ json: {} });
});

const start = Object.keys(fx).find((i) => fx[i].related.length >= 3);
await p.goto(`${BASE}/teologia/tema?id=${start}`, { waitUntil: "networkidle" });
let cur = start; const trail = [start];
say(`opens ${start}`, (await p.locator("h1").innerText()) === fx[start].name, await p.locator("h1").innerText().catch(() => "no h1"));
for (let step = 0; step < 12; step++) {
  const rel = fx[cur].related;
  const pick = rel[step % rel.length];
  const link = p.locator(`section[aria-label="Temas relacionados"] a[href="/teologia/tema?id=${pick.id}"]`);
  say(`step ${step}: related link to ${pick.id} is on the page`, (await link.count()) === 1);
  if (!(await link.count())) break;
  await link.click();
  await p.waitForFunction((name) => document.querySelector("h1")?.textContent === name, fx[pick.id].name, { timeout: 8000 }).catch(() => {});
  const h1 = await p.locator("h1").innerText().catch(() => "");
  say(`step ${step}: ${cur} → ${pick.id} shows its own title`, h1 === fx[pick.id].name, `h1="${h1}" expected="${fx[pick.id].name}"`);
  say(`step ${step}: address follows`, new URL(p.url()).searchParams.get("id") === pick.id, p.url());
  const tabs = await p.locator('[role=tab]').count();
  say(`step ${step}: tabs are shown`, tabs === 8, `${tabs} tabs`);
  // the written explanation opens by itself (no need to call the teacher), and the teacher stays one tap away
  await p.waitForSelector("[data-testid=theology-article]", { timeout: 8000 }).catch(() => {});
  say(`step ${step}: the explanation of ${pick.id} is on screen`, (await p.locator("[data-testid=theology-article]").innerText().catch(() => "")).includes(fx[pick.id].name));
  say(`step ${step}: the key verses are shown with their text`, (await p.locator("[data-testid=theology-verse]").count()) >= 1);
  say(`step ${step}: the teacher button is there for those who want to go deeper`, (await p.locator("[data-testid=theology-deepen]").getAttribute("href"))?.includes(`teo=${pick.id}`));
  say(`step ${step}: its related list is its own`, (await p.locator('section[aria-label="Temas relacionados"] li').count()) === fx[pick.id].related.length);
  cur = pick.id; trail.push(cur);
}
// back button walks the trail back, content following
for (let i = trail.length - 2; i >= Math.max(0, trail.length - 5); i--) {
  await p.goBack(); await p.waitForFunction((name) => document.querySelector("h1")?.textContent === name, fx[trail[i]].name, { timeout: 8000 }).catch(() => {});
  say(`back to ${trail[i]}`, (await p.locator("h1").innerText().catch(() => "")) === fx[trail[i]].name, await p.locator("h1").innerText().catch(() => ""));
}
// the tabs of a topic keep working after a related-topic jump
await p.locator('[role=tab]').nth(2).click();
say("bible tab shows the verses of the current topic", (await p.locator('main ul li a[href^="/biblia?r="]').count()) === fx[new URL(p.url()).searchParams.get("id")].verses.length);
// library tab: a text in another language opens even when the translation is not available (original + notice)
await p.locator('[role=tab]').nth(4).click();
await p.locator('[data-testid=theology-passage] button', { hasText: /ler|read/i }).first().click();
await p.waitForSelector("[data-testid=theology-passage-original]", { timeout: 8000 }).catch(() => {});
say("library text opens with the original and the notice", (await p.locator("[data-testid=theology-passage]").first().innerText()).includes("the Word was with God") && (await p.locator("[data-testid=theology-passage-original]").count()) === 1);
say("no browser errors", errs.length === 0, errs.slice(0, 3).join(" ; "));
await browser.close();
console.log(`${n} checks, ${bad} problems`);
process.exit(bad ? 1 : 0);
