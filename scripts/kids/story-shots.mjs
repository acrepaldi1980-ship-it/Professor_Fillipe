// Opens a Kids story in a real browser (fake session, mocked Kids API with a real draft) and takes screenshots of each step.
import { readFileSync } from "node:fs";
import { chromium, BASE, signedInContext, ME } from "../../tests/e2e/_fake-session.mjs";
const drafts = JSON.parse(readFileSync("/tmp/kids-drafts.json", "utf8"));
const [band = "6-8", match = "Noé", out = "/tmp/story", bed = ""] = process.argv.slice(2);
const d = drafts.find((x) => x.band === band && x.title.includes(match) && (bed ? x.bedtime : true)) ?? drafts.find((x) => x.band === band && x.title.includes(match));
if (!d) { console.log("no draft", band, match, drafts.filter((x) => x.band === band).map((x) => x.title).join(" | ")); process.exit(1); }
const b = await chromium.launch();
const ctx = await signedInContext(b, { width: 420, height: 900 });
const seed = await ctx.newPage();
await seed.goto(`${BASE}/termos`);
await seed.evaluate(async (v) => { await new Promise((res) => { const r = indexedDB.open("professor-filipe", 1); r.onsuccess = () => { const tx = r.result.transaction("kv", "readwrite"); tx.objectStore("kv").put(v, "kids:session"); tx.oncomplete = () => res(); }; }); }, { token: "t", profile: { id: "p1", nickname: "Lu", age_band: band } });
await seed.close();
const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 200))); p.on("console", (m) => { if (m.type() === "error" && !/status of (401|404)|favicon/.test(m.text())) errs.push(m.text().slice(0, 200)); });
const list = [d, ...drafts.filter((x) => x.band === band && x.id !== d.id).slice(0, 7)].map((x) => ({ id: x.id, kind: x.kind, title: x.title, bedtime: x.bedtime, has_audio: false, status: x.status, blurb: x.body.paragraphs[0] }));
await p.route("**/api/v1/**", (r) => {
  const u = new URL(r.request().url()); const path = u.pathname;
  if (path.endsWith("/api/v1/me")) return r.fulfill({ json: ME });
  if (path.endsWith("/kids/home")) return r.fulfill({ json: { profile: { id: "p1", nickname: "Lu", age_band: band }, minutes_left: 30, stories: list.filter((x) => x.kind === "story" && !x.bedtime), lessons: list.filter((x) => x.kind === "lesson"), bedtime: list.filter((x) => x.bedtime) } });
  if (path.includes("/kids/content/")) return r.fulfill({ json: { id: d.id, kind: d.kind, title: d.title, bedtime: d.bedtime, review_status: d.status, body: d.body } });
  if (path.includes("/kids/progress")) return r.fulfill({ json: { minutes_left: 29 } });
  if (path.includes("/bible/")) return r.fulfill({ json: { verses: [{ ref: d.body.verse_ref, text: "Texto do versículo de teste." }] } });
  return r.fulfill({ json: {} });
});
await p.goto(`${BASE}/kids`, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
await p.screenshot({ path: `${out}-home.png`, fullPage: true });
await p.locator("[data-testid=kids-card]", { hasText: d.title }).first().click();
await p.waitForSelector("[data-testid=kids-story]"); await p.waitForTimeout(1000);
await p.screenshot({ path: `${out}-1.png`, fullPage: true });
const n = d.body.paragraphs.length;
for (let k = 1; k <= n; k++) { await p.locator("[data-testid=kids-next]").click(); await p.waitForTimeout(500); if (k < 3) await p.screenshot({ path: `${out}-${k + 1}.png`, fullPage: true }); }
await p.waitForTimeout(600); await p.screenshot({ path: `${out}-choice.png`, fullPage: true });
const opt = p.locator("main button.min-h-16").first(); if (await opt.count()) { await opt.click(); await p.waitForTimeout(500); await p.screenshot({ path: `${out}-reply.png`, fullPage: true }); await p.locator("main button", { hasText: /Continuar|▶/ }).last().click(); await p.waitForTimeout(600); await p.screenshot({ path: `${out}-verse.png`, fullPage: true }); }
console.log("ok", d.title, "errors:", errs.length, errs.slice(0, 3).join(" | "));
await b.close();
