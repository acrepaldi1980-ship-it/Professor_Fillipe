// One step of the nightly job: enqueue tomorrow's episodes (window 00:00–05:00 of the student's day), then write a script or voice the next pieces of one episode.
// Each call stays under ~45 s (Vercel Hobby allows 60 s); GitHub Actions calls it again until nothing is left (.github/workflows/radio.yml).
import { ttsChain } from "../voice";
import { loadContext } from "./context";
import { composeEpisode } from "./compose";
import { wavToMp3, MP3_KBPS } from "./mp3";
import { estimateEpisode } from "./cost";
import { chaptersOf, localDay, type ScriptSegment } from "./script";
import * as store from "./store";

export interface StepResult { enqueued: number; worked: string | null; status?: string; piecesDone?: number; piecesTotal?: number; error?: string }
const BUDGET_MS = Number(process.env.RADIO_STEP_MS ?? 38_000);

/** Which students still need today's episode: enabled, local time before 05:00 (or on demand), and no episode for their day yet. */
export async function enqueueDue(now = new Date(), opts: { force?: boolean } = {}): Promise<number> {
  let n = 0;
  for (const p of await store.enabledPrefs()) {
    const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: p.tz, hour: "2-digit", hourCycle: "h23" }).format(now));
    if (!opts.force && hour >= 5) continue;
    if (await store.enqueue(p.user_id, localDay(now, p.tz), p.minutes)) n++;
  }
  return n;
}

/** A voice that failed is skipped for a few minutes: with the narrator machine off, trying it for every sentence would burn the 60 s of the function. */
const downUntil = new Map<string, number>();
const REST_MS = 5 * 60_000;

async function voice(text: string): Promise<{ mp3: Buffer; duration_s: number }> {
  let last: unknown;
  for (const provider of ttsChain()) {
    if ((downUntil.get(provider.name) ?? 0) > Date.now()) continue;
    try {
      if (!provider.synthesize) continue;
      const wav = await provider.synthesize(text);
      return await wavToMp3(wav, MP3_KBPS);
    } catch (e) { last = e; downUntil.set(provider.name, Date.now() + REST_MS); }
  }
  // every voice rested or failed: forget the rests and report the last real error (the next step tries them again)
  downUntil.clear();
  throw last ?? new Error("no_voice");
}

export async function step(now = new Date(), opts: { userId?: string } = {}): Promise<StepResult> {
  const t0 = Date.now();
  const out: StepResult = { enqueued: opts.userId ? 0 : await enqueueDue(now), worked: null };
  const ep = await store.nextToWork(opts.userId);
  if (!ep) return out;
  out.worked = ep.id;
  try {
    if (ep.status === "queued" || ep.status === "scripting" || !ep.script) {
      await store.setStatus(ep.id, "scripting");
      const prefs = await store.getPrefs(ep.user_id);
      if (!prefs) { await store.setStatus(ep.id, "failed", { error: "no_prefs" }); out.status = "failed"; return out; }
      const ctx = await loadContext(prefs, new Date(ep.day + "T12:00:00Z"));
      const c = await composeEpisode(ctx, now);
      const est = estimateEpisode(ep.minutes);
      await store.saveScript(ep.id, c.title, c.segments, { llm: c.usage.llm ?? null, script_words: c.usage.words, verification: c.verification, estimated_brl: Number(est.totalBrl.toFixed(3)) });
      out.status = "voicing";
      return out;
    }
    const script = ep.script as ScriptSegment[];
    out.piecesTotal = script.length;
    let done = await store.segmentCount(ep.id);
    let voicedSeconds = 0;
    while (done < script.length && Date.now() - t0 < BUDGET_MS) {
      const piece = await voice(script[done].text);
      await store.addSegment(ep.id, done, piece.duration_s, piece.mp3);
      voicedSeconds += piece.duration_s;
      done++;
    }
    out.piecesDone = done;
    if (done >= script.length) {
      const durs = await store.segmentDurations(ep.id);
      const chapters = chaptersOf(durs.map((d) => ({ kind: script[d.idx].kind, duration_s: Number(d.duration_s) })), (await store.getPrefs(ep.user_id))?.lang);
      const audio = await store.audioOf(ep.id);
      const total = durs.reduce((a, d) => a + Number(d.duration_s), 0);
      const real = estimateEpisode(total / 60, { llmPaid: false });
      await store.markReady(ep.id, chapters, total, audio?.length ?? 0, { audio_seconds: Math.round(total), voice_seconds_last_step: Math.round(voicedSeconds), measured_brl: Number(real.totalBrl.toFixed(3)) });
      out.status = "ready";
    } else out.status = "voicing";
  } catch (e) {
    const msg = String((e as Error).message ?? e).slice(0, 200);
    // a failure is retried by the next step; after the day it stays failed and the app offers "generate now"
    await store.setStatus(ep.id, ep.status === "queued" ? "queued" : ep.status, { error: msg });
    out.error = msg;
  }
  return out;
}
