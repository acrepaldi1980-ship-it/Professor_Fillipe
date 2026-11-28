"use client";

// One topic of Systematic Theology (query string ?id=): tabs Lesson, Biblical basis, Views, Library, Glossary, Practice and Sources.
import Link from "next/link";
import { useEffect, useState } from "react";
import { getTheologyTopic, setTheologyProgress, type TheologyTopic } from "@/lib/api-client";
import { t } from "@/lib/i18n";
import { formatRefPt } from "@/lib/knowledge/refs-parser";

const TABS = ["lesson", "bible", "views", "library", "glossary", "practice", "sources"] as const;
const LEVELS = ["beginner", "intermediate", "advanced", "ministerial"] as const;
const verseHref = (ref: string) => `/biblia?r=${ref}`;

export default function TheologyTopicPage() {
  const [d, setD] = useState<TheologyTopic | null>(null);
  const [error, setError] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]>("lesson");
  const [level, setLevel] = useState<(typeof LEVELS)[number]>("intermediate");
  const [done, setDone] = useState(false);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    void getTheologyTopic(id).then((r) => { setD(r); setDone(r.done); setLevel(LEVELS[Math.min(r.min_level, 3) - 1]); }).catch(() => setError(true));
  }, []);
  if (error) return <main className="p-4"><p role="alert">{t("teologia.error")}</p></main>;
  if (!d) return <main className="p-4"><p>{t("common.loading")}</p></main>;
  async function toggle() { if (!d) return; try { await setTheologyProgress(d.id, !done); setDone(!done); } catch { setError(true); } }

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-3 p-4 pb-24">
      <Link href={`/teologia/materia?id=${d.subject.id}`} className="self-start text-sm underline">{d.subject.name}</Link>
      <h1 className="text-3xl">{d.name}</h1>
      <div role="tablist" aria-label={d.name} className="flex flex-wrap gap-1">
        {TABS.map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`min-h-11 rounded-control border px-3 text-sm ${tab === k ? "border-primary bg-primary text-primary-ink" : "border-line bg-surface"}`}>{t(`teologia.tab.${k}`)}</button>
        ))}
      </div>
      <section role="tabpanel" className="flex flex-col gap-3">
        {tab === "lesson" && (
          <>
            <p className="text-muted">{t("teologia.lesson.help")}</p>
            <label className="flex flex-col gap-1"><span className="text-sm">{t("teologia.level")}</span>
              <select className="h-12 rounded-control border border-line bg-surface px-3 text-base text-ink" value={level} onChange={(e) => setLevel(e.target.value as (typeof LEVELS)[number])}>{LEVELS.map((l) => <option key={l} value={l}>{t(`teologia.level.${l}`)}</option>)}</select></label>
            <Link href={`/estudo?teo=${d.id}&nivel=${level}`} className="inline-flex min-h-12 items-center justify-center rounded-control bg-primary px-5 font-semibold text-primary-ink" data-testid="theology-start">{t("teologia.lesson.start")}</Link>
          </>
        )}
        {tab === "bible" && (
          <>
            <p className="text-muted">{t("teologia.bible.help")}</p>
            <ul className="flex flex-wrap gap-2">{d.verses.map((v) => <li key={v}><Link href={verseHref(v)} className="inline-block rounded-control border border-line bg-surface px-3 py-2 text-sm">{formatRefPt(v)}</Link></li>)}</ul>
          </>
        )}
        {tab === "views" && (
          <>
            <p className="text-muted">{t("teologia.views.help")}</p>
            {d.subtopics.length === 0 && <p>{t("teologia.views.none")}</p>}
            <ul className="flex flex-col gap-2">{d.subtopics.map((u) => (
              <li key={u.id} className="rounded-control border border-line bg-surface p-3"><Link className="font-semibold underline" href={`/teologia/tema?id=${u.id}`}>{u.name}</Link><span className="block text-xs text-muted">{u.verses.map(formatRefPt).join(" · ")}</span></li>
            ))}</ul>
          </>
        )}
        {tab === "library" && <p>{d.library_passages > 0 ? t("teologia.library.count").replace("{n}", String(d.library_passages)) : t("teologia.library.none")}</p>}
        {tab === "glossary" && (
          <>
            <p className="text-muted">{t("teologia.glossary.soon")}</p>
            <p className="text-sm font-semibold">{t("teologia.keywords")}</p>
            <ul className="flex flex-wrap gap-2">{d.keywords.map((k) => <li key={k} className="rounded-control border border-line bg-surface px-2 py-1 text-sm">{k}</li>)}</ul>
          </>
        )}
        {tab === "practice" && (
          <>
            <p className="text-muted">{t("teologia.practice.help")}</p>
            <button type="button" onClick={() => void toggle()} className="inline-flex min-h-12 items-center justify-center rounded-control border border-primary px-5 font-semibold">{done ? t("teologia.practice.undone") : t("teologia.practice.done")}</button>
          </>
        )}
        {tab === "sources" && (
          <>
            <p className="text-muted">{t("teologia.sources.help")}</p>
            <Link href="/fontes-e-licencas" className="underline">{t("teologia.sources.link")}</Link>
          </>
        )}
      </section>
      {d.related.length > 0 && (
        <section aria-label={t("teologia.related")} className="flex flex-col gap-1">
          <h2 className="text-lg">{t("teologia.related")}</h2>
          <ul className="flex flex-wrap gap-2">{d.related.map((r) => <li key={r.id}><Link href={`/teologia/tema?id=${r.id}`} className="inline-block rounded-control border border-line bg-surface px-3 py-2 text-sm">{r.name}</Link></li>)}</ul>
        </section>
      )}
    </main>
  );
}
