// Classifies library passages by topic (M25, spec 8.25) with vectors AND rules: nearest passages to the topic text (e5, same model as the search) that also mention its words.
// Writes chunk_topics on shard 2 (source = 'rule'). Idempotent: re-running replaces the rule rows of the topics it processes.
// Usage: NODE_OPTIONS=--use-env-proxy tsx --env-file=.env.local scripts/ingest/classify-topics.ts [topicId ...]
import { getEmbeddingProvider } from "../../lib/knowledge/embeddings";
import { SUBJECT_BY_ID, TOPICS } from "../../lib/knowledge/taxonomy";

const LIB_URLS = [process.env.NEON_OWNER_URL, process.env.NEON_OWNER_URL_2].filter((u): u is string => !!u);
const OUT_URL = process.env.NEON_OWNER_URL_2!;
const CANDIDATES = 150;
const LEXICAL = 60;
const KEEP = 40;
const MIN_SIM = Number(process.env.MIN_SIM ?? 0.83);
const STRONG_SIM = Number(process.env.STRONG_SIM ?? 2);

async function run<T = Record<string, unknown>>(url: string, query: string, params: unknown[] = []): Promise<T[]> {
  const host = new URL(url).host;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`https://${host}/sql`, { method: "POST", headers: { "Content-Type": "application/json", "Neon-Connection-String": url }, body: JSON.stringify({ query, params }) });
    const body = await res.text();
    if (res.ok) { const j = JSON.parse(body); return (j.rows ?? []) as T[]; }
    if (res.status >= 500 || res.status === 429) { await new Promise((r) => setTimeout(r, 1500 * (attempt + 1))); continue; }
    throw new Error(`sql ${res.status}: ${body.slice(0, 200)}`);
  }
  throw new Error("sql failed after retries");
}

const phrase = (s: string) => `"${s.replace(/["\\]/g, "").trim()}"`;
/** websearch syntax: quoted phrases joined by "or". Very short or generic keywords are left out. */
function orQuery(terms: string[]): string {
  const ok = [...new Set(terms.map((t) => t.trim()).filter((t) => t.length >= 4 && !/^\d/.test(t)))];
  return ok.map(phrase).join(" or ");
}

const provider = getEmbeddingProvider();
/** Topic text for the embedding: subject, names in two languages and the keywords. */
function topicText(id: string): string {
  const t = TOPICS.find((x) => x.id === id)!;
  const s = SUBJECT_BY_ID.get(t.subjectId)!;
  return `${s.name.en}: ${t.name.en}; ${t.name["pt-BR"]}; ${t.keywords.slice(0, 6).join(", ")}; ${t.verses.slice(0, 3).join(" ")}`;
}

async function classify(topicId: string) {
  const t = TOPICS.find((x) => x.id === topicId)!;
  const pt = orQuery([t.name["pt-BR"], ...t.keywords]);
  const en = orQuery([t.name.en, ...t.keywords]);
  const vec = `[${(await provider.embedQuery(topicText(topicId))).map((x) => x.toFixed(6)).join(",")}]`;
  const found = new Map<string, { score: number; view: string | null }>();
  for (const url of LIB_URLS) {
    const rows = await run<{ id: string; tradition: string; sim: number; lex: boolean }>(
      url,
      `with q as (select $1::vector v, websearch_to_tsquery('english', $2) q_en, websearch_to_tsquery('portuguese', $3) q_pt),
       lexical as (
         select c.id, c.tradition, 1 - (c.embedding <=> q.v) as sim, true as lex
         from chunks c, q
         where c.kind <> 'bible_text' and ((c.language = 'pt' and c.tsv @@ q.q_pt) or (c.language = 'en' and c.tsv @@ q.q_en))
         order by case when c.language = 'pt' then ts_rank_cd(c.tsv, q.q_pt) else ts_rank_cd(c.tsv, q.q_en) end desc limit ${LEXICAL}
       ), semantic as (
         select c.id, c.tradition, 1 - (c.embedding <=> q.v) as sim,
                (case when c.language = 'pt' then c.tsv @@ q.q_pt else c.tsv @@ q.q_en end) as lex
         from chunks c, q
         where c.kind <> 'bible_text' and c.language in ('pt', 'en')
         order by c.embedding <=> q.v limit ${CANDIDATES}
       )
       select distinct on (id) id, tradition, sim, lex from (select * from lexical union all select * from semantic) u order by id, sim desc`,
      [vec, en || "zzzz", pt || "zzzz"],
    );
    // the passage must be about the topic by meaning AND mention its words (or be very close in meaning)
    for (const r of rows) if ((r.lex && Number(r.sim) >= MIN_SIM) || Number(r.sim) >= STRONG_SIM) found.set(r.id, { score: Number(r.sim) + (r.lex ? 0.05 : 0), view: r.tradition && r.tradition !== "general" ? r.tradition : null });
  }
  const list = [...found.entries()].map(([chunk_id, v]) => ({ chunk_id, score: Math.min(1, v.score), view: v.view })).sort((a, b) => b.score - a.score).slice(0, KEEP);
  await run(OUT_URL, "delete from chunk_topics where topic_id = $1 and source = 'rule'", [topicId]);
  if (list.length) {
    await run(OUT_URL, `insert into chunk_topics (chunk_id, topic_id, score, source, view)
      select r->>'chunk_id', $1, (r->>'score')::real, 'rule', r->>'view' from jsonb_array_elements($2::jsonb) r
      on conflict (chunk_id, topic_id) do update set score = excluded.score, view = excluded.view where chunk_topics.source = 'rule'`, [topicId, JSON.stringify(list)]);
  }
  return list.length;
}

(async () => {
  const want = process.argv.slice(2);
  const ids = TOPICS.map((t) => t.id).filter((id) => !want.length || want.includes(id));
  let done = 0, total = 0;
  const queue = [...ids];
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let id = queue.shift(); id; id = queue.shift()) {
      try { total += await classify(id); } catch (e) { console.error("fail", id, (e as Error).message); }
      if (++done % 25 === 0) console.log(`${done}/${ids.length} topics, ${total} rows`);
    }
  }));
  console.log(`done: ${ids.length} topics, ${total} classified passages`);
})().catch((e) => { console.error(e); process.exit(1); });
