// Verification of a Systematic Theology topic (M25, spec 8.25): 3 to 5 comprehension questions built ONLY from the topic's key verses and library passages,
// kept per topic x language x level (the same questions serve every student), and turned into spaced-repetition review cards on request.
import { createHash } from "node:crypto";
import { z } from "zod";
import { coreUrl } from "@/lib/knowledge/core-store";
import { refQuery } from "@/lib/knowledge/reference-db";
import { getVerses } from "@/lib/knowledge/search";
import { TOPIC_BY_ID } from "@/lib/knowledge/taxonomy";
import { LANG_INFO, type Lang } from "@/lib/i18n/languages";
import { completeText } from "@/lib/llm/router";
import { wrongLanguage } from "@/lib/teacher/language";
import { THEOLOGY_LEVELS, type TheologyLevel } from "@/lib/teacher/theology";
import { topChunksForTopic } from "./store";
import { fetchPassage } from "./translate";

export const QUIZ_REV = "2";
export const QuizQuestion = z.object({ question: z.string().min(8).max(220), answer: z.string().min(2).max(300), ref: z.string().max(40).optional() });
export const Quiz = z.object({ questions: z.array(QuizQuestion).min(3).max(5) });
export type Quiz = z.infer<typeof Quiz>;

export const quizKey = (topicId: string, lang: Lang, level: TheologyLevel) => `quiz:${topicId}:${createHash("sha256").update([QUIZ_REV, topicId, lang, level].join("|")).digest("hex").slice(0, 24)}`;

async function cached(key: string): Promise<Quiz | null> {
  const u = coreUrl();
  if (!u) return null;
  const r = await refQuery<{ response: unknown }>("select response from lesson_cache where key = $1", [key], u).catch(() => []);
  const p = Quiz.safeParse(r[0]?.response);
  return p.success ? p.data : null;
}
async function keep(key: string, topicId: string, quiz: Quiz) {
  const u = process.env.CACHE_DATABASE_URL;
  if (!u) return;
  await refQuery("insert into lesson_cache (key, topic_id, response) values ($1,$2,$3::jsonb) on conflict (key) do nothing", [key, topicId, JSON.stringify(quiz)], u).catch(() => undefined);
}

const SYSTEM = (lang: Lang, level: TheologyLevel) => `Você prepara a VERIFICAÇÃO de uma aula de teologia. Escreva de 3 a 5 perguntas de COMPREENSÃO (por quê, como, o que significa, qual a diferença), não de memorização pura, no nível ${level}, em ${LANG_INFO[lang].promptName}.
Use SOMENTE os TEXTOS e TRECHOS fornecidos, e IGNORE qualquer trecho que não trate do tema; as perguntas devem se entender sozinhas (nunca escreva "o trecho", "o texto do app" nem "segundo o app"); não acrescente fatos, datas, nomes nem versículos que não estejam neles. Cada resposta tem até 35 palavras. "ref" só se a resposta se apoia em um versículo dado (formato "REV.20.4").
Quando o tema tem posições diferentes, pergunte o que cada posição afirma, sem dizer qual é a certa.
Responda SOMENTE com JSON: {"questions":[{"question":"...","answer":"...","ref":"ROM.3.23"}]}`;

const clean = (raw: string) => { const a = raw.indexOf("{"), b = raw.lastIndexOf("}"); return JSON.parse(a >= 0 ? raw.slice(a, b + 1) : raw); };

/** The topic's verification questions: kept ones first, otherwise generated from the sources (null when the sources are too thin or the model is unavailable). */
export async function quizFor(topicId: string, lang: Lang, level: TheologyLevel, opts: { generate: boolean; versionId?: string }): Promise<Quiz | "needs_model" | null> {
  const topic = TOPIC_BY_ID.get(topicId);
  if (!topic || !(THEOLOGY_LEVELS as readonly string[]).includes(level)) return null;
  const key = quizKey(topicId, lang, level);
  const hit = await cached(key);
  if (hit) return hit;
  if (!opts.generate) return "needs_model";
  const versionId = opts.versionId ?? LANG_INFO[lang].defaultVersion;
  const verses = await getVerses(versionId, topic.verses.slice(0, 5)).catch(() => []);
  const picks = await topChunksForTopic(topicId, 4);
  const passages = (await Promise.all(picks.map((p) => fetchPassage(p.chunk_id)))).filter((p): p is NonNullable<typeof p> => !!p);
  if (verses.length + passages.length < 2) return null;
  const sources = [
    `TEMA: ${topic.name["pt-BR"]} (${topic.name.en})`,
    verses.length ? `TEXTOS:\n${verses.map((v) => `${v.ref}: ${v.text}`).join("\n")}` : "",
    passages.length ? `TRECHOS:\n${passages.map((p, i) => `[${i + 1}] ${p.title_path ?? p.work_id}\n${p.text.slice(0, 900)}`).join("\n\n")}` : "",
  ].filter(Boolean).join("\n\n");
  const allowed = new Set(verses.map((v) => v.ref));
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await completeText(SYSTEM(lang, level), sources + (attempt ? "\n\nLembrete: somente o JSON pedido." : ""), { maxTokens: 1200, temperature: 0.2 });
      const parsed = Quiz.safeParse(clean(String(r.out ?? r.text ?? "")));
      if (process.env.QUIZ_DEBUG) console.error("quiz raw:", String(r.out ?? r.text ?? "").slice(0, 600), parsed.success ? "" : JSON.stringify(parsed.error.issues).slice(0, 300));
      if (!parsed.success) continue;
      // a question that leans on "the app's text" does not stand alone: drop it (3 must remain)
      const standalone = parsed.data.questions.filter((q) => !/\b(do app|no app|o trecho|este trecho|segundo o texto|texto do app)\b/i.test(`${q.question} ${q.answer}`));
      if (standalone.length < 3) continue;
      const questions = standalone.map((q) => ({ ...q, ref: q.ref && allowed.has(q.ref) ? q.ref : undefined }));
      if (questions.some((q) => wrongLanguage(`${q.question} ${q.answer}`, LANG_INFO[lang].short))) continue;
      const quiz = { questions };
      await keep(key, topicId, quiz);
      return quiz;
    } catch {
      /* retry once */
    }
  }
  return null;
}

/** Cards for the student's review (spaced repetition): the questions of the quiz, never twice for the same question. */
export const cardRows = (userId: string, quiz: Quiz) => quiz.questions.map((q) => ({ user_id: userId, session_id: null as string | null, question: q.question, answer: q.answer, ref: q.ref ?? null }));
