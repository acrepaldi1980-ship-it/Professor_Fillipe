"use client";

// Public page "Como o Professor Filipe cita a Bíblia" (4.1): explains the "Conferido no texto" check, in the visitor's language.
import Link from "next/link";
import { t } from "@/lib/i18n";

export default function HowWeQuotePage() {
  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-4 p-6">
      <h1 className="text-3xl">{t("verify.page.title")}</h1>
      <p>{t("verify.page.intro")}</p>
      <h2 className="text-xl">{t("verify.page.h1")}</h2>
      <p>{t("verify.page.p1")}</p>
      <h2 className="text-xl">{t("verify.page.h2")}</h2>
      <ul className="list-disc space-y-2 pl-5">
        {(["r1", "r2", "r3", "r4"] as const).map((k) => <li key={k}>{t(`verify.page.${k}`)}</li>)}
      </ul>
      <h2 className="text-xl">{t("verify.page.h3")}</h2>
      <p>{t("verify.page.p3")}</p>
      <h2 className="text-xl">{t("verify.page.h4")}</h2>
      <p>{t("verify.page.p4")} <Link href="/fontes-e-licencas" className="underline">{t("sources.title")}</Link></p>
    </main>
  );
}
