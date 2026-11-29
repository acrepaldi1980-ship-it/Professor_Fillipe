// Generates the narration (MP3) of every published Filipe Kids text that has none, with the free Piper voice (no per-use cost). Run: node --env-file=.env.local --import tsx scripts/kids/narrate.mts
// Text read aloud: title, the scenes, the central truth and (bedtime) the prayer. The verse text is NOT read: it comes from the Bible, not from the script.
import { PiperTtsProvider } from "../../lib/voice/providers/piper-tts";
import { piperAvailable } from "../../lib/voice/providers/piper-tts";
import { wavToMp3 } from "../../lib/radio/mp3";
import * as store from "../../lib/kids/store";
import { refQuery } from "../../lib/knowledge/reference-db";

if (!piperAvailable()) throw new Error("piper model missing: run scripts/fetch-piper.mjs");
const tts = new PiperTtsProvider();
const rows = await refQuery<{ id: string; title: string; body: { paragraphs: string[]; central_truth: string; prayer?: string }; bedtime: boolean }>(
  `select c.id, c.title, c.body, c.bedtime from kids_content c where c.status = 'published' and not exists (select 1 from kids_audio a where a.content_id = c.id) order by c.band, c.created_at`, [], process.env.KIDS_DATABASE_URL!);
console.log("to narrate:", rows.length);
let ok = 0;
for (const r of rows) {
  try {
    const parts = [r.title + ".", ...r.body.paragraphs, r.body.central_truth, ...(r.bedtime && r.body.prayer ? [r.body.prayer] : [])];
    const mp3s: Buffer[] = []; let dur = 0;
    for (const p of parts) { const piece = await wavToMp3(await tts.synthesize!(p.replace(/\s+/g, " ")), 48); mp3s.push(piece.mp3); dur += piece.duration_s; }
    await store.putAudio(r.id, Math.round(dur), Buffer.concat(mp3s));
    ok++; console.log("ok", r.title, Math.round(dur) + "s");
  } catch (e) { console.log("FAIL", r.title, String(e).slice(0, 120)); }
}
console.log("done", ok, "/", rows.length);
