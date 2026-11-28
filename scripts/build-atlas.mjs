// Builds lib/atlas/places.json (the Bible atlas: every place of the knowledge graph that has coordinates) from Neon kg_entities + the Portuguese names of the entity index.
// Data: OpenBible.info Bible Geocoding (CC BY 4.0), Theographic (CC BY-SA 4.0), Pleiades (CC BY 3.0) and Digital Manna, via scripts/ingest/graph-theographic.ts.
// Usage: NODE_OPTIONS=--use-env-proxy node --env-file=.env.local scripts/build-atlas.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { nsql } from "./neon.mjs";

const index = new Map(JSON.parse(readFileSync("lib/knowledge/entity-index.json", "utf8")).map((e) => [e.id, e]));
const rows = await nsql("select id, name_en, name_pt, aliases, description, period, refs, place_coords::text c from kg_entities where kind = 'place' and place_coords is not null order by name_en");
const typeOf = (d) => {
  const t = String(d ?? "").toLowerCase();
  if (/^city\b|\bcity\b|town|village/.test(t)) return "city";
  if (/region|district|kingdom|country|province|territory|land of/.test(t)) return "region";
  if (/mountain|hill|mount\b|ridge|height/.test(t)) return "mountain";
  if (/valley|wadi|plain|desert|wilderness/.test(t)) return "valley";
  if (/river|brook|stream|spring|well|pool|water|sea\b|lake|pond/.test(t)) return "water";
  if (/island/.test(t)) return "island";
  if (/landmark|building|tomb|temple|altar|gate|tower|monument/.test(t)) return "landmark";
  return "place";
};
const clean = (d) => { const t = String(d ?? "").replace(/https?:\/\/\S+/g, "").replace(/;?\s*(from tyndale|added from digital manna[^;]*)/gi, "").replace(/\s+/g, " ").trim(); return t.length > 2 ? t.slice(0, 220) : ""; };
const out = rows.map((r) => {
  const m = /\(([-\d.]+),([-\d.]+)\)/.exec(r.c);
  const ent = index.get(r.id);
  return {
    id: r.id.replace(/^place:/, ""),
    en: r.name_en,
    pt: r.name_pt || ent?.pt?.[0] || null,
    t: typeOf(r.description),
    lon: Number(Number(m[1]).toFixed(4)),
    lat: Number(Number(m[2]).toFixed(4)),
    d: clean(r.description),
    r: (r.refs ?? []).slice(0, 8),
    n: (r.refs ?? []).length,
  };
})// the graph has a few wrong points (e.g. "Most Holy" in Washington State, "South" in Iceland): keep only the region of the Bible (Mediterranean, Near East, Persia, Egypt, Arabia)
  .filter((p) => Number.isFinite(p.lon) && Number.isFinite(p.lat) && p.lon > -10 && p.lon < 75 && p.lat > 5 && p.lat < 55 && !(/'s$/.test(p.en) && !p.pt));
writeFileSync("lib/atlas/places.json", JSON.stringify(out));
const by = {}; for (const p of out) by[p.t] = (by[p.t] ?? 0) + 1;
console.log(out.length, "places", by, "with pt name:", out.filter((p) => p.pt).length);
