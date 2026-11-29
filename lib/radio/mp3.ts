// WAV (16-bit mono) → MP3 in pure JavaScript, so the episode can be built inside a serverless function (no ffmpeg). Pieces encoded with the same settings can simply be joined.
import { readWav } from "../voice/providers/remote-tts";

// the package is ESM-only (its CommonJS build exposes nothing), so it is loaded with a dynamic import, which picks the ESM build in every runtime
let Encoder: (typeof import("@breezystack/lamejs"))["Mp3Encoder"] | null = null;
async function encoderClass() { if (!Encoder) Encoder = (await import("@breezystack/lamejs")).Mp3Encoder; return Encoder; }
export const MP3_KBPS = 48;
export interface Mp3Piece { mp3: Buffer; duration_s: number }

export async function wavToMp3(wav: ArrayBuffer, kbps = MP3_KBPS): Promise<Mp3Piece> {
  const { samples, sampleRate } = readWav(wav);
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) pcm[i] = Math.max(-1, Math.min(1, samples[i])) * 32767;
  const enc = new (await encoderClass())(1, sampleRate, kbps);
  const chunks: Buffer[] = [];
  for (let i = 0; i < pcm.length; i += 1152 * 10) {
    const out = enc.encodeBuffer(pcm.subarray(i, i + 1152 * 10));
    if (out.length) chunks.push(Buffer.from(out));
  }
  const tail = enc.flush();
  if (tail.length) chunks.push(Buffer.from(tail));
  return { mp3: Buffer.concat(chunks), duration_s: samples.length / sampleRate };
}
