"use client";

// Bible atlas: all the places of the Bible with coordinates on one map, with search, filter by type, verses of each place and a way to study it with the teacher.
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AtlasMap, TYPE_COLOR } from "@/components/visuals/AtlasMap";
import { getAtlas, getAtlasNote, getBibleVerses, type AtlasPlaceInfo } from "@/lib/api-client";
import { defaultBibleVersion, getLanguage, t } from "@/lib/i18n";
import { formatRefPt } from "@/lib/knowledge/refs-parser";

const TYPES = ["city", "region", "mountain", "valley", "water", "island", "landmark", "place"] as const;
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const km = (a: AtlasPlaceInfo, b: AtlasPlaceInfo) => { const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r; return Math.sqrt(x * x + y * y) * 6371; };

export default function AtlasPage() {
  const [places, setPlaces] = useState<AtlasPlaceInfo[] | null>(null);
  const [error, setError] = useState(false);
  const [q, setQ] = useState("");
  const [types, setTypes] = useState<Set<string>>(new Set(TYPES));
  const [sel, setSel] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ lon: number; lat: number; zoom?: number } | null>(null);
  useEffect(() => { void getAtlas().then((r) => setPlaces(r.places)).catch(() => setError(true)); }, []);
  const nameOf = (p: AtlasPlaceInfo) => (getLanguage() === "pt-BR" ? p.pt ?? p.en : p.en);

  const visible = useMemo(() => {
    const needle = fold(q.trim());
    return (places ?? []).filter((p) => types.has(p.t) && (!needle || fold(p.en).includes(needle) || fold(p.pt ?? "").includes(needle)));
  }, [places, q, types]);
  const results = useMemo(() => (q.trim().length >= 2 ? visible.slice().sort((a, b) => b.n - a.n).slice(0, 12) : []), [visible, q]);
  const place = sel ? places?.find((p) => p.id === sel) ?? null : null;
  const near = useMemo(() => (place && places ? places.filter((p) => p.id !== place.id).map((p) => ({ p, d: km(place, p) })).sort((a, b) => a.d - b.d).slice(0, 6) : []), [place, places]);

  // zoom in on the exact point (regions and big waters are centres, so a wider view); the note and the first verse come with the selection
  const [note, setNote] = useState<{ text: string | null; credit: string | null; verse: { ref: string; text: string } | null } | null>(null);
  function choose(p: AtlasPlaceInfo) { setSel(p.id); setFocus({ lon: p.lon, lat: p.lat, zoom: p.t === "region" || p.t === "water" || p.t === "island" ? 8 : 11.5 }); setQ(""); }
  useEffect(() => {
    if (!place) { setNote(null); return; }
    let live = true;
    setNote(null);
    void Promise.all([
      getAtlasNote(place.id).catch(() => null),
      place.r[0] ? getBibleVerses(defaultBibleVersion(), place.r[0]).then((r) => r.verses[0] ?? null).catch(() => null) : Promise.resolve(null),
    ]).then(([n, v]) => { if (live) setNote({ text: n?.note ?? null, credit: n?.noteCredit ?? null, verse: v ? { ref: place.r[0], text: v.text } : null }); });
    return () => { live = false; };
  }, [place?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (k: string) => setTypes((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n.size ? n : new Set(TYPES); });

  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-3 p-4 pb-24">
      <Link href="/visuais" className="self-start text-sm underline">{t("common.back")}</Link>
      <h1 className="text-3xl">{t("atlas.title")}</h1>
      <p className="text-muted">{t("atlas.help").replace("{n}", String(places?.length ?? 1265))}</p>
      <div className="relative">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("atlas.search")} aria-label={t("atlas.search")} className="h-12 w-full rounded-control border border-line bg-surface px-3 text-base text-ink" />
        {results.length > 0 && (
          <ul className="absolute z-10 mt-1 max-h-72 w-full overflow-auto rounded-control border border-line bg-surface shadow" role="listbox">
            {results.map((p) => <li key={p.id}><button type="button" role="option" aria-selected={false} className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-bg" onClick={() => choose(p)}><span>{nameOf(p)}</span><span className="text-xs text-muted">{t(`atlas.type.${p.t}` as "atlas.type.city")}</span></button></li>)}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap gap-1" role="group" aria-label={t("atlas.filter")}>
        {TYPES.map((k) => (
          <button key={k} type="button" aria-pressed={types.has(k)} onClick={() => toggle(k)} className={`flex min-h-9 items-center gap-1 rounded-control border px-2 text-xs ${types.has(k) ? "border-primary" : "border-line opacity-60"}`}>
            <span aria-hidden className="inline-block h-3 w-3 rounded-full" style={{ background: TYPE_COLOR[k] }} />{t(`atlas.type.${k}` as "atlas.type.city")}
          </button>
        ))}
      </div>
      <div className="relative">
      {places ? <AtlasMap places={visible} selected={place} label={place ? nameOf(place) : ""} onSelect={(id) => { const p = places.find((x) => x.id === id); if (p) choose(p); }} focus={focus} /> : error ? <p role="alert">{t("atlas.error")}</p> : <p className="text-muted">{t("common.loading")}</p>}
      {place && (
        <section className="absolute inset-x-2 bottom-2 z-10 flex max-h-[62%] flex-col gap-2 overflow-y-auto rounded-control border border-line bg-surface p-3 shadow-lg" aria-live="polite" data-testid="atlas-card">
          <button type="button" onClick={() => { setSel(null); setNote(null); }} aria-label={t("study.verse.close")} className="absolute right-2 top-2 min-h-9 min-w-9 rounded-control border border-line text-lg leading-none">×</button>
          <h2 className="pr-10 text-xl">{nameOf(place)}{place.pt && place.en !== place.pt ? <span className="ml-2 text-sm text-muted">({getLanguage() === "pt-BR" ? place.en : place.pt})</span> : null}</h2>
          <p className="text-sm text-muted">{t(`atlas.type.${place.t}` as "atlas.type.city")} · {place.lat.toFixed(3)}°, {place.lon.toFixed(3)}° · {t("atlas.mentions").replace("{n}", String(place.n))}</p>
          {place.t === "region" && <p className="text-xs text-muted">{t("atlas.approx")}</p>}
          {place.d && place.d !== "City" && place.d !== "Region" && <p className="text-sm">{place.d}</p>}
          {note?.text ? (
            <div className="rounded-control bg-bg p-2 text-sm" data-testid="atlas-note">
              <p>{note.text}</p>
              <p className="mt-1 text-xs text-muted">{t("atlas.note.credit").replace("{src}", note.credit ?? "")}{getLanguage() !== "en" ? ` · ${t("atlas.note.english")}` : ""}</p>
            </div>
          ) : note ? <p className="text-sm text-muted" data-testid="atlas-nonote">{t("atlas.note.none")}</p> : null}
          {note?.verse && <blockquote className="border-l-2 border-line pl-3 text-sm italic">“{note.verse.text}” <span className="not-italic text-muted">— {formatRefPt(note.verse.ref)}</span></blockquote>}
          {place.r.length > 0 && (
            <p className="flex flex-wrap gap-2 text-sm" data-testid="atlas-refs"><strong>{t("atlas.verses")}:</strong>{place.r.slice(0, 16).map((r) => <Link key={r} href={`/biblia?r=${r}`} className="underline">{formatRefPt(r)}</Link>)}{place.r.length > 16 && <span className="text-muted">+{place.r.length - 16}</span>}</p>
          )}
          {near.length > 0 && <p className="flex flex-wrap gap-2 text-sm"><strong>{t("atlas.near")}:</strong>{near.map(({ p, d }) => <button key={p.id} type="button" className="underline" onClick={() => choose(p)}>{nameOf(p)} ({Math.round(d)} km)</button>)}</p>}
          <Link href={`/estudo?tema=${encodeURIComponent(nameOf(place))}`} className="inline-flex min-h-11 items-center justify-center rounded-control bg-primary px-4 font-semibold text-primary-ink">{t("atlas.study")}</Link>
        </section>
      )}
      </div>
      <p className="text-xs text-muted">{t("atlas.count").replace("{n}", String(visible.length))} · {t("atlas.credits")}</p>

    </main>
  );
}
