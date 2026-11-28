// Links a topic to the best passages of specific works (for topics the general classification leaves thin): nearest passages by meaning inside the named works only.
// Usage: NODE_OPTIONS=--use-env-proxy tsx --env-file=.env.local scripts/ingest/classify-targeted.ts topicId=workId[,workId] [topicId=...]  [--keep 6]
import { getEmbeddingProvider } from "../../lib/knowledge/embeddings";
import { SUBJECT_BY_ID, TOPICS } from "../../lib/knowledge/taxonomy";

const URLS = [process.env.NEON_OWNER_URL, process.env.NEON_OWNER_URL_2].filter((u): u is string => !!u);
const OUT = process.env.NEON_OWNER_URL_2!;
const keepAt = process.argv.indexOf("--keep");
const KEEP = keepAt >= 0 ? Number(process.argv[keepAt + 1]) : 6;

async function run<T = Record<string, unknown>>(url: string, query: string, params: unknown[] = []): Promise<T[]> {
  const res = await fetch(`https://${new URL(url).host}/sql`, { method: "POST", headers: { "Content-Type": "application/json", "Neon-Connection-String": url }, body: JSON.stringify({ query, params }) });
  if (!res.ok) throw new Error(`sql ${res.status}: ${(await res.text()).slice(0, 160)}`);
  return ((await res.json()).rows ?? []) as T[];
}

(async () => {
  const emb = getEmbeddingProvider();
  for (const arg of process.argv.slice(2).filter((a) => a.includes("="))) {
    const [topicId, works] = arg.split("=");
    const t = TOPICS.find((x) => x.id === topicId);
    if (!t) { console.log(`unknown topic ${topicId}`); continue; }
    const s = SUBJECT_BY_ID.get(t.subjectId)!;
    const v = await emb.embedQuery(`${s.name.en}: ${t.name.en}; ${t.name["pt-BR"]}; ${t.keywords.slice(0, 6).join(", ")}`);
    const ids = works.split(",");
    const all: { id: string; tradition: string; sim: number }[] = [];
    for (const u of URLS) all.push(...(await run<{ id: string; tradition: string; sim: number }>(u, "select id, tradition, 1 - (embedding <=> $1::vector) as sim from chunks where work_id = any($2::text[]) order by embedding <=> $1::vector limit $3", [`[${v.join(",")}]`, `{${ids.join(",")}}`, KEEP])));
    const top = all.sort((a, b) => b.sim - a.sim).slice(0, KEEP);
    if (!top.length) { console.log(`${topicId}: no passages in ${works}`); continue; }
    await run(OUT, `insert into chunk_topics (chunk_id, topic_id, score, source, view) select r->>'id', $1, (r->>'sim')::real, 'rule', case when r->>'tradition' = 'general' then null else r->>'tradition' end from jsonb_array_elements($2::jsonb) r
      on conflict (chunk_id, topic_id) do update set score = excluded.score where chunk_topics.source = 'rule'`, [topicId, JSON.stringify(top)]);
    console.log(`${topicId}: ${top.length} passages from ${works}`);
  }
})().catch((e) => { console.error(e); process.exit(1); });
