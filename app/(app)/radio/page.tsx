"use client";

// Rádio do Filipe: the daily audio episode. Settings (length, voice commands), today's episode with the player, the last episodes and the private podcast feed.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { RadioPlayer } from "@/components/radio/RadioPlayer";
import { createRadioFeed, generateRadio, getMe, getRadio, putRadio, revokeRadioFeed, type RadioEpisodeMeta, type RadioPrefs } from "@/lib/api-client";
import { defaultBibleVersion, getLanguage, t } from "@/lib/i18n";
import { getPlatform } from "@/lib/platform";

export default function RadioPage() {
  const [prefs, setPrefs] = useState<RadioPrefs | null | undefined>(undefined);
  const [today, setToday] = useState<RadioEpisodeMeta | null>(null);
  const [episodes, setEpisodes] = useState<RadioEpisodeMeta[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feed, setFeed] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await getRadio();
      setPrefs(r.prefs); setToday(r.today); setEpisodes(r.episodes);
      if (r.today?.status === "ready") setOpen((o) => o ?? r.today!.id);
    } catch (e) { setError((e as Error).message === "api_error_503" ? t("radio.unavailable") : t("radio.error")); setPrefs(null); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function save(p: Partial<RadioPrefs>) {
    const base: Partial<RadioPrefs> = { tz: Intl.DateTimeFormat().resolvedOptions().timeZone, lang: getLanguage(), version_id: defaultBibleVersion() };
    if (!prefs) { const me = await getMe().catch(() => null); base.name = (me as { preferred_name?: string } | null)?.preferred_name ?? undefined; }
    try { const r = await putRadio({ ...base, ...p }); setPrefs(r.prefs); } catch { setError(t("radio.error")); }
  }

  // "generate now": each call works for ~40 s; repeat until the episode is ready
  async function generate() {
    setBusy(true); setError(null);
    try {
      for (let i = 0; i < 40; i++) {
        const r = await generateRadio();
        setProgress(r.progress.total ? `${r.progress.done ?? 0}/${r.progress.total}` : t("radio.writing"));
        if (r.status === "ready") break;
        if (r.status === "failed") throw new Error("failed");
      }
      await load();
    } catch { setError(t("radio.generate.error")); }
    setBusy(false); setProgress(null);
  }

  async function makeFeed(rotate = false) { try { setFeed((await createRadioFeed(rotate)).url); } catch { setError(t("radio.error")); } }
  async function copyFeed() { if (feed) await getPlatform().share.copyText?.(feed); }

  if (prefs === undefined) return <main className="p-6"><p className="text-muted">{t("common.loading")}</p></main>;
  const chosen = episodes.find((e) => e.id === open) ?? (today?.id === open ? today : null);
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-4 pb-24">
      <Link href="/inicio" className="self-start text-sm underline">{t("common.back")}</Link>
      <h1 className="text-3xl">{t("radio.title")}</h1>
      <p className="text-muted">{t("radio.help")}</p>
      {error && <p role="alert" className="text-danger-ink">{error}</p>}

      <section className="flex flex-col gap-3 rounded-control border border-line bg-surface p-3" aria-label={t("radio.settings")}>
        <label className="flex items-center justify-between gap-3"><span>{t("radio.enabled")}</span>
          <input type="checkbox" className="h-6 w-6" checked={prefs?.enabled ?? false} onChange={(e) => void save({ enabled: e.target.checked })} data-testid="radio-enabled" /></label>
        <fieldset className="flex flex-wrap items-center gap-2"><legend className="mb-1 text-sm text-muted">{t("radio.length")}</legend>
          {([5, 10, 15] as const).map((m) => <button key={m} type="button" aria-pressed={(prefs?.minutes ?? 10) === m} onClick={() => void save({ minutes: m })} className={`min-h-11 rounded-control border px-4 ${(prefs?.minutes ?? 10) === m ? "border-primary font-semibold" : "border-line"}`}>{m} min</button>)}
        </fieldset>
        <label className="flex items-center justify-between gap-3"><span>{t("radio.voice.commands")}</span>
          <input type="checkbox" className="h-6 w-6" checked={prefs?.voice_commands ?? true} onChange={(e) => void save({ voice_commands: e.target.checked })} /></label>
        <p className="text-xs text-muted">{t("radio.ready.time")}</p>
      </section>

      {prefs && (
        <section className="flex flex-col gap-2" aria-label={t("radio.today")}>
          <h2 className="text-xl">{t("radio.today")}</h2>
          {today?.status === "ready" ? <button type="button" className="self-start rounded-control border border-line px-3 py-2 underline" onClick={() => setOpen(today.id)}>{today.title ?? today.day}</button>
            : <>
              <p className="text-sm text-muted">{today ? t(`radio.status.${today.status}` as "radio.status.queued") : t("radio.status.none")}</p>
              <button type="button" disabled={busy} onClick={() => void generate()} className="min-h-12 self-start rounded-control bg-primary px-5 font-semibold text-primary-ink disabled:opacity-60" data-testid="radio-generate">{busy ? `${t("radio.generating")} ${progress ?? ""}` : t("radio.generate")}</button>
            </>}
        </section>
      )}

      {open && chosen && <RadioPlayer key={open} episodeId={open} title={chosen.title ?? chosen.day} voiceCommands={prefs?.voice_commands ?? true} />}

      {episodes.filter((e) => e.status === "ready" && e.id !== today?.id).length > 0 && (
        <section aria-label={t("radio.previous")}>
          <h2 className="mb-1 text-xl">{t("radio.previous")}</h2>
          <ul className="flex flex-col gap-1">{episodes.filter((e) => e.status === "ready" && e.id !== today?.id).map((e) => <li key={e.id}><button type="button" className="min-h-11 w-full rounded-control border border-line px-3 text-left" onClick={() => setOpen(e.id)}>{e.day} · {e.title}</button></li>)}</ul>
        </section>
      )}

      {prefs && (
        <section className="flex flex-col gap-2 rounded-control border border-line bg-surface p-3" aria-label={t("radio.feed")}>
          <h2 className="text-xl">{t("radio.feed")}</h2>
          <p className="text-sm text-muted">{t("radio.feed.help")}</p>
          {feed ? <>
            <input readOnly value={feed} onFocus={(e) => e.currentTarget.select()} className="h-11 w-full rounded-control border border-line bg-bg px-2 text-sm" aria-label={t("radio.feed")} data-testid="radio-feed-url" />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="min-h-11 rounded-control border border-line px-3" onClick={() => void copyFeed()}>{t("radio.feed.copy")}</button>
              <button type="button" className="min-h-11 rounded-control border border-line px-3" onClick={() => void makeFeed(true)}>{t("radio.feed.rotate")}</button>
              <button type="button" className="min-h-11 rounded-control border border-line px-3" onClick={() => void revokeRadioFeed().then(() => setFeed(null))}>{t("radio.feed.revoke")}</button>
            </div></> : <button type="button" className="min-h-11 self-start rounded-control border border-line px-3" onClick={() => void makeFeed()}>{t("radio.feed.create")}</button>}
        </section>
      )}
      <p className="text-xs text-muted">{t("radio.ia")}</p>
    </main>
  );
}
