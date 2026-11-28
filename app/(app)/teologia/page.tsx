"use client";

// Systematic Theology (M25, spec 8.25): groups A-H, subjects with progress, search by topic. The open screens travel in the query string so the app stays exportable for Capacitor.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { getTheologyOverview, searchTheology, type TheologyGroup, type TheologyTopicRef } from "@/lib/api-client";
import { t } from "@/lib/i18n";

export default function TheologyPage() {
  const [groups, setGroups] = useState<TheologyGroup[]>([]);
  const [error, setError] = useState(false);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<TheologyTopicRef[] | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => { void getTheologyOverview().then((r) => setGroups(r.groups)).catch(() => setError(true)); }, []);
  useEffect(() => {
    window.clearTimeout(timer.current);
    if (q.trim().length < 2) { setResults(null); return; }
    timer.current = window.setTimeout(() => { void searchTheology(q).then((r) => setResults(r.results)).catch(() => setResults([])); }, 250);
    return () => window.clearTimeout(timer.current);
  }, [q]);

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-3 p-4 pb-24">
      <h1 className="text-3xl">{t("teologia.title")}</h1>
      <p className="text-muted">{t("teologia.help")}</p>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("teologia.search")} aria-label={t("teologia.search")} className="h-12 rounded-control border border-line bg-surface px-3 text-base text-ink" />
      {results && (
        <ul className="flex flex-col gap-2" aria-live="polite">
          {results.length === 0 && <li className="text-muted">{t("teologia.search.none")}</li>}
          {results.map((r) => (
            <li key={r.id}><Link href={`/teologia/tema?id=${r.id}`} className="block rounded-control border border-line bg-surface p-3"><strong>{r.name}</strong></Link></li>
          ))}
        </ul>
      )}
      {!results && groups.map((g) => (
        <details key={g.id} className="rounded-control border border-line bg-surface p-3" open={g.id === "A"}>
          <summary className="cursor-pointer text-lg font-semibold">{g.id}. {g.name}</summary>
          <ul className="mt-2 flex flex-col gap-2">
            {g.subjects.map((s) => (
              <li key={s.id}>
                <Link href={`/teologia/materia?id=${s.id}`} className="block rounded-control border border-line p-3" data-testid="theology-subject">
                  <strong>{s.name}</strong>
                  <span className="block text-sm text-muted">{s.summary}</span>
                  <span className="block text-xs text-muted">{t("teologia.subject.progress").replace("{done}", String(s.done)).replace("{total}", String(s.topics))}</span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ))}
      {error && <p role="alert" className="text-sm">{t("teologia.error")}</p>}
    </main>
  );
}
