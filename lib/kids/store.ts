// Filipe Kids storage (Neon shard 3, role kids_rw). A child profile has a nickname and an age band, nothing else.
import { refQuery } from "../knowledge/reference-db";
import type { Band, KidsBodyT, KidsContentRow } from "./schema";

const url = () => process.env.KIDS_DATABASE_URL ?? "";
export const kidsConfigured = () => !!url();
/** The Kids area is OFF until the owner turns it on after the legal review (docs/KIDS_COMPLIANCE.md, section 4). */
export const kidsEnabled = () => process.env.KIDS_ENABLED === "on" && kidsConfigured();
/** Accounts that may use Kids while it is still off for everybody (the owner's, to build and test before the legal review): KIDS_TEST_USERS = comma-separated account ids. */
const testers = () => (process.env.KIDS_TEST_USERS ?? "").split(",").map((x) => x.trim()).filter(Boolean);
export const isKidsTester = (userId: string) => kidsConfigured() && testers().includes(userId);
export const kidsAllowed = (userId: string) => kidsEnabled() || isKidsTester(userId);
const q = <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => refQuery<T>(sql, params, url());

export interface Guardian { user_id: string; pin_hash: string; pin_salt: string; failed: number; locked_until: string | null; consent_at: string; consent_version: string; daily_limit_min: number; tz: string }
export interface Profile { id: string; guardian_id: string; nickname: string; age_band: Band; created_at: string }

export const getGuardian = async (userId: string) => (await q<Guardian>(`select * from kids_guardians where user_id = $1`, [userId]))[0] ?? null;
export const createGuardian = (userId: string, hash: string, salt: string, version: string, tz: string) =>
  q(`insert into kids_guardians (user_id, pin_hash, pin_salt, consent_at, consent_version, tz) values ($1,$2,$3,now(),$4,$5) on conflict (user_id) do nothing`, [userId, hash, salt, version, tz]);
export const setPinState = (userId: string, failed: number, lockedUntil: Date | null) => q(`update kids_guardians set failed = $2, locked_until = $3 where user_id = $1`, [userId, failed, lockedUntil ? lockedUntil.toISOString() : null]);
export const setLimit = (userId: string, minutes: number) => q(`update kids_guardians set daily_limit_min = $2 where user_id = $1`, [userId, minutes]);
export const changePin = (userId: string, hash: string, salt: string) => q(`update kids_guardians set pin_hash = $2, pin_salt = $3, failed = 0, locked_until = null where user_id = $1`, [userId, hash, salt]);

export const listProfiles = (guardianId: string) => q<Profile>(`select * from kids_profiles where guardian_id = $1 order by created_at`, [guardianId]);
export const getProfile = async (id: string) => (await q<Profile>(`select * from kids_profiles where id = $1`, [id]))[0] ?? null;
export const addProfile = async (guardianId: string, nickname: string, band: Band) => (await q<Profile>(`insert into kids_profiles (guardian_id, nickname, age_band) values ($1,$2,$3) returning *`, [guardianId, nickname, band]))[0];
export const deleteProfile = (guardianId: string, id: string) => q(`delete from kids_profiles where id = $1 and guardian_id = $2`, [id, guardianId]);
/** Erases everything about the guardian's Kids use (profiles, activity, verses go with it by cascade). */
export const deleteGuardian = (userId: string) => q(`delete from kids_guardians where user_id = $1`, [userId]);

const COLS = `id, kind, band, lang, slug, title, body, bedtime, status, educator_by, theology_by, published_at`;
/** `tester`: the owner's test accounts also see unreviewed drafts (marked as such on screen) so the whole experience can be checked before the human reviews; everybody else sees only published content. */
export const publishedList = (band: Band, lang: string, tester = false) => q<Pick<KidsContentRow, "id" | "kind" | "title" | "bedtime" | "status"> & { has_audio: boolean; blurb: string | null }>(
  `select c.id, c.kind, c.title, c.bedtime, c.status, left(c.body->'paragraphs'->>0, 240) as blurb, exists (select 1 from kids_audio a where a.content_id = c.id) as has_audio from kids_content c where (c.status = 'published' or $3::boolean) and c.band = $1 and c.lang = $2 order by c.kind, c.title`, [band, lang, tester]);
export const publishedOne = async (id: string, band: Band, tester = false) => (await q<KidsContentRow>(`select ${COLS} from kids_content where id = $1 and (status = 'published' or $3::boolean) and band = $2`, [id, band, tester]))[0] ?? null;
export const audioOf = async (id: string) => { const r = (await q<{ mp3: string }>(`select encode(mp3,'base64') as mp3 from kids_audio where content_id = $1`, [id]))[0]; return r ? Buffer.from(r.mp3, "base64") : null; };

// admin
export const adminList = (status?: string) => q<KidsContentRow & { has_audio: boolean; created_at: string }>(`select ${COLS}, created_at, exists (select 1 from kids_audio a where a.content_id = kids_content.id) as has_audio from kids_content where ($1::text is null or status = $1::text) order by band, kind, created_at desc limit 300`, [status ?? null]);
export const adminOne = async (id: string) => (await q<KidsContentRow>(`select ${COLS} from kids_content where id = $1`, [id]))[0] ?? null;
export const insertDraft = async (c: { kind: string; band: Band; lang: string; slug: string; title: string; body: KidsBodyT; bedtime: boolean }) =>
  (await q<{ id: string }>(`insert into kids_content (kind, band, lang, slug, title, body, bedtime) values ($1,$2,$3,$4,$5,$6::jsonb,$7) on conflict (slug, band, lang) do nothing returning id`, [c.kind, c.band, c.lang, c.slug, c.title, JSON.stringify(c.body), c.bedtime]))[0]?.id ?? null;
/** Editing a text sends it back to draft: both approvals are lost, a human must read the new words. */
export const updateContent = (id: string, title: string, body: KidsBodyT) => q(`update kids_content set title = $2, body = $3::jsonb, status = 'draft', educator_by = null, educator_at = null, theology_by = null, theology_at = null, published_at = null where id = $1`, [id, title, JSON.stringify(body)]);
export const approve = (id: string, role: "educator" | "theology", userId: string) =>
  q(role === "educator" ? `update kids_content set educator_by = $2, educator_at = now() where id = $1 and status in ('draft','reviewed')` : `update kids_content set theology_by = $2, theology_at = now() where id = $1 and status in ('draft','reviewed')`, [id, userId]);
export const setStatus = (id: string, status: "draft" | "reviewed" | "published") => q(`update kids_content set status = $2, published_at = case when $2 = 'published' then now() else null end where id = $1`, [id, status]);
export const putAudio = (id: string, duration: number, mp3: Buffer) => q(`insert into kids_audio (content_id, duration_s, mp3) values ($1,$2,decode($3,'base64')) on conflict (content_id) do update set duration_s = excluded.duration_s, mp3 = excluded.mp3`, [id, duration, mp3.toString("base64")]);

// activity (kept 90 days)
export const minutesToday = async (profileIds: string[], day: string) => Number((await q<{ s: string }>(`select coalesce(sum(seconds),0) s from kids_activity where profile_id = any($1::uuid[]) and day = $2::date`, [`{${profileIds.join(",")}}`, day]))[0]?.s ?? 0) / 60;
export const logActivity = (profileId: string, contentId: string | null, day: string, seconds: number, completed: boolean) => q(`insert into kids_activity (profile_id, content_id, day, seconds, completed) values ($1,$2,$3::date,$4,$5)`, [profileId, contentId, day, Math.max(0, Math.min(seconds, 1800)), completed]);
export const learnVerse = (profileId: string, ref: string) => q(`insert into kids_verses (profile_id, ref) values ($1,$2) on conflict do nothing`, [profileId, ref]);
export const pruneActivity = () => q(`delete from kids_activity where created_at < now() - interval '90 days'`);
export const report = async (profileId: string) => ({
  heard: await q<{ day: string; title: string; kind: string; completed: boolean; seconds: number; dinner_question: string | null }>(
    `select a.day::text as day, c.title, c.kind, a.completed, a.seconds, c.body->>'dinner_question' as dinner_question from kids_activity a left join kids_content c on c.id = a.content_id where a.profile_id = $1 order by a.created_at desc limit 40`, [profileId]),
  verses: await q<{ ref: string; learned_at: string }>(`select ref, learned_at from kids_verses where profile_id = $1 order by learned_at desc`, [profileId]),
  week: await q<{ day: string; minutes: number }>(`select day::text as day, round(sum(seconds)/60.0)::int as minutes from kids_activity where profile_id = $1 and day > current_date - 7 group by day order by day`, [profileId]),
});
