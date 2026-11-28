// Loads seed/glossario.tsv (concept, pt-BR, en, es, it terms) and seed/glossario-definicoes.tsv (same columns, one-sentence definitions) into theology_glossary on shard 2. Idempotent.
// Usage: NEON_SHARD=2 NODE_OPTIONS=--use-env-proxy tsx --env-file=.env.local scripts/ingest/glossary-load.ts
import { readFileSync } from "node:fs";
import { nsql } from "../neon.mjs";
const LANGS = ["pt-BR", "en", "es", "it"];
(async () => {
  const table = (file: string) => new Map(readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => {
    const [concept, ...cols] = l.split("\t");
    if (cols.length !== 4 || cols.some((t) => !t.trim())) throw new Error(`bad glossary line in ${file}: ${l.slice(0, 60)}`);
    return [concept, cols.map((c) => c.trim())] as const;
  }));
  const terms = table("seed/glossario.tsv"), defs = table("seed/glossario-definicoes.tsv");
  const rows = [...terms].flatMap(([concept, ts]) => ts.map((term, i) => ({ concept, lang: LANGS[i], term, definition: defs.get(concept)?.[i] ?? null })));
  await nsql(`insert into theology_glossary (concept, lang, term, definition) select r->>'concept', r->>'lang', r->>'term', r->>'definition' from jsonb_array_elements($1::jsonb) r
    on conflict (concept, lang) do update set term = excluded.term, definition = excluded.definition`, [JSON.stringify(rows)]);
  console.log(`loaded ${rows.length} glossary rows`);
})().catch((e) => { console.error(e); process.exit(1); });
