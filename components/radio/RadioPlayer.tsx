"use client";

// Player of the Rádio do Filipe: plays the episode in the background and with the screen locked (Media Session), speed 0.8x–2x, ±15 s, resume where it stopped,
// chapters, repeat / explain / next / save by button or by voice, and offline use (the service worker keeps what was fetched).
import { useCallback, useEffect, useRef, useState } from "react";
import { addNote, explainRadio, fetchRadioAudio, getRadioEpisode, transcribeAudio, type RadioPiece } from "@/lib/api-client";
import { t } from "@/lib/i18n";
import { getPlatform } from "@/lib/platform";
import { speakText } from "@/lib/voice/client-speak";
import { matchRadioCommand } from "@/lib/radio/commands";

const RATES = [0.8, 1, 1.25, 1.5, 1.75, 2];
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const posKey = (id: string) => `radio:pos:${id}`;

export function RadioPlayer({ episodeId, title, voiceCommands }: { episodeId: string; title: string; voiceCommands: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [pieces, setPieces] = useState<RadioPiece[]>([]);
  const [chapters, setChapters] = useState<{ title: string; start_s: number }[]>([]);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [dur, setDur] = useState(0);
  const [rate, setRate] = useState(1);
  const [error, setError] = useState(false);
  const [listening, setListening] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const restored = useRef(false);
  const platform = getPlatform();

  // load audio and pieces; the blob is played from an object URL
  useEffect(() => {
    let url: string | null = null, live = true;
    setError(false); setSrc(null); restored.current = false;
    void Promise.all([fetchRadioAudio(episodeId), getRadioEpisode(episodeId)]).then(([blob, meta]) => {
      if (!live) return;
      url = URL.createObjectURL(blob);
      setSrc(url); setPieces(meta.pieces); setChapters((meta.chapters ?? []).map((c) => ({ title: c.title, start_s: c.start_s })));
    }).catch(() => live && setError(true));
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [episodeId]);

  const current = useCallback((time = audio.current?.currentTime ?? 0) => {
    let idx = 0;
    for (const p of pieces) if (p.start_s !== null && p.start_s <= time + 0.05) idx = p.idx;
    return idx;
  }, [pieces]);
  const seek = useCallback((s: number) => { const a = audio.current; if (a) a.currentTime = Math.max(0, Math.min(s, a.duration || s)); }, []);
  const toggle = useCallback(() => { const a = audio.current; if (!a) return; if (a.paused) void a.play(); else a.pause(); }, []);
  const skip = useCallback((d: number) => seek((audio.current?.currentTime ?? 0) + d), [seek]);
  const pieceStart = useCallback((i: number) => pieces[Math.max(0, Math.min(i, pieces.length - 1))]?.start_s ?? 0, [pieces]);

  // voice commands: repeat, explain better, next, save, pause, continue
  const run = useCallback(async (cmd: ReturnType<typeof matchRadioCommand>) => {
    const i = current();
    if (cmd === "repeat") seek(pieceStart(i));
    else if (cmd === "next") seek(pieceStart(i + 1));
    else if (cmd === "back") seek(pieceStart(i - 1));
    else if (cmd === "pause") audio.current?.pause();
    else if (cmd === "play") void audio.current?.play();
    else if (cmd === "save") {
      const text = pieces[i]?.text ?? "";
      if (text) { await addNote(`${t("radio.title")}: ${title}`, text).then(() => setNote(t("radio.saved"))).catch(() => setNote(t("radio.save.error"))); }
    } else if (cmd === "explain") {
      audio.current?.pause();
      setNote(t("radio.explaining"));
      try {
        const r = await explainRadio(episodeId, i);
        setNote(r.text);
        await speakText(r.text);
        void audio.current?.play();
      } catch { setNote(t("radio.explain.error")); }
    } else setNote(t("radio.command.unknown"));
  }, [current, episodeId, pieceStart, pieces, seek, title]);

  const listen = useCallback(async () => {
    if (listening || !platform.microphone.isSupported()) return;
    const wasPlaying = !!audio.current && !audio.current.paused;
    audio.current?.pause();
    setListening(true); setNote(t("radio.listening"));
    try {
      await platform.microphone.start();
      await new Promise((r) => setTimeout(r, 3500));
      const blob = await platform.microphone.stop();
      const { text } = await transcribeAudio(blob);
      const cmd = matchRadioCommand(text);
      if (cmd === "play" || cmd === "pause") { setNote(null); await run(cmd); }
      else { if (wasPlaying && cmd !== "explain") void audio.current?.play(); await run(cmd); }
    } catch { setNote(t("radio.command.error")); if (wasPlaying) void audio.current?.play(); }
    setListening(false);
  }, [listening, platform.microphone, run]);

  // Media Session: lock screen, headset and car buttons
  useEffect(() => {
    const ms = platform.mediaSession;
    if (!ms.isSupported()) return;
    ms.setMetadata({ title, artist: t("radio.title"), album: "Professor Filipe", artwork: [{ src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }] });
    ms.setHandler("play", () => void audio.current?.play());
    ms.setHandler("pause", () => audio.current?.pause());
    ms.setHandler("seekbackward", (d) => skip(-(d.seekOffset ?? 15)));
    ms.setHandler("seekforward", (d) => skip(d.seekOffset ?? 15));
    ms.setHandler("previoustrack", () => seek(pieceStart(current() - 1)));
    ms.setHandler("nexttrack", () => seek(pieceStart(current() + 1)));
    ms.setHandler("seekto", (d) => { if (d.seekTime !== undefined) seek(d.seekTime); });
    return () => { for (const a of ["play", "pause", "seekbackward", "seekforward", "previoustrack", "nexttrack", "seekto"] as const) ms.setHandler(a, null); ms.setPlaybackState("none"); };
  }, [platform.mediaSession, title, skip, seek, current, pieceStart]);

  // resume where it stopped
  const onLoaded = async () => {
    const a = audio.current; if (!a) return;
    setDur(a.duration);
    const saved = await platform.store.get<number>(posKey(episodeId));
    if (saved && saved > 3 && saved < a.duration - 5 && !restored.current) a.currentTime = saved;
    restored.current = true;
  };
  const lastSave = useRef(0);
  const onTime = () => {
    const a = audio.current; if (!a) return;
    setPos(a.currentTime);
    platform.mediaSession.setPosition({ duration: a.duration, position: a.currentTime, playbackRate: a.playbackRate });
    if (Date.now() - lastSave.current > 4000) { lastSave.current = Date.now(); void platform.store.set(posKey(episodeId), a.currentTime); }
  };
  useEffect(() => { if (audio.current) audio.current.playbackRate = rate; }, [rate, src]);

  if (error) return <p role="alert" className="text-danger-ink">{t("radio.error")}</p>;
  if (!src) return <p className="text-muted">{t("common.loading")}</p>;
  const btn = "min-h-12 min-w-12 rounded-control border border-line bg-surface px-3 text-base font-semibold";
  return (
    <section className="flex flex-col gap-3 rounded-control border border-line bg-surface p-3" data-testid="radio-player" aria-label={t("radio.player")}>
      <audio ref={audio} src={src} preload="auto" onLoadedMetadata={() => void onLoaded()} onTimeUpdate={onTime}
        onPlay={() => { setPlaying(true); platform.mediaSession.setPlaybackState("playing"); }} onPause={() => { setPlaying(false); platform.mediaSession.setPlaybackState("paused"); }}
        onEnded={() => void platform.store.remove(posKey(episodeId))} />
      <h2 className="text-lg">{title}</h2>
      <input type="range" min={0} max={Math.max(1, dur)} step={1} value={pos} onChange={(e) => seek(Number(e.target.value))} aria-label={t("radio.seek")} className="w-full" />
      <p className="flex justify-between text-sm text-muted"><span>{fmt(pos)}</span><span>{fmt(dur)}</span></p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <button type="button" className={btn} onClick={() => skip(-15)} aria-label={t("radio.back15")}>−15</button>
        <button type="button" className={`${btn} bg-primary text-primary-ink`} onClick={toggle} aria-label={playing ? t("radio.pause") : t("radio.play")} data-testid="radio-toggle">{playing ? "❚❚" : "▶"}</button>
        <button type="button" className={btn} onClick={() => skip(15)} aria-label={t("radio.fwd15")}>+15</button>
        <select value={rate} onChange={(e) => setRate(Number(e.target.value))} aria-label={t("radio.speed")} className={btn}>{RATES.map((r) => <option key={r} value={r}>{r}×</option>)}</select>
      </div>
      <div className="flex flex-wrap justify-center gap-2 text-sm">
        <button type="button" className={btn} onClick={() => void run("repeat")}>{t("radio.cmd.repeat")}</button>
        <button type="button" className={btn} onClick={() => void run("explain")}>{t("radio.cmd.explain")}</button>
        <button type="button" className={btn} onClick={() => void run("next")}>{t("radio.cmd.next")}</button>
        <button type="button" className={btn} onClick={() => void run("save")}>{t("radio.cmd.save")}</button>
        {voiceCommands && platform.microphone.isSupported() && <button type="button" className={`${btn} ${listening ? "border-primary" : ""}`} onClick={() => void listen()} aria-pressed={listening} data-testid="radio-voice">{listening ? t("radio.listening") : t("radio.cmd.voice")}</button>}
      </div>
      {note && <p className="rounded-control bg-bg p-2 text-sm" aria-live="polite" data-testid="radio-note">{note}</p>}
      {chapters.length > 0 && (
        <nav aria-label={t("radio.chapters")}>
          <ul className="flex flex-wrap gap-2">{chapters.map((c) => <li key={c.title + c.start_s}><button type="button" className="min-h-10 rounded-control border border-line px-3 text-sm" onClick={() => { seek(c.start_s); void audio.current?.play(); }}>{c.title} · {fmt(c.start_s)}</button></li>)}</ul>
        </nav>
      )}
    </section>
  );
}
