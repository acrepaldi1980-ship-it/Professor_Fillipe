// Builds lib/archaeology/items-extra.json and public/arqueologia/<id>.jpg from data/raw/wiki/archaeology.json (scripts/ingest/archaeology-wiki.mjs) and seed/arqueologia/texts.tsv
// (our own Portuguese text, written from the Wikipedia lead and checked against it). Only images with a free license are downloaded (public domain, CC0, CC BY, CC BY-SA),
// each with its author, license and Commons page kept as the credit. Items without text, free image or coordinates are left out and listed.
// Usage: NODE_OPTIONS=--use-env-proxy node scripts/build-archaeology.mjs [--no-images]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const UA = "ProfessorFilipeLibrary/1.0 (educational Bible-study app; polite reader)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const raw = JSON.parse(readFileSync("data/raw/wiki/archaeology.json", "utf8"));
const texts = new Map(readFileSync("seed/arqueologia/texts.tsv", "utf8").split("\n").filter(Boolean).map((l) => { const [id, ...t] = l.split("\t"); return [id, t.join("\t").trim()]; }));
const FREE = /^(public domain|pd\b|cc0|cc[- ]by(?![- ]?n[cd])(?:[- ]sa)?\b|cc[- ]by[- ]sa\b|attribution|no restrictions|free art license)/i;
const BAD = /\bNC\b|\bND\b|non-?commercial|no[- ]derivs|all rights reserved|fair use/i;
const fallbackCoords = JSON.parse(readFileSync("seed/arqueologia/coords.json", "utf8")); // findspots of objects and places Wikipedia gives no point for
const noImages = process.argv.includes("--no-images");
// --existing-only: do not download anything; keep only the items whose image is already in public/arqueologia (the rest is listed as left out and can be finished later)
const existingOnly = process.argv.includes("--existing-only");
mkdirSync("public/arqueologia", { recursive: true });

async function download(url0, to) {
  // Commons thumbnails are served by upload.wikimedia.org too (the API returns the thumb.wikimedia.org alias)
  const url = url0.replace("//thumb.wikimedia.org/", "//upload.wikimedia.org/").replace(/\?.*$/, ""); // the 1280 px thumbnail was rendered by the API call; it is shrunk here to 960 px (about 150 KB)
  for (let i = 0; i < 12; i++) {
    const res = await fetch(url, { headers: { "User-Agent": UA } }).catch(() => ({ ok: false, status: 0, headers: new Headers() }));
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer());
      writeFileSync(to, await sharp(buf).rotate().resize({ width: 960, withoutEnlargement: true }).jpeg({ quality: 78, mozjpeg: true }).toBuffer());
      return true;
    }
    await sleep(Math.min(900_000, ((Number(res.headers.get("retry-after")) || 10) + 5) * 1000)); // honour Retry-After in full: hammering a throttled host only lengthens the ban
  }
  return false;
}

const out = [], skipped = [];
for (const o of Object.values(raw)) {
  const text = texts.get(o.id);
  const im = o.image;
  const license = im?.license ?? "";
  const why = [];
  if (!text) why.push("no text");
  if (o.missing) why.push("no Wikipedia page");
  const c = o.coords ?? (fallbackCoords[o.id] ? { lat: fallbackCoords[o.id][0], lon: fallbackCoords[o.id][1] } : null);
  if (!c) why.push("no coordinates");
  if (!im) why.push("no image");
  else if (!FREE.test(license) || BAD.test(license) || im.restrictions) why.push(`image license: ${license || "unknown"}${im.restrictions ? ` (restrictions: ${im.restrictions})` : ""}`);
  if (why.length) { skipped.push(`${o.id}: ${why.join("; ")}`); continue; }
  const file = `public/arqueologia/${o.id}.jpg`;
  if (existingOnly && !existsSync(file)) { skipped.push(`${o.id}: image not downloaded yet`); continue; }
  if (!noImages && !existingOnly && !existsSync(file)) {
    const ok = await download(im.thumb, file);
    if (!ok) { skipped.push(`${o.id}: image download failed`); continue; }
    await sleep(4000);
  }
  out.push({
    id: o.id, name: o.name, period: o.period, place: o.place, lat: Number(c.lat.toFixed(4)), lng: Number(c.lon.toFixed(4)), refs: o.refs,
    wiki: o.url, text, image: `/arqueologia/${o.id}.jpg`,
    credit: { title: im.title.replace(/^File:/, ""), author: (im.author || "").slice(0, 160) || "Autor não informado no Commons (ver a página)", license: /^no restrictions/i.test(license) ? "Public domain (no known restrictions)" : license, page: im.page },
  });
}
writeFileSync("lib/archaeology/items-extra.json", JSON.stringify(out, null, 1));
console.log(`${out.length} items written; ${skipped.length} left out:\n${skipped.join("\n")}`);
