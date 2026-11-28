// Prepares the teacher's text for speech: expands Bible references the way a person would read them,
// applies the pronunciation lexicon and splits into sentences for sentence-by-sentence streaming (RF-M06-03).
import lexicon from "./lexicon.pt-BR.json";
import { findReferences } from "../knowledge/refs-parser";
import { bookName, REF_WORDS } from "../knowledge/book-names";
import type { Lang } from "../i18n/languages";

/** "1 Coríntios" is spoken "Primeiro Coríntios" / "First Corinthians" / "Primera de Corintios" / "Prima Corinzi". */
function spokenBook(code: string, lang: Lang): string {
  const name = bookName(code, lang);
  const n = /^([123]) /.exec(name)?.[1];
  if (!n) return name;
  const rest = name.slice(2);
  const w = REF_WORDS[lang];
  const masculine = ["1SA", "2SA", "1KI", "2KI"].includes(code);
  const ordinal = (k: string) => (lang === "en" ? [w.first, w.second, w.third] : lang === "pt-BR" ? [w.first, w.second, w.third] : lang === "es" ? (masculine ? ["Primero de", "Segundo de", "Tercero de"] : [w.first, w.second, w.third]) : masculine ? ["Primo", "Secondo", "Terzo"] : [w.first, w.second, w.third])[Number(k) - 1];
  return `${ordinal(n)} ${rest}`;
}

function speakRef(ref: string, lang: Lang): string {
  const w = REF_WORDS[lang];
  const [a, b] = ref.split("-");
  const part = (r: string) => {
    const [code, c, v] = r.split(".");
    return { code, c, v };
  };
  const x = part(a);
  const book = spokenBook(x.code, lang);
  if (!b) return x.v ? `${book}, ${w.chapter} ${x.c}, ${w.verse} ${x.v}` : `${book}, ${w.chapter} ${x.c}`;
  const y = part(b);
  if (!x.v) return `${book}, ${w.chapters} ${x.c} ${w.to} ${y.c}`;
  return y.c === x.c ? `${book}, ${w.chapter} ${x.c}, ${w.verses} ${x.v} ${w.to} ${y.v}` : `${book}, ${w.chapter} ${x.c}, ${w.verse} ${x.v}, ${w.untilChapter} ${y.c}, ${w.verse} ${y.v}`;
}

export function expandReferencesForSpeech(text: string, lang: Lang = "pt-BR"): string {
  const found = findReferences(text, { strictCase: true }).filter((r) => !r.invalid && r.refs.length).sort((p, q) => q.index - p.index);
  let out = text;
  for (const f of found) {
    const spoken = f.refs.map((r) => speakRef(r, lang)).join(` ${REF_WORDS[lang].and} `);
    out = out.slice(0, f.index) + spoken + out.slice(f.index + f.length);
  }
  return out;
}

/**
 * "v. 16", "v16", "vv. 3-5", "vs 7" (a v and a number) are read as "versículo 16" / "versículos 3 a 5": the voice must not spell the letter.
 * Only a lone v/vv/vs followed by a number counts (so "V8" inside a word or "TV 4" are left alone).
 */
export function expandVerseMarkers(text: string, lang: Lang = "pt-BR"): string {
  const w = REF_WORDS[lang];
  return text
    // ranges and lists first: vv. 3-5, vv 3 a 5, vv. 3 e 5
    .replace(/(?<![\p{L}\p{N}])(?:vv|vs)\.?\s*(\d+)\s*(?:[-–—]|a|até|to|al)\s*(\d+)/giu, `${w.verses} $1 ${w.to} $2`)
    .replace(/(?<![\p{L}\p{N}])(?:vv|vs)\.?\s*(\d+)\s*(?:e|and|y|,)\s*(\d+)/giu, `${w.verses} $1 ${w.and} $2`)
    // a single verse: v. 16, v16, v 16, vs. 16
    .replace(/(?<![\p{L}\p{N}])(?:v|vs)\.?\s*(\d+)\s*[-–—]\s*(\d+)/giu, `${w.verses} $1 ${w.to} $2`)
    .replace(/(?<![\p{L}\p{N}])(?:vv|v|vs)\.?\s*(\d+)/giu, `${w.verse} $1`);
}

export function applyLexicon(text: string): string {
  let out = text;
  for (const [word, respell] of Object.entries(lexicon.entries as Record<string, string>)) {
    if (word === respell) continue;
    out = out.replace(new RegExp(`(?<![\\p{L}])${word}(?![\\p{L}])`, "gu"), respell);
  }
  return out;
}

/** `lang`: the language of the text. The pronunciation lexicon respells names for a Portuguese voice, so it is used only in Portuguese. */
export function prepareForSpeech(text: string, lang: Lang = "pt-BR"): string {
  const spoken = expandVerseMarkers(expandReferencesForSpeech(text, lang), lang);
  return (lang === "pt-BR" ? applyLexicon(spoken) : spoken).replace(/[*_`#>]/g, "").replace(/\s+/g, " ").trim();
}

/** Splits into sentences, keeping very short ones attached to the next. */
export function splitSentences(text: string, minLen = 25): string[] {
  const raw = text.match(/[^.!?…]+[.!?…]+["”')\]]*\s*|[^.!?…]+$/g) ?? [text];
  const out: string[] = [];
  let carry = "";
  for (const s of raw.map((x) => x.trim()).filter(Boolean)) {
    const cur = carry ? `${carry} ${s}` : s;
    if (cur.length < minLen) carry = cur;
    else {
      out.push(cur);
      carry = "";
    }
  }
  if (carry) {
    if (out.length) out[out.length - 1] += ` ${carry}`;
    else out.push(carry);
  }
  return out;
}

/** Hint for the speech recognizer (Whisper `prompt`): biblical names and theological terms. */
export function recognitionVocabulary(max = 120): string[] {
  return (lexicon.vocabulary as string[]).slice(0, max);
}

/**
 * The first clip decides how soon the voice starts, and the narrator voice needs about one second of work per second of speech:
 * when the first sentence is longer than `maxWords`, its first phrase (3 to 8 words, up to a comma, semicolon or colon) goes alone and the rest follows right behind.
 */
export function shortFirstChunk(sentences: string[], maxWords = 9): string[] {
  const first = sentences[0];
  if (!first || first.split(/\s+/).length <= maxWords) return sentences;
  const m = /^(\S+(?:\s+\S+){2,7}?[,;:])\s+([\s\S]+)$/.exec(first);
  return m ? [m[1], m[2], ...sentences.slice(1)] : sentences;
}
