"use client";

// Filipe Kids: what the child sees. No text field, no chat with the AI, no outside link, no ads, no purchases, no ranking. Everything is written beforehand and published after two human reviews.
// The only way out is the guardian's PIN. Choices are touches on ready options.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { getBibleVerses, kidsAudio, kidsContent, kidsExit, kidsHome, kidsProgress, kidsUnlock, getKids, type KidsBody, type KidsItem, type KidsProfile } from "@/lib/api-client";
import { clearKidsSession, getKidsSession, setKidsSession, type KidsSession } from "@/lib/kids/lock";
import { defaultBibleVersion, t } from "@/lib/i18n";
import { formatRefPt } from "@/lib/knowledge/refs-parser";

type Home = { minutes_left: number; stories: KidsItem[]; lessons: KidsItem[]; bedtime: KidsItem[] };
const big = "min-h-16 w-full rounded-2xl border-2 border-line bg-surface px-4 py-3 text-left text-xl font-semibold";

export default function KidsPage() {
  const [sess, setSess] = useState<KidsSession | null | undefined>(undefined);
  const [profiles, setProfiles] = useState<KidsProfile[] | null>(null);
  const [home, setHome] = useState<Home | null>(null);
  const [item, setItem] = useState<{ id: string; title: string; bedtime: boolean; body: KidsBody; audio: boolean; review?: string } | null>(null);
  const [pinFor, setPinFor] = useState<"unlock" | "exit" | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { void getKidsSession().then((s) => setSess(s)); }, []);
  const loadHome = useCallback(async (s: KidsSession) => { try { setHome(await kidsHome(s.token)); } catch { setMsg(t("kids.error")); } }, []);
  useEffect(() => { if (sess) void loadHome(sess); }, [sess, loadHome]);
  // a guardian that is not in Kids mode yet picks the child
  useEffect(() => { if (sess === null) void getKids().then((r) => setProfiles(r.profiles)).catch(() => setProfiles([])); }, [sess]);

  async function unlock() {
    if (!pick) return;
    try { const r = await kidsUnlock(pin, pick); const s = { token: r.token, profile: r.profile }; await setKidsSession(s); setSess(s); setPinFor(null); setPin(""); setMsg(null); } catch (e) { setMsg((e as Error).message === "api_error_429" ? t("kids.pin.locked") : t("kids.pin.wrong")); }
  }
  async function leave() {
    try { await kidsExit(pin); await clearKidsSession(); setSess(null); setHome(null); setItem(null); setPinFor(null); setPin(""); setMsg(null); } catch (e) { setMsg((e as Error).message === "api_error_429" ? t("kids.pin.locked") : t("kids.pin.wrong")); }
  }
  async function open(it: KidsItem) {
    if (!sess) return;
    try { const c = await kidsContent(sess.token, it.id); setItem({ id: c.id, title: c.title, bedtime: c.bedtime, body: c.body, audio: it.has_audio, review: c.review_status }); } catch { setMsg(t("kids.error")); }
  }

  if (sess === undefined) return <main className="grid min-h-dvh place-items-center"><p className="text-muted">{t("common.loading")}</p></main>;

  // ---- guardian: choose the child and enter the PIN ----
  if (!sess) {
    return (
      <main className="mx-auto flex max-w-xl flex-col gap-4 p-5" data-testid="kids-entry">
        <h1 className="text-3xl">{t("kids.title")}</h1>
        <p className="text-muted">{t("kids.entry.help")}</p>
        {profiles === null ? <p className="text-muted">{t("common.loading")}</p> : profiles.length === 0 ? <p>{t("kids.entry.none")}</p> : (
          <ul className="flex flex-col gap-2">{profiles.map((p) => <li key={p.id}><button type="button" className={`${big} ${pick === p.id ? "border-primary" : ""}`} onClick={() => { setPick(p.id); setPinFor("unlock"); setMsg(null); }}>{p.nickname} <span className="text-base font-normal text-muted">· {p.age_band}</span></button></li>)}</ul>
        )}
        {pinFor === "unlock" && <PinBox pin={pin} setPin={setPin} onOk={() => void unlock()} label={t("kids.pin.enter")} msg={msg} />}
        <Link href="/kids/responsavel" className="min-h-12 self-start rounded-control border border-line px-4 py-3 underline">{t("kids.guardian.link")}</Link>
        <Link href="/inicio" className="text-sm underline">{t("common.back")}</Link>
      </main>
    );
  }

  const dark = !!item?.bedtime;
  return (
    <main className={`min-h-dvh p-5 ${dark ? "bg-black text-amber-100" : "bg-bg"}`} data-testid="kids-home">
      <div className="mx-auto flex max-w-xl flex-col gap-4">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl">{t("kids.hello").replace("{name}", sess.profile.nickname)}</h1>
          <button type="button" className="min-h-11 rounded-control border border-line px-3 text-sm" onClick={() => { setPinFor("exit"); setMsg(null); }} data-testid="kids-exit">{t("kids.exit")}</button>
        </header>
        {pinFor === "exit" && <PinBox pin={pin} setPin={setPin} onOk={() => void leave()} label={t("kids.pin.exit")} msg={msg} />}
        {msg && pinFor === null && <p role="alert">{msg}</p>}
        {home && home.minutes_left <= 0 ? <TimeUp /> : item ? <Reader key={item.id} it={item} token={sess.token} onClose={() => { setItem(null); void loadHome(sess); }} /> : home ? (
          <nav className="flex flex-col gap-3" aria-label={t("kids.title")}>
            <Section title={t("kids.stories")} list={home.stories} onOpen={open} emoji="📖" />
            <Section title={t("kids.lessons")} list={home.lessons} onOpen={open} emoji="⭐" />
            <Section title={t("kids.bedtime")} list={home.bedtime} onOpen={open} emoji="🌙" />
            {!home.stories.length && !home.lessons.length && !home.bedtime.length && <p>{t("kids.empty")}</p>}
          </nav>
        ) : <p className="text-muted">{t("common.loading")}</p>}
      </div>
    </main>
  );
}

function Section({ title, list, onOpen, emoji }: { title: string; list: KidsItem[]; onOpen(i: KidsItem): void; emoji: string }) {
  if (!list.length) return null;
  return (
    <section className="flex flex-col gap-2"><h2 className="text-xl">{emoji} {title}</h2>
      {list.map((i) => <button key={i.id} type="button" className={big} onClick={() => onOpen(i)}>{i.title}{i.status && i.status !== "published" && <span className="ml-2 rounded bg-amber-200 px-2 py-0.5 text-xs font-normal text-black" data-testid="kids-draft-badge">{t("kids.draft.badge")}</span>}</button>)}
    </section>
  );
}
const TimeUp = () => <p className="rounded-2xl border-2 border-line bg-surface p-6 text-center text-2xl" data-testid="kids-timeup">🌙 {t("kids.timeup")}</p>;

function PinBox({ pin, setPin, onOk, label, msg }: { pin: string; setPin(v: string): void; onOk(): void; label: string; msg: string | null }) {
  return (
    <form className="flex flex-col gap-2 rounded-2xl border-2 border-line bg-surface p-3" onSubmit={(e) => { e.preventDefault(); onOk(); }}>
      <label className="text-base">{label}<input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} className="mt-1 h-12 w-full rounded-control border border-line bg-bg px-3 text-xl tracking-widest" data-testid="kids-pin" /></label>
      {msg && <p role="alert" className="text-sm text-danger-ink">{msg}</p>}
      <button type="submit" className="min-h-12 rounded-control bg-primary px-4 font-semibold text-primary-ink">OK</button>
    </form>
  );
}

/** One scene at a time, big text, optional narration made beforehand; then a choice, the verse to memorize and the activity for home. */
function Reader({ it, token, onClose }: { it: { id: string; title: string; bedtime: boolean; body: KidsBody; audio: boolean; review?: string }; token: string; onClose(): void }) {
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<"read" | "choice" | "verse" | "activity" | "sleep">("read");
  const [reply, setReply] = useState<string | null>(null);
  const [verseText, setVerseText] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const started = useRef(Date.now());
  const sent = useRef(0);
  const b = it.body;

  useEffect(() => {
    let url: string | null = null, live = true;
    if (it.audio) void kidsAudio(token, it.id).then((blob) => { if (blob && live) { url = URL.createObjectURL(blob); setAudioUrl(url); } });
    void getBibleVerses(defaultBibleVersion(), b.verse_ref).then((r) => live && setVerseText(r.verses.map((v) => v.text).join(" "))).catch(() => undefined);
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [it.id, it.audio, token, b.verse_ref]);
  // time of use goes to the guardian's panel (never to analytics), every 30 s and at the end
  const flush = useCallback((completed = false, verse?: string) => {
    const s = Math.round((Date.now() - started.current) / 1000) - sent.current;
    sent.current += s;
    void kidsProgress(token, { contentId: it.id, seconds: s, completed, verse }).catch(() => undefined);
  }, [token, it.id]);
  useEffect(() => { const id = setInterval(() => flush(), 30_000); return () => { clearInterval(id); flush(); }; }, [flush]);

  const next = () => { if (i < b.paragraphs.length - 1) setI(i + 1); else setPhase(b.choices.length ? "choice" : "verse"); };
  const finish = () => { flush(true, b.verse_ref); if (it.bedtime) setPhase("sleep"); else setPhase("activity"); };

  if (phase === "sleep") return <Sleep prayer={b.prayer ?? ""} onWake={onClose} />;
  return (
    <section className={`flex flex-col gap-4 rounded-2xl border-2 p-4 ${it.bedtime ? "border-amber-900 bg-zinc-950" : "border-line bg-surface"}`} aria-label={it.title}>
      <h2 className="text-2xl">{it.title}</h2>
      {it.review && it.review !== "published" && <p className="rounded bg-amber-200 p-2 text-sm text-black" role="note">{t("kids.draft.warning")}</p>}
      {audioUrl && <audio src={audioUrl} controls className="w-full" data-testid="kids-audio" onEnded={() => { if (phase === "read") setPhase(b.choices.length ? "choice" : "verse"); }} />}
      {phase === "read" && <>
        <p className="text-2xl leading-relaxed" data-testid="kids-text">{b.paragraphs[i]}</p>
        <button type="button" className="min-h-16 rounded-2xl bg-primary px-4 text-xl font-semibold text-primary-ink" onClick={next} data-testid="kids-next">{i < b.paragraphs.length - 1 ? t("kids.next") : t("kids.theend")}</button>
      </>}
      {phase === "choice" && (() => { const c = b.choices[0]; return (
        <div className="flex flex-col gap-3"><p className="text-2xl">{c.question}</p>
          {!reply ? c.options.map((o) => <button key={o.text} type="button" className={big} onClick={() => setReply(o.reply)}>{o.text}</button>) : <p className="rounded-2xl bg-bg p-4 text-xl" data-testid="kids-reply">{reply}</p>}
          {reply && <button type="button" className="min-h-16 rounded-2xl bg-primary px-4 text-xl font-semibold text-primary-ink" onClick={() => setPhase("verse")}>{t("kids.next")}</button>}
        </div>); })()}
      {phase === "verse" && <div className="flex flex-col gap-3">
        <p className="text-lg text-muted">{t("kids.verse.title")} · {formatRefPt(b.verse_ref)}</p>
        {verseText && <p className="text-2xl">“{verseText}”</p>}
        <p className="rounded-2xl bg-bg p-4 text-xl italic">🎵 {b.verse_rhyme}</p>
        <p className="text-lg">{b.central_truth}</p>
        <button type="button" className="min-h-16 rounded-2xl bg-primary px-4 text-xl font-semibold text-primary-ink" onClick={finish}>{t("kids.next")}</button>
      </div>}
      {phase === "activity" && <div className="flex flex-col gap-3">
        <p className="text-lg text-muted">{t("kids.activity")}</p>
        <h3 className="text-2xl">{b.activity.title}</h3>
        <ol className="list-decimal space-y-2 pl-6 text-xl">{b.activity.steps.map((s) => <li key={s}>{s}</li>)}</ol>
        {b.activity.materials.length > 0 && <p className="text-base text-muted">{t("kids.materials")}: {b.activity.materials.join(", ")}</p>}
        <button type="button" className="min-h-16 rounded-2xl bg-primary px-4 text-xl font-semibold text-primary-ink" onClick={onClose}>{t("kids.done")}</button>
      </div>}
    </section>
  );
}

/** Bedtime: the prayer, then the screen goes completely dark by itself; a tap wakes it up. */
function Sleep({ prayer, onWake }: { prayer: string; onWake(): void }) {
  const [off, setOff] = useState(false);
  useEffect(() => { const id = setTimeout(() => setOff(true), 45_000); return () => clearTimeout(id); }, []);
  return (
    <button type="button" onClick={onWake} aria-label={t("kids.wake")} className="fixed inset-0 z-50 grid place-items-center bg-black p-6 text-center text-amber-100" data-testid={off ? "kids-dark" : "kids-sleep"}>
      {!off && <span><span className="block max-w-md text-2xl">{prayer}</span><span className="mt-6 block text-sm text-amber-100/40">{t("kids.goodnight")}</span></span>}
    </button>
  );
}
