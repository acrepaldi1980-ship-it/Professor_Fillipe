// The written explanation of a Systematic Theology topic (what the student reads WITHOUT calling the teacher): what it is, what the Bible says, how the traditions read it, why it matters.
// Written once per topic and language from the topic's key verses and library passages only (RA-09), kept and shared by every student; the teacher's lesson is the way to go deeper.
import { createHash } from "node:crypto";
import { z } from "zod";
import { coreUrl } from "@/lib/knowledge/core-store";
import { refQuery } from "@/lib/knowledge/reference-db";
import { expandRefs } from "@/lib/knowledge/refs-parser";
import { getVerses } from "@/lib/knowledge/search";
import { SUBJECT_BY_ID, TOPIC_BY_ID, tName } from "@/lib/knowledge/taxonomy";
import { LANG_INFO, type Lang } from "@/lib/i18n/languages";
import { completeJson } from "@/lib/llm/router";
import { wrongLanguage } from "@/lib/teacher/language";
import { unreal } from "@/lib/verify";
import { topChunksForTopic } from "./store";
import { fetchPassage } from "./translate";

export const EXPLAIN_REV = "1";
export const Explain = z.object({
  intro: z.string().min(80).max(900),
  sections: z.array(z.object({ heading: z.string().min(3).max(90), body: z.string().min(120).max(1500), refs: z.array(z.string().regex(/^[1-3A-Z]{3}\.\d+\.\d+(-\d+)?$/)).max(6).default([]) })).min(3).max(5),
  views: z.array(z.object({ label: z.string().min(2).max(90), text: z.string().min(40).max(500) })).max(4).default([]),
  key_points: z.array(z.string().min(10).max(220)).min(3).max(5),
});
export type Explain = z.infer<typeof Explain>;

export const explainKey = (topicId: string, lang: Lang) => `explain:${topicId}:${createHash("sha256").update([EXPLAIN_REV, topicId, lang].join("|")).digest("hex").slice(0, 24)}`;

export async function cachedExplain(topicId: string, lang: Lang): Promise<Explain | null> {
  const u = coreUrl();
  if (!u) return null;
  const r = await refQuery<{ response: unknown }>("select response from lesson_cache where key = $1", [explainKey(topicId, lang)], u).catch(() => []);
  const p = Explain.safeParse(r[0]?.response);
  return p.success ? p.data : null;
}
async function keep(topicId: string, lang: Lang, ex: Explain) {
  const u = process.env.CACHE_DATABASE_URL;
  if (!u) return;
  await refQuery("insert into lesson_cache (key, topic_id, response) values ($1,$2,$3::jsonb) on conflict (key) do update set response = excluded.response, created_at = now()", [explainKey(topicId, lang), topicId, JSON.stringify(ex)], u).catch(() => undefined);
}

const SYSTEM = (lang: Lang, name: string, subject: string) => `Você escreve a EXPLICAÇÃO ESCRITA de um tema de Teologia Sistemática para um aluno que quer ler, sem o professor, em ${LANG_INFO[lang].promptName}. Tema: "${name}" (matéria: ${subject}).
Escreva como um bom manual didático: claro, acolhedor, sem jargão sem explicar (explique o termo técnico na primeira vez), parágrafos curtos, tom respeitoso com todas as tradições cristãs.
REGRAS: (1) use SOMENTE os TEXTOS BÍBLICOS e os TRECHOS fornecidos; não invente versículo, citação, autor, data, nome nem palavra do original; (2) quando citar um versículo, use apenas os fornecidos, escrevendo a referência por extenso no texto (ex.: "Romanos 3:23") e repetindo o código canônico no campo "refs" da seção (ex.: ["ROM.3.23"]); (3) quando as tradições divergem, mostre as leituras lado a lado, atribuindo cada uma a quem a defende, sem declarar vencedora (campo "views"); (4) em doutrinas centrais comuns (Trindade, divindade de Cristo, ressurreição) ensine com clareza e cite os credos se aparecerem nos trechos; (5) nunca descreva o rosto de Jesus nem represente Deus Pai; sem política partidária.
FORMATO (JSON, tudo no idioma pedido): {"intro":"2 a 4 frases: o que é este tema e por que importa para quem estuda","sections":[{"heading":"O que é","body":"...","refs":[]},{"heading":"O que a Bíblia diz","body":"...","refs":["ROM.3.23"]},{"heading":"Como as tradições entendem" (só se os trechos mostrarem posições; senão use "Para entender melhor"),"body":"...","refs":[]},{"heading":"Por que isso importa","body":"...","refs":[]}],"views":[{"label":"nome da posição ou tradição","text":"o que ela afirma, em 1 a 3 frases"}],"key_points":["3 a 5 frases curtas para guardar"]}
Cada seção tem de 90 a 180 palavras. Traduza os títulos das seções para o idioma pedido.`;

export interface ExplainSources { verses: { ref: string; text: string }[]; passages: { id: string; title: string; text: string }[]; views: string[] }
/** Everything the explanation may rely on: the verses of the topic with their text and the best library passages (excerpts). */
export async function sourcesFor(topicId: string, lang: Lang): Promise<ExplainSources> {
  const t = TOPIC_BY_ID.get(topicId);
  if (!t) return { verses: [], passages: [], views: [] };
  const main = t.parentId ? TOPIC_BY_ID.get(t.parentId)! : t;
  const vs = await getVerses(LANG_INFO[lang].defaultVersion, t.verses.slice(0, 8)).catch(() => []);
  const picks = await topChunksForTopic(topicId, 6).catch(() => []);
  const passages: ExplainSources["passages"] = [];
  for (const p of picks) {
    const row = await fetchPassage(p.chunk_id).catch(() => null);
    if (row) passages.push({ id: row.id, title: row.title_path ?? row.work_id, text: row.text.slice(0, 1200) });
    if (passages.length >= 4) break;
  }
  const views = (main.parentId ? [] : [...TOPIC_BY_ID.values()].filter((x) => x.parentId === main.id)).map((x) => tName(x.name, lang));
  return { verses: vs.map((v) => ({ ref: v.ref, text: v.text })), passages, views };
}

/** Writes (and keeps) the explanation of a topic. Returns null when the model is not available or the answer does not pass the checks. */
export async function writeExplain(topicId: string, lang: Lang): Promise<Explain | null> {
  const t = TOPIC_BY_ID.get(topicId);
  if (!t) return null;
  const src = await sourcesFor(topicId, lang);
  if (src.verses.length + src.passages.length < 2) return null;
  const subject = tName(SUBJECT_BY_ID.get(t.subjectId)!.name, lang);
  const user = [
    `TEMA: ${tName(t.name, lang)}. Palavras-chave: ${t.keywords.slice(0, 8).join(", ")}.`,
    src.views.length ? `POSIÇÕES E SUBTEMAS: ${src.views.join("; ")}` : "",
    src.verses.length ? `TEXTOS BÍBLICOS:\n${src.verses.map((v) => `${v.ref}: ${v.text}`).join("\n")}` : "",
    src.passages.length ? `TRECHOS DAS OBRAS:\n${src.passages.map((p, i) => `[${i + 1}] ${p.title}\n${p.text}`).join("\n\n")}` : "",
  ].filter(Boolean).join("\n\n");
  const allowed = new Set(expandRefs(src.verses.map((v) => v.ref)).concat(src.verses.map((v) => v.ref)));
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await completeJson(SYSTEM(lang, tName(t.name, lang), subject), user + (attempt ? "\n\nLembrete: somente o JSON pedido, no formato exato, com versículos só da lista." : ""), { maxTokens: 3500, temperature: 0.3, deadlineMs: 55_000 });
      const p = Explain.safeParse(r.out);
      if (!p.success) continue;
      const ex = p.data;
      const all = [ex.intro, ...ex.sections.map((s) => s.body), ...ex.views.map((v) => v.text), ...ex.key_points].join("\n");
      if (unreal(all, allowed).length) continue; // a verse that was not given: not accepted
      if (ex.sections.some((s) => s.refs.some((x) => !allowed.has(x.split("-")[0])))) continue;
      if (wrongLanguage(all, LANG_INFO[lang].short)) continue;
      await keep(topicId, lang, ex);
      return ex;
    } catch { /* try once more */ }
  }
  return null;
}
