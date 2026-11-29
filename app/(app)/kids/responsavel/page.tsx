"use client";

// Filipe Kids, guardian side: consent, PIN, child profiles (nickname + age band only), daily time limit, what the child heard, verses learned, a question for dinner, erase everything.
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiError, getKids, kidsAddProfile, kidsEraseAll, kidsRemoveProfile, kidsReport, kidsSetLimit, kidsSetup, type KidsProfile } from "@/lib/api-client";
import { currentSession } from "@/lib/auth/client";
import { t } from "@/lib/i18n";
import { formatRefPt } from "@/lib/knowledge/refs-parser";

type State = Awaited<ReturnType<typeof getKids>>;
type Report = Awaited<ReturnType<typeof kidsReport>>;

export default function KidsGuardianPage() {
  const [st, setSt] = useState<State | null>(null);
  const [gate, setGate] = useState<"off" | "plan" | null>(null);
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [agree, setAgree] = useState(false);
  const [nick, setNick] = useState("");
  const [band, setBand] = useState<"3-5" | "6-8" | "9-11">("6-8");
  const [limit, setLimit] = useState(30);
  const [report, setReport] = useState<Report | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [me, setMe] = useState<string | null>(null);
  useEffect(() => { void currentSession().then((s) => setMe(s?.user.id ?? null)).catch(() => undefined); }, []);

  const load = useCallback(async () => {
    try { const r = await getKids(); setSt(r); setLimit(r.guardian?.daily_limit_min ?? 30); setGate(null); }
    catch (e) { setGate(e instanceof ApiError && e.status === 403 ? "plan" : "off"); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const fail = (e: unknown) => setMsg(e instanceof ApiError ? (e.status === 429 ? t("kids.pin.locked") : e.status === 403 ? t("kids.pin.wrong") : e.status === 409 ? t("kids.profile.limit") : e.status === 422 ? t("kids.pin.weak") : t("kids.error")) : t("kids.error"));

  if (gate === "off") return <main className="mx-auto max-w-xl p-5"><h1 className="text-3xl">{t("kids.title")}</h1><p className="mt-3" data-testid="kids-soon">{t("kids.soon")}</p>{me && <p className="mt-6 break-all text-xs text-muted">{t("kids.account.code")}: <code>{me}</code></p>}</main>;
  if (gate === "plan") return <main className="mx-auto max-w-xl p-5"><h1 className="text-3xl">{t("kids.title")}</h1><p className="mt-3">{t("kids.plan")}</p><Link href="/planos" className="mt-3 inline-block underline">{t("kids.plan.see")}</Link></main>;
  if (!st) return <main className="p-5"><p className="text-muted">{t("common.loading")}</p></main>;

  async function setup() {
    setMsg(null);
    if (pin !== pin2) return setMsg(t("kids.pin.mismatch"));
    try { await kidsSetup(pin, st!.consent_version, Intl.DateTimeFormat().resolvedOptions().timeZone); setPin(""); setPin2(""); await load(); } catch (e) { fail(e); }
  }
  const field = "h-12 w-full rounded-control border border-line bg-bg px-3 text-base";
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-4 p-5 pb-24" data-testid="kids-guardian">
      <Link href="/kids" className="self-start text-sm underline">{t("kids.guardian.open")}</Link>
      <h1 className="text-3xl">{t("kids.guardian.title")}</h1>
      {msg && <p role="alert" className="text-danger-ink">{msg}</p>}

      {!st.guardian ? (
        <section className="flex flex-col gap-3 rounded-control border border-line bg-surface p-4">
          <h2 className="text-xl">{t("kids.consent.title")}</h2>
          <p className="text-sm">{t("kids.consent.text")}</p>
          <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 h-6 w-6" checked={agree} onChange={(e) => setAgree(e.target.checked)} data-testid="kids-consent" /><span>{t("kids.consent.check")}</span></label>
          <label>{t("kids.pin.create")}<input type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} className={field} /></label>
          <label>{t("kids.pin.repeat")}<input type="password" inputMode="numeric" maxLength={6} value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ""))} className={field} /></label>
          <button type="button" disabled={!agree || pin.length < 4} onClick={() => void setup()} className="min-h-12 rounded-control bg-primary px-4 font-semibold text-primary-ink disabled:opacity-50">{t("kids.setup")}</button>
        </section>
      ) : (
        <>
          <section className="flex flex-col gap-2 rounded-control border border-line bg-surface p-4">
            <label>{t("kids.pin.confirm")}<input type="password" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} className={field} data-testid="kids-guardian-pin" /></label>
            <p className="text-xs text-muted">{t("kids.pin.confirm.help")}</p>
          </section>
          <section className="flex flex-col gap-2" aria-label={t("kids.profiles")}>
            <h2 className="text-xl">{t("kids.profiles")}</h2>
            {st.profiles.length === 0 && <p className="text-muted">{t("kids.profiles.none")}</p>}
            {st.profiles.map((p: KidsProfile) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-line bg-surface p-3">
                <strong>{p.nickname} <span className="font-normal text-muted">· {p.age_band}</span></strong>
                <span className="flex gap-2">
                  <button type="button" className="min-h-11 rounded-control border border-line px-3" onClick={() => void kidsReport(p.id).then(setReport).catch(fail)}>{t("kids.report")}</button>
                  <button type="button" className="min-h-11 rounded-control border border-line px-3" onClick={() => void kidsRemoveProfile(p.id, pin).then(load).catch(fail)}>{t("kids.profile.remove")}</button>
                </span>
              </div>
            ))}
            {st.profiles.length < st.max_profiles && (
              <div className="flex flex-col gap-2 rounded-control border border-line bg-surface p-3">
                <label>{t("kids.nickname")}<input value={nick} maxLength={20} onChange={(e) => setNick(e.target.value)} className={field} data-testid="kids-nick" /></label>
                <p className="text-xs text-muted">{t("kids.nickname.help")}</p>
                <fieldset className="flex gap-2"><legend className="text-sm text-muted">{t("kids.age")}</legend>
                  {(["3-5", "6-8", "9-11"] as const).map((b) => <button key={b} type="button" aria-pressed={band === b} onClick={() => setBand(b)} className={`min-h-11 flex-1 rounded-control border ${band === b ? "border-primary font-semibold" : "border-line"}`}>{b}</button>)}
                </fieldset>
                <button type="button" disabled={!nick.trim()} className="min-h-12 rounded-control bg-primary px-4 font-semibold text-primary-ink disabled:opacity-50" onClick={() => void kidsAddProfile(nick.trim(), band, pin).then(() => { setNick(""); return load(); }).catch(fail)} data-testid="kids-add">{t("kids.profile.add")}</button>
              </div>
            )}
          </section>
          <section className="flex flex-col gap-2 rounded-control border border-line bg-surface p-3">
            <label>{t("kids.limit")}: <strong>{limit} min</strong><input type="range" min={5} max={120} step={5} value={limit} onChange={(e) => setLimit(Number(e.target.value))} className="w-full" /></label>
            <button type="button" className="min-h-11 self-start rounded-control border border-line px-3" onClick={() => void kidsSetLimit(pin, limit).then(() => setMsg(t("kids.saved"))).catch(fail)}>{t("kids.limit.save")}</button>
          </section>
          {report && (
            <section className="flex flex-col gap-2 rounded-control border border-line bg-surface p-3" data-testid="kids-report">
              <h2 className="text-xl">{report.profile.nickname}</h2>
              {report.heard.find((h) => h.dinner_question) && <p className="rounded-control bg-bg p-3"><strong>{t("kids.dinner")}</strong><br />{report.heard.find((h) => h.dinner_question)!.dinner_question}</p>}
              <h3 className="font-semibold">{t("kids.heard")}</h3>
              {report.heard.length === 0 ? <p className="text-muted">{t("kids.heard.none")}</p> : <ul className="space-y-1 text-sm">{report.heard.slice(0, 12).map((h, i) => <li key={i}>{h.day} · {h.title} {h.completed ? "✓" : ""} ({Math.max(1, Math.round(h.seconds / 60))} min)</li>)}</ul>}
              <h3 className="font-semibold">{t("kids.verses.learned")}</h3>
              {report.verses.length === 0 ? <p className="text-muted">{t("kids.verses.none")}</p> : <p>{report.verses.map((v) => formatRefPt(v.ref)).join(" · ")}</p>}
            </section>
          )}
          <section className="rounded-control border border-line bg-surface p-3">
            <p className="text-sm text-muted">{t("kids.privacy")}</p>
            <button type="button" className="mt-2 min-h-11 rounded-control border border-danger px-3 text-danger-ink" onClick={() => { if (window.confirm(t("kids.erase.confirm"))) void kidsEraseAll(pin).then(load).catch(fail); }}>{t("kids.erase")}</button>
          </section>
        </>
      )}
    </main>
  );
}
