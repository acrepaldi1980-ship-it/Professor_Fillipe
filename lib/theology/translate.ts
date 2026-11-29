// Multilingual layer of the library (M25, spec 8.25): a passage is indexed in its original language; its translation is made on demand and kept for good.
//  - fixed theological glossary per language: the same concept always gets the same term;
//  - Bible quotations inside the work are replaced, when the passage lists the reference, by the verse in the STUDENT'S version (marker ⟦REF⟧ in the kept text, resolved on reading);
//  - "Ver original" and the "Traduzido de" seal are always available.
import { coreUrl } from "@/lib/knowledge/core-store";
import { getVerses } from "@/lib/knowledge/search";
import { refQuery, shardUrls } from "@/lib/knowledge/reference-db";
import { formatRefPt } from "@/lib/knowledge/refs-parser";
import { LANG_INFO, type Lang } from "@/lib/i18n/languages";
import { completeText } from "@/lib/llm/router";
import { wrongLanguage } from "@/lib/teacher/language";
import { topChunksForTopic } from "./store";

export interface PassageRow { id: string; work_id: string; title_path: string | null; text: string; language: string; refs: string[]; kind: string }
const MARK = /⟦([1-3]?[A-Z]{2,3}\.\d{1,3}\.\d{1,3})⟧/g;

export async function fetchPassage(id: string): Promise<PassageRow | null> {
  const urls = [...new Set([coreUrl(), ...shardUrls()].filter((u): u is string => !!u))];
  for (const u of urls) {
    const rows = await refQuery<PassageRow>("select id, work_id, title_path, text, language, refs, kind from chunks where id = $1", [id], u).catch(() => [] as PassageRow[]);
    if (rows[0]) return rows[0];
  }
  return null;
}

export async function glossaryTerms(lang: Lang): Promise<{ concept: string; term: string }[]> {
  const u = coreUrl();
  if (!u) return [];
  return refQuery<{ concept: string; term: string }>("select concept, term from theology_glossary where lang = $1", [lang], u).catch(() => []);
}

export async function cachedTranslation(chunkId: string, lang: Lang): Promise<string | null> {
  const u = coreUrl();
  if (!u) return null;
  const r = await refQuery<{ body: string }>("select body from chunk_translations where chunk_id = $1 and lang = $2", [chunkId, lang], u).catch(() => []);
  return r[0]?.body ?? null;
}

async function keepTranslation(chunkId: string, lang: Lang, body: string, model: string) {
  const u = process.env.CACHE_DATABASE_URL;
  if (!u) return;
  await refQuery("insert into chunk_translations (chunk_id, lang, body, model) values ($1,$2,$3,$4) on conflict (chunk_id, lang) do nothing", [chunkId, lang, body, model], u).catch(() => undefined);
}

const SYSTEM = (lang: Lang, terms: { concept: string; term: string }[], refs: string[]) => `Você é tradutor de obras teológicas. Traduza o TEXTO para ${LANG_INFO[lang].promptName}, fiel e claro, sem resumir, sem comentar e sem acrescentar nada.
Regras: (1) use SEMPRE estes termos teológicos fixos: ${terms.map((t) => t.term).join("; ")}; (2) nomes bíblicos na forma tradicional do idioma de destino; (3) mantenha números, títulos e parágrafos; (4) quando o texto CITAR literalmente um versículo e a referência dele estiver nesta lista [${refs.join(", ")}], troque a citação por ⟦REFERÊNCIA⟧ (exemplo: ⟦ROM.3.23⟧) e não escreva o versículo; nunca invente referências; (5) responda só com a tradução.`;

/** The translation with Bible markers resolved into the student's version (or into the plain reference when the verse is not there). */
export async function resolveMarkers(text: string, versionId: string, lang: Lang): Promise<string> {
  const refs = [...new Set([...text.matchAll(MARK)].map((m) => m[1]))].slice(0, 12);
  if (!refs.length) return text;
  const verses = await getVerses(versionId, refs).catch(() => []);
  const byRef = new Map(verses.map((v) => [v.ref, v.text]));
  return text.replace(MARK, (_m, ref: string) => {
    const label = formatRefPt(ref, lang);
    const v = byRef.get(ref);
    return v ? `“${v}” (${label})` : `(${label})`;
  });
}

export interface PassageView { id: string; work_id: string; title: string; language: string; original: string; text: string; translated: boolean; from_language: string | null; /** the translation could not be made now: `text` is the original, to be shown with a notice */ translation_failed?: boolean }

/** The passage in its original language, for when a translation cannot be made now: the reader still opens, with a notice, instead of failing. */
export async function originalOnly(chunkId: string): Promise<PassageView | null> {
  const p = await fetchPassage(chunkId);
  return p ? { id: p.id, work_id: p.work_id, title: p.title_path ?? "", language: p.language, original: p.text, text: p.text, translated: false, from_language: p.language, translation_failed: true } : null;
}

/** The passage for a student: the original if it is already in the student's language, otherwise its (cached or new) translation. null = not available now. */
export async function passageForStudent(chunkId: string, lang: Lang, versionId: string, opts: { allowModel: boolean }): Promise<PassageView | "needs_model" | null> {
  const p = await fetchPassage(chunkId);
  if (!p) return null;
  const want = LANG_INFO[lang].short;
  const base = { id: p.id, work_id: p.work_id, title: p.title_path ?? "", language: p.language, original: p.text };
  if (p.language === want) return { ...base, text: p.text, translated: false, from_language: null };
  let body = await cachedTranslation(p.id, lang);
  if (!body) {
    if (!opts.allowModel) return "needs_model";
    const terms = await glossaryTerms(lang);
    try {
      const r = await completeText(SYSTEM(lang, terms, p.refs.slice(0, 20)), p.text.slice(0, 6000), { maxTokens: 2200, temperature: 0.1 });
      body = (r.text ?? "").trim();
    } catch {
      return null;
    }
    if (body.length < Math.min(40, p.text.length / 4) || wrongLanguage(body.replace(MARK, ""), want)) return null;
    await keepTranslation(p.id, lang, body, "free-llm");
  }
  return { ...base, text: await resolveMarkers(body, versionId, lang), translated: true, from_language: p.language };
}

export interface TopicPassage { id: string; work_id: string; title: string; language: string; snippet: string; translated: boolean }
/** The best library passages of a topic, with what the student can read right away (the original if it is in their language, a kept translation, or "translate on demand"). */
export async function topicPassages(topicId: string, lang: Lang, limit = 8): Promise<TopicPassage[]> {
  const picks = await topChunksForTopic(topicId, limit);
  const out: TopicPassage[] = [];
  for (const p of picks) {
    const row = await fetchPassage(p.chunk_id);
    if (!row) continue;
    const want = LANG_INFO[lang].short;
    const cached = row.language === want ? null : await cachedTranslation(row.id, lang);
    out.push({ id: row.id, work_id: row.work_id, title: row.title_path ?? "", language: row.language, snippet: (cached ?? row.text).replace(MARK, "").slice(0, 280), translated: row.language !== want && !!cached });
  }
  return out;
}
