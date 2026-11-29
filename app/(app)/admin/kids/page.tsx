"use client";

// Admin / reviewers: the production line of Filipe Kids. Drafts are generated here, read by an educator (admin) and by the theological council (reviewer or admin, a DIFFERENT person), then published.
import { useCallback, useEffect, useState } from "react";
import { kidsAdminApprove, kidsAdminGenerate, kidsAdminList, kidsAdminPublish, kidsAdminSave, type KidsAdminItem } from "@/lib/api-client";
import { t } from "@/lib/i18n";

export default function KidsAdminPage() {
  const [items, setItems] = useState<KidsAdminItem[] | null>(null);
  const [filter, setFilter] = useState<string>("");
  const [open, setOpen] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [gen, setGen] = useState({ band: "6-8", kind: "story", topic: "", ref: "", bedtime: false });
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<{ id: string; title: string; paragraphs: string; truth: string; rhyme: string; dinner: string; prayer: string } | null>(null);
  const load = useCallback(() => { void kidsAdminList(filter || undefined).then((r) => setItems(r.items)).catch((e: Error) => setErr(e.message === "api_error_404" ? t("kids.soon") : e.message === "api_error_403" ? t("admin.forbidden") : t("admin.error"))); }, [filter]);
  useEffect(load, [load]);
  const act = (p: Promise<unknown>) => void p.then(load).catch((e: Error & { data?: { issues?: string[] } }) => setErr((e as { data?: { issues?: string[] } }).data?.issues?.join(", ") ?? e.message));
  if (err && !items) return <main className="p-6"><h1 className="text-2xl">{t("kids.admin.title")}</h1><p role="alert">{err}</p></main>;
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-4 p-4 pb-24">
      <h1 className="text-3xl">{t("kids.admin.title")}</h1>
      <p className="text-muted">{t("kids.admin.help")}</p>
      {err && <p role="alert" className="text-danger-ink">{err}</p>}
      <section className="flex flex-col gap-2 rounded-control border border-line bg-surface p-3">
        <h2 className="text-lg">{t("kids.admin.generate")}</h2>
        <div className="grid grid-cols-2 gap-2">
          <select value={gen.band} onChange={(e) => setGen({ ...gen, band: e.target.value })} className="h-11 rounded-control border border-line bg-bg px-2">{["3-5", "6-8", "9-11"].map((b) => <option key={b}>{b}</option>)}</select>
          <select value={gen.kind} onChange={(e) => setGen({ ...gen, kind: e.target.value })} className="h-11 rounded-control border border-line bg-bg px-2"><option value="story">{t("kids.stories")}</option><option value="lesson">{t("kids.lessons")}</option></select>
          <input placeholder={t("kids.admin.topic")} value={gen.topic} onChange={(e) => setGen({ ...gen, topic: e.target.value })} className="h-11 rounded-control border border-line bg-bg px-2" />
          <input placeholder="GEN.6.9-GEN.9.17" value={gen.ref} onChange={(e) => setGen({ ...gen, ref: e.target.value })} className="h-11 rounded-control border border-line bg-bg px-2" />
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" checked={gen.bedtime} onChange={(e) => setGen({ ...gen, bedtime: e.target.checked })} />{t("kids.bedtime")}</label>
        <button type="button" disabled={busy || !gen.topic || !gen.ref} className="min-h-11 self-start rounded-control bg-primary px-4 text-primary-ink disabled:opacity-50" onClick={() => { setBusy(true); act(kidsAdminGenerate(gen).finally(() => setBusy(false))); }}>{busy ? t("radio.generating") : t("kids.admin.generate")}</button>
      </section>
      <div className="flex gap-2 text-sm">{["", "draft", "reviewed", "published"].map((s) => <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)} className={`min-h-9 rounded-control border px-3 ${filter === s ? "border-primary" : "border-line"}`}>{s ? t(`kids.status.${s}` as "kids.status.draft") : t("kids.admin.all")}</button>)}</div>
      {!items ? <p className="text-muted">{t("common.loading")}</p> : (
        <ul className="flex flex-col gap-2">{items.map((i) => (
          <li key={i.id} className="rounded-control border border-line bg-surface p-3">
            <button type="button" className="flex w-full justify-between text-left" onClick={() => setOpen(open === i.id ? null : i.id)}><strong>{i.title}</strong><span className="text-sm text-muted">{i.band} · {i.kind} · {t(`kids.status.${i.status}` as "kids.status.draft")}</span></button>
            {open === i.id && (
              <div className="mt-2 flex flex-col gap-2 text-sm">
                {i.body.paragraphs.map((p, k) => <p key={k}>{p}</p>)}
                <p><strong>{t("kids.truth")}:</strong> {i.body.central_truth}</p>
                <p><strong>{t("kids.verse.title")}:</strong> {i.body.verse_ref} — {i.body.verse_rhyme}</p>
                <p><strong>{t("kids.dinner")}:</strong> {i.body.dinner_question}</p>
                <p className="text-muted">{t("kids.admin.approvals")}: {i.educator_by ? "✓" : "–"} {t("kids.admin.educator")} · {i.theology_by ? "✓" : "–"} {t("kids.admin.theology")} · {i.has_audio ? t("kids.admin.audio") : t("kids.admin.noaudio")}</p>
                {i.issues.length > 0 && <p role="alert" className="rounded-control bg-bg p-2 text-danger-ink" data-testid="kids-issues">{t("kids.admin.issues")}: {i.issues.join(", ")}</p>}
                {edit?.id === i.id ? (
                  <div className="flex flex-col gap-2">
                    <input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} className="h-11 rounded-control border border-line bg-bg px-2" aria-label={t("kids.admin.field.title")} />
                    <textarea rows={10} value={edit.paragraphs} onChange={(e) => setEdit({ ...edit, paragraphs: e.target.value })} className="rounded-control border border-line bg-bg p-2" aria-label={t("kids.admin.field.text")} />
                    <input value={edit.truth} onChange={(e) => setEdit({ ...edit, truth: e.target.value })} className="h-11 rounded-control border border-line bg-bg px-2" aria-label={t("kids.truth")} />
                    <input value={edit.rhyme} onChange={(e) => setEdit({ ...edit, rhyme: e.target.value })} className="h-11 rounded-control border border-line bg-bg px-2" aria-label={t("kids.verse.title")} />
                    <input value={edit.dinner} onChange={(e) => setEdit({ ...edit, dinner: e.target.value })} className="h-11 rounded-control border border-line bg-bg px-2" aria-label={t("kids.dinner")} />
                    <input value={edit.prayer} onChange={(e) => setEdit({ ...edit, prayer: e.target.value })} className="h-11 rounded-control border border-line bg-bg px-2" aria-label={t("kids.admin.field.prayer")} />
                    <p className="text-xs text-muted">{t("kids.admin.edit.warn")}</p>
                    <button type="button" className="min-h-10 self-start rounded-control bg-primary px-3 text-primary-ink" onClick={() => { const e = edit; setEdit(null); act(kidsAdminSave(i.id, e.title, { ...i.body, paragraphs: e.paragraphs.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean), central_truth: e.truth, verse_rhyme: e.rhyme, dinner_question: e.dinner, prayer: e.prayer || undefined })); }}>{t("kids.limit.save")}</button>
                  </div>
                ) : i.status !== "published" && <button type="button" className="min-h-10 self-start rounded-control border border-line px-3" onClick={() => setEdit({ id: i.id, title: i.title, paragraphs: i.body.paragraphs.join("\n\n"), truth: i.body.central_truth, rhyme: i.body.verse_rhyme, dinner: i.body.dinner_question, prayer: i.body.prayer ?? "" })}>{t("kids.admin.edit")}</button>}
                <div className="flex flex-wrap gap-2">
                  {i.status !== "published" && <button type="button" className="min-h-10 rounded-control border border-line px-3" onClick={() => act(kidsAdminApprove(i.id, "educator"))}>{t("kids.admin.educator")} ✓</button>}
                  {i.status !== "published" && <button type="button" className="min-h-10 rounded-control border border-line px-3" onClick={() => act(kidsAdminApprove(i.id, "theology"))}>{t("kids.admin.theology")} ✓</button>}
                  {i.status === "reviewed" && <button type="button" className="min-h-10 rounded-control bg-primary px-3 text-primary-ink" onClick={() => act(kidsAdminPublish(i.id))}>{t("kids.admin.publish")}</button>}
                </div>
              </div>
            )}
          </li>))}
        </ul>
      )}
    </main>
  );
}
