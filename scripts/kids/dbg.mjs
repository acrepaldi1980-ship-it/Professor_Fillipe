import { readFileSync } from "node:fs";
import { chromium, BASE, signedInContext, ME } from "../../tests/e2e/_fake-session.mjs";
const drafts = JSON.parse(readFileSync("/tmp/kids-drafts.json", "utf8"));
const d = drafts.find((x) => x.band === "3-5" && x.title.includes("Noé"));
const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
const ctx = await signedInContext(b, { width: 420, height: 900 });
const seed = await ctx.newPage(); await seed.goto(`${BASE}/termos`);
await seed.evaluate(async (v) => { await new Promise((res) => { const r = indexedDB.open("professor-filipe", 1); r.onsuccess = () => { const tx = r.result.transaction("kv", "readwrite"); tx.objectStore("kv").put(v, "kids:session"); tx.oncomplete = () => res(); }; }); }, { token: "t", profile: { id: "p1", nickname: "Lu", age_band: "3-5" } });
await seed.close();
const p = await ctx.newPage();
p.on("console", (m) => console.log("console", m.type(), m.text().slice(0, 160))); p.on("pageerror", (e) => console.log("pageerror", String(e).slice(0, 200)));
await p.addInitScript(() => {
  window.__log = []; const sp = window.speechSynthesis; const orig = { cancel: sp.cancel.bind(sp) }; sp.cancel = () => { window.__log.push("cancel"); orig.cancel(); };
  Object.defineProperty(SpeechSynthesisUtterance.prototype, "voice", { set() {}, get() { return null; }, configurable: true });
      window.speechSynthesis.getVoices = () => [{ name: "Maria", lang: "pt-BR", localService: true, default: true, voiceURI: "Maria" }];
  window.speechSynthesis.speak = (u) => { window.__log.push("speak:" + (u.text || "").slice(0, 20)); setTimeout(() => u.onstart && u.onstart(new Event("start")), 50); setTimeout(() => u.onend && u.onend(new Event("end")), 1800); };
});
await p.route("**/api/v1/**", (r) => { const path = new URL(r.request().url()).pathname; if (path.endsWith("/api/v1/me")) return r.fulfill({ json: ME }); if (path.endsWith("/kids/home")) return r.fulfill({ json: { profile: { id: "p1", nickname: "Lu", age_band: "3-5" }, minutes_left: 30, stories: [{ id: d.id, kind: "story", title: d.title, bedtime: false, has_audio: false, status: d.status, blurb: d.body.paragraphs[0] }], lessons: [], bedtime: [] } }); if (path.includes("/kids/content/")) return r.fulfill({ json: { id: d.id, kind: "story", title: d.title, bedtime: false, review_status: d.status, body: d.body } }); return r.fulfill({ json: {} }); });
await p.goto(`${BASE}/kids`, { waitUntil: "networkidle" });
await p.locator("[data-testid=kids-card]").first().click(); await p.waitForSelector("[data-testid=kids-story]");
await p.locator("[data-testid=kids-listen]").click();
for (const ms of [100, 400, 900, 2500]) { await p.waitForTimeout(ms); console.log(ms, JSON.stringify(await p.evaluate(() => ({ log: window.__log, hl: document.querySelectorAll("[data-testid=kids-text] span.bg-yellow-200").length, btn: document.querySelector("[data-testid=kids-listen]").textContent, novoice: !!document.querySelector("[data-testid=kids-novoice]") })))); }
await b.close();
