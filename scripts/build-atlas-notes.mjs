// Builds lib/atlas/notes.json: a short explanatory note for each atlas place that has an entry in Easton's Bible Dictionary (1897, public domain).
// The dictionary entries are linked to the places by the same Theographic slug the atlas uses (data/raw/easton.json, field matchSlugs).
import { readFileSync, writeFileSync } from "node:fs";

const easton = JSON.parse(readFileSync("data/raw/easton.json", "utf8"));
const ids = new Set(JSON.parse(readFileSync("lib/atlas/places.json", "utf8")).map((p) => p.id));

const clean = (s) => s.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\s+\n/g, "\n").replace(/[ \t]+/g, " ").trim();
/** First paragraphs up to ~650 characters, cut at a sentence end. */
function brief(text) {
  const paras = clean(text).split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  let out = "";
  for (const p of paras) { if (out && (out + " " + p).length > 650) break; out = out ? `${out} ${p}` : p; }
  if (out.length > 700) { const cut = out.slice(0, 700); const i = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("; ")); out = i > 250 ? cut.slice(0, i + 1) : cut.replace(/\s+\S*$/, "") + "…"; }
  return out;
}

const notes = {};
for (const x of easton) {
  const f = x.fields;
  if (f.matchType !== "place" && f.matchType !== "multi") continue;
  for (const slug of String(f.matchSlugs ?? "").split(",").map((s) => s.trim())) {
    if (ids.has(slug) && !notes[slug] && f.dictText) notes[slug] = brief(f.dictText);
  }
}
writeFileSync("lib/atlas/notes.json", JSON.stringify(notes));
console.log(Object.keys(notes).length, "notes of", ids.size, "places");
