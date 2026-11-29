// Gathers what the nightly job needs about a student: name, the day of the active path, the due cards. The Supabase function api_radio_context (migration 0050) is protected
// by the server secret; when it is not installed yet the episode still works with the name and a default reading.
import { createClient } from "@supabase/supabase-js";
import { getPath, nextDayOf } from "../paths/data";
import { toLang } from "../i18n/languages";
import { LANG_INFO } from "../i18n/languages";
import { defaultReading, type DueCard, type RadioContext } from "./compose";
import { dayKind, type EpisodeMinutes } from "./script";
import type { Prefs } from "./store";

interface Rpc { name?: string | null; paths?: { path_id: string; done_days: number[] }[]; cards?: DueCard[] }

async function rpc(userId: string): Promise<Rpc> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, secret = process.env.BILLING_SERVER_SECRET;
  if (!url || !key || !secret) return {};
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.rpc("api_radio_context", { p_secret: secret, p_user: userId });
  return error ? {} : ((data ?? {}) as Rpc);
}

const dayOfYear = (d: Date) => Math.floor((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86_400_000);

export async function loadContext(prefs: Prefs, now = new Date()): Promise<RadioContext> {
  const lang = toLang(prefs.lang);
  const r = await rpc(prefs.user_id);
  const kind = dayKind(now, prefs.tz);
  let reading = defaultReading(dayOfYear(now));
  let goal: string | undefined;
  const weekTitles: string[] = [];
  const active = (r.paths ?? []).find((p) => !prefs.path_id || p.path_id === prefs.path_id) ?? r.paths?.[0];
  const path = active ? getPath(active.path_id) : undefined;
  if (path && active) {
    const done = active.done_days?.length ?? 0;
    const day = nextDayOf(path, done);
    if (day) { reading = { ref: day.ref, title: day.title }; goal = day.goal; }
    for (const d of active.done_days?.slice(-5) ?? []) { const x = path.days.find((y) => y.day === d); if (x) weekTitles.push(x.title); }
  }
  return {
    name: (r.name ?? prefs.name ?? "").trim().split(/\s+/)[0] || (lang === "pt-BR" ? "amigo" : lang === "it" ? "amico" : lang === "es" ? "amigo" : "friend"),
    lang, versionId: prefs.version_id || LANG_INFO[lang].defaultVersion, minutes: prefs.minutes as EpisodeMinutes, kind,
    reading: { ...reading, goal }, dueCards: r.cards ?? [], weekTitles, sermonNotes: null,
  };
}
