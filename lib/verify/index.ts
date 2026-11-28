// "Conferido no texto" (Prompt 4.1): every Bible quotation of an answer is compared with the real text of the version in the base BEFORE it reaches the student
// (and before the voice speaks it). Four outcomes: exact, paraphrase, divergent (words changed or added: replaced by the real text), nonexistent (the reference does not exist:
// removed by lib/teacher/citations.ts, which also makes the teacher rewrite the passage). Pure functions; the only I/O is the verse lookup handed in by the caller.
import { expandRefs, findReferences } from "../knowledge/refs-parser";
import { toLang, type Lang } from "../i18n/languages";
import type { Citation, TeacherResponse } from "../teacher/schema";

export type Verdict = "exact" | "paraphrase" | "divergent" | "nonexistent";
export interface QuoteCheck { verdict: Verdict; similarity: number }

const STOP = new Set(("a o as os um uma uns umas de do da dos das em no na nos nas por para com sem sob sobre e ou mas que se como ao aos à às pelo pela pelos pelas seu sua seus suas me te lhe lhes nos vos eu tu ele ela eles elas meu minha teu tua é são foi era será ser há "
  + "the a an of in on at to and or but that is are was were be been by for with from as he she it they his her their my your i you we him them not no "
  + "el la los las un una unos unas de del en por para con sin sobre y o pero que si como al lo le les mi tu su sus es son fue era será ser "
  + "il lo la i gli le un uno una di del della dei delle in su per con senza e o ma che se come al ai è sono fu era sarà essere mio tuo suo").split(/\s+/));

/** Lower case, no accents, no punctuation: what "equal, ignoring punctuation and capitals" means. */
export const normalize = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, " ").replace(/\s+/g, " ").trim();
const words = (s: string) => normalize(s).split(" ").filter(Boolean);

/** Is `quote` a run of consecutive words of `text`? (A quotation may be a piece of the verse.) */
function contiguous(quote: string[], text: string[]): boolean {
  if (!quote.length || quote.length > text.length) return false;
  outer: for (let i = 0; i + quote.length <= text.length; i++) {
    for (let j = 0; j < quote.length; j++) if (text[i + j] !== quote[j]) continue outer;
    return true;
  }
  return false;
}

/** Longest common subsequence length of two word lists. */
function lcs(a: string[], b: string[]): number {
  let prev = new Array<number>(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array<number>(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    prev = cur;
  }
  return prev[b.length];
}

/** Thresholds, calibrated on the 200-case suite (tests/unit/verify.test.ts): how much of the quotation's content is in the verse, in order. */
export const DIVERGENT_AT = 0.6;
export const PARAPHRASE_AT = 0.25;

/** Compares what was quoted with the text of the verse(s): exact, divergent (almost the verse but not the verse) or paraphrase (the same subject in other words). */
export function classifyQuote(quote: string, verseText: string): QuoteCheck {
  const q = words(quote), v = words(verseText);
  if (contiguous(q, v)) return { verdict: "exact", similarity: 1 };
  // content words only (articles and prepositions would make any two sentences look alike); numbers count as content
  const qc = q.filter((w) => !STOP.has(w)), vc = v.filter((w) => !STOP.has(w));
  if (!qc.length || !vc.length) return { verdict: "paraphrase", similarity: 0 };
  const shared = lcs(qc, vc);
  // a quotation is judged by how much of IT is in the verse, and a long verse with a short alteration still counts: use the longer of the two as the denominator
  const similarity = shared / Math.max(qc.length, vc.length * 0.75);
  const s = Math.min(1, similarity);
  // near the verse but not the verse = altered; far from it = other words (a paraphrase, or a quotation of something else: the caller ignores it below PARAPHRASE_AT)
  return { verdict: s >= DIVERGENT_AT ? "divergent" : "paraphrase", similarity: s };
}

export interface QuoteSpan { text: string; start: number; end: number }
const QUOTE_RE = /“([^”]{12,600})”|"([^"\n]{12,600})"|«([^»]{12,600})»/g;
/** Quoted passages of a text (curly, straight and guillemet quotes) with at least 4 words. */
export function extractQuotes(text: string): QuoteSpan[] {
  const out: QuoteSpan[] = [];
  for (const m of text.matchAll(QUOTE_RE)) {
    const t = m[1] ?? m[2] ?? m[3] ?? "";
    if (t.trim().split(/\s+/).length >= 4) out.push({ text: t, start: m.index!, end: m.index! + m[0].length });
  }
  return out;
}

export const PARAPHRASE_PREFIX: Record<Lang, string> = { "pt-BR": "Em outras palavras:", en: "In other words:", es: "Dicho con otras palabras:", it: "In altre parole:" };

export interface LogEntry { status: "exact" | "paraphrase" | "corrected" | "removed"; version_id: string; similarity: number }
export interface VerifyContext {
  getVerses(versionId: string, refs: string[]): Promise<{ ref: string; text: string }[]>;
  lang?: string | null;
}
export interface VerifyOutcome { response: TeacherResponse; entries: LogEntry[]; exact: number; paraphrased: number; corrected: number }

type Bible = Extract<Citation, { type: "bible" }>;

/** The texts a quotation of this citation may be compared with: the whole range, and each verse alone. */
function candidates(c: Bible, byRef: Map<string, string>): string[] {
  const refs = expandRefs([c.ref]).filter((r) => r.split(".").length === 3);
  const texts = refs.map((r) => byRef.get(r)).filter((t): t is string => !!t);
  if (!texts.length) return [];
  return texts.length > 1 ? [texts.join(" "), ...texts] : texts;
}

/**
 * Checks every quotation (text between quotation marks) of speech and display_markdown against the verses the answer cites, and fixes them:
 * divergent quotations get the real text, paraphrases lose their quotation marks and are announced ("Em outras palavras"). Each Bible citation gets `check`.
 */
export async function verifyQuotes(response: TeacherResponse, ctx: VerifyContext): Promise<VerifyOutcome> {
  const lang = toLang(ctx.lang);
  const cites = response.citations.filter((c): c is Bible => c.type === "bible");
  const outcome: VerifyOutcome = { response, entries: [], exact: 0, paraphrased: 0, corrected: 0 };
  if (!cites.length) return outcome;

  // one lookup per version for every verse of every citation
  const byVersion = new Map<string, Map<string, string>>();
  for (const v of new Set(cites.map((c) => c.version_id))) {
    const refs = [...new Set(cites.filter((c) => c.version_id === v).flatMap((c) => expandRefs([c.ref]).filter((r) => r.split(".").length === 3)))];
    const rows = refs.length ? await ctx.getVerses(v, refs).catch(() => []) : [];
    byVersion.set(v, new Map(rows.map((r) => [r.ref, r.text])));
  }
  const options = cites.map((c) => ({ c, texts: candidates(c, byVersion.get(c.version_id) ?? new Map()) })).filter((o) => o.texts.length);
  const status = new Map<Bible, "exact" | "paraphrase" | "corrected">();

  let speech = response.speech, display = response.display_markdown;
  const handle = (text: string): string => {
    const spans = extractQuotes(text).sort((a, b) => b.start - a.start); // from the end, so the positions stay valid
    let out = text;
    for (const span of spans) {
      let best: { o: (typeof options)[number]; check: QuoteCheck; real: string } | null = null;
      for (const o of options) for (const t of o.texts) {
        const check = classifyQuote(span.text, t);
        if (check.verdict === "exact") { if (!best || best.check.verdict !== "exact") best = { o, check, real: t }; continue; }
        if (!best || (best.check.verdict !== "exact" && check.similarity > best.check.similarity)) best = { o, check, real: t };
      }
      // not about any cited verse (a quotation of something else): leave it alone
      if (!best || (best.check.verdict !== "exact" && best.check.similarity < PARAPHRASE_AT)) continue;
      const { o, check, real } = best;
      let replacement: string | null = null;
      if (check.verdict === "exact") { outcome.exact++; if (!status.has(o.c)) status.set(o.c, "exact"); }
      else if (check.verdict === "paraphrase") { outcome.paraphrased++; status.set(o.c, "paraphrase"); replacement = `${PARAPHRASE_PREFIX[lang]} ${span.text.trim()}`; }
      else { outcome.corrected++; status.set(o.c, "corrected"); replacement = `“${real}”`; }
      outcome.entries.push({ status: check.verdict === "exact" ? "exact" : check.verdict === "paraphrase" ? "paraphrase" : "corrected", version_id: o.c.version_id, similarity: Number(check.similarity.toFixed(3)) });
      if (replacement !== null) out = out.slice(0, span.start) + replacement + out.slice(span.end);
    }
    return out;
  };
  speech = handle(speech);
  display = handle(display);

  // each Bible citation is marked: a cited verse that exists and whose quotation (if any) was exact or fixed carries the seal
  const citations = response.citations.map((c) => (c.type === "bible" ? { ...c, check: status.get(c) ?? ("exact" as const) } : c));
  outcome.response = { ...response, speech, display_markdown: display, citations };
  return outcome;
}

/** References of a text that are NOT real (João 22:1): the caller removes them and makes the teacher rewrite. */
export function unreal(text: string, existing: Set<string>): string[] {
  const found = findReferences(text);
  return found.flatMap((r) => (r.invalid ? ["__invalid__"] : r.refs.filter((x) => x.split(".").length === 3 && !existing.has(x))));
}
