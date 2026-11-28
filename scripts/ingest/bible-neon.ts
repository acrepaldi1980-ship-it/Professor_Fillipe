// Idempotent import of free Bible versions from eBible.org USFM zips into Neon shard 2 (bible_versions_x, bible_verses_x) and the source catalog.
// Usage: NEON_SHARD=2 NODE_OPTIONS=--use-env-proxy tsx --env-file=.env.local scripts/ingest/bible-neon.ts [versionId ...]
// Every version passes the license gate (lib/knowledge/licenses.ts) and the copyright page of the zip is checked for the expected wording.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { checkLicense } from "../../lib/knowledge/licenses";
import { parseUsfm } from "../../lib/knowledge/usfm";
import { nsql } from "../neon.mjs";

interface Src {
  translationId: string; versionId: string; name: string; abbreviation: string; language: "pt" | "it";
  license: "public_domain" | "cc0" | "cc_by" | "cc_by_sa"; pubYear: number | null; deathYears: number[];
  attribution: string; audience?: "general" | "beginner";
  /** wording the copyright page must contain, or the import stops */
  expect: RegExp;
  /** keep only these book codes (e.g. the deuterocanonical books of a version already on Supabase) */
  only?: (code: string) => boolean;
  derivation?: boolean;
}
const DC = new Set(["TOB", "JDT", "ESG", "WIS", "SIR", "BAR", "LJE", "S3Y", "SUS", "BEL", "1MA", "2MA", "3MA", "4MA", "1ES", "2ES", "MAN", "PS2", "ODA", "PSS", "EZA", "5EZ", "6EZ", "DAG", "LAO"]);

const SOURCES: Src[] = [
  { translationId: "ita1885", versionId: "ita_diodati_1885", name: "Diodati (1885)", abbreviation: "Diodati", language: "it", license: "public_domain", pubYear: 1885, deathYears: [1649], attribution: "Bibbia Diodati 1885 (Giovanni Diodati, 1641, rivista 1821). Pubblico dominio, secondo eBible.org.", expect: /Public Domain/i },
  { translationId: "ita1927", versionId: "ita_riveduta_1927", name: "Riveduta (1927)", abbreviation: "Riveduta", language: "it", license: "public_domain", pubYear: 1927, deathYears: [], attribution: "Bibbia Riveduta 1927 (Giovanni Luzzi). Pubblico dominio, secondo eBible.org.", expect: /Public Domain/i },
  { translationId: "portft", versionId: "por_tftp_nt", name: "Tradução para Tradutores (Novo Testamento)", abbreviation: "TfTP", language: "pt", license: "cc_by_sa", pubYear: 2018, deathYears: [], attribution: "A Bíblia Sagrada, Tradução para Tradutores. © 2018 Ellis W. Deibler, Jr. CC BY-SA 4.0, via eBible.org. Redistribuída sem alterações no texto.", expect: /Attribution Share-Alike license 4\.0/i, audience: "beginner", derivation: true },
  { translationId: "porbrbsl", versionId: "por_mundial_dc", name: "Bíblia Portuguesa Mundial (livros deuterocanônicos)", abbreviation: "BPM-DC", language: "pt", license: "cc0", pubYear: null, deathYears: [], attribution: "Bíblia Portuguesa Mundial, livros deuterocanônicos (domínio público, segundo o eBible.org). Os 66 livros canônicos estão na versão Bíblia Portuguesa Mundial.", expect: /Public Domain/i, only: (c) => DC.has(c) },
];

async function download(id: string): Promise<Uint8Array> {
  mkdirSync("data/raw", { recursive: true });
  const path = `data/raw/${id}_usfm.zip`;
  if (!existsSync(path)) {
    const res = await fetch(`https://ebible.org/Scriptures/${id}_usfm.zip`);
    if (!res.ok) throw new Error(`download ${id}: ${res.status}`);
    writeFileSync(path, Buffer.from(await res.arrayBuffer()));
  }
  return readFileSync(path);
}

async function ingest(s: Src) {
  const gate = checkLicense({ license: s.license, pub_year: s.pubYear, author_death_years: s.deathYears });
  if (!gate.ok) return console.log(`SKIP ${s.versionId}: ${gate.reason}`);
  const zip = await download(s.translationId);
  const files = unzipSync(zip);
  const copr = Object.entries(files).find(([n]) => /copr\.htm$/i.test(n));
  if (!copr || !s.expect.test(strFromU8(copr[1]))) throw new Error(`${s.versionId}: the copyright page does not carry the expected license wording; stopping`);
  const rows = new Map<string, { ref: string; book_code: string; chapter: number; verse: number; text: string }>();
  for (const [name, data] of Object.entries(files)) {
    if (!/\.(usfm|sfm)$/i.test(name)) continue;
    for (const v of parseUsfm(strFromU8(data))) {
      if (s.only && !s.only(v.book)) continue;
      if (!s.only && DC.has(v.book)) continue;
      const ref = `${v.book}.${v.chapter}.${v.verse}`;
      rows.set(ref, { ref, book_code: v.book, chapter: v.chapter, verse: v.verse, text: v.text });
    }
  }
  const list = [...rows.values()];
  if (list.length < 100) throw new Error(`${s.versionId}: only ${list.length} verses parsed`);
  const sha = createHash("sha256").update(zip).digest("hex");
  const books = new Set(list.map((r) => r.book_code)).size;
  await nsql(
    `insert into bible_versions_x (id, name, abbreviation, language, audience, license, attribution, origin_url, pub_year, book_count, verse_count, source_sha256, enabled, updated_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true,now())
     on conflict (id) do update set name=excluded.name, abbreviation=excluded.abbreviation, language=excluded.language, audience=excluded.audience, license=excluded.license, attribution=excluded.attribution, origin_url=excluded.origin_url, pub_year=excluded.pub_year, book_count=excluded.book_count, verse_count=excluded.verse_count, source_sha256=excluded.source_sha256, updated_at=now()`,
    [s.versionId, s.name, s.abbreviation, s.language, s.audience ?? "general", s.license, s.attribution, `https://ebible.org/Scriptures/${s.translationId}_usfm.zip`, s.pubYear, books, list.length, sha],
  );
  await nsql("delete from bible_verses_x where version_id = $1", [s.versionId]);
  for (let i = 0; i < list.length; i += 1500) {
    await nsql(
      `insert into bible_verses_x (version_id, ref, book_code, chapter, verse, text)
       select $1, r->>'ref', r->>'book_code', (r->>'chapter')::int, (r->>'verse')::int, r->>'text' from jsonb_array_elements($2::jsonb) r`,
      [s.versionId, JSON.stringify(list.slice(i, i + 1500))],
    );
  }
  await nsql(
    `insert into source_catalog (id, kind, title, author, year, language, license, license_status, origin_url, attribution, is_derivation, notes, updated_at)
     values ($1,'bible_text',$2,null,$3,$4,$5,'approved',$6,$7,$8,$9,now())
     on conflict (id) do update set title=excluded.title, year=excluded.year, license=excluded.license, license_status='approved', origin_url=excluded.origin_url, attribution=excluded.attribution, is_derivation=excluded.is_derivation, notes=excluded.notes, updated_at=now()`,
    [`bible_${s.versionId}`, s.name, s.pubYear, s.language, s.license, `https://ebible.org/Scriptures/${s.translationId}_usfm.zip`, s.attribution, !!s.derivation, `${list.length} verses, ${books} books; copyright page of the zip checked; sha256 ${sha.slice(0, 16)}`],
  );
  console.log(`OK ${s.versionId}: ${list.length} verses, ${books} books`);
}

const want = process.argv.slice(2);
(async () => {
  for (const s of SOURCES) if (!want.length || want.includes(s.versionId)) await ingest(s);
})().catch((e) => { console.error(e); process.exit(1); });
