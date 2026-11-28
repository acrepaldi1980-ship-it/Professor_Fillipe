// Bible versions hosted on Neon (M25, D-32): Italian (Diodati 1885, Riveduta 1927), Tradução para Tradutores (NT) and the deuterocanonical books of the Bíblia Portuguesa Mundial.
// The app reads them next to the versions on Supabase. Every call degrades to "no such version" if the database is unavailable.
import { coreUrl } from "./core-store";
import { refQuery } from "./reference-db";
import type { VerseRow } from "./db";

export interface NeonBibleVersion { id: string; name: string; abbreviation: string; language: string; audience: string }
const TTL_MS = 5 * 60_000;
let cache: { at: number; list: NeonBibleVersion[] } | null = null;

export async function neonBibleVersions(): Promise<NeonBibleVersion[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.list;
  const url = coreUrl();
  if (!url) return [];
  try {
    const list = await refQuery<NeonBibleVersion>("select id, name, abbreviation, language, audience from bible_versions_x where enabled order by language, name", [], url);
    cache = { at: Date.now(), list };
    return list;
  } catch {
    return cache?.list ?? [];
  }
}
export const isNeonBibleVersion = async (id: string) => (await neonBibleVersions()).some((v) => v.id === id);
/** Test hook. */
export function resetNeonBibleCache() { cache = null; }

const pgArray = (a: string[]) => `{${a.map((x) => `"${x.replace(/(["\\])/g, "\\$&")}"`).join(",")}}`;

/** Exact verses (by reference) and whole chapters ("JHN.3") of a Neon-hosted version. */
export async function neonBibleVerses(version: string, refs: string[], chapters: string[]): Promise<VerseRow[]> {
  const url = coreUrl();
  if (!url) return [];
  const rows: VerseRow[] = [];
  if (refs.length) rows.push(...(await refQuery<VerseRow>("select version_id, ref, text from bible_verses_x where version_id = $1 and ref = any($2::text[])", [version, pgArray(refs.slice(0, 400))], url)));
  if (chapters.length) {
    rows.push(...(await refQuery<VerseRow>("select version_id, ref, text from bible_verses_x where version_id = $1 and (book_code || '.' || chapter::text) = any($2::text[])", [version, pgArray(chapters.slice(0, 20))], url)));
  }
  const byRef = new Map(rows.map((r) => [r.ref, r]));
  const num = (r: string) => r.split(".").map(Number);
  return [...byRef.values()].sort((a, b) => { const x = num(a.ref), y = num(b.ref); return (x[1] ?? 0) - (y[1] ?? 0) || (x[2] ?? 0) - (y[2] ?? 0); });
}
