"use client";

// Signed-in area: login and onboarding guard + bottom navigation. All data comes through lib/api-client.
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BottomNav } from "@/components/ui/BottomNav";
import { getMe, warmUp } from "@/lib/api-client";
import { currentSession } from "@/lib/auth/client";
import { getPlatform } from "@/lib/platform";
import { t } from "@/lib/i18n";
import { allowedWhileLocked, getKidsSession } from "@/lib/kids/lock";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const inKids = pathname === "/kids" || pathname.startsWith("/kids/");  // the bottom bar is hidden in the whole Kids area
  // a child is using this device: nothing outside the Kids area opens until the guardian's PIN is typed
  useEffect(() => { void getKidsSession().then((k) => { if (k && !allowedWhileLocked(pathname)) router.replace("/kids"); }); }, [pathname, router]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const session = await currentSession();
        if (!session) return router.replace("/login");
        const me = await getMe();
        if (cancelled) return;
        if (me.onboarding.needsConsent) return router.replace("/onboarding/consentimento");
        if (me.onboarding.needsReligiousChoice) return router.replace("/onboarding/dado-religioso");
        if (me.onboarding.needsInterview) return router.replace("/onboarding/entrevista");
        // someone arrived by an invite link/QR Code and had to sign in first: take them to the church screen to confirm
        try { if (window.location.pathname !== "/igreja" && (await getPlatform().store.get<string>("pf-join-code"))) return router.replace("/igreja"); } catch { /* storage unavailable */ }
        setReady(true);
        warmUp();
      } catch {
        if (!cancelled) router.replace("/login");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  if (!ready) return <p role="status" className="grid min-h-dvh place-items-center text-muted">{t("common.loading")}</p>;
  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col">
      <div className="flex-1">{children}</div>
      {!inKids && <BottomNav />}
    </div>
  );
}
