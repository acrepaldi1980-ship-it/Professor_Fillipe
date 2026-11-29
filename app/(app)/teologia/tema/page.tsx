"use client";

// One topic of Systematic Theology (query string ?id=): tabs Lesson, Biblical basis, Views, Library, Glossary, Practice and Sources.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { getLenses, getTheologyExplain, getTheologyGlossary, getTheologyQuiz, getTheologyPassages, getTheologyTopic, setTheologyProgress, translateTheologyPassage, writeTheologyExplain, type TheologyExplain, type TheologyPassage, type TheologyPassageText, type TheologyTopic } from "@/lib/api-client";
import { t } from "@/lib/i18n";
import { SHORT_NAMES } from "./names";
import { formatRefPt } from "@/lib/knowledge/refs-parser";

const TABS = ["read", "lesson", "bible", "views", "library", "glossary", "practice", "sources"] as const;
const LEVELS = ["beginner", "intermediate", "advanced", "ministerial"] as const;
const verseHref = (ref: string) => `/biblia?r=${ref}`;

export default function TheologyTopicPage() {
  const [d, setD] = useState<TheologyTopic | null>(null);
  const [error, setError] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]>("read");
  const [level, setLevel] = useState<(typeof LEVELS)[number]>("intermediate");
  const [done, setDone] = useState(false);
  // the written explanation: the kept article, or (while it is written, or when it cannot be) the verses with their text and the best passages of the library: there is always something to read
  const [read, setRead] = useState<{ state: "loading" | "writing" | "ok" | "fallback"; article: TheologyExplain | null; verses: { ref: string; text: string }[]; passages: { id: string; title: string; text: string }[] }>({ state: "loading", article: null, verses: [], passages: [] });
  const [passages, setPassages] = useState<TheologyPassage[] | null>(null);
  const [opened, setOpened] = useState<Record<string, { state: "loading" | "error" | "ok"; text?: TheologyPassageText; showOriginal?: boolean }>>({});
  const [glossary, setGlossary] = useState<{ concept: string; term: string; definition: string | null }[] | null>(null);
  const [gq, setGq] = useState("");
  const [version, setVersion] = useState("por_blivre_2018");
  const [quiz, setQuiz] = useState<{ state: "idle" | "loading" | "error" | "ok"; questions: { question: string; answer: string; ref?: string }[]; shown: Set<number>; added: number | null }>({ state: "idle", questions: [], shown: new Set(), added: null });
  // The topic comes from ?id=; a related topic is the same page with another id, so the id is state (it also follows the browser's back button).
  const [topicId, setTopicId] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setTopicId(new URLSearchParams(window.location.search).get("id") ?? "");
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  useEffect(() => {
    if (topicId === null) return;
    let live = true;
    setD(null); setError(false); setTab("read"); setPassages(null); setRead({ state: "loading", article: null, verses: [], passages: [] }); setOpened({}); setQuiz({ state: "idle", questions: [], shown: new Set(), added: null });
    void getTheologyTopic(topicId).then((r) => { if (!live) return; setD(r); setDone(r.done); setLevel(LEVELS[Math.min(r.min_level, 3) - 1]); window.scrollTo({ top: 0 }); }).catch(() => { if (live) setError(true); });
    return () => { live = false; };
  }, [topicId]);
  function openTopic(id: string) { window.history.pushState(null, "", `/teologia/tema?id=${id}`); setTopicId(id); }
  const loadRead = useCallback(async (id: string, force = false) => {
    try {
      const r = await getTheologyExplain(id);
      if (r.article) return setRead({ state: "ok", article: r.article, verses: r.verses, passages: r.passages });
      setRead({ state: "writing", article: null, verses: r.verses, passages: r.passages });
      try { const w = await writeTheologyExplain(id); setRead((x) => ({ ...x, state: "ok", article: w.article })); } catch { setRead((x) => ({ ...x, state: "fallback" })); }
    } catch { setRead((x) => ({ ...x, state: "fallback" })); }
    void force;
  }, []);
  useEffect(() => { if (d?.id) void loadRead(d.id); }, [d?.id, loadRead]);
  useEffect(() => { void getLenses().then((m) => { if (m.main_version_id) setVersion(m.main_version_id); }).catch(() => undefined); }, []);
  useEffect(() => { if (tab === "library" && d && !passages) void getTheologyPassages(d.id).then((r) => setPassages(r.passages)).catch(() => setPassages([])); }, [tab, d, passages]);
  useEffect(() => { if (tab === "glossary" && !glossary) void getTheologyGlossary().then((r) => setGlossary(r.terms)).catch(() => setGlossary([])); }, [tab, glossary]);
  async function loadQuiz(addCards: boolean) {
    setQuiz((q) => ({ ...q, state: "loading" }));
    try { const r = await getTheologyQuiz(d!.id, level, addCards, version); setQuiz((q) => ({ state: "ok", questions: r.questions, shown: q.shown, added: addCards ? r.added : q.added })); } catch { setQuiz((q) => ({ ...q, state: "error" })); }
  }
  async function openPassage(id: string) {
    setOpened((o) => ({ ...o, [id]: { state: "loading" } }));
    try { const text = await translateTheologyPassage(id, version); setOpened((o) => ({ ...o, [id]: { state: "ok", text } })); } catch { setOpened((o) => ({ ...o, [id]: { state: "error" } })); }
  }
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
        {tab === "read" && (
          <div className="flex flex-col gap-4" data-testid="theology-read">
            {read.state === "loading" && <p role="status" className="text-muted">{t("common.loading")}</p>}
            {read.state === "writing" && <p role="status" className="rounded-control bg-surface p-3 text-sm text-muted" data-testid="theology-read-writing">{t("teologia.read.writing")}</p>}
            {read.state === "fallback" && <p role="note" className="rounded-control bg-surface p-3 text-sm text-muted" data-testid="theology-read-fallback">{t("teologia.read.fallback")} <button type="button" className="underline" onClick={() => { setRead((x) => ({ ...x, state: "loading" })); void loadRead(d.id, true); }}>{t("research.retry")}</button></p>}
            {read.article && (
              <article className="flex flex-col gap-4" data-testid="theology-article">
                <p className="text-lg leading-relaxed">{read.article.intro}</p>
                {read.article.sections.map((sec) => (
                  <section key={sec.heading} className="flex flex-col gap-2">
                    <h2 className="text-xl">{sec.heading}</h2>
                    {sec.body.split(/\n\s*\n/).map((para, k) => <p key={k} className="leading-relaxed">{para}</p>)}
                    {sec.refs.length > 0 && <p className="flex flex-wrap gap-2 text-sm">{sec.refs.map((r) => <Link key={r} href={verseHref(r)} className="rounded-control border border-line bg-surface px-2 py-1 underline">{formatRefPt(r)}</Link>)}</p>}
                  </section>
                ))}
                {read.article.views.length > 0 && (
                  <section className="flex flex-col gap-2"><h2 className="text-xl">{t("teologia.read.views")}</h2>
                    <ul className="flex flex-col gap-2">{read.article.views.map((v) => <li key={v.label} className="rounded-control border border-line bg-surface p-3"><strong>{v.label}</strong><p className="mt-1 text-sm">{v.text}</p></li>)}</ul>
                  </section>
                )}
                <section className="rounded-control border border-primary/40 bg-surface p-4"><h2 className="mb-1 text-lg">{t("teologia.read.keypoints")}</h2>
                  <ul className="list-disc space-y-1 pl-5">{read.article.key_points.map((k) => <li key={k}>{k}</li>)}</ul>
                </section>
              </article>
            )}
            {read.verses.length > 0 && (
              <section className="flex flex-col gap-2"><h2 className="text-xl">{t("teologia.read.verses")}</h2>
                <ul className="flex flex-col gap-2">{read.verses.slice(0, 6).map((v) => <li key={v.ref} className="rounded-control border border-line bg-surface p-3 text-sm" data-testid="theology-verse"><Link href={verseHref(v.ref)} className="font-semibold underline">{formatRefPt(v.ref)}</Link> <span>“{v.text}”</span></li>)}</ul>
              </section>
            )}
            {!read.article && read.passages.length > 0 && (
              <section className="flex flex-col gap-2"><h2 className="text-xl">{t("teologia.read.passages")}</h2>
                <ul className="flex flex-col gap-2">{read.passages.slice(0, 3).map((p) => <li key={p.id} className="rounded-control border border-line bg-surface p-3 text-sm" data-testid="theology-read-passage"><p className="text-xs text-muted">{p.title}</p><p className="whitespace-pre-line">{p.text}…</p></li>)}</ul>
              </section>
            )}
            <p className="text-xs text-muted">{t("teologia.read.note")}</p>
            <section className="flex flex-col gap-2 rounded-control border border-line bg-surface p-4">
              <p>{t("teologia.read.deepen")}</p>
              <Link href={`/estudo?teo=${d.id}&nivel=${level}`} className="inline-flex min-h-12 items-center justify-center rounded-control bg-primary px-5 font-semibold text-primary-ink" data-testid="theology-deepen">{t("teologia.read.deepen.button")}</Link>
            </section>
          </div>
        )}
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
              <li key={u.id} className="rounded-control border border-line bg-surface p-3"><a className="font-semibold underline" href={`/teologia/tema?id=${u.id}`} onClick={(e) => { e.preventDefault(); openTopic(u.id); }}>{u.name}</a><span className="block text-xs text-muted">{u.verses.map(formatRefPt).join(" · ")}</span></li>
            ))}</ul>
          </>
        )}
        {tab === "library" && (
          <>
            <p>{d.library_passages > 0 ? t("teologia.library.count").replace("{n}", String(d.library_passages)) : t("teologia.library.none")}</p>
            <ul className="flex flex-col gap-2">
              {(passages ?? []).map((p) => {
                const o = opened[p.id];
                const shown = o?.state === "ok" && o.text ? (o.showOriginal ? o.text.original : o.text.text) : p.snippet;
                return (
                  <li key={p.id} className="rounded-control border border-line bg-surface p-3" data-testid="theology-passage">
                    <p className="text-xs text-muted">{p.title}</p>
                    <p className="whitespace-pre-line text-sm">{shown}{o?.state !== "ok" ? "…" : ""}</p>
                    {o?.state === "ok" && o.text?.translation_failed && <p className="mt-1 text-xs text-muted" role="note" data-testid="theology-passage-original">{t("teologia.passage.original").replace("{lang}", SHORT_NAMES[o.text.from_language ?? "en"] ?? o.text.from_language ?? "")} <button type="button" className="underline" onClick={() => void openPassage(p.id)}>{t("research.retry")}</button></p>}
                    {o?.state === "ok" && o.text?.translated && <p className="mt-1 text-xs text-muted">{t("teologia.passage.seal").replace("{lang}", SHORT_NAMES[o.text.from_language ?? "en"] ?? o.text.from_language ?? "")}</p>}
                    <div className="mt-2 flex flex-wrap gap-3 text-sm">
                      {!o && <button type="button" className="underline" onClick={() => void openPassage(p.id)}>{t("teologia.passage.read")}</button>}
                      {o?.state === "loading" && <span role="status">{t("teologia.passage.loading")}</span>}
                      {o?.state === "error" && <span role="alert">{t("teologia.passage.error")}</span>}
                      {o?.state === "ok" && o.text?.translated && <button type="button" className="underline" onClick={() => setOpened((x) => ({ ...x, [p.id]: { ...o, showOriginal: !o.showOriginal } }))}>{o.showOriginal ? t("teologia.passage.translation") : t("teologia.passage.original")}</button>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {tab === "glossary" && (
          <>
            <p className="text-muted">{t("teologia.glossary.soon")}</p>
            <input type="search" value={gq} onChange={(e) => setGq(e.target.value)} placeholder={t("teologia.glossary.filter")} aria-label={t("teologia.glossary.filter")} className="h-11 rounded-control border border-line bg-surface px-3 text-base text-ink" />
            <ul className="flex flex-col gap-1">{(glossary ?? []).filter((g) => !gq.trim() || g.term.toLowerCase().includes(gq.trim().toLowerCase()) || (g.definition ?? "").toLowerCase().includes(gq.trim().toLowerCase())).map((g) => (
              <li key={g.concept} className="rounded-control border border-line bg-surface px-3 py-2 text-sm" data-testid="glossary-term">
                <details><summary className="cursor-pointer font-semibold">{g.term}</summary>{g.definition && <p className="mt-1 text-muted">{g.definition}</p>}</details>
              </li>
            ))}</ul>
            <p className="text-sm font-semibold">{t("teologia.keywords")}</p>
            <ul className="flex flex-wrap gap-2">{d.keywords.map((k) => <li key={k} className="rounded-control border border-line bg-surface px-2 py-1 text-sm">{k}</li>)}</ul>
          </>
        )}
        {tab === "practice" && (
          <>
            <p className="text-muted">{t("teologia.practice.help")}</p>
            <button type="button" onClick={() => void toggle()} className="inline-flex min-h-12 items-center justify-center rounded-control border border-primary px-5 font-semibold">{done ? t("teologia.practice.undone") : t("teologia.practice.done")}</button>
            <h2 className="text-lg">{t("teologia.quiz.title")}</h2>
            {quiz.state === "idle" && <button type="button" onClick={() => void loadQuiz(false)} className="inline-flex min-h-12 items-center justify-center rounded-control bg-primary px-5 font-semibold text-primary-ink" data-testid="theology-quiz-start">{t("teologia.quiz.start")}</button>}
            {quiz.state === "loading" && <p role="status">{t("teologia.quiz.loading")}</p>}
            {quiz.state === "error" && <p role="alert">{t("teologia.quiz.error")} <button type="button" className="underline" onClick={() => void loadQuiz(false)}>{t("research.retry")}</button></p>}
            {quiz.state === "ok" && (
              <>
                <ol className="flex flex-col gap-2">
                  {quiz.questions.map((q, i) => (
                    <li key={i} className="rounded-control border border-line bg-surface p-3" data-testid="theology-quiz-question">
                      <p className="font-semibold">{i + 1}. {q.question}</p>
                      {quiz.shown.has(i)
                        ? <p className="mt-1 text-sm">{q.answer}{q.ref ? ` (${formatRefPt(q.ref)})` : ""}</p>
                        : <button type="button" className="mt-1 text-sm underline" onClick={() => setQuiz((x) => ({ ...x, shown: new Set(x.shown).add(i) }))}>{t("teologia.quiz.show")}</button>}
                    </li>
                  ))}
                </ol>
                {quiz.added === null
                  ? <button type="button" onClick={() => void loadQuiz(true)} className="inline-flex min-h-12 items-center justify-center rounded-control border border-primary px-5 font-semibold" data-testid="theology-quiz-cards">{t("teologia.quiz.cards")}</button>
                  : <p role="status">{quiz.added > 0 ? t("teologia.quiz.added").replace("{n}", String(quiz.added)) : t("teologia.quiz.already")} <Link className="underline" href="/revisao">{t("teologia.quiz.review")}</Link></p>}
              </>
            )}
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
          <ul className="flex flex-wrap gap-2">{d.related.map((r) => <li key={r.id}><a href={`/teologia/tema?id=${r.id}`} onClick={(e) => { e.preventDefault(); openTopic(r.id); }} className="inline-block rounded-control border border-line bg-surface px-3 py-2 text-sm">{r.name}</a></li>)}</ul>
        </section>
      )}
    </main>
  );
}
