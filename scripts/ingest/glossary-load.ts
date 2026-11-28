// Loads seed/glossario.tsv (concept, pt-BR, en, es, it) into theology_glossary on shard 2. Idempotent.
// Usage: NEON_SHARD=2 NODE_OPTIONS=--use-env-proxy tsx --env-file=.env.local scripts/ingest/glossary-load.ts
import { readFileSync } from "node:fs";
import { nsql } from "../neon.mjs";
const LANGS = ["pt-BR", "en", "es", "it"];
(async () => {
  const rows = readFileSync("seed/glossario.tsv", "utf8").split("\n").filter(Boolean).flatMap((l) => {
    const [concept, ...terms] = l.split("\t");
    if (terms.length !== 4 || terms.some((t) => !t.trim())) throw new Error(`bad glossary line: ${l}`);
    return terms.map((term, i) => ({ concept, lang: LANGS[i], term: term.trim() }));
  });
  await nsql(`insert into theology_glossary (concept, lang, term) select r->>'concept', r->>'lang', r->>'term' from jsonb_array_elements($1::jsonb) r
    on conflict (concept, lang) do update set term = excluded.term`, [JSON.stringify(rows)]);
  console.log(`loaded ${rows.length} glossary rows`);
})().catch((e) => { console.error(e); process.exit(1); });
