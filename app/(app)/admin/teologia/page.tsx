"use client";

// Admin: coverage of the Systematic Theology acervo by topic and review queue of the automatic classification (M25). Admin only; the server checks the role.
import { useCallback, useEffect, useState } from "react";
import { decideTheologyPassage, getTheologyCoverage, type TheologyCoverage } from "@/lib/api-client";
import { t } from "@/lib/i18n";

const DOT = { ok: "bg-primary", thin: "bg-warn", empty: "bg-danger" } as const;

export default function TheologyAdminPage() {
  const [d, setD] = useState<TheologyCoverage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "empty" | "thin">("all");
  const [topic, setTopic] = useState<string | undefined>();
  const load = useCallback((tp?: string) => { void getTheologyCoverage(tp).then(setD).catch((e: Error) => setError(e.message === "api_error_403" ? t("admin.forbidden") : t("admin.error"))); }, []);
  useEffect(() => load(topic), [load, topic]);
  async function decide(chunkId: string, topicId: string, action: "approve" | "reject") {
    try { await decideTheologyPassage(chunkId, topicId, action); setD((x) => (x ? { ...x, review: x.review.filter((r) => !(r.chunk_id === chunkId && r.topic_id === topicId)) } : x)); } catch { setError(t("admin.error")); }
  }
  if (error) return <main className="p-6"><h1 className="text-2xl">{t("admin.hub.title")}</h1><p role="alert">{error}</p></main>;
  if (!d) return <main className="p-6"><p className="text-muted">{t("common.loading")}</p></main>;
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4 pb-24">
      <h1 className="text-3xl">{t("admin.teo.title")}</h1>
      <p className="text-muted">{t("admin.teo.help")}</p>
      <p data-testid="teo-totals">{t("admin.teo.totals").replace("{topics}", String(d.totals.topics)).replace("{ok}", String(d.totals.ok)).replace("{thin}", String(d.totals.thin)).replace("{empty}", String(d.totals.empty)).replace("{passages}", String(d.totals.passages))}</p>
      <div className="flex gap-2 text-sm">
        {(["all", "empty", "thin"] as const).map((f) => <button key={f} type="button" onClick={() => setFilter(f)} aria-pressed={filter === f} className={`min-h-11 rounded-control border px-3 ${filter === f ? "border-primary" : "border-line"}`}>{t(`admin.teo.filter.${f}`)}</button>)}
      </div>
      <ul className="flex flex-col gap-2">
        {d.subjects.map((s) => {
          const topics = d.topics.filter((x) => x.subject_id === s.id && (filter === "all" || x.status === filter));
          if (!topics.length) return null;
          return (
            <li key={s.id} className="rounded-control border border-line bg-surface p-3">
              <button type="button" className="flex w-full items-center justify-between text-left" onClick={() => setOpen(open === s.id ? null : s.id)} aria-expanded={open === s.id}>
                <strong>{s.group}. {s.name}</strong><span className="text-sm text-muted">{s.ok}/{s.thin}/{s.empty}</span>
              </button>
              {open === s.id && (
                <ul className="mt-2 flex flex-col gap-1 text-sm">
                  {topics.map((x) => (
                    <li key={x.id} className="flex items-center justify-between gap-2">
                      <button type="button" className="flex items-center gap-2 text-left underline" onClick={() => setTopic(x.id)}><span aria-hidden className={`inline-block h-3 w-3 rounded-full ${DOT[x.status]}`} />{x.name}</button>
                      <span className="text-muted">{t("admin.teo.row").replace("{n}", String(x.passages)).replace("{w}", String(x.works))}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      <section className="flex flex-col gap-2">
        <h2 className="text-xl">{t("admin.teo.review")}{topic ? ` · ${d.topics.find((x) => x.id === topic)?.name ?? topic}` : ""}</h2>
        {topic && <button type="button" className="self-start text-sm underline" onClick={() => setTopic(undefined)}>{t("admin.teo.review.all")}</button>}
        <p className="text-sm text-muted">{t("admin.teo.review.help")}</p>
        {d.review.length === 0 && <p>{t("admin.teo.review.empty")}</p>}
        {d.review.map((r) => (
          <article key={`${r.chunk_id}|${r.topic_id}`} className="rounded-control border border-line bg-surface p-3" data-testid="teo-review">
            <p className="text-xs text-muted">{r.topic} · {r.score.toFixed(2)} · {r.title}</p>
            <p className="text-sm">{r.excerpt}…</p>
            <div className="mt-2 flex gap-3 text-sm">
              <button type="button" className="underline" onClick={() => void decide(r.chunk_id, r.topic_id, "approve")}>{t("admin.teo.approve")}</button>
              <button type="button" className="underline" onClick={() => void decide(r.chunk_id, r.topic_id, "reject")}>{t("admin.teo.reject")}</button>
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}
