// Rádio do Filipe storage: Neon shard 3 through the dedicated role radio_rw (RADIO_DATABASE_URL). Tables in neon/0015_radio.sql.
import { randomBytes } from "node:crypto";
import { refQuery } from "../knowledge/reference-db";
import type { Chapter, EpisodeMinutes, ScriptSegment } from "./script";

const url = () => process.env.RADIO_DATABASE_URL ?? "";
export const radioConfigured = () => !!url();
const q = <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => refQuery<T>(sql, params, url());

export interface Prefs { user_id: string; enabled: boolean; minutes: EpisodeMinutes; music: boolean; tz: string; lang: string; version_id: string | null; voice_commands: boolean; name: string | null; path_id: string | null }
export interface Episode { id: string; user_id: string; day: string; minutes: number; status: "queued" | "scripting" | "voicing" | "ready" | "failed"; title: string | null; script: ScriptSegment[] | null; chapters: Chapter[] | null; duration_s: number | null; bytes: number | null; cost: Record<string, unknown> | null; error: string | null; ready_at: string | null; attempts?: number }

export async function getPrefs(userId: string): Promise<Prefs | null> {
  const r = await q<Prefs>(`select * from radio_prefs where user_id = $1`, [userId]);
  return r[0] ?? null;
}
export async function savePrefs(p: Partial<Prefs> & { user_id: string }): Promise<Prefs> {
  const r = await q<Prefs>(
    `insert into radio_prefs (user_id, enabled, minutes, music, tz, lang, version_id, voice_commands, name, path_id)
     values ($1, coalesce($2::boolean, true), coalesce($3::int, 10), coalesce($4::boolean, false), coalesce($5::text, 'America/Sao_Paulo'), coalesce($6::text, 'pt-BR'), $7::text, coalesce($8::boolean, true), $9::text, $10::text)
     on conflict (user_id) do update set enabled = coalesce($2::boolean, radio_prefs.enabled), minutes = coalesce($3::int, radio_prefs.minutes), music = coalesce($4::boolean, radio_prefs.music), tz = coalesce($5::text, radio_prefs.tz),
       lang = coalesce($6::text, radio_prefs.lang), version_id = coalesce($7::text, radio_prefs.version_id), voice_commands = coalesce($8::boolean, radio_prefs.voice_commands), name = coalesce($9::text, radio_prefs.name), path_id = coalesce($10::text, radio_prefs.path_id), updated_at = now()
     returning *`,
    [p.user_id, p.enabled ?? null, p.minutes ?? null, p.music ?? null, p.tz ?? null, p.lang ?? null, p.version_id ?? null, p.voice_commands ?? null, p.name ?? null, p.path_id ?? null],
  );
  return r[0];
}
export const enabledPrefs = () => q<Prefs>(`select * from radio_prefs where enabled`);

const EP = `id, user_id, day::text as day, minutes, status, title, script, chapters, duration_s, bytes, cost, error, ready_at`;
export async function episodeForDay(userId: string, day: string): Promise<Episode | null> { return (await q<Episode>(`select ${EP} from radio_episodes where user_id = $1 and day = $2`, [userId, day]))[0] ?? null; }
export async function episodeById(id: string): Promise<Episode | null> { return (await q<Episode>(`select ${EP} from radio_episodes where id = $1`, [id]))[0] ?? null; }
export async function listEpisodes(userId: string, limit = 14): Promise<Omit<Episode, "script">[]> {
  return q(`select id, user_id, day::text as day, minutes, status, title, chapters, duration_s, bytes, ready_at from radio_episodes where user_id = $1 order by day desc limit $2`, [userId, limit]) as never;
}
export async function enqueue(userId: string, day: string, minutes: number): Promise<Episode | null> {
  const r = await q<Episode>(`insert into radio_episodes (user_id, day, minutes) values ($1, $2, $3) on conflict (user_id, day) do nothing returning ${EP}`, [userId, day, minutes]);
  return r[0] ?? null;
}
export async function nextToWork(userId?: string): Promise<Episode | null> {
  return (await q<Episode>(`select ${EP} from radio_episodes where status in ('queued','scripting','voicing') and ($1::text is null or user_id = $1::text) order by (status = 'voicing') desc, created_at limit 1`, [userId ?? null]))[0] ?? null;
}
/** Per-piece start times of an episode (for "repeat", "next" and chapters in the player). */
export async function pieceTimes(id: string): Promise<{ idx: number; start_s: number; duration_s: number }[]> {
  const rows = await segmentDurations(id);
  let t = 0;
  return rows.map((r) => { const o = { idx: r.idx, start_s: Math.round(t * 100) / 100, duration_s: Number(r.duration_s) }; t += Number(r.duration_s); return o; });
}
export const setStatus = (id: string, status: Episode["status"], extra: { error?: string | null } = {}) => q(`update radio_episodes set status = $2, error = $3 where id = $1`, [id, status, extra.error ?? null]);
export const saveScript = (id: string, title: string, script: ScriptSegment[], cost: Record<string, unknown>) => q(`update radio_episodes set script = $2::jsonb, title = $3, status = 'voicing', error = null, cost = $4::jsonb where id = $1`, [id, JSON.stringify(script), title, JSON.stringify(cost)]);
export const segmentCount = async (id: string) => Number((await q<{ n: string }>(`select count(*) n from radio_segments where episode_id = $1`, [id]))[0]?.n ?? 0);
export const addSegment = (id: string, idx: number, duration_s: number, mp3: Buffer) => q(`insert into radio_segments (episode_id, idx, duration_s, mp3) values ($1, $2, $3, decode($4, 'base64')) on conflict (episode_id, idx) do nothing`, [id, idx, duration_s, mp3.toString("base64")]);
export const segmentDurations = (id: string) => q<{ idx: number; duration_s: number }>(`select idx, duration_s from radio_segments where episode_id = $1 order by idx`, [id]);
export const markReady = (id: string, chapters: Chapter[], duration_s: number, bytes: number, cost: Record<string, unknown>) => q(`update radio_episodes set status = 'ready', chapters = $2::jsonb, duration_s = $3, bytes = $4, cost = coalesce(cost, '{}'::jsonb) || $5::jsonb, ready_at = now(), error = null where id = $1`, [id, JSON.stringify(chapters), duration_s, bytes, JSON.stringify(cost)]);

/** The whole episode as one MP3 (the pieces were encoded with the same settings, so joining them is valid). `range` follows an HTTP Range request. */
export async function audioOf(id: string): Promise<Buffer | null> {
  const rows = await q<{ mp3: string }>(`select encode(mp3, 'base64') as mp3 from radio_segments where episode_id = $1 order by idx`, [id]);
  return rows.length ? Buffer.concat(rows.map((r) => Buffer.from(r.mp3, "base64"))) : null;
}
/** Episodes older than this are deleted (audio is the heavy part of the free database). */
export const RETENTION_DAYS = 7;
export const pruneOld = () => q(`delete from radio_episodes where created_at < now() - interval '${RETENTION_DAYS} days'`);

// private feed: one secret link per student, revocable
export async function feedToken(userId: string, rotate = false): Promise<string> {
  if (rotate) await q(`update radio_feeds set revoked_at = now() where user_id = $1 and revoked_at is null`, [userId]);
  const cur = (await q<{ token: string }>(`select token from radio_feeds where user_id = $1 and revoked_at is null limit 1`, [userId]))[0];
  if (cur) return cur.token;
  const token = randomBytes(24).toString("base64url");
  await q(`insert into radio_feeds (token, user_id) values ($1, $2)`, [token, userId]);
  return token;
}
export const revokeFeed = (userId: string) => q(`update radio_feeds set revoked_at = now() where user_id = $1 and revoked_at is null`, [userId]);
export const feedOwner = async (token: string) => (await q<{ user_id: string }>(`select user_id from radio_feeds where token = $1 and revoked_at is null`, [token]))[0]?.user_id ?? null;
export const deleteAllOf = (userId: string) => Promise.all([q(`delete from radio_episodes where user_id = $1`, [userId]), q(`delete from radio_feeds where user_id = $1`, [userId]), q(`delete from radio_prefs where user_id = $1`, [userId])]);
