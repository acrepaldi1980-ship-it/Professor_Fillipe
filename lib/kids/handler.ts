// Filipe Kids endpoints (served by /api/v1/study/[...path]); all return 404 until KIDS_ENABLED=on (docs/KIDS_COMPLIANCE.md).
//  Guardian (adult, logged in):  GET kids · POST kids/setup {pin, consent, version} · POST kids/profiles {nickname, band, pin} · DELETE kids/profiles/{id} {pin}
//     PUT kids/settings {pin, daily_limit_min} · POST kids/unlock {pin, profileId} · POST kids/exit {pin} · GET kids/report/{profileId} · DELETE kids/all {pin}
//  Child (adult login + header X-Kids-Token):  GET kids/home · GET kids/content/{id} · GET kids/audio/{id} · POST kids/progress
//  Admin / reviewers:  GET kids/admin · POST kids/admin/generate · PUT kids/admin/content/{id} · POST kids/admin/approve · POST kids/admin/publish
import { z } from "zod";
import { errorResponse, HttpError, requireAdmin, requireReviewer, requireUser } from "@/lib/auth/server";
import { requireFeature } from "@/lib/entitlements/guard";
import { toLang } from "@/lib/i18n/languages";
import { generateDraft } from "./generate";
import { afterFailure, checkPin, hashPin, readKidToken, signKidToken, validPin } from "./pin";
import { BANDS, KidsBody, safetyIssues, type Band } from "./schema";
import * as store from "./store";

export const CONSENT_VERSION = "2026-11-29.1";
const MAX_PROFILES = 4;
/** Child and guardian calls need the area to be on for this account (everybody, or a tester); the production line for admins only needs the database. */
const on = (userId?: string) => { if (userId ? !store.kidsAllowed(userId) : !store.kidsEnabled()) throw new HttpError(404, "not_found"); };
const dbOn = () => { if (!store.kidsConfigured()) throw new HttpError(404, "not_found"); };
const dayIn = (tz: string, d = new Date()) => { try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d); } catch { return d.toISOString().slice(0, 10); } };

async function guardianAuth(req: Request) {
  const ctx = await requireUser(req);
  on(ctx.user.id);
  // testers do not need the Family plan; everybody else does
  if (!store.isKidsTester(ctx.user.id)) await requireFeature(ctx.db, ctx.user.id, "kids");
  return ctx;
}
/** Checks the guardian's PIN with the lock rules; counts wrong tries. */
async function pinOk(userId: string, pin: unknown): Promise<store.Guardian> {
  const g = await store.getGuardian(userId);
  if (!g) throw new HttpError(409, "no_guardian_setup");
  if (g.locked_until && new Date(g.locked_until).getTime() > Date.now()) throw new HttpError(429, "pin_locked", { until: g.locked_until });
  if (typeof pin !== "string" || !checkPin(pin, g.pin_salt, g.pin_hash)) {
    const s = afterFailure(g.failed);
    await store.setPinState(userId, s.failed, s.lockedUntil);
    throw new HttpError(s.lockedUntil ? 429 : 403, s.lockedUntil ? "pin_locked" : "wrong_pin", s.lockedUntil ? { until: s.lockedUntil.toISOString() } : {});
  }
  if (g.failed) await store.setPinState(userId, 0, null);
  return g;
}
/** The child's session: the adult's login AND a signed Kids token of that adult. */
async function kidAuth(req: Request) {
  const ctx = await requireUser(req);
  on(ctx.user.id);
  const t = readKidToken(req.headers.get("x-kids-token") ?? "");
  if (!t || t.guardianId !== ctx.user.id) throw new HttpError(401, "kids_locked");
  const profile = await store.getProfile(t.profileId);
  if (!profile || profile.guardian_id !== ctx.user.id) throw new HttpError(401, "kids_locked");
  const g = await store.getGuardian(ctx.user.id);
  if (!g) throw new HttpError(401, "kids_locked");
  return { ...ctx, profile, guardian: g };
}
async function timeLeft(g: store.Guardian, guardianId: string) {
  const ids = (await store.listProfiles(guardianId)).map((p) => p.id);
  const used = ids.length ? await store.minutesToday(ids, dayIn(g.tz)) : 0;
  return Math.max(0, g.daily_limit_min - used);
}
const publicProfile = (p: store.Profile) => ({ id: p.id, nickname: p.nickname, age_band: p.age_band });

export async function kidsGet(req: Request, rest: string[]) {
  try {
    if (rest[0] === "status") {
      // "enabled" is true for everybody once Kids is on, and already for the testers before that
      const u = await requireUser(req).then((c) => c.user.id).catch(() => null);
      return Response.json({ enabled: u ? store.kidsAllowed(u) : store.kidsEnabled() });
    }
    if (rest[0] === "home") {
      const k = await kidAuth(req);
      const lang = toLang(new URL(req.url).searchParams.get("lang"));
      const [list, left] = await Promise.all([store.publishedList(k.profile.age_band, lang, store.isKidsTester(k.user.id)), timeLeft(k.guardian, k.user.id)]);
      return Response.json({ profile: publicProfile(k.profile), minutes_left: Math.round(left), stories: list.filter((c) => c.kind === "story" && !c.bedtime), lessons: list.filter((c) => c.kind === "lesson"), bedtime: list.filter((c) => c.bedtime) });
    }
    if (rest[0] === "content" && rest[1]) {
      const k = await kidAuth(req);
      const c = await store.publishedOne(rest[1], k.profile.age_band, store.isKidsTester(k.user.id));
      if (!c) throw new HttpError(404, "not_found");
      return Response.json({ id: c.id, kind: c.kind, title: c.title, bedtime: c.bedtime, review_status: c.status, body: { ...c.body, dinner_question: undefined, adaptation_note: undefined } });
    }
    if (rest[0] === "audio" && rest[1]) {
      const k = await kidAuth(req);
      if (!(await store.publishedOne(rest[1], k.profile.age_band, store.isKidsTester(k.user.id)))) throw new HttpError(404, "not_found");
      const a = await store.audioOf(rest[1]);
      if (!a) throw new HttpError(404, "no_audio");
      return new Response(new Uint8Array(a), { headers: { "Content-Type": "audio/mpeg", "Content-Length": String(a.length), "Cache-Control": "private, max-age=86400" } });
    }
    if (rest[0] === "admin") { await requireReviewer(req); dbOn(); return Response.json({ items: (await store.adminList(new URL(req.url).searchParams.get("status") ?? undefined)).map((c) => ({ ...c, issues: safetyIssues(c.band, c.title, c.body) })) }); }
    const { user } = await guardianAuth(req);
    if (rest[0] === "report" && rest[1]) {
      const p = await store.getProfile(rest[1]);
      if (!p || p.guardian_id !== user.id) throw new HttpError(404, "not_found");
      return Response.json({ profile: publicProfile(p), ...(await store.report(p.id)) });
    }
    const g = await store.getGuardian(user.id);
    return Response.json({ enabled: true, consent_version: CONSENT_VERSION, guardian: g ? { daily_limit_min: g.daily_limit_min, locked_until: g.locked_until } : null, profiles: g ? (await store.listProfiles(user.id)).map(publicProfile) : [], max_profiles: MAX_PROFILES });
  } catch (e) { return errorResponse(e); }
}

export async function kidsPost(req: Request, rest: string[]) {
  try {
    if (rest[0] === "progress") {
      const k = await kidAuth(req);
      const b = z.object({ contentId: z.string().uuid().nullable(), seconds: z.number().min(0).max(1800), completed: z.boolean().optional(), verse: z.string().max(20).optional() }).parse(await req.json());
      const left = await timeLeft(k.guardian, k.user.id);
      await store.logActivity(k.profile.id, b.contentId, dayIn(k.guardian.tz), b.seconds, !!b.completed);
      if (b.verse && /^[1-3A-Z]{3}\.\d+\.\d+(-\d+)?$/.test(b.verse)) await store.learnVerse(k.profile.id, b.verse);
      if (Math.random() < 0.02) await store.pruneActivity().catch(() => undefined);
      return Response.json({ minutes_left: Math.max(0, Math.round(left - b.seconds / 60)) });
    }
    if (rest[0] === "admin") return await adminPost(req, rest.slice(1));
    const { user } = await guardianAuth(req);
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    if (rest[0] === "setup") {
      const b = z.object({ pin: z.string(), consent: z.literal(true), version: z.literal(CONSENT_VERSION), tz: z.string().max(60).optional() }).parse(body);
      if (!validPin(b.pin)) throw new HttpError(422, "weak_pin");
      const h = hashPin(b.pin);
      await store.createGuardian(user.id, h.hash, h.salt, b.version, b.tz ?? "America/Sao_Paulo");
      return Response.json({ ok: true });
    }
    if (rest[0] === "profiles") {
      const b = z.object({ nickname: z.string().trim().min(1).max(20), band: z.enum(BANDS), pin: z.string() }).parse(body);
      await pinOk(user.id, b.pin);
      if ((await store.listProfiles(user.id)).length >= MAX_PROFILES) throw new HttpError(409, "profile_limit");
      return Response.json({ profile: publicProfile(await store.addProfile(user.id, b.nickname, b.band)) });
    }
    if (rest[0] === "settings") {
      const b = z.object({ pin: z.string(), daily_limit_min: z.number().int().min(5).max(240) }).parse(body);
      await pinOk(user.id, b.pin);
      await store.setLimit(user.id, b.daily_limit_min);
      return Response.json({ ok: true });
    }
    if (rest[0] === "unlock") {
      const b = z.object({ pin: z.string(), profileId: z.string().uuid() }).parse(body);
      const g = await pinOk(user.id, b.pin);
      const p = await store.getProfile(b.profileId);
      if (!p || p.guardian_id !== user.id) throw new HttpError(404, "not_found");
      return Response.json({ token: signKidToken(user.id, p.id), profile: publicProfile(p), minutes_left: Math.round(await timeLeft(g, user.id)) });
    }
    if (rest[0] === "exit") { await pinOk(user.id, body.pin); return Response.json({ ok: true }); }
    throw new HttpError(404, "not_found");
  } catch (e) { return errorResponse(e); }
}

export async function kidsDelete(req: Request, rest: string[]) {
  try {
    const { user } = await guardianAuth(req);
    const body = (await req.json().catch(() => ({}))) as { pin?: string };
    await pinOk(user.id, body.pin);
    if (rest[0] === "profiles" && rest[1]) { await store.deleteProfile(user.id, rest[1]); return Response.json({ ok: true }); }
    if (rest[0] === "all") { await store.deleteGuardian(user.id); return Response.json({ ok: true }); }
    throw new HttpError(404, "not_found");
  } catch (e) { return errorResponse(e); }
}

export async function kidsPut(req: Request, rest: string[]) {
  try {
    dbOn();
    if (rest[0] === "admin" && rest[1] === "content" && rest[2]) {
      await requireAdmin(req);
      const b = z.object({ title: z.string().min(3).max(90), body: KidsBody }).parse(await req.json());
      await store.updateContent(rest[2], b.title, b.body);
      return Response.json({ ok: true, issues: [] });
    }
    throw new HttpError(404, "not_found");
  } catch (e) { return errorResponse(e); }
}

/** Admin and reviewers: the production line. Two different humans must approve; the second approval makes it "reviewed"; only then can it be published. */
async function adminPost(req: Request, rest: string[]) {
  dbOn();
  if (rest[0] === "generate") {
    await requireAdmin(req);
    const b = z.object({ band: z.enum(BANDS), kind: z.enum(["story", "lesson"]), topic: z.string().min(3).max(80), ref: z.string().max(40), lang: z.string().optional(), bedtime: z.boolean().optional() }).parse(await req.json());
    const d = await generateDraft({ ...b, band: b.band as Band });
    const id = await store.insertDraft({ kind: b.kind, band: b.band, lang: toLang(b.lang), slug: d.slug, title: d.title, body: d.body, bedtime: !!b.bedtime });
    return Response.json({ id, title: d.title, issues: d.issues });
  }
  if (rest[0] === "approve") {
    const b = z.object({ id: z.string().uuid(), role: z.enum(["educator", "theology"]) }).parse(await req.json());
    const ctx = b.role === "educator" ? await requireAdmin(req) : await requireReviewer(req);
    const c = await store.adminOne(b.id);
    if (!c || c.status === "published") throw new HttpError(404, "not_found");
    const issues = safetyIssues(c.band, c.title, c.body);
    if (issues.length) throw new HttpError(422, "safety_issues", { issues });
    const other = b.role === "educator" ? c.theology_by : c.educator_by;
    if (other && other === ctx.user.id) throw new HttpError(409, "same_person");
    await store.approve(b.id, b.role, ctx.user.id);
    const after = await store.adminOne(b.id);
    if (after?.educator_by && after.theology_by && after.educator_by !== after.theology_by) await store.setStatus(b.id, "reviewed");
    return Response.json({ ok: true, status: (await store.adminOne(b.id))?.status });
  }
  if (rest[0] === "publish") {
    await requireAdmin(req);
    const b = z.object({ id: z.string().uuid() }).parse(await req.json());
    const c = await store.adminOne(b.id);
    if (!c || c.status !== "reviewed" || !c.educator_by || !c.theology_by || c.educator_by === c.theology_by) throw new HttpError(409, "needs_two_approvals");
    await store.setStatus(b.id, "published");
    return Response.json({ ok: true });
  }
  throw new HttpError(404, "not_found");
}
