// Fetches, for each candidate of seed/arqueologia/candidates.tsv, the Wikipedia lead (extract), coordinates and lead image, and the license data of that image on Commons.
// Output: data/raw/wiki/archaeology.json (raw, git-ignored). Politeness: one request every 3 s, backoff on 429, descriptive User-Agent.
// Usage: NODE_OPTIONS=--use-env-proxy node scripts/ingest/archaeology-wiki.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const UA = "ProfessorFilipeLibrary/1.0 (educational Bible-study app; polite reader)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function api(host, params) {
  const url = `https://${host}/w/api.php?${new URLSearchParams({ format: "json", formatversion: "2", ...params })}`;
  let last = 0;
  for (let i = 0; i < 60; i++) {
    const res = await fetch(url, { headers: { "User-Agent": UA } }).catch((e) => ({ ok: false, status: `fetch error ${e.message}`, headers: new Headers() }));
    last = res.status;
    if (res.ok) { try { return await res.json(); } catch { /* fall through */ } }
    const wait = Number(res.headers.get("retry-after")) || 10;
    await sleep(Math.min(180, wait * 1000 * (1 + Math.min(i, 5))));
  }
  throw new Error(`failed (last status ${last}): ${host} ${params.titles?.slice(0, 40)}`);
}
const rows = readFileSync("seed/arqueologia/candidates.tsv", "utf8").split("\n").filter(Boolean).map((l) => { const [id, wiki, name, period, place, refs] = l.split("\t"); return { id, wiki, name, period, place, refs: refs.split(";") }; });
mkdirSync("data/raw/wiki", { recursive: true });
const PARTIAL = "data/raw/wiki/archaeology.partial.json";
const out = existsSync(PARTIAL) ? JSON.parse(readFileSync(PARTIAL, "utf8")) : {};
for (let i = 0; i < rows.length; i += 20) {
  const batch = rows.slice(i, i + 20).filter((r) => !out[r.id]);
  if (!batch.length) continue;
  const j = await api("en.wikipedia.org", { action: "query", titles: batch.map((r) => r.wiki).join("|"), redirects: "1", prop: "extracts|coordinates|pageimages|info", exintro: "1", explaintext: "1", exlimit: "20", piprop: "name", colimit: "20", inprop: "url" });
  const byTitle = new Map();
  for (const n of j.query.normalized ?? []) byTitle.set(n.from, n.to);
  const redirect = new Map((j.query.redirects ?? []).map((r) => [r.from, r.to]));
  const pages = new Map(j.query.pages.map((p) => [p.title, p]));
  for (const r of batch) {
    let t = byTitle.get(r.wiki) ?? r.wiki; t = redirect.get(t) ?? t;
    const p = pages.get(t);
    out[r.id] = { ...r, title: p?.title ?? null, missing: !!p?.missing || !p, url: p?.fullurl ?? null, extract: p?.extract ?? "", coords: p?.coordinates?.[0] ? { lat: p.coordinates[0].lat, lon: p.coordinates[0].lon } : null, file: p?.pageimage ?? null };
  }
  writeFileSync(PARTIAL, JSON.stringify(out));
  console.log(`pages ${i + 20}/${rows.length}`);
  await sleep(20000);
}
// image license data from Commons
const files = [...new Set(Object.values(out).map((o) => o.file).filter(Boolean))];
const FILES = "data/raw/wiki/files.partial.json";
const info = existsSync(FILES) ? JSON.parse(readFileSync(FILES, "utf8")) : {};
const key = (f) => f.replace(/ /g, "_");
for (let i = 0; i < files.length; i += 20) {
  const batch = files.slice(i, i + 20).filter((f) => !info[key(f)]);
  if (!batch.length) continue;
  const j = await api("commons.wikimedia.org", { action: "query", titles: batch.map((f) => `File:${f}`).join("|"), prop: "imageinfo", iiprop: "extmetadata|url|size|mime", iiurlwidth: "1280" });
  for (const p of j.query.pages) {
    const ii = p.imageinfo?.[0]; if (!ii) continue;
    const m = ii.extmetadata ?? {};
    info[p.title.replace(/^File:/, "").replace(/ /g, "_")] = { title: p.title, license: m.LicenseShortName?.value ?? "", licenseUrl: m.LicenseUrl?.value ?? "", author: String(m.Artist?.value ?? "").replace(/<[^>]+>/g, "").trim(), credit: String(m.Credit?.value ?? "").replace(/<[^>]+>/g, "").trim(), attributionRequired: m.AttributionRequired?.value ?? "", restrictions: m.Restrictions?.value ?? "", thumb: ii.thumburl ?? ii.url, url: ii.url, w: ii.width, h: ii.height, mime: ii.mime, page: ii.descriptionurl };
  }
  writeFileSync(FILES, JSON.stringify(info));
  console.log(`files ${i + 20}/${files.length}`);
  await sleep(20000);
}
for (const o of Object.values(out)) o.image = o.file ? info[o.file.replace(/ /g, "_")] ?? null : null;
mkdirSync("data/raw/wiki", { recursive: true });
writeFileSync("data/raw/wiki/archaeology.json", JSON.stringify(out, null, 1));
const ok = Object.values(out).filter((o) => !o.missing).length;
console.log(`done: ${ok}/${rows.length} pages found, ${Object.values(out).filter((o) => o.image).length} with image data`);
