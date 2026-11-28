// Library ingestion from the Christian Classics Ethereal Library (public-domain plain texts): downloads one text per work (one polite request, CCEL asks for a
// 10 s delay), splits it into entries and chunks, extracts Bible references, embeds and stores. Same license gate (8.10.9), `works` record and storage as the
// other ingestions; NEON_SHARD=2 stores in the second library database. Idempotent per work.
//
// Usage: NEON_SHARD=2 NODE_OPTIONS=--use-env-proxy tsx --env-file=.env.local scripts/ingest/library-ccel.ts --works smith,nave [--dry] [--max-chunks N]
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { approxTokens, splitEntry } from "../../lib/knowledge/chunking";
import { colonCites, groupShort, parseCcel, parseChaptered, parseJfb } from "../../lib/knowledge/ccel-text";
import { getEmbeddingProvider } from "../../lib/knowledge/embeddings";
import { checkLicense } from "../../lib/knowledge/licenses";
import { modernizeCitations } from "../../lib/knowledge/old-citations";
import { findReferences } from "../../lib/knowledge/refs-parser";
import { sql } from "../db.mjs";
import { catalogSql, nsql } from "../neon.mjs";

interface Work { id: string; path: string; title: string; authors: string[]; deaths: number[]; pubYear: number; kind: string; tradition: string; dict: boolean }
const W = (id: string, path: string, title: string, authors: string[], deaths: number[], pubYear: number, kind: string, tradition: string, dict = false): Work => ({ id: `ccel_${id}`, path, title, authors, deaths, pubYear, kind, tradition, dict });
export const WORKS: Record<string, Work> = {
  smith: W("smith", "s/smith_w/bibledict", "Smith's Bible Dictionary (1884)", ["William Smith"], [1893], 1884, "dictionary", "general", true),
  nave: W("nave", "n/nave/bible", "Nave's Topical Bible", ["Orville J. Nave"], [1917], 1896, "dictionary", "general", true),
  torrey: W("torrey", "t/torrey/ttt", "Torrey's New Topical Textbook", ["R. A. Torrey"], [1928], 1897, "dictionary", "general", true),
  mhc1: W("mhc1", "h/henry/mhc1", "Matthew Henry, Commentary on the Whole Bible, vol. 1 (Genesis-Deuteronomy)", ["Matthew Henry"], [1714], 1706, "commentary", "reformed"),
  mhc2: W("mhc2", "h/henry/mhc2", "Matthew Henry, Commentary on the Whole Bible, vol. 2 (Joshua-Esther)", ["Matthew Henry"], [1714], 1708, "commentary", "reformed"),
  mhc3: W("mhc3", "h/henry/mhc3", "Matthew Henry, Commentary on the Whole Bible, vol. 3 (Job-Song of Solomon)", ["Matthew Henry"], [1714], 1710, "commentary", "reformed"),
  mhc4: W("mhc4", "h/henry/mhc4", "Matthew Henry, Commentary on the Whole Bible, vol. 4 (Isaiah-Malachi)", ["Matthew Henry"], [1714], 1712, "commentary", "reformed"),
  mhc5: W("mhc5", "h/henry/mhc5", "Matthew Henry, Commentary on the Whole Bible, vol. 5 (Matthew-John)", ["Matthew Henry", "Joseph Tong"], [1714, 1726], 1721, "commentary", "reformed"),
  mhc6: W("mhc6", "h/henry/mhc6", "Matthew Henry, Commentary on the Whole Bible, vol. 6 (Acts-Revelation)", ["Matthew Henry", "Joseph Tong"], [1714, 1726], 1721, "commentary", "reformed"),
  jfb: W("jfb", "j/jamieson/jfb", "Jamieson, Fausset and Brown, Commentary Critical and Explanatory on the Whole Bible", ["Robert Jamieson", "A. R. Fausset", "David Brown"], [1880, 1910, 1897], 1871, "commentary", "general"),
  wesley: W("wesley", "w/wesley/notes", "John Wesley, Explanatory Notes upon the Old and New Testaments", ["John Wesley"], [1791], 1754, "commentary", "wesleyan"),
  eusebius: W("eusebius", "s/schaff/npnf201", "Eusebius of Caesarea, Church History, Life of Constantine and Oration (Nicene and Post-Nicene Fathers II.1, McGiffert and Richardson, 1890)", ["Eusebius of Caesarea", "Arthur Cushman McGiffert", "Ernest Cushing Richardson"], [339, 1933, 1939], 1890, "history", "patristic"),
  edersheim1: W("edersheim1", "e/edersheim/lifetimes", "Alfred Edersheim, The Life and Times of Jesus the Messiah", ["Alfred Edersheim"], [1889], 1883, "history", "general"),
  edersheim2: W("edersheim2", "e/edersheim/temple", "Alfred Edersheim, The Temple: Its Ministry and Services", ["Alfred Edersheim"], [1889], 1874, "history", "general"),
  hodge1: W("hodge1", "h/hodge/theology1", "Charles Hodge, Systematic Theology, vol. 1", ["Charles Hodge"], [1878], 1871, "theology", "reformed"),
  hodge2: W("hodge2", "h/hodge/theology2", "Charles Hodge, Systematic Theology, vol. 2", ["Charles Hodge"], [1878], 1872, "theology", "reformed"),
  hodge3: W("hodge3", "h/hodge/theology3", "Charles Hodge, Systematic Theology, vol. 3", ["Charles Hodge"], [1878], 1873, "theology", "reformed"),
  finney: W("finney", "f/finney/theology", "Charles G. Finney, Lectures on Systematic Theology", ["Charles G. Finney"], [1875], 1846, "theology", "general"),
  creeds1: W("creeds1", "s/schaff/creeds1", "Philip Schaff, The Creeds of Christendom, vol. 1: The History of Creeds", ["Philip Schaff"], [1893], 1877, "history", "general"),
  creeds2: W("creeds2", "s/schaff/creeds2", "Philip Schaff, The Creeds of Christendom, vol. 2: The Greek and Latin Creeds", ["Philip Schaff"], [1893], 1877, "history", "general"),
  creeds3: W("creeds3", "s/schaff/creeds3", "Philip Schaff, The Creeds of Christendom, vol. 3: The Evangelical Protestant Creeds", ["Philip Schaff"], [1893], 1877, "theology", "general"),
  bartleman_los: W("bartleman_los", "b/bartleman/los", "Frank Bartleman, How Pentecost Came to Los Angeles", ["Frank Bartleman"], [1936], 1925, "history", "pentecostal"),
  bartleman_story: W("bartleman_story", "b/bartleman/story", "Frank Bartleman, My Story: The Latter Rain", ["Frank Bartleman"], [1936], 1909, "history", "pentecostal"),
  bartleman_dew: W("bartleman_dew", "b/bartleman/dew", "Frank Bartleman, Distilled Dew", ["Frank Bartleman"], [1936], 1920, "history", "pentecostal"),
  bartleman_plow: W("bartleman_plow", "b/bartleman/plow", "Frank Bartleman, From Plow to Pulpit: From Maine to California", ["Frank Bartleman"], [1936], 1924, "history", "pentecostal"),
  bartleman_world: W("bartleman_world", "b/bartleman/world", "Frank Bartleman, Around the World By Faith: With Six Weeks In the Holy Land", ["Frank Bartleman"], [1936], 1925, "history", "pentecostal"),
  bartleman_mission: W("bartleman_mission", "b/bartleman/mission", "Frank Bartleman, Two Years Mission Work In Europe: Just Before the World War, 1912-14", ["Frank Bartleman"], [1936], 1926, "history", "pentecostal"),
  torrey_revival: W("torrey_revival", "t/torrey/revival", "R. A. Torrey, Revival Addresses", ["R. A. Torrey"], [1928], 1903, "theology", "general"),
  edersheim3: W("edersheim3", "e/edersheim/sketches", "Alfred Edersheim, Sketches of Jewish Social Life", ["Alfred Edersheim"], [1889], 1876, "history", "jewish"),
};

const arg = (n: string) => { const i = process.argv.indexOf(n); return i >= 0 ? process.argv[i + 1] : undefined; };
const DRY = process.argv.includes("--dry");
const MAX_CHUNKS = Number(arg("--max-chunks") ?? 30000);
const DIR = "data/raw/ccel";
const UA = "ProfessorFilipeLibrary/1.0 (educational Bible-study app; polite reader, one request per work)";
const q = (s: string) => s.replace(/'/g, "''");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function download(w: Work): Promise<string> {
  mkdirSync(DIR, { recursive: true });
  const f = `${DIR}/${w.path.split("/").pop()}.txt`;
  if (existsSync(f)) return readFileSync(f, "utf8");
  const url = `https://ccel.org/ccel/${w.path}/cache/${w.path.split("/").pop()}.txt`;
  for (let i = 0; i < 6; i++) {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (res.ok) { const t = await res.text(); if (!t.startsWith("<!DOCTYPE")) { writeFileSync(f, t); await sleep(10000); return t; } }
    await sleep(30000 * (i + 1));
  }
  throw new Error(`download failed: ${url}`);
}

async function main() {
  const ids = (arg("--works") ?? "smith").split(",");
  const emb = getEmbeddingProvider();
  for (const key of ids) {
    const w = WORKS[key];
    if (!w) { console.log(`unknown work ${key}`); continue; }
    const gate = checkLicense({ license: "public_domain", pub_year: w.pubYear, author_death_years: w.deaths }, 2026);
    if (!gate.ok) { console.log(`${w.id}: license gate says no (${gate.reason}); not ingested`); continue; }
    const raw = await download(w);
    let entries = key === "jfb" ? parseJfb(raw) : key === "eusebius" ? parseChaptered(raw) : parseCcel(raw);
    if (w.dict) entries = groupShort(entries);
    const chunks: { id: string; title: string; text: string; refs: string[] }[] = [];
    entries.forEach((e, i) => {
      for (const [k, block] of splitEntry(`${w.title} > ${e.heading.slice(0, 90)}`, e.body).entries()) {
        const refs = [...new Set(findReferences(modernizeCitations(colonCites(block)), { strictCase: true }).filter((r) => !r.invalid).flatMap((r) => r.refs))].slice(0, 40);
        chunks.push({ id: `${w.id}:${i}.${k}`, title: `${w.title} > ${e.heading.slice(0, 90)}`, text: block, refs });
      }
    });
    console.log(`${w.id}: ${entries.length} entries -> ${chunks.length} chunks, ${chunks.reduce((t, c) => t + c.refs.length, 0)} references`);
    if (DRY) { for (const c of chunks.slice(0, 3)) console.log("   ", c.title, "|", c.text.slice(c.title.length, c.title.length + 110).replace(/\n/g, " ")); continue; }
    if (chunks.length > MAX_CHUNKS) chunks.length = MAX_CHUNKS;
    const credit = `Texto de domínio público (autores falecidos até ${Math.max(...w.deaths)}). Fonte: Christian Classics Ethereal Library, https://ccel.org/ccel/${w.path}.`;
    // The work's record: Neon source_catalog (always) and, when the Supabase management API is available, the Supabase `works` row used by the older screens.
    await catalogSql(`insert into source_catalog (id, kind, title, author, year, language, license, license_status, origin_url, attribution, tradition, notes, updated_at)
      values ($1,$2,$3,$4,$5,'en','public_domain','approved',$6,$7,$8,$9,now())
      on conflict (id) do update set title=excluded.title, author=excluded.author, year=excluded.year, kind=excluded.kind, tradition=excluded.tradition, origin_url=excluded.origin_url, attribution=excluded.attribution, license_status='approved', updated_at=now()`,
      [w.id, w.kind, w.title.slice(0, 200), w.authors.join("; "), w.pubYear, `https://ccel.org/ccel/${w.path}`, credit, w.tradition, `authors died ${w.deaths.join(", ")}; CCEL plain text`]);
    if (!process.env.NEON_CATALOG_ONLY) {
      try {
        await sql(`insert into works (id,title,authors,translators,author_death_years,pub_year,language,kind,tradition,license,credit_text,source_url,collected_at,file_hash,enabled,review_status)
      values ('${w.id}','${q(w.title.slice(0, 200))}',ARRAY[${w.authors.map((a) => `'${q(a)}'`).join(",")}]::text[],'{}',ARRAY[${w.deaths.join(",")}]::int[],${w.pubYear},'en','${w.kind}','${w.tradition}','public_domain','${q(credit)}','https://ccel.org/ccel/${w.path}',now(),'${createHash("sha256").update(raw).digest("hex")}',true,'approved')
      on conflict (id) do update set credit_text=excluded.credit_text, collected_at=now(), enabled=true`);
      } catch (e) { console.log(`  (Supabase works row skipped: ${(e as Error).message.slice(0, 60)})`); }
    }
    await nsql("insert into library_works (id, enabled) values ($1, true) on conflict (id) do nothing", [w.id]);
    await nsql("delete from chunks where work_id = $1", [w.id]);
    for (let i = 0; i < chunks.length; i += 24) {
      const part = chunks.slice(i, i + 24);
      const vecs = await emb.embedPassages(part.map((c) => c.text));
      const payload = part.map((c, k) => ({ id: c.id, work_id: w.id, text: c.text, language: "en", title_path: c.title, refs: `{${c.refs.map((r) => `"${r}"`).join(",")}}`, tradition: w.tradition, kind: w.kind, license: "public_domain", tokens: approxTokens(c.text), embedding: `[${vecs[k].map((x) => x.toFixed(5)).join(",")}]` }));
      await nsql(
        `insert into chunks (id,work_id,text,language,title_path,refs,tradition,kind,license,tokens,embedding)
         select id,work_id,text,language,title_path,refs::text[],tradition,kind,license,tokens,embedding::vector
         from jsonb_to_recordset($1::jsonb) as t(id text,work_id text,text text,language text,title_path text,refs text,tradition text,kind text,license text,tokens int,embedding text)
         on conflict (id) do update set text=excluded.text, refs=excluded.refs, embedding=excluded.embedding, tokens=excluded.tokens`,
        [JSON.stringify(payload)],
      );
      if ((i / 24) % 20 === 0) console.log(`  ${w.id}: ${i + part.length}/${chunks.length}`);
    }
    appendFileSync("data/raw/gutenberg/ingested.tsv", `${w.id}\t${w.kind}\t${w.tradition}\t${chunks.length}\t${w.title.slice(0, 80)}\n`);
    const [{ s }] = await nsql("select pg_size_pretty(pg_database_size(current_database())) s");
    console.log(`  stored ${chunks.length} chunks for ${w.id}; database size ${s}`);
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
