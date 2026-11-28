// verification_log (Neon shard 2, role cache_rw): counts only, never the question, the answer or the student. Feeds the admin panel of weekly rates.
import { refQuery } from "../knowledge/reference-db";
import type { LogEntry } from "./index";

/** Records one row per checked quotation (and one per removed reference). Never throws: a log that fails is a log that is missing. */
export async function logVerification(entries: LogEntry[], ctx: { mode: string; lang: string; removed: number }): Promise<void> {
  const url = process.env.CACHE_DATABASE_URL;
  if (!url) return;
  const rows = [
    ...entries.map((e) => ({ status: e.status as string, version: e.version_id, sim: e.similarity })),
    ...Array.from({ length: Math.min(ctx.removed, 10) }, () => ({ status: "removed", version: "-", sim: 0 })),
  ];
  if (!rows.length) return;
  const values: unknown[] = [];
  const tuples = rows.map((r, i) => {
    values.push(ctx.mode.slice(0, 24), ctx.lang.slice(0, 8), r.version.slice(0, 40), r.status, r.sim);
    const b = i * 5;
    return `($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5})`;
  });
  await refQuery(`insert into verification_log (mode, lang, version_id, status, similarity) values ${tuples.join(",")}`, values, url).catch(() => undefined);
}

export interface WeeklyRow { week: string; mode: string; lang: string; total: number; exact: number; paraphrase: number; corrected: number; removed: number }

/** Weekly rates by mode and language (last 8 weeks). */
export async function weeklyRates(): Promise<WeeklyRow[]> {
  const url = process.env.CACHE_DATABASE_URL;
  if (!url) return [];
  const rows = await refQuery<Record<string, string>>(
    `select to_char(date_trunc('week', at), 'YYYY-MM-DD') as week, mode, lang, count(*) as total,
      count(*) filter (where status = 'exact') as exact, count(*) filter (where status = 'paraphrase') as paraphrase,
      count(*) filter (where status = 'corrected') as corrected, count(*) filter (where status = 'removed') as removed
     from verification_log where at > now() - interval '8 weeks' group by 1,2,3 order by 1 desc, 4 desc limit 200`,
    [],
    url,
  ).catch(() => []);
  return rows.map((r) => ({ week: r.week, mode: r.mode, lang: r.lang, total: +r.total, exact: +r.exact, paraphrase: +r.paraphrase, corrected: +r.corrected, removed: +r.removed }));
}
