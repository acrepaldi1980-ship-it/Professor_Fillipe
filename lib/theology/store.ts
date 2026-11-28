// Reads of the M25 tables on the core Neon shard (public data; every call degrades to "nothing found" if the table or the database is unavailable).
import { refQuery } from "@/lib/knowledge/reference-db";
import { coreUrl } from "@/lib/knowledge/core-store";
import type { Lang } from "@/lib/i18n/languages";

const url = () => coreUrl();
async function q<T>(text: string, params: unknown[] = []): Promise<T[]> {
  const u = url();
  if (!u) return [];
  try {
    return await refQuery<T>(text, params, u);
  } catch {
    return [];
  }
}

/** How many library passages are classified under each topic (the "Acervo" depth indicator). */
export async function topicChunkCounts(topicIds: string[]): Promise<Record<string, number>> {
  if (!topicIds.length) return {};
  const rows = await q<{ topic_id: string; n: string }>("select topic_id, count(*)::text n from chunk_topics where topic_id = any($1::text[]) and source <> 'rejected' group by topic_id", [`{${topicIds.map((t) => `"${t}"`).join(",")}}`]);
  return Object.fromEntries(rows.map((r) => [r.topic_id, Number(r.n)]));
}

export interface TopicChunk { chunk_id: string; score: number; view: string | null }
export async function topChunksForTopic(topicId: string, limit = 12): Promise<TopicChunk[]> {
  return q<TopicChunk>("select chunk_id, score, view from chunk_topics where topic_id = $1 and source <> 'rejected' order by score desc limit $2", [topicId, limit]);
}

export interface GlossaryRow { concept: string; term: string; definition: string | null }
export async function glossaryFor(lang: Lang): Promise<GlossaryRow[]> {
  return q<GlossaryRow>("select concept, term, definition from theology_glossary where lang = $1 order by term", [lang]);
}
