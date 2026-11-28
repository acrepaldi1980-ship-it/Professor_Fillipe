// The library passages classified under a topic (chunk_topics), fetched by id from whichever shard holds them, ready to join a lesson's retrieved context.
import { coreUrl } from "@/lib/knowledge/core-store";
import { refQuery, shardUrls } from "@/lib/knowledge/reference-db";
import { authorityLayer, type Retrieved } from "@/lib/knowledge/search";

const pgArray = (a: string[]) => `{${a.map((x) => `"${x.replace(/(["\\])/g, "\\$&")}"`).join(",")}}`;

type Row = Omit<Retrieved, "layer" | "weight" | "score">;

/** Best classified passages of a topic, highest first. Never throws: a lesson without them still works (the normal search runs too). */
export async function topicRetrievedChunks(topicId: string, lenses: string[] = [], limit = 6): Promise<Retrieved[]> {
  const core = coreUrl();
  if (!core) return [];
  try {
    const picks = await Promise.race([
      refQuery<{ chunk_id: string; score: number }>("select chunk_id, score from chunk_topics where topic_id = $1 and source <> 'rejected' order by score desc limit $2", [topicId, limit * 2], core),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("timeout")), 1200)),
    ]);
    if (!picks.length) return [];
    const ids = pgArray(picks.map((p) => p.chunk_id));
    const urls = [...new Set([core, ...shardUrls()])];
    const parts = await Promise.all(urls.map((u) => refQuery<Row>("select id, work_id, text, title_path, refs, tradition, kind, language, tokens, 0::float8 as rrf, '{}'::text[] as signals from chunks where id = any($1::text[])", [ids], u).catch(() => [] as Row[])));
    const byId = new Map(parts.flat().map((r) => [r.id, r]));
    const out: Retrieved[] = [];
    for (const p of picks) {
      const r = byId.get(p.chunk_id);
      if (!r) continue;
      const a = authorityLayer(r.kind, r.tradition, lenses);
      out.push({ ...r, rrf: Number(p.score), signals: ["topic"], ...a, score: Number(p.score) * a.weight });
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return [];
  }
}
