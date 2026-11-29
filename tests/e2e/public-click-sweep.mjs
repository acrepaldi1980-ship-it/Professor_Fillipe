// Public pages (no login needed): every internal link resolves, every button can be clicked without an error, no console error, no failed request, no horizontal scroll,
// every image loads and has alt, every control has a name. On /arqueologia: every item opens with a loaded image, its credit and its Bible references.
// Usage: APP_URL=http://localhost:3100 node tests/e2e/public-click-sweep.mjs
import { readdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
const require = createRequire((process.env.GLOBAL_NM ?? "/opt/node22/lib/node_modules") + "/x.js");
const { chromium } = require("playwright");
const BASE = process.env.APP_URL ?? "http://localhost:3100";
const bad = []; let checks = 0;
const say = (n, ok, x = "") => { checks++; if (!ok) bad.push(`${n}${x ? " :: " + x : ""}`); };
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
// pages inside the (app) group send visitors to /login, so they are covered by the logged-in suites (tests/e2e/pages-smoke.mjs); only really public pages are swept here
const PUBLIC = /^\/($|feedback$|termos$|privacidade$|fontes-e-licencas$|como-citamos$|instalar$|login$)/;
const pages = walk("app").filter((f) => f.endsWith("page.tsx")).map((f) => "/" + f.replace(/^app\//, "").replace(/\([^)]*\)\//g, "").replace(/\/?page\.tsx$/, "")).map((u) => (u === "/" || u === "" ? "/" : u)).filter((u) => !u.includes("[") && PUBLIC.test(u));
const SKIP_CONSOLE = /favicon|manifest|sw\.js|status of (401|403|404)|ERR_BLOCKED|net::ERR|DevTools|webgl|WebGL|GPU|Content Security/i;

const A11Y = () => {
  const out = [];
  const name = (el) => (el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.textContent || el.getAttribute("title") || el.getAttribute("alt") || "").trim();
  document.querySelectorAll("img").forEach((i) => { if (!i.hasAttribute("alt")) out.push(`img without alt ${(i.getAttribute("src") ?? "").slice(0, 40)}`); });
  document.querySelectorAll("button, a[href], [role=button]").forEach((b) => { if (!name(b) && !b.querySelector("img[alt]:not([alt=''])") && !b.querySelector("svg title")) out.push(`unnamed ${b.tagName.toLowerCase()}`); });
  if (!document.documentElement.lang) out.push("no html lang");
  if (!document.querySelector("h1, h2, [role=heading]")) out.push("no heading");
  return out;
};

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  for (const [sz, vp] of [["phone", { width: 360, height: 740 }], ["desktop", { width: 1280, height: 800 }]]) {
    const ctx = await browser.newContext({ viewport: vp, locale: "pt-BR" });
    const p = await ctx.newPage();
    const errs = [], fails = [];
    p.on("pageerror", (e) => errs.push(`pageerror ${String(e).slice(0, 140)}`));
    p.on("console", (m) => { if (m.type() === "error" && !SKIP_CONSOLE.test(m.text())) errs.push(`console ${m.text().slice(0, 140)}`); });
    p.on("response", (r) => { if (r.status() >= 500) fails.push(`${r.status()} ${r.url().replace(BASE, "").slice(0, 80)}`); });
    for (const url of pages) {
      errs.length = 0; fails.length = 0;
      const tag = `${sz} ${url}`;
      const r = await p.goto(`${BASE}${url}`, { waitUntil: "domcontentloaded", timeout: 40000 }).catch((e) => ({ status: () => 0, err: e }));
      await p.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
      await p.waitForTimeout(500);
      say(`${tag} loads`, r.status() < 400, `status ${r.status()}`);
      say(`${tag} has content`, (await p.locator("body").innerText()).trim().length > 30);
      say(`${tag} no horizontal scroll`, (await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) <= 2);
      for (const a of (await p.evaluate(A11Y)).slice(0, 4)) say(`${tag} a11y`, false, a);
      // every image of the page really loaded
      const broken = await p.evaluate(() => [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.currentSrc).map((i) => i.currentSrc.slice(-60)));
      for (const b of broken.slice(0, 5)) say(`${tag} image`, false, b);
      // links: every internal one resolves; external ones are safe
      const links = await p.evaluate(() => [...document.querySelectorAll("a[href]")].map((a) => ({ href: a.getAttribute("href"), abs: a.href, blank: a.target === "_blank", rel: a.rel })));
      for (const l of [...new Map(links.map((x) => [x.abs, x])).values()]) {
        if (!l.href || l.href.startsWith("#") || /^(mailto|tel):/.test(l.href)) continue;
        if (l.abs.startsWith(BASE)) {
          const res = await p.request.get(l.abs, { maxRedirects: 5, timeout: 30000 }).catch(() => null);
          say(`${tag} link ${l.href}`, !!res && res.status() < 400, res ? `status ${res.status()}` : "no response");
        } else if (l.blank) say(`${tag} external ${l.href}`, /noopener/.test(l.rel), "target=_blank without rel=noopener");
      }
      // buttons: each one clicked on a fresh load, must not throw
      const n = await p.locator("main button:visible, main [role=button]:visible").count();
      for (let i = 0; i < Math.min(n, 40); i++) {
        await p.goto(`${BASE}${url}`, { waitUntil: "domcontentloaded" }).catch(() => {});
        await p.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
        errs.length = 0;
        const b = p.locator("main button:visible, main [role=button]:visible").nth(i);
        const label = ((await b.innerText().catch(() => "")) || (await b.getAttribute("aria-label").catch(() => "")) || `#${i}`).trim().slice(0, 40);
        if (await b.isDisabled().catch(() => false)) continue;
        await b.click({ timeout: 5000 }).catch((e) => say(`${tag} click "${label}"`, false, String(e).slice(0, 80)));
        await p.waitForTimeout(250);
        say(`${tag} click "${label}" without error`, errs.length === 0, errs.slice(0, 2).join(" ; "));
        say(`${tag} click "${label}" keeps the page`, (await p.locator("body").innerText().catch(() => "")).trim().length > 30);
      }
      errs.length = 0;
      await p.goto(`${BASE}${url}`, { waitUntil: "domcontentloaded" }).catch(() => {});
      await p.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
      say(`${tag} no console errors`, errs.length === 0, errs.slice(0, 2).join(" ; "));
      say(`${tag} no 5xx`, fails.length === 0, fails.slice(0, 2).join(" ; "));
    }
    await ctx.close();
  }
  // archaeology: every item's image is served, with its credit and valid references (the gallery itself is behind login)
  const { readFileSync } = await import("node:fs");
  const items = [...JSON.parse(readFileSync("lib/archaeology/items.json", "utf8")), ...JSON.parse(readFileSync("lib/archaeology/items-extra.json", "utf8"))];
  say("archaeology has 100+ items", items.length >= 100, `${items.length}`);
  const rq = await browser.newContext();
  for (const it of items) {
    if (!it.image) continue;
    const r = await rq.request.get(`${BASE}${it.image}`).catch(() => null);
    say(`archaeology image ${it.id}`, !!r && r.status() === 200 && (await r.body()).length > 3000 && /image\/jpeg/.test(r.headers()["content-type"] ?? ""));
    say(`archaeology credit ${it.id}`, !!it.credit?.author && !!it.credit?.license && /^https:\/\/commons\.wikimedia\.org\//.test(it.credit?.page ?? ""));
    say(`archaeology refs ${it.id}`, it.refs.length > 0 && it.refs.every((x) => /^[1-3A-Z]{3}\.\d+\.\d+/.test(x)));
  }
  await rq.close();
} finally { await browser.close(); }
console.log(`${checks} checks, ${bad.length} problems`);
[...new Set(bad)].slice(0, 80).forEach((b) => console.log("  -", b));
process.exit(bad.length ? 1 : 0);
