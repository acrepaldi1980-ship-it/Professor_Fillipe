"use client";

// Admin: weekly rates of the "Conferido no texto" check (exact, other words, corrected, removed) by mode and language. Admin only; the server checks the role.
import { useEffect, useState } from "react";
import { getVerifyRates, type VerifyRow } from "@/lib/api-client";
import { t } from "@/lib/i18n";

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : "–");

export default function VerifyAdminPage() {
  const [rows, setRows] = useState<VerifyRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { void getVerifyRates().then((r) => setRows(r.rows)).catch((e: Error) => setError(e.message === "api_error_403" ? t("admin.forbidden") : t("admin.error"))); }, []);
  if (error) return <main className="p-6"><h1 className="text-2xl">{t("admin.verify.title")}</h1><p role="alert">{error}</p></main>;
  if (!rows) return <main className="p-6"><p className="text-muted">{t("common.loading")}</p></main>;
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-4 p-4 pb-24">
      <h1 className="text-3xl">{t("admin.verify.title")}</h1>
      <p className="text-muted">{t("admin.verify.help")}</p>
      {!rows.length ? <p>{t("admin.verify.empty")}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="verify-table">
            <thead><tr className="text-left">{(["week", "mode", "lang", "total", "exact", "para", "fixed", "removed"] as const).map((c) => <th key={c} className="p-2">{t(`admin.verify.col.${c}`)}</th>)}</tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="p-2">{r.week}</td><td className="p-2">{r.mode}</td><td className="p-2">{r.lang}</td><td className="p-2">{r.total}</td>
                  <td className="p-2">{pct(r.exact, r.total)}</td><td className="p-2">{pct(r.paraphrase, r.total)}</td><td className="p-2">{pct(r.corrected, r.total)}</td><td className="p-2">{pct(r.removed, r.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
