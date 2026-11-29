// Rádio do Filipe endpoints, served by the /api/v1/study/[...path] function (Vercel Hobby: 12 functions):
//   GET    /study/radio                   -> my preferences, today's episode, the last episodes, my private feed link (if any)
//   PUT    /study/radio                   -> { enabled?, minutes?, music?, version_id?, voice_commands?, tz?, lang?, name? }
//   POST   /study/radio/generate          -> asks for today's episode now (and works on it: call again until status is "ready")
//   GET    /study/radio/episode/{id}      -> meta + pieces with start times (for repeat / next / chapters)
//   GET    /study/radio/audio/{id}        -> the MP3 (Range supported)
//   POST   /study/radio/explain           -> { episodeId, piece } a deeper explanation of the piece being heard
//   POST   /study/radio/feed              -> creates (or rotates, {rotate:true}) my secret feed link;  DELETE /study/radio/feed revokes it
//   GET    /study/radio/feed/{token}      -> RSS 2.0 with iTunes and Podcasting 2.0 chapters (no login: the secret is the link);  /feed/{token}/{episodeId}.mp3 the audio
//   POST   /study/radio/tick              -> nightly job step; only with the header x-cron-secret (.github/workflows/radio.yml)
import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { errorResponse, HttpError, requireUser } from "@/lib/auth/server";
import { completeText } from "@/lib/llm/router";
import { toLang } from "@/lib/i18n/languages";
import { step } from "./pipeline";
import { localDay, EPISODE_MINUTES } from "./script";
import * as store from "./store";

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const off = () => { if (!store.radioConfigured()) throw new HttpError(503, "radio_not_configured"); };
const xmlEsc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

export async function radioGet(req: Request, rest: string[]) {
  try {
    off();
    if (rest[0] === "feed" && rest[1]) return await feedGet(req, rest[1], rest[2]);
    const { user } = await requireUser(req);
    if (rest[0] === "episode" && rest[1]) {
      const ep = await store.episodeById(rest[1]);
      if (!ep || ep.user_id !== user.id) throw new HttpError(404, "not_found");
      const times = await store.pieceTimes(ep.id);
      const pieces = (ep.script ?? []).map((s, i) => ({ idx: i, kind: s.kind, ref: s.ref ?? null, text: s.text, start_s: times[i]?.start_s ?? null }));
      return Response.json({ ...ep, script: undefined, pieces });
    }
    if (rest[0] === "audio" && rest[1]) {
      const ep = await store.episodeById(rest[1]);
      if (!ep || ep.user_id !== user.id || ep.status !== "ready") throw new HttpError(404, "not_found");
      return await audioResponse(req, ep.id);
    }
    const prefs = await store.getPrefs(user.id);
    const tz = prefs?.tz ?? "America/Sao_Paulo";
    const today = await store.episodeForDay(user.id, localDay(new Date(), tz));
    const episodes = await store.listEpisodes(user.id);
    return Response.json({ prefs, today: today ? { ...today, script: undefined } : null, episodes, minutes_options: EPISODE_MINUTES });
  } catch (e) {
    return errorResponse(e);
  }
}

const putBody = z.object({
  enabled: z.boolean().optional(), minutes: z.union([z.literal(5), z.literal(10), z.literal(15)]).optional(), music: z.boolean().optional(),
  version_id: z.string().max(40).optional(), voice_commands: z.boolean().optional(), tz: z.string().max(60).optional(), lang: z.string().max(8).optional(), name: z.string().max(40).optional(),
});
export async function radioPut(req: Request) {
  try {
    off();
    const { user } = await requireUser(req);
    const b = putBody.parse(await req.json());
    const prefs = await store.savePrefs({ user_id: user.id, ...b, lang: b.lang ? toLang(b.lang) : undefined });
    return Response.json({ prefs });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function radioPost(req: Request, rest: string[]) {
  try {
    off();
    if (rest[0] === "tick") return await tick(req);
    const { user } = await requireUser(req);
    if (rest[0] === "generate") {
      const prefs = (await store.getPrefs(user.id)) ?? (await store.savePrefs({ user_id: user.id }));
      const day = localDay(new Date(), prefs.tz);
      await store.enqueue(user.id, day, prefs.minutes);
      const r = await step(new Date(), { userId: user.id });
      const ep = await store.episodeForDay(user.id, day);
      return Response.json({ status: ep?.status ?? "queued", error: ep?.error ?? null, progress: { done: r.piecesDone ?? null, total: r.piecesTotal ?? null }, episodeId: ep?.id ?? null });
    }
    if (rest[0] === "explain") {
      const b = z.object({ episodeId: z.string().uuid(), piece: z.number().int().min(0) }).parse(await req.json());
      const ep = await store.episodeById(b.episodeId);
      if (!ep || ep.user_id !== user.id || !ep.script?.[b.piece]) throw new HttpError(404, "not_found");
      const prefs = await store.getPrefs(user.id);
      const lang = toLang(prefs?.lang);
      const around = ep.script.slice(Math.max(0, b.piece - 1), b.piece + 2).map((s) => s.text).join(" ");
      const r = await completeText(
        `Você é o Professor Filipe. Explique melhor, em até 90 palavras, em frases curtas e voz de rádio (sem listas nem markdown), apenas o que o TRECHO diz, com outras palavras e um exemplo do dia a dia. Não invente versículo, citação nem fatos. Responda em ${lang}. Termine com uma pergunta curta.`,
        `TRECHO: ${around}`, { maxTokens: 400, temperature: 0.3 },
      );
      return Response.json({ text: String(r.text ?? "").trim() });
    }
    if (rest[0] === "feed") {
      const b = z.object({ rotate: z.boolean().optional() }).parse(await req.json().catch(() => ({})));
      const token = await store.feedToken(user.id, b.rotate);
      return Response.json({ url: `${new URL(req.url).origin}/api/v1/study/radio/feed/${token}` });
    }
    throw new HttpError(404, "not_found");
  } catch (e) {
    return errorResponse(e);
  }
}

export async function radioDelete(req: Request, rest: string[]) {
  try {
    off();
    const { user } = await requireUser(req);
    if (rest[0] === "feed") { await store.revokeFeed(user.id); return Response.json({ ok: true }); }
    if (rest[0] === "all") { await store.deleteAllOf(user.id); return Response.json({ ok: true }); }
    throw new HttpError(404, "not_found");
  } catch (e) {
    return errorResponse(e);
  }
}

async function tick(req: Request) {
  const want = process.env.CRON_SECRET ?? "";
  if (!want || !same(req.headers.get("x-cron-secret") ?? "", want)) throw new HttpError(401, "unauthorized");
  await store.pruneOld().catch(() => undefined);
  return Response.json(await step(new Date()));
}

/** MP3 with HTTP Range (players and podcast apps seek and resume with it). */
async function audioResponse(req: Request, episodeId: string) {
  const audio = await store.audioOf(episodeId);
  if (!audio) throw new HttpError(404, "not_found");
  const headers: Record<string, string> = { "Content-Type": "audio/mpeg", "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3600" };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (m) {
    const start = m[1] ? Number(m[1]) : Math.max(0, audio.length - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), audio.length - 1) : audio.length - 1;
    if (start > end || start >= audio.length) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${audio.length}` } });
    return new Response(new Uint8Array(audio.subarray(start, end + 1)), { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${audio.length}`, "Content-Length": String(end - start + 1) } });
  }
  return new Response(new Uint8Array(audio), { headers: { ...headers, "Content-Length": String(audio.length) } });
}

async function feedGet(req: Request, token: string, file?: string) {
  const userId = await store.feedOwner(token);
  if (!userId) throw new HttpError(404, "not_found");
  const origin = new URL(req.url).origin;
  if (file?.endsWith(".json")) return await feedChapters(token, file.replace(/\.json$/, ""));
  if (file) {
    const ep = await store.episodeById(file.replace(/\.mp3$/, ""));
    if (!ep || ep.user_id !== userId || ep.status !== "ready") throw new HttpError(404, "not_found");
    return await audioResponse(req, ep.id);
  }
  const prefs = await store.getPrefs(userId);
  const lang = toLang(prefs?.lang);
  const eps = (await store.listEpisodes(userId, 14)).filter((e) => e.status === "ready");
  const base = `${origin}/api/v1/study/radio/feed/${token}`;
  const secs = (n: number) => { const s = Math.round(n); return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
  const items = eps.map((e) => `    <item>
      <title>${xmlEsc(e.title ?? e.day)} (${e.day})</title>
      <guid isPermaLink="false">${e.id}</guid>
      <pubDate>${new Date(e.ready_at ?? e.day).toUTCString()}</pubDate>
      <description>${xmlEsc(`Rádio do Filipe, ${e.day}`)}</description>
      <enclosure url="${base}/${e.id}.mp3" length="${e.bytes ?? 0}" type="audio/mpeg"/>
      <itunes:duration>${secs(Number(e.duration_s ?? 0))}</itunes:duration>
      <podcast:chapters url="${base}/${e.id}.json" type="application/json+chapters"/>
    </item>`).join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:podcast="https://podcastindex.org/namespace/1.0">
  <channel>
    <title>Rádio do Filipe</title>
    <link>${origin}</link>
    <language>${lang}</language>
    <description>Seu episódio diário de estudo bíblico com o Professor Filipe. Feed privado: não compartilhe este link.</description>
    <itunes:author>Professor Filipe</itunes:author>
    <itunes:explicit>false</itunes:explicit>
    <itunes:block>Yes</itunes:block>
    <podcast:locked>yes</podcast:locked>
${items}
  </channel>
</rss>`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "private, max-age=300", "X-Robots-Tag": "noindex, nofollow" } });
}

/** Podcasting 2.0 chapters file of one episode: /feed/{token}/{episodeId}.json */
export async function feedChapters(token: string, episodeId: string) {
  const userId = await store.feedOwner(token);
  const ep = userId ? await store.episodeById(episodeId) : null;
  if (!ep || ep.user_id !== userId) throw new HttpError(404, "not_found");
  return Response.json({ version: "1.2.0", chapters: (ep.chapters ?? []).map((c) => ({ startTime: c.start_s, title: c.title })) }, { headers: { "Content-Type": "application/json+chapters" } });
}
