"use client";

// Filipe Kids: what the child sees. No text field, no chat with the AI, no outside link, no ads, no purchases, no ranking. Everything is written beforehand and published after two human reviews.
// The only way out is the guardian's PIN. Choices are touches on ready options.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiError, kidsContent, kidsExit, kidsHome, kidsUnlock, getKids, type KidsItem, type KidsProfile } from "@/lib/api-client";
import { Art } from "@/components/kids/art";
import { Scene } from "@/components/kids/Scene";
import { StoryPlayer, type PlayerItem } from "@/components/kids/StoryPlayer";
import { clearKidsSession, getKidsSession, setKidsSession, type KidsSession } from "@/lib/kids/lock";
import { composeScene } from "@/lib/kids/scene";
import { getStickers, type Sticker } from "@/lib/kids/stickers";
import { getPlatform } from "@/lib/platform";
import { t } from "@/lib/i18n";

type Home = { minutes_left: number; stories: KidsItem[]; lessons: KidsItem[]; bedtime: KidsItem[] };
const big = "min-h-16 w-full rounded-2xl border-2 border-line bg-surface px-4 py-3 text-left text-xl font-semibold";

export default function KidsPage() {
  const [sess, setSess] = useState<KidsSession | null | undefined>(undefined);
  const [profiles, setProfiles] = useState<KidsProfile[] | null>(null);
  const [home, setHome] = useState<Home | null>(null);
  const [item, setItem] = useState<PlayerItem | null>(null);
  const [album, setAlbum] = useState<Sticker[] | null>(null);
  const [owl, setOwl] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [pinFor, setPinFor] = useState<"unlock" | "exit" | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => { void getKidsSession().then((s) => setSess(s)); }, []);
  // a Kids session that the server no longer accepts (it lasts 4 hours) sends the child back to the entrance instead of leaving a dead screen
  const loadHome = useCallback(async (s: KidsSession) => {
    try { setHome(await kidsHome(s.token)); setMsg(null); }
    catch (e) { if (e instanceof ApiError && e.status === 401) { await clearKidsSession(); setSess(null); setHome(null); setItem(null); } else setMsg(t("kids.error")); }
  }, []);
  useEffect(() => { if (sess) void loadHome(sess); }, [sess, loadHome]);
  // a guardian that is not in Kids mode yet picks the child
  useEffect(() => { if (sess === null) void getKids().then((r) => setProfiles(r.profiles ?? [])).catch(() => setProfiles([])); }, [sess]);

  async function unlock() {
    if (!pick) return;
    try { const r = await kidsUnlock(pin, pick); const s = { token: r.token, profile: r.profile }; await setKidsSession(s); setSess(s); setPinFor(null); setPin(""); setMsg(null); } catch (e) { setMsg((e as Error).message === "api_error_429" ? t("kids.pin.locked") : t("kids.pin.wrong")); }
  }
  async function leave() {
    try { await kidsExit(pin); await clearKidsSession(); setSess(null); setHome(null); setItem(null); setPinFor(null); setPin(""); setMsg(null); } catch (e) { setMsg((e as Error).message === "api_error_429" ? t("kids.pin.locked") : t("kids.pin.wrong")); }
  }
  async function open(it: KidsItem) {
    if (!sess || opening) return;
    setOpening(it.id); setMsg(null);
    try { const c = await kidsContent(sess.token, it.id); setItem({ id: c.id, title: c.title, bedtime: c.bedtime, body: c.body, audio: it.has_audio, review: c.review_status });
      getPlatform().kidsSound.unlock(); }
    catch (e) { if (e instanceof ApiError && e.status === 401) { await clearKidsSession(); setSess(null); setHome(null); } else setMsg(t("kids.error")); }
    setOpening(null);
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
  const band = sess.profile.age_band;
  const hoot = () => { const snd = getPlatform().kidsSound; snd.unlock(); snd.play("dove"); setOwl(t("kids.owl.pick")); setTimeout(() => setOwl(null), 2200); };
  return (
    <main className={`min-h-dvh p-4 ${dark ? "bg-[#070b24] text-amber-100" : ""}`} style={dark ? undefined : { background: "linear-gradient(#bfe9ff 0%, #e9f8ff 40%, #fff4d6 100%)" }} data-testid="kids-home">
      <div className="mx-auto flex max-w-xl flex-col gap-4">
        <header className={`flex items-start justify-between gap-2 ${item ? "hidden" : ""}`}>
          <button type="button" onClick={hoot} className="flex items-center gap-2 text-left" aria-label={t("kids.owl.hello")}>
            <span className="h-20 w-20 shrink-0"><Art id="owl" /></span>
            <span className="rounded-2xl rounded-bl-none bg-white px-4 py-2 text-lg font-bold text-black shadow">{owl ?? t("kids.hello").replace("{name}", sess.profile.nickname)}<span className="block text-sm font-normal text-black/70">{t("kids.owl.hello")}</span></span>
          </button>
          <button type="button" className="min-h-11 rounded-control border border-line bg-white/80 px-3 text-sm text-black" onClick={() => { setPinFor("exit"); setMsg(null); }} data-testid="kids-exit">{t("kids.exit")}</button>
        </header>
        {pinFor === "exit" && <PinBox pin={pin} setPin={setPin} onOk={() => void leave()} label={t("kids.pin.exit")} msg={msg} />}
        {msg && pinFor === null && <p role="alert" className="rounded-2xl bg-white p-3 text-black">{msg} <button type="button" className="underline" onClick={() => { setMsg(null); void loadHome(sess); }}>{t("research.retry")}</button></p>}
        {opening && <p role="status" className="rounded-2xl bg-white p-3 text-center text-xl font-bold text-black kz-pop" data-testid="kids-opening">🦉 {t("kids.opening")}</p>}
        {home && home.minutes_left <= 0 ? <TimeUp /> : item ? <StoryPlayer key={item.id} it={item} token={sess.token} band={band} onClose={() => { setItem(null); void loadHome(sess); }} /> : album ? (
          <section className="flex flex-col gap-3" aria-label={t("kids.album")} data-testid="kids-album">
            <h2 className="text-2xl font-bold text-black">🌟 {t("kids.album")}</h2>
            {album.length === 0 ? <p className="rounded-2xl bg-white p-4 text-lg text-black">{t("kids.album.empty")}</p> : <ul className="grid grid-cols-3 gap-3">{album.map((s) => <li key={s.id} className="flex flex-col items-center rounded-2xl bg-white p-2 text-center text-xs text-black shadow"><span className="h-16 w-16"><Art id={s.art} /></span><span className="line-clamp-2">{s.title}</span></li>)}</ul>}
            <button type="button" className={big} onClick={() => setAlbum(null)}>◀ {t("kids.album.back")}</button>
          </section>
        ) : home ? (
          <nav className="flex flex-col gap-4" aria-label={t("kids.title")}>
            <button type="button" className="flex items-center justify-between rounded-2xl border-2 border-line bg-white px-4 py-3 text-left text-xl font-bold text-black shadow" onClick={() => void getStickers().then(setAlbum)} data-testid="kids-album-open"><span>🌟 {t("kids.album")}</span><span aria-hidden>▶</span></button>
            <Section title={t("kids.stories")} list={home.stories} onOpen={open} emoji="📖" band={band} />
            <Section title={t("kids.lessons")} list={home.lessons} onOpen={open} emoji="⭐" band={band} />
            <Section title={t("kids.bedtime")} list={home.bedtime} onOpen={open} emoji="🌙" band={band} bed />
            {!home.stories.length && !home.lessons.length && !home.bedtime.length && <p className="rounded-2xl bg-white p-4 text-black">{t("kids.empty")}</p>}
          </nav>
        ) : <p className="text-muted">{t("common.loading")}</p>}
      </div>
    </main>
  );
}

function Section({ title, list, onOpen, emoji, band, bed }: { title: string; list: KidsItem[]; onOpen(i: KidsItem): void; emoji: string; band: "3-5" | "6-8" | "9-11"; bed?: boolean }) {
  if (!list.length) return null;
  return (
    <section className="flex flex-col gap-3"><h2 className={`text-2xl font-extrabold ${bed ? "text-amber-100" : "text-black"}`}>{emoji} {title}</h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {list.map((i) => (
          <li key={i.id}>
            <button type="button" onClick={() => onOpen(i)} className="block w-full overflow-hidden rounded-3xl border-4 border-white bg-white text-left shadow-lg active:scale-95" data-testid="kids-card">
              <Scene spec={composeScene(`${i.title}. ${i.blurb ?? ""}`, { bedtime: bed, band })} still className="!rounded-none" />
              <span className="flex items-center justify-between gap-2 p-3 text-xl font-bold text-black"><span>{i.title}{i.status && i.status !== "published" && <span className="ml-2 rounded bg-amber-200 px-2 py-0.5 text-xs font-normal" data-testid="kids-draft-badge">{t("kids.draft.badge")}</span>}</span><span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-primary-ink">▶</span></span>
            </button>
          </li>
        ))}
      </ul>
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

