// Admin side of the Systematic Theology acervo (M25, spec 8.25): coverage of each topic by library passages and the review queue of the automatic classification.
import { coreUrl } from "@/lib/knowledge/core-store";
import { refQuery, shardUrls } from "@/lib/knowledge/reference-db";
import { TOPICS, TOPIC_BY_ID, SUBJECTS } from "@/lib/knowledge/taxonomy";

export type CoverageStatus = "ok" | "thin" | "empty";
export interface TopicCoverage { id: string; subject_id: string; group: string; name: string; passages: number; works: number; avg_score: number; status: CoverageStatus }
export const statusOf = (n: number): CoverageStatus => (n >= 5 ? "ok" : n >= 1 ? "thin" : "empty");

export async function coverage(): Promise<{ topics: TopicCoverage[]; subjects: { id: string; group: string; name: string; topics: number; ok: number; thin: number; empty: number }[]; totals: { topics: number; ok: number; thin: number; empty: number; passages: number } }> {
  const url = coreUrl();
  const rows = url ? await refQuery<{ topic_id: string; n: number; w: number; avg: number }>("select topic_id, count(*)::int n, count(distinct split_part(chunk_id, ':', 1))::int w, avg(score)::float8 avg from chunk_topics where source <> 'rejected' group by 1", [], url).catch(() => []) : [];
  const by = new Map(rows.map((r) => [r.topic_id, r]));
  const topics: TopicCoverage[] = TOPICS.filter((t) => !t.parentId).map((t) => {
    const r = by.get(t.id);
    const subs = TOPICS.filter((x) => x.parentId === t.id).reduce((a, x) => a + (by.get(x.id)?.n ?? 0), 0);
    const n = (r?.n ?? 0) + subs;
    return { id: t.id, subject_id: t.subjectId, group: t.group, name: t.name["pt-BR"], passages: n, works: r?.w ?? 0, avg_score: Number((r?.avg ?? 0).toFixed(3)), status: statusOf(n) };
  });
  const subjects = SUBJECTS.map((s) => {
    const mine = topics.filter((t) => t.subject_id === s.id);
    return { id: s.id, group: s.group, name: s.name["pt-BR"], topics: mine.length, ok: mine.filter((t) => t.status === "ok").length, thin: mine.filter((t) => t.status === "thin").length, empty: mine.filter((t) => t.status === "empty").length };
  });
  const c = (st: CoverageStatus) => topics.filter((t) => t.status === st).length;
  return { topics, subjects, totals: { topics: topics.length, ok: c("ok"), thin: c("thin"), empty: c("empty"), passages: topics.reduce((a, t) => a + t.passages, 0) } };
}

export interface ReviewItem { chunk_id: string; topic_id: string; topic: string; score: number; title: string; excerpt: string }
const pg = (a: string[]) => `{${a.map((x) => `"${x.replace(/(["\\])/g, "\\$&")}"`).join(",")}}`;

/** The weakest automatic classifications (lowest score first), with the passage text, for a person to approve or reject. */
export async function reviewQueue(limit = 20, topicId?: string): Promise<ReviewItem[]> {
  const url = coreUrl();
  if (!url) return [];
  const picks = await refQuery<{ chunk_id: string; topic_id: string; score: number }>(
    "select chunk_id, topic_id, score from chunk_topics where source = 'rule' and ($2::text is null or topic_id = $2) order by score asc limit $1", [Math.min(limit, 50), topicId ?? null], url).catch(() => []);
  if (!picks.length) return [];
  const urls = [...new Set([url, ...shardUrls()])];
  const parts = await Promise.all(urls.map((u) => refQuery<{ id: string; title_path: string | null; text: string }>("select id, title_path, text from chunks where id = any($1::text[])", [pg(picks.map((p) => p.chunk_id))], u).catch(() => [])));
  const byId = new Map(parts.flat().map((r) => [r.id, r]));
  return picks.flatMap((p) => {
    const c = byId.get(p.chunk_id);
    return c ? [{ chunk_id: p.chunk_id, topic_id: p.topic_id, topic: TOPIC_BY_ID.get(p.topic_id)?.name["pt-BR"] ?? p.topic_id, score: Number(p.score), title: c.title_path ?? "", excerpt: c.text.replace(/\s+/g, " ").slice(0, 400) }] : [];
  });
}

/** approve = keep for good (source "manual"); reject = never use it for this topic (source "rejected", survives a new classification). */
export async function reviewDecision(chunkId: string, topicId: string, action: "approve" | "reject"): Promise<boolean> {
  const u = process.env.CACHE_DATABASE_URL;
  if (!u || !TOPIC_BY_ID.has(topicId)) return false;
  await refQuery("update chunk_topics set source = $3, score = case when $3 = 'manual' then 1 else score end where chunk_id = $1 and topic_id = $2", [chunkId, topicId, action === "approve" ? "manual" : "rejected"], u);
  return true;
}
