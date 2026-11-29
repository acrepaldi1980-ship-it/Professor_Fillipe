"use client";

// The Filipe Kids story: one picture per scene that the child can touch and hear, the text read aloud with the words lighting up, a little game of "find the friends",
// a choice, a verse to play like a xylophone, a sticker for the album and a celebration. Bedtime stories are dark, slow, with a lullaby, and the screen goes out by itself.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Art } from "@/components/kids/art";
import { MemoryGame, memoryPieces, OrderGame } from "@/components/kids/Games";
import { friendsOf, Scene } from "@/components/kids/Scene";
import { getBibleVerses, kidsAudio, kidsProgress, type KidsBody } from "@/lib/api-client";
import { LANG_INFO } from "@/lib/kids/lang";
import { composeScene, SceneSpec, type SceneT } from "@/lib/kids/scene";
import { addSticker } from "@/lib/kids/stickers";
import { defaultBibleVersion, getLanguage, t } from "@/lib/i18n";
import { formatRefPt } from "@/lib/knowledge/refs-parser";
import { getPlatform } from "@/lib/platform";

export interface PlayerItem { id: string; title: string; bedtime: boolean; body: KidsBody & { scenes?: unknown[] }; audio: boolean; review?: string }
const big = "min-h-16 w-full rounded-2xl border-2 border-line bg-surface px-4 py-3 text-left text-xl font-semibold";
const cta = "min-h-16 rounded-2xl bg-primary px-6 text-xl font-bold text-primary-ink shadow-lg active:scale-95";

function Confetti() {
  const bits = useMemo(() => Array.from({ length: 28 }, (_, i) => ({ left: (i * 37) % 100, delay: (i % 7) * 0.18, color: ["#ff6b6b", "#ffd54a", "#69db7c", "#4dabf7", "#b57bff", "#ff9f43"][i % 6], size: 8 + (i % 4) * 3 })), []);
  return <div aria-hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden">{bits.map((b, i) => <span key={i} className="absolute top-0 rounded-sm" style={{ left: `${b.left}%`, width: b.size, height: b.size * 1.5, background: b.color, animation: `kz-confetti 3.2s ${b.delay}s ease-in forwards` }} />)}</div>;
}

export function StoryPlayer({ it, token, band, onClose }: { it: PlayerItem; token: string; band: "3-5" | "6-8" | "9-11"; onClose(): void }) {
  const b = it.body;
  const lang = getLanguage();
  const platform = getPlatform();
  const snd = platform.kidsSound;
  const calm = it.bedtime;
  const scenes: SceneT[] = useMemo(() => b.paragraphs.map((p, i) => { const given = SceneSpec.safeParse(b.scenes?.[i]); return given.success ? given.data : composeScene(p, { bedtime: it.bedtime, band }); }), [b.paragraphs, b.scenes, it.bedtime, band]);
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<"read" | "choice" | "verse" | "game" | "end" | "activity" | "sleep">("read");
  const [found, setFound] = useState<Set<number>>(new Set());
  const [reply, setReply] = useState<string | null>(null);
  const [verseText, setVerseText] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [hi, setHi] = useState(-1);
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(snd.isMuted());
  const [confetti, setConfetti] = useState(false);
  const [noVoice, setNoVoice] = useState(false);
  const [lit, setLit] = useState<Set<number>>(new Set());
  const started = useRef(Date.now());
  const sent = useRef(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  // music of the story: lively, or a lullaby at bedtime
  useEffect(() => { snd.unlock(); snd.startMusic(calm ? "lullaby" : "play"); return () => snd.stopAll(); }, [snd, calm]);
  useEffect(() => {
    let url: string | null = null, live = true;
    if (it.audio) void kidsAudio(token, it.id).then((blob) => { if (blob && live) { url = URL.createObjectURL(blob); setAudioUrl(url); } });
    void getBibleVerses(defaultBibleVersion(), b.verse_ref).then((r) => live && setVerseText(r.verses.map((v) => v.text).join(" "))).catch(() => undefined);
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [it.id, it.audio, token, b.verse_ref]);

  const flush = useCallback((completed = false, verse?: string) => {
    const s = Math.round((Date.now() - started.current) / 1000) - sent.current; sent.current += s;
    void kidsProgress(token, { contentId: it.id, seconds: s, completed, verse }).catch(() => undefined);
  }, [token, it.id]);
  useEffect(() => { const id = setInterval(() => flush(), 30_000); return () => { clearInterval(id); flush(); }; }, [flush]);

  const stopSpeech = useCallback(() => { platform.speech.cancel(); if (timer.current) clearInterval(timer.current); timer.current = null; setSpeaking(false); setHi(-1); }, [platform.speech]);
  useEffect(() => () => stopSpeech(), [stopSpeech]);
  useEffect(() => { stopSpeech(); setFound(new Set()); }, [i, stopSpeech]);

  const words = b.paragraphs[i]?.split(/\s+/) ?? [];
  // the voice of the device reads the scene; the words light up at the pace of the speech
  const listen = useCallback(async () => {
    if (speaking) return stopSpeech();
    snd.unlock(); platform.speech.unlock(); platform.speech.setLanguage?.(LANG_INFO[lang]);
    setNoVoice(false);
    if (!platform.speech.isSupported()) { setNoVoice(true); return; }
    setSpeaking(true);
    // if the device never starts speaking (no voice, sound off), say so instead of leaving the child with a button that does nothing
    let started = false;
    const guard = setTimeout(() => { if (!started) { platform.speech.cancel(); if (timer.current) clearInterval(timer.current); timer.current = null; setSpeaking(false); setHi(-1); setNoVoice(true); } }, 3500);
    const rate = calm ? 0.8 : band === "3-5" ? 0.82 : 0.9;
    const per = 60_000 / (155 * rate); let k = 0; setHi(0);
    timer.current = setInterval(() => { k++; setHi(Math.min(k, words.length - 1)); }, per);
    await platform.speech.speak(b.paragraphs[i], { rate, pitch: calm ? 0.9 : 1.05, anyVoice: true, onStart: () => { started = true; } }).catch(() => undefined);
    clearTimeout(guard);
    stopSpeech();
  }, [speaking, stopSpeech, snd, platform.speech, lang, calm, band, words.length, b.paragraphs, i]);

  const friends = friendsOf(scenes[i]);
  const onTapItem = useCallback((idx: number) => setFound((f) => { const n = new Set(f).add(idx); if (n.size === friends.length && f.size !== n.size && friends.length > 0) setTimeout(() => snd.play("tada"), 250); return n; }), [friends.length, snd]);

  const next = () => { snd.play("whoosh"); if (i < b.paragraphs.length - 1) setI(i + 1); else setPhase(b.choices.length ? "choice" : "verse"); };
  const back = () => { snd.play("whoosh"); if (i > 0) setI(i - 1); };
  const toggleMute = () => { snd.setMuted(!muted); setMuted(!muted); if (muted) snd.startMusic(calm ? "lullaby" : "play"); };
  const finish = async () => {
    flush(true, b.verse_ref);
    const art = scenes.flatMap((s) => s.items).find((x) => ["sheep", "ark", "whale", "lion", "dove", "rabbit", "boat", "fish", "bird", "elephant", "giraffe", "manger", "harp", "heart", "rainbow"].includes(x.id))?.id ?? "star";
    await addSticker(it.id, it.title, art).catch(() => undefined);
    snd.play("tada"); setConfetti(true); setTimeout(() => setConfetti(false), 3600);
    setPhase(it.bedtime ? "sleep" : "end");
  };

  if (phase === "sleep") return <SleepScreen prayer={b.prayer ?? ""} onWake={onClose} />;
  const dark = calm;
  return (
    <section className={`flex flex-col gap-3 rounded-3xl p-3 ${dark ? "bg-[#0a1033] text-amber-100" : "bg-surface"}`} aria-label={it.title} data-testid="kids-story">
      {confetti && <Confetti />}
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-xl font-bold">{it.title}</h2>
        <button type="button" onClick={toggleMute} aria-label={muted ? t("kids.sound.on") : t("kids.sound.off")} className="min-h-12 min-w-12 rounded-full border-2 border-line bg-white/80 text-2xl text-black">{muted ? "🔇" : "🔊"}</button>
      </header>
      {it.review && it.review !== "published" && <p className="rounded bg-amber-200 p-2 text-sm text-black" role="note">{t("kids.draft.warning")}</p>}

      {phase === "read" && <>
        <ol className="flex justify-center gap-1.5" aria-label={t("kids.progress")}>{b.paragraphs.map((_, k) => <li key={k} className={`h-3 rounded-full ${k === i ? "w-8 bg-primary" : k < i ? "w-3 bg-primary/60" : "w-3 bg-black/15"}`} />)}</ol>
        <div key={i} className="kz-pop"><Scene spec={scenes[i]} onTapItem={onTapItem} calm={calm} /></div>
        {friends.length > 0 && <p className={`text-center text-lg font-bold ${dark ? "text-amber-200" : "text-black"}`} data-testid="kids-friends">{found.size >= friends.length ? "🌟 " + t("kids.friends.all") : `${t("kids.friends")}: ${found.size}/${friends.length}`}</p>}
        <p className="rounded-2xl bg-white/90 p-4 text-2xl leading-relaxed text-black" data-testid="kids-text">
          {words.map((w, k) => <span key={k} className={`transition-colors ${k === hi ? "rounded bg-yellow-200 px-0.5 font-bold" : ""}`}>{w}{" "}</span>)}
        </p>
        {noVoice && <p role="alert" className="rounded-2xl bg-amber-100 p-3 text-base text-black" data-testid="kids-novoice">{t("kids.novoice")}</p>}
        {audioUrl && <audio src={audioUrl} controls className="w-full" data-testid="kids-audio" />}
        <div className="flex gap-2">
          <button type="button" className="min-h-16 min-w-16 rounded-2xl border-2 border-line bg-white text-2xl text-black" onClick={back} disabled={i === 0} aria-label={t("kids.back")}>◀</button>
          <button type="button" className={`${cta} flex-1 bg-accent`} onClick={() => void listen()} data-testid="kids-listen">{speaking ? "⏹ " + t("kids.stop") : "🔊 " + t("kids.listen")}</button>
          <button type="button" className={`${cta} min-w-24`} onClick={next} data-testid="kids-next" aria-label={t("kids.next")}>▶</button>
        </div>
      </>}

      {phase === "choice" && (() => { const c = b.choices[0]; const sc = scenes[scenes.length - 1]; return (
        <div className="flex flex-col gap-3">
          <Scene spec={sc} still />
          <p className="text-2xl font-bold">{c.question}</p>
          {!reply ? c.options.map((o, k) => <button key={o.text} type="button" className={big} onClick={() => { snd.play(k % 2 ? "boing" : "pop"); snd.note(k + 2); setReply(o.reply); }}>{o.text}</button>) : <p className="rounded-2xl bg-white/90 p-4 text-xl text-black kz-pop" data-testid="kids-reply">{reply}</p>}
          {reply && <button type="button" className={cta} onClick={() => { snd.play("sparkle"); setPhase("verse"); }}>{t("kids.next")} ▶</button>}
        </div>); })()}

      {phase === "verse" && (
        <div className="flex flex-col gap-3">
          <div className="relative rounded-3xl p-4 text-black" style={{ background: "linear-gradient(#ffe9a8,#ffd1d9)" }}>
            <p className="text-base font-bold">⭐ {t("kids.verse.title")} · {formatRefPt(b.verse_ref)}</p>
            {verseText && <p className="mt-2 text-2xl leading-snug">“{verseText}”</p>}
          </div>
          <p className="text-base font-bold">🎵 {t("kids.verse.play")}</p>
          <p className="flex flex-wrap gap-2" data-testid="kids-rhyme">{b.verse_rhyme.split(/\s+/).map((w, k) => (
            <button key={k} type="button" onClick={() => { snd.note(k); setLit((s) => new Set(s).add(k)); }} className={`min-h-12 rounded-xl px-3 text-xl font-bold text-black active:scale-90 ${lit.has(k) ? "kz-wiggle bg-yellow-300" : "bg-white"}`}>{w}</button>
          ))}</p>
          <p className="text-lg">{b.central_truth}</p>
          <button type="button" className={cta} onClick={() => { snd.play("sparkle"); if (it.bedtime) void finish(); else setPhase("game"); }}>{t("kids.next")} ▶</button>
        </div>
      )}

      {phase === "game" && (band === "9-11" || (band === "6-8" && b.paragraphs.length % 2 === 0)
        ? <OrderGame scenes={scenes} seed={it.id} onDone={() => void finish()} />
        : <MemoryGame pieces={memoryPieces(scenes, band === "3-5" ? 3 : 4)} seed={it.id} onDone={() => void finish()} />)}

      {phase === "end" && (
        <div className="flex flex-col items-center gap-3 text-center" data-testid="kids-end">
          <div className="h-32 w-32"><Art id="owl" /></div>
          <p className="text-3xl font-extrabold">🎉 {t("kids.end.title")}</p>
          <p className="text-xl">{t("kids.end.sticker")}</p>
          <button type="button" className={cta} onClick={() => { snd.play("pop"); setPhase("activity"); }}>{t("kids.next")} ▶</button>
        </div>
      )}

      {phase === "activity" && (
        <div className="flex flex-col gap-3">
          <p className="text-lg font-bold text-muted">✏️ {t("kids.activity")}</p>
          <h3 className="text-2xl font-bold">{b.activity.title}</h3>
          <ol className="list-decimal space-y-2 pl-6 text-xl">{b.activity.steps.map((s) => <li key={s}>{s}</li>)}</ol>
          {b.activity.materials.length > 0 && <p className="text-base text-muted">{t("kids.materials")}: {b.activity.materials.join(", ")}</p>}
          <button type="button" className={cta} onClick={onClose}>{t("kids.done")} ✅</button>
        </div>
      )}
    </section>
  );
}

/** Bedtime: the prayer, then the screen goes completely dark by itself; a tap wakes it up. */
function SleepScreen({ prayer, onWake }: { prayer: string; onWake(): void }) {
  const [off, setOff] = useState(false);
  const snd = getPlatform().kidsSound;
  useEffect(() => { snd.stopAll(); snd.startMusic("lullaby"); const id = setTimeout(() => { setOff(true); snd.stopAll(); }, 45_000); return () => { clearTimeout(id); snd.stopAll(); }; }, [snd]);
  return (
    <button type="button" onClick={onWake} aria-label={t("kids.wake")} className="fixed inset-0 z-50 grid place-items-center bg-black p-6 text-center text-amber-100" data-testid={off ? "kids-dark" : "kids-sleep"}>
      {!off && <span><span className="mx-auto mb-4 block h-20 w-20 opacity-90"><Art id="moon" /></span><span className="block max-w-md text-2xl">{prayer}</span><span className="mt-6 block text-sm text-amber-100/40">{t("kids.goodnight")}</span></span>}
    </button>
  );
}
