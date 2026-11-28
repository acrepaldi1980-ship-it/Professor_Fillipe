// Systematic Theology lessons (M25, spec 8.25). A lesson is a free-study session whose context carries `theology: { topic_id, level }`
// (the topic comes from our own taxonomy, never from client text). This module builds the prompt layer, the retrieval hints and the cache key.
import { createHash } from "node:crypto";
import { SUBJECT_BY_ID, TOPIC_BY_ID, type TopicEntry } from "@/lib/knowledge/taxonomy";

export const THEOLOGY_LEVELS = ["beginner", "intermediate", "advanced", "ministerial"] as const;
export type TheologyLevel = (typeof THEOLOGY_LEVELS)[number];
/** Bump when the lesson prompt changes enough that kept openings should not be served again. */
export const THEOLOGY_PROMPT_REV = "2";

export interface TheologyCtx { topic: TopicEntry; level: TheologyLevel }

export function theologyOf(ctx?: Record<string, unknown>): TheologyCtx | null {
  const t = ctx?.theology as { topic_id?: unknown; level?: unknown } | undefined;
  if (!t || typeof t.topic_id !== "string") return null;
  const topic = TOPIC_BY_ID.get(t.topic_id);
  if (!topic) return null;
  const level = (THEOLOGY_LEVELS as readonly string[]).includes(String(t.level)) ? (t.level as TheologyLevel) : THEOLOGY_LEVELS[Math.min(topic.minLevel, 3) - 1];
  return { topic, level };
}

const LEVEL_NOTE: Record<TheologyLevel, string> = {
  beginner: "INICIANTE: linguagem simples, exemplos do dia a dia, sem jargão (explique cada termo na primeira vez); pouca história; no máximo 2 textos por fala.",
  intermediate: "INTERMEDIÁRIO: pode usar termos teológicos explicando-os; apresente a base bíblica com contexto e as principais posições.",
  advanced: "AVANÇADO (seminário): termos técnicos, original (hebraico/grego com Strong, só se estiver nos TRECHOS), história do debate, argumentos de cada posição com seus textos.",
  ministerial: "MINISTERIAL (pastor ou professor de EBD): além do conteúdo, entregue ao fim um esboço de aula de EBD e um esboço de sermão sobre o tema (esboço, nunca manuscrito, RA-10); sugira ilustrações e aplicações para o rebanho.",
};

/** Layer for a Systematic Theology lesson. Names and verses come from the taxonomy; every claim must still come from the retrieved passages (RA-09). */
export function layerTheology(ctx?: Record<string, unknown>): string {
  const th = theologyOf(ctx);
  if (!th) return "";
  const { topic, level } = th;
  const subject = SUBJECT_BY_ID.get(topic.subjectId);
  const subs = topic.parentId ? [] : (subject?.topics.find((t) => t.id === topic.id)?.subtopics ?? []).map((u) => u.name["pt-BR"]);
  return `MODO: TEOLOGIA SISTEMÁTICA. Matéria: ${subject?.name["pt-BR"] ?? ""}. Tema: ${topic.name["pt-BR"]} (${topic.name.en}).${subs.length ? ` Posições ou subtemas: ${subs.join("; ")}.` : ""} Textos-chave de partida: ${topic.verses.join(", ") || "a definir pelas fontes"}.
Nível do aluno neste módulo: ${LEVEL_NOTE[level]}
Conduza a AULA em blocos curtos, UM bloco por fala (RA-06: até 120 palavras, terminando em pergunta ou escolha), na ordem: 1) gancho (por que este tema importa para o aluno, RA-04) e o que ele já sabe (RA-05); 2) definição simples, com o termo original e o número de Strong se estiverem nos TRECHOS; 3) base bíblica (os textos principais, citados da versão do aluno); 4) desenvolvimento; 5) na história da Igreja (credos, concílios, obras do acervo, com autor e data); 6) o tema na linha do aluno; 7) outras visões: as MAIS FORTES de cada tradição, lado a lado, com os textos que cada uma usa e SEM declarar vencedora (RA-14), quando o tema tiver divergência; 8) aplicação; 9) verificação com 3 a 5 perguntas, uma de cada vez; 10) resumo em até 3 frases, desafio prático e o próximo tema sugerido (RA-08).
REGRAS DE FONTE DA AULA: nunca explique a origem ou a etimologia de uma palavra (grega, hebraica ou latina) que não esteja escrita nos TRECHOS; sem isso, diga só o sentido em português. Toda fala que ensina conteúdo cita pelo menos uma fonte dos TRECHOS (um texto bíblico ou uma obra do acervo); se os TRECHOS não trouxerem nada sobre o ponto, diga isso em vez de completar de memória.
Na PRIMEIRA fala entregue só o bloco 1 e a primeira parte do 2, e ofereça o caminho ("quer ver a base bíblica ou prefere as visões das tradições?"). Se o aluno pedir, pule blocos ou aprofunde.
Em doutrinas centrais comuns (Trindade, divindade de Cristo, ressurreição) ensine com clareza e cite os credos (RA-16). Em temas em que as tradições divergem, avise antes de apresentar (RA-14) e diga de qual camada vem cada informação (RA-11). Obra antiga superada por pesquisa mais recente: avise (RA-12). Nunca afirme o que não está nos TRECHOS (RA-09); o que o acervo não cobre, diga que o acervo ainda não cobre.
Termine a lição com "Fontes desta aula" em display_markdown (obra, autor, ano, licença). Responda 100% no idioma do aluno.`;
}

/** Extra terms and verses that steer retrieval toward the topic (the student's own message stays the main query). */
export function theologyRetrievalHints(ctx?: Record<string, unknown>): { text: string; refs: string[] } {
  const th = theologyOf(ctx);
  if (!th) return { text: "", refs: [] };
  const { topic } = th;
  return { text: [topic.name["pt-BR"], topic.name.en, ...topic.keywords.slice(0, 4)].join(" "), refs: topic.verses.slice(0, 6) };
}

/** Key of the shared cache for the opening of a lesson: topic x language x level x lenses x Bible version (+ minor, prompt revision). Nothing personal. */
export function theologyCacheKey(i: { topicId: string; locale: string; level: string; lenses: string[]; versionId: string; minor: boolean; layersVersion?: string | number | null }): string {
  const parts = ["theology", THEOLOGY_PROMPT_REV, i.layersVersion ?? "", i.topicId, i.locale, i.level, [...i.lenses].sort().join(","), i.versionId, i.minor ? "minor" : "adult"];
  return createHash("sha256").update(parts.join("|")).digest("hex");
}

export const THEOLOGY_BLOCKS = ["bible", "history", "views", "application", "verify", "summary"] as const;
export type TheologyBlock = (typeof THEOLOGY_BLOCKS)[number];
const BLOCK_WORDS: [TheologyBlock, RegExp][] = [
  ["bible", /\b(base b[ií]blic[ao]|bible basis|biblical basis|textos? (b[ií]blicos?|principais)|ver os textos)\b/i],
  ["views", /\b(vis[õo]es|tradi[çc][õo]es|views|traditions|visiones|tradiciones|visioni|tradizioni|lado a lado|side by side)\b/i],
  ["history", /\b(na hist[óo]ria|hist[óo]ria da igreja|church history|in history|historia de la iglesia|storia della chiesa)\b/i],
  ["application", /\b(aplica[çc][ãa]o|application|aplicaci[óo]n|applicazione|na pr[áa]tica)\b/i],
  ["verify", /\b(verifica[çc][ãa]o|verificar|me pergunte|pergunt(e|as) para mim|quiz|check my|verifica|verificaci[óo]n)\b/i],
  ["summary", /\b(resumo|resumir|summary|summarize|resumen|riassunto)\b/i],
];
/** Which lesson block a short student message asks for ("quero a base bíblica", "mostre as visões"), or null when it is something else (a free question, a long text). */
export function blockOf(text: string): TheologyBlock | null {
  const t = text.trim();
  if (t.length > 90) return null;
  const hits = BLOCK_WORDS.filter(([, re]) => re.test(t)).map(([b]) => b);
  return hits.length === 1 ? hits[0] : null;
}

/** Key of the kept block of a lesson: same ingredients as the opening plus the block. Nothing personal. */
export function theologyBlockKey(i: { topicId: string; locale: string; level: string; lenses: string[]; versionId: string; minor: boolean; block: TheologyBlock; layersVersion?: string | number | null }): string {
  const parts = ["theology-block", THEOLOGY_PROMPT_REV, i.layersVersion ?? "", i.topicId, i.locale, i.level, [...i.lenses].sort().join(","), i.versionId, i.minor ? "minor" : "adult", i.block];
  return createHash("sha256").update(parts.join("|")).digest("hex");
}
