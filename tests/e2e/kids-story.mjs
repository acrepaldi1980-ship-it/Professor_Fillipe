// Filipe Kids in a real browser (fake session, mocked Kids API with a real draft): the story has pictures that can be touched, makes sounds (Web Audio is watched), counts the friends found,
// reads aloud with the words lighting up, asks a choice, lets the child play the verse like a xylophone, gives a sticker and a celebration; bedtime goes dark by itself; muting silences it.
import { readFileSync } from "node:fs";
import { chromium, BASE, signedInContext, ME } from "./_fake-session.mjs";
const drafts = JSON.parse(readFileSync("/tmp/kids-drafts.json", "utf8"));
let bad = 0, n = 0; const say = (name, ok, x = "") => { n++; if (!ok) { bad++; console.log(`FAIL ${name} ${x}`); } };
const b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });

async function play(band, match, bedtime, o = {}) {
  const d = drafts.find((x) => x.band === band && x.title.includes(match) && !!x.bedtime === !!bedtime);
  const ctx = await signedInContext(b, { width: 420, height: 900 });
  const seed = await ctx.newPage();
  await seed.goto(`${BASE}/termos`);
  await seed.evaluate(async (v) => { await new Promise((res) => { const r = indexedDB.open("professor-filipe", 1); r.onsuccess = () => { const tx = r.result.transaction("kv", "readwrite"); tx.objectStore("kv").put(v, "kids:session"); tx.oncomplete = () => res(); }; }); }, { token: "t", profile: { id: "p1", nickname: "Lu", age_band: band } });
  await seed.close();
  const p = await ctx.newPage();
  // count what the browser is asked to play: oscillators (tones, notes, tunes) and noise buffers (rain, waves, splashes)
  await p.addInitScript((speechMode) => {
    window.__snd = { osc: 0, buf: 0, speak: 0 };
    const AC = window.AudioContext;
    window.AudioContext = class extends AC { createOscillator() { window.__snd.osc++; return super.createOscillator(); } createBufferSource() { window.__snd.buf++; return super.createBufferSource(); } };
    // a phone with ONLY a female Portuguese voice (most Android phones): the story must still be read aloud
    if (window.speechSynthesis) {
      Object.defineProperty(SpeechSynthesisUtterance.prototype, "voice", { set() {}, get() { return null; }, configurable: true });
      window.speechSynthesis.getVoices = () => [{ name: "Maria", lang: "pt-BR", localService: true, default: true, voiceURI: "Maria" }];
      window.speechSynthesis.speak = (u) => { window.__snd.speak++; if (speechMode === "silent") return; setTimeout(() => u.onstart && u.onstart(new Event("start")), 50); setTimeout(() => u.onend && u.onend(new Event("end")), 1800); };
    }
  }, o.speech ?? "ok");
  const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 160))); p.on("console", (m) => { if (m.type() === "error" && !/status of (401|404)|favicon/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  const list = [d].map((x) => ({ id: x.id, kind: x.kind, title: x.title, bedtime: x.bedtime, has_audio: false, status: x.status, blurb: x.body.paragraphs[0] }));
  await p.route("**/api/v1/**", (r) => {
    const path = new URL(r.request().url()).pathname;
    if (path.endsWith("/api/v1/me")) return r.fulfill({ json: ME });
    if (path.endsWith("/study/kids")) return r.fulfill({ json: { enabled: true, consent_version: "v", guardian: { daily_limit_min: 30, locked_until: null }, profiles: [{ id: "p1", nickname: "Lu", age_band: band }], max_profiles: 4 } });
    if (path.endsWith("/kids/home") && o.home401) return r.fulfill({ status: 401, json: { error: "kids_locked" } });
    if (path.endsWith("/kids/home")) return r.fulfill({ json: { profile: { id: "p1", nickname: "Lu", age_band: band }, minutes_left: 30, stories: list.filter((x) => x.kind === "story" && !x.bedtime), lessons: [], bedtime: list.filter((x) => x.bedtime) } });
    if (path.includes("/kids/content/")) return r.fulfill({ json: { id: d.id, kind: d.kind, title: d.title, bedtime: d.bedtime, review_status: d.status, body: d.body } });
    if (path.includes("/kids/progress")) return r.fulfill({ json: { minutes_left: 29 } });
    if (path.includes("/bible/")) return r.fulfill({ json: { verses: [{ ref: d.body.verse_ref, text: "Texto do versículo de teste." }] } });
    return r.fulfill({ json: {} });
  });
  return { d, p, ctx, errs };
}
const snd = (p) => p.evaluate(() => window.__snd);

// ---- a story ----
{
  const { d, p, errs } = await play("3-5", "Noé", false);
  await p.goto(`${BASE}/kids`, { waitUntil: "networkidle" });
  say("the home has an illustrated card per story", (await p.locator("[data-testid=kids-card] svg").count()) > 0);
  await p.locator("[data-testid=kids-card]").first().click();
  await p.waitForSelector("[data-testid=kids-story]");
  await p.waitForTimeout(1500);
  say("every scene has pictures", (await p.locator("[data-testid=kids-scene] svg").count()) >= 2);
  say("a tune plays by itself while the story is open", (await snd(p)).osc > 0, JSON.stringify(await snd(p)));
  const before = await snd(p);
  const friend = p.locator("[data-testid=kids-scene] button:not([disabled])").first();
  await friend.click(); await p.waitForTimeout(400);
  const after = await snd(p);
  say("touching a friend makes a sound", after.osc + after.buf > before.osc + before.buf, `${JSON.stringify(before)} -> ${JSON.stringify(after)}`);
  say("a friend counter is shown and moves", /1\/\d+/.test(await p.locator("[data-testid=kids-friends]").innerText()));
  await p.locator("[data-testid=kids-listen]").click(); await p.waitForTimeout(600);
  say("the story is read aloud", (await snd(p)).speak >= 1);
  say("the words light up while reading", (await p.locator("[data-testid=kids-text] span.bg-yellow-200").count()) >= 1);
  // mute: no new sound after it
  await p.getByRole("button", { name: /Desligar o som/ }).click(); await p.waitForTimeout(300);
  const m0 = await snd(p); await friend.click(); await p.waitForTimeout(500); const m1 = await snd(p);
  say("muted: touching makes no sound", m1.osc === m0.osc && m1.buf === m0.buf, `${JSON.stringify(m0)} -> ${JSON.stringify(m1)}`);
  await p.getByRole("button", { name: /Ligar o som/ }).click();
  for (let k = 0; k < d.body.paragraphs.length; k++) { await p.locator("[data-testid=kids-next]").click(); await p.waitForTimeout(250); }
  say("then a choice with ready answers", (await p.locator("main button.min-h-16").count()) >= 2);
  await p.locator("main button.min-h-16").first().click();
  say("the answer is warm (no right or wrong)", (await p.locator("[data-testid=kids-reply]").count()) === 1);
  await p.locator("main button", { hasText: "▶" }).last().click(); await p.waitForTimeout(500);
  const w = await snd(p);
  await p.locator("[data-testid=kids-rhyme] button").first().click(); await p.locator("[data-testid=kids-rhyme] button").nth(1).click(); await p.waitForTimeout(300);
  say("the verse is a xylophone: each word plays a note", (await snd(p)).osc >= w.osc + 2);
  await p.locator("main button", { hasText: "▶" }).last().click(); await p.waitForTimeout(800);
  say("the end celebrates and gives a sticker", (await p.locator("[data-testid=kids-end]").count()) === 1);
  await p.locator("main button", { hasText: "▶" }).last().click(); await p.waitForTimeout(300);
  await p.locator("main button", { hasText: /Pronto/ }).click(); await p.waitForTimeout(500);
  await p.locator("[data-testid=kids-album-open]").click(); await p.waitForTimeout(500);
  say("the sticker is in the album", (await p.locator("[data-testid=kids-album] li").count()) === 1);
  say("no browser errors", errs.length === 0, errs.slice(0, 3).join(" | "));
}
// ---- a phone that never starts speaking: the child is told, not left with a dead button ----
{
  const { p, errs } = await play("3-5", "Noé", false, { speech: "silent" });
  await p.goto(`${BASE}/kids`, { waitUntil: "networkidle" });
  await p.locator("[data-testid=kids-card]").first().click();
  await p.waitForSelector("[data-testid=kids-story]");
  await p.locator("[data-testid=kids-listen]").click();
  await p.waitForSelector("[data-testid=kids-novoice]", { timeout: 6000 }).catch(() => {});
  say("when the device cannot speak, the child is told", (await p.locator("[data-testid=kids-novoice]").count()) === 1);
  say("and the button is back to normal", /Ouvir/.test(await p.locator("[data-testid=kids-listen]").innerText()));
  say("no browser errors (silent device)", errs.length === 0, errs.slice(0, 3).join(" | "));
}
// ---- an expired Kids session goes back to the entrance ----
{
  const { p } = await play("3-5", "Noé", false, { home401: true });
  await p.goto(`${BASE}/kids`, { waitUntil: "networkidle" });
  await p.waitForSelector("[data-testid=kids-entry]", { timeout: 6000 }).catch(() => {});
  say("an expired session returns to the entrance (no dead screen)", (await p.locator("[data-testid=kids-entry]").count()) === 1);
}
// ---- the lock: while a child is playing, the guardian area does not open ----
{
  const { p } = await play("3-5", "Noé", false);
  await p.goto(`${BASE}/kids/responsavel`, { waitUntil: "networkidle" });
  await p.waitForTimeout(800);
  say("a locked device cannot open the guardian area", new URL(p.url()).pathname === "/kids", p.url());
  await p.goto(`${BASE}/inicio`, { waitUntil: "networkidle" }); await p.waitForTimeout(800);
  say("nor the rest of the app", new URL(p.url()).pathname === "/kids", p.url());
}
// ---- bedtime ----
{
  const { d, p, errs } = await play("6-8", "Ovelhinha", true);
  await p.goto(`${BASE}/kids`, { waitUntil: "networkidle" });
  await p.locator("[data-testid=kids-card]").first().click();
  await p.waitForSelector("[data-testid=kids-story]");
  say("bedtime is a dark night picture", await p.locator("[data-testid=kids-scene]").evaluate((el) => /rgb\((1[0-9]|2[0-9]|3[0-9]),/.test(getComputedStyle(el).backgroundImage)));
  for (let k = 0; k < d.body.paragraphs.length; k++) { await p.locator("[data-testid=kids-next]").click(); await p.waitForTimeout(150); }
  await p.locator("main button.min-h-16").first().click();
  await p.locator("main button", { hasText: "▶" }).last().click();
  await p.locator("main button", { hasText: "▶" }).last().click(); await p.waitForTimeout(500);
  say("bedtime ends in the prayer and the dark screen", (await p.locator("[data-testid=kids-sleep]").count()) === 1);
  say("no browser errors (bedtime)", errs.length === 0, errs.slice(0, 3).join(" | "));
}
await b.close();
console.log(`${n} checks, ${bad} problems`);
process.exit(bad ? 1 : 0);
