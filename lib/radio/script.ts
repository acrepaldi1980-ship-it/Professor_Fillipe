// Rádio do Filipe (Prompt 4.4): the shape of one daily episode. Pure functions: what goes where, how long, and which day of the week it is.
// Order (spec of the prompt): opening with the student's name → reading of the day → layered explanation (mirror and grace) → spoken review of due cards → prayer → a question to carry through the day.
import { toLang, type Lang } from "../i18n/languages";

export type SegmentKind = "opening" | "reading" | "explanation" | "review" | "prayer" | "question" | "recap" | "heart" | "sermon";
export interface ScriptSegment { id: string; kind: SegmentKind; text: string; ref?: string }
export interface Chapter { kind: SegmentKind; title: string; start_s: number }

/** Spoken pace of the narrator, in words per minute. MEASURED on the Kokoro voice at speed 0.98: 1,114 words became 315 s (212 wpm); 205 leaves room for the pauses. */
export const WORDS_PER_MINUTE = 205;
export const EPISODE_MINUTES = [5, 10, 15] as const;
export type EpisodeMinutes = (typeof EPISODE_MINUTES)[number];

export type DayKind = "weekday" | "monday" | "saturday" | "sunday";
/** The kind of day in the student's own time zone: Saturday recaps the week, Sunday prepares the heart for worship, Monday picks up Sunday's sermon when there are notes. */
export function dayKind(date: Date, tz: string): DayKind {
  let wd = "";
  try { wd = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: tz }).format(date); } catch { wd = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "America/Sao_Paulo" }).format(date); }
  return wd === "Sat" ? "saturday" : wd === "Sun" ? "sunday" : wd === "Mon" ? "monday" : "weekday";
}
/** The calendar day (YYYY-MM-DD) in the student's time zone. */
export function localDay(date: Date, tz: string): string {
  try { return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(date); } catch { return date.toISOString().slice(0, 10); }
}

/** How many words each part may have so that the episode lasts the chosen minutes. Sunday is short (a third); the others follow the choice. */
export function wordBudget(minutes: EpisodeMinutes, kind: DayKind, hasReview: boolean, hasSermon: boolean) {
  const total = Math.round((kind === "sunday" ? Math.max(3, Math.round(minutes / 3)) : minutes) * WORDS_PER_MINUTE);
  const share = kind === "saturday"
    ? { opening: 0.06, reading: 0.14, explanation: 0, recap: 0.5, review: hasReview ? 0.14 : 0, prayer: 0.07, question: 0.09 }
    : kind === "sunday"
      ? { opening: 0.1, reading: 0.3, explanation: 0, heart: 0.35, review: 0, prayer: 0.15, question: 0.1 }
      : { opening: 0.06, reading: 0.2, explanation: 0.42, review: hasReview ? 0.16 : 0, prayer: 0.08, question: 0.08, sermon: kind === "monday" && hasSermon ? 0.14 : 0 };
  const sum = Object.values(share).reduce((a, b) => a + b, 0);
  return Object.fromEntries(Object.entries(share).map(([k, v]) => [k, Math.round((v / sum) * total)])) as Record<string, number>;
}

export const countWords = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
export const secondsFor = (text: string) => (countWords(text) / WORDS_PER_MINUTE) * 60;

const TITLES: Record<Lang, Record<SegmentKind, string>> = {
  "pt-BR": { opening: "Abertura", reading: "Leitura do dia", explanation: "Explicação", review: "Revisão", prayer: "Oração", question: "Pergunta para o dia", recap: "Recapitulação da semana", heart: "Preparando o coração", sermon: "A pregação de domingo" },
  en: { opening: "Opening", reading: "Today's reading", explanation: "Explanation", review: "Review", prayer: "Prayer", question: "A question for today", recap: "Week in review", heart: "Preparing the heart", sermon: "Sunday's sermon" },
  es: { opening: "Apertura", reading: "Lectura del día", explanation: "Explicación", review: "Repaso", prayer: "Oración", question: "Una pregunta para hoy", recap: "Resumen de la semana", heart: "Preparando el corazón", sermon: "La predicación del domingo" },
  it: { opening: "Apertura", reading: "Lettura del giorno", explanation: "Spiegazione", review: "Ripasso", prayer: "Preghiera", question: "Una domanda per oggi", recap: "Riepilogo della settimana", heart: "Preparare il cuore", sermon: "La predicazione di domenica" },
};
export const chapterTitle = (kind: SegmentKind, lang?: string | null) => TITLES[toLang(lang)][kind];

/** Chapters from the real length of each voiced piece: a chapter starts at the first piece of its kind. */
export function chaptersOf(segments: { kind: SegmentKind; duration_s: number }[], lang?: string | null): Chapter[] {
  const out: Chapter[] = [];
  let t = 0;
  for (const s of segments) {
    if (!out.length || out[out.length - 1].kind !== s.kind) out.push({ kind: s.kind, title: chapterTitle(s.kind, lang), start_s: Math.round(t * 10) / 10 });
    t += s.duration_s;
  }
  return out;
}

/** Cuts a long text into pieces of whole sentences (the voice speaks piece by piece, and each piece is a short call to the voice machine). */
export function sentencePieces(text: string, maxChars = 360): string[] {
  const sentences = text.replace(/\s+/g, " ").trim().match(/[^.!?…]+[.!?…]+["”»)]*|[^.!?…]+$/g) ?? [];
  const out: string[] = [];
  let cur = "";
  for (const s of sentences.map((x) => x.trim()).filter(Boolean)) {
    if (cur && (cur + " " + s).length > maxChars) { out.push(cur); cur = s; } else cur = cur ? `${cur} ${s}` : s;
  }
  if (cur) out.push(cur);
  return out;
}
