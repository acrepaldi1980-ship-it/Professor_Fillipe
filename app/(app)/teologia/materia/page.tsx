"use client";

// One subject of Systematic Theology: its topics in teaching order, with progress and the prerequisites (query string ?id=).
import Link from "next/link";
import { useEffect, useState } from "react";
import { getTheologySubject, type TheologySubject } from "@/lib/api-client";
import { t } from "@/lib/i18n";

export default function TheologySubjectPage() {
  const [s, setS] = useState<TheologySubject | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id") ?? "";
    void getTheologySubject(id).then(setS).catch(() => setError(true));
  }, []);
  if (error) return <main className="p-4"><p role="alert">{t("teologia.error")}</p></main>;
  if (!s) return <main className="p-4"><p>{t("common.loading")}</p></main>;
  const next = s.topics.find((x) => x.id === s.next_topic);
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-3 p-4 pb-24">
      <Link href="/teologia" className="self-start text-sm underline">{t("common.back")}</Link>
      <h1 className="text-3xl">{s.name}</h1>
      <p className="text-muted">{s.summary}</p>
      {s.prerequisites.length > 0 && <p className="text-sm">{t("teologia.prereq")} {s.prerequisites.map((p, i) => <span key={p.id}>{i > 0 ? ", " : ""}<Link className="underline" href={`/teologia/materia?id=${p.id}`}>{p.name}</Link></span>)}</p>}
      <div role="progressbar" aria-valuemin={0} aria-valuemax={s.total} aria-valuenow={s.done} className="h-2 w-full rounded bg-line"><div className="h-2 rounded bg-primary" style={{ width: `${(s.done / Math.max(s.total, 1)) * 100}%` }} /></div>
      <p className="text-sm text-muted">{t("teologia.subject.progress").replace("{done}", String(s.done)).replace("{total}", String(s.total))}</p>
      {next && <Link href={`/teologia/tema?id=${next.id}`} className="inline-flex min-h-12 items-center justify-center rounded-control bg-primary px-5 font-semibold text-primary-ink">{t("teologia.next").replace("{name}", next.name)}</Link>}
      <ol className="flex flex-col gap-2">
        {s.topics.map((x) => (
          <li key={x.id}>
            <Link href={`/teologia/tema?id=${x.id}`} className={`block rounded-control border p-3 ${x.done ? "border-line bg-bg" : "border-line bg-surface"}`} data-testid="theology-topic">
              <strong>{x.done ? "✓ " : ""}{x.name}</strong>
              {x.subtopics.length > 0 && <span className="block text-sm text-muted">{x.subtopics.map((u) => u.name).join(" · ")}</span>}
            </Link>
          </li>
        ))}
      </ol>
    </main>
  );
}
