// Rádio do Filipe: turns a student's context into the script of one episode. The reading is the Bible text itself (verbatim from the student's version); the explanation,
// prayer and question are written by the model from that text and the library, then checked like any other answer ("Conferido no texto").
import { z } from "zod";
import { LANG_INFO, toLang, type Lang } from "../i18n/languages";
import { formatRefPt } from "../knowledge/refs-parser";
import { getVerses, searchChunks } from "../knowledge/search";
import { completeJson } from "../llm/router";
import { verifyQuotes } from "../verify";
import { prepareForSpeech } from "../voice/speech-text";
import type { TeacherResponse } from "../teacher/schema";
import { countWords, sentencePieces, wordBudget, type DayKind, type EpisodeMinutes, type ScriptSegment } from "./script";

export interface DueCard { question: string; answer: string; ref?: string | null }
export interface RadioContext {
  name: string;
  lang: Lang;
  versionId: string;
  minutes: EpisodeMinutes;
  kind: DayKind;
  /** The passage of the day (canonical ref or range) and why it was chosen. */
  reading: { ref: string; title: string; goal?: string };
  dueCards: DueCard[];
  /** Notes the student took at Sunday's service (Prompt 4.2), when there are any. */
  sermonNotes?: string | null;
  /** What was studied in the last days (titles), for Saturday's recap. */
  weekTitles?: string[];
}

/** Fallback readings when the student has no active path: short passages in a rotation through Psalms, Gospels and letters. */
export const DEFAULT_READINGS: { ref: string; title: string }[] = [
  { ref: "PSA.23.1-6", title: "O Senhor é o meu pastor" }, { ref: "JHN.1.1-14", title: "No princípio era a Palavra" }, { ref: "ROM.8.28-39", title: "Nada nos separa do amor de Deus" },
  { ref: "PSA.1.1-6", title: "Dois caminhos" }, { ref: "MAT.5.1-12", title: "As bem-aventuranças" }, { ref: "PHP.4.4-9", title: "Alegrai-vos no Senhor" },
  { ref: "PSA.121.1-8", title: "O Senhor é quem te guarda" }, { ref: "LUK.15.11-24", title: "O filho pródigo" }, { ref: "ISA.40.28-31", title: "Os que esperam no Senhor" },
  { ref: "JHN.3.1-17", title: "Nicodemos e o novo nascimento" }, { ref: "1CO.13.1-13", title: "O amor" }, { ref: "PSA.51.1-12", title: "Um coração limpo" },
  { ref: "MAT.6.5-15", title: "A oração do Senhor" }, { ref: "EPH.2.1-10", title: "Salvos pela graça" }, { ref: "PSA.139.1-12", title: "O Senhor me conhece" },
  { ref: "LUK.10.25-37", title: "O bom samaritano" }, { ref: "COL.3.12-17", title: "Revesti-vos de amor" }, { ref: "PSA.27.1-8", title: "O Senhor é a minha luz" },
  { ref: "JHN.15.1-11", title: "A videira e os ramos" }, { ref: "HEB.11.1-6", title: "O que é a fé" }, { ref: "PSA.103.1-13", title: "Bendize, ó minha alma" },
  { ref: "MRK.4.35-41", title: "A tempestade acalmada" }, { ref: "JAS.1.2-8", title: "Sabedoria nas provações" }, { ref: "JHN.10.1-15", title: "O bom pastor" },
];
/** "PSA.23.1-6" → "PSA.23.1-PSA.23.6": the parser takes ranges in the long form. */
const longForm = (ref: string) => { const m = ref.match(/^(\w+)\.(\d+)\.(\d+)-(\d+)$/); return m ? `${m[1]}.${m[2]}.${m[3]}-${m[1]}.${m[2]}.${m[4]}` : ref; };
export const defaultReading = (dayOfYear: number) => { const r = DEFAULT_READINGS[dayOfYear % DEFAULT_READINGS.length]; return { ref: longForm(r.ref), title: r.title }; };

const take = (text: string, words: number) => { const w = text.split(/\s+/); return w.length <= words ? text : w.slice(0, words).join(" "); };

/** The text of the passage in the student's version, cut at the verse where the reading budget ends. Never altered. */
export async function readingFor(versionId: string, ref: string, maxWords: number): Promise<{ ref: string; text: string; words: number } | null> {
  let found = await getVerses(versionId, [ref]).catch(() => []);
  // a long range (Genesis 1:1 to 3:24) may be refused: the chapter where it starts is enough, the budget cuts it anyway
  if (!found.length) found = await getVerses(versionId, [ref.split("-")[0].split(".").slice(0, 2).join(".")]).catch(() => []);
  const verses = found.slice().sort((a, b) => a.ref.localeCompare(b.ref, undefined, { numeric: true }));
  if (!verses.length) return null;
  const used: typeof verses = [];
  let words = 0;
  for (const v of verses) { const n = countWords(v.text); if (used.length && words + n > maxWords) break; used.push(v); words += n; }
  const first = used[0].ref, last = used[used.length - 1].ref;
  return { ref: used.length > 1 ? `${first}-${last}` : first, text: used.map((v) => v.text.trim()).join(" "), words };
}

const Parts = z.object({ explanation: z.string().min(40), prayer: z.string().min(10), question: z.string().min(8), recap: z.string().optional(), heart: z.string().optional(), sermon: z.string().optional() });

const SYSTEM = (lang: Lang, name: string, kind: DayKind, budget: Record<string, number>) => `Você é o Professor Filipe, professor de Bíblia e teologia, acolhedor, didático, com humor leve. Você é uma IA (se perguntarem); nunca diz ser humano nem pastor.
Escreva o ROTEIRO FALADO de um episódio de rádio para ${name}, em ${LANG_INFO[lang].promptName}, para ouvir no trânsito ou na cozinha, sem olhar para a tela. Fale como um amigo: frases curtas, voz calorosa, sem listas, sem títulos, sem markdown, sem emojis, sem presumir onde o ouvinte está nem o que ele está fazendo (nada de "você está no trânsito" ou "no caminho do trabalho"), sem dizer números de versículo em forma de lista.
REGRAS: use SOMENTE o TEXTO BÍBLICO e os TRECHOS fornecidos; nunca invente versículo, citação, autor, data nem palavra do original. Quando citar o texto entre aspas, copie as palavras exatamente como estão no TEXTO BÍBLICO. Não represente o rosto de Jesus nem Deus Pai. Não tome partido político nem entre igrejas. Não dê aconselhamento; se o tema for sofrimento, acolha em uma frase.
FORMATO DA EXPLICAÇÃO (espelho e graça), em ${budget.explanation ?? 0} palavras: primeiro o ESPELHO (o que este texto mostra sobre nós e sobre uma situação real do dia a dia de quem escuta, com um exemplo concreto), depois a GRAÇA (onde o texto aponta para Cristo e para o que Deus já fez, sem moralismo). Não use as palavras "espelho" e "graça" como títulos.
ORAÇÃO: curta (${budget.prayer ?? 60} palavras), simples, em primeira pessoa do plural, ligada ao texto. PERGUNTA PARA LEVAR NO DIA: uma só, prática, que o aluno responda sozinho durante o dia (${budget.question ?? 40} palavras no máximo).
${kind === "saturday" ? `RECAPITULAÇÃO DA SEMANA (${budget.recap} palavras): conte o fio condutor dos temas estudados nos últimos dias, em tom de conversa; "explanation" fica com a mesma recapitulação.` : ""}${kind === "sunday" ? `PREPARANDO O CORAÇÃO PARA O CULTO (${budget.heart} palavras): uma meditação curta e tranquila, sem pressa, sobre chegar à igreja com o coração aberto; "explanation" repete essa meditação.` : ""}
Responda SOMENTE com JSON: {"explanation":"...","prayer":"...","question":"..."${kind === "saturday" ? ',"recap":"..."' : ""}${kind === "sunday" ? ',"heart":"..."' : ""}${kind === "monday" ? ',"sermon":"... (só se houver ANOTAÇÕES DO CULTO)"' : ""}}`;

const OPENINGS: Record<Lang, string[]> = {
  "pt-BR": ["Bom dia, {name}! Aqui é o Professor Filipe, e este é o seu episódio de hoje.", "Oi, {name}! Que bom ter você comigo. Vamos começar o dia com a Palavra?", "{name}, que bom ter você de volta à Rádio do Filipe. Prepare o coração: hoje tem uma boa conversa pela frente."],
  en: ["Good morning, {name}! This is Professor Filipe, and this is your episode for today.", "Hi, {name}! So glad you are here. Shall we start the day with the Word?", "{name}, welcome back to Filipe's Radio. Get your heart ready: a good conversation is ahead."],
  es: ["¡Buenos días, {name}! Soy el Profesor Filipe, y este es tu episodio de hoy.", "¡Hola, {name}! Qué alegría tenerte aquí. ¿Empezamos el día con la Palabra?", "{name}, qué alegría tenerte de vuelta en la Radio de Filipe. Prepara el corazón: hay una buena conversación por delante."],
  it: ["Buongiorno, {name}! Sono il Professor Filipe, e questo è il tuo episodio di oggi.", "Ciao, {name}! Che bello averti qui. Cominciamo la giornata con la Parola?", "{name}, che bello ritrovarti alla Radio di Filipe. Prepara il cuore: ci aspetta una bella conversazione."],
};
const L = {
  "pt-BR": { read: "Leitura de {ref}.", review: "Agora, uma revisão rápida. Vou perguntar, você tenta responder em voz alta, e depois eu digo a resposta.", q: "Pergunta:", a: "Resposta:", noReview: "", closeIntro: "Vamos orar juntos.", questionIntro: "E a pergunta para levar no seu dia:", bye: "Até amanhã, {name}. Que a graça vá com você.", sermon: "Na segunda-feira, vale retomar a mensagem de domingo. Você anotou isto:" },
  en: { read: "Reading of {ref}.", review: "Now, a quick review. I ask, you try to answer out loud, and then I tell you the answer.", q: "Question:", a: "Answer:", noReview: "", closeIntro: "Let us pray together.", questionIntro: "And here is the question to carry through your day:", bye: "See you tomorrow, {name}. May grace go with you.", sermon: "On Mondays it is good to revisit Sunday's message. You wrote down:" },
  es: { read: "Lectura de {ref}.", review: "Ahora, un repaso rápido. Yo pregunto, tú intentas responder en voz alta, y luego te digo la respuesta.", q: "Pregunta:", a: "Respuesta:", noReview: "", closeIntro: "Oremos juntos.", questionIntro: "Y esta es la pregunta para llevar en tu día:", bye: "Hasta mañana, {name}. Que la gracia te acompañe.", sermon: "El lunes conviene retomar el mensaje del domingo. Tú anotaste:" },
  it: { read: "Lettura di {ref}.", review: "Ora, un ripasso veloce. Io faccio la domanda, tu provi a rispondere ad alta voce, e poi ti dico la risposta.", q: "Domanda:", a: "Risposta:", noReview: "", closeIntro: "Preghiamo insieme.", questionIntro: "Ed ecco la domanda da portare con te durante la giornata:", bye: "A domani, {name}. La grazia ti accompagni.", sermon: "Il lunedì è bene riprendere il messaggio di domenica. Hai annotato:" },
} as const;
const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");

export interface ComposeResult { segments: ScriptSegment[]; title: string; usage: { llm?: { endpoint: string; ms: number }; words: number }; verification: { exact: number; paraphrased: number; corrected: number } }

/** Builds the whole script. The model is called once; everything else is deterministic. Throws when the model cannot be reached (the episode is retried later). */
export async function composeEpisode(ctx0: RadioContext, now = new Date()): Promise<ComposeResult> {
  let ctx = ctx0;
  const lang = toLang(ctx.lang);
  const hasReview = ctx.dueCards.length > 0;
  // Saturday's recap only makes sense with at least two real topics of the week; otherwise it is a normal day (the model must never invent what was studied)
  if (ctx.kind === "saturday" && (ctx.weekTitles?.length ?? 0) < 2) ctx = { ...ctx, kind: "weekday" };
  const hasSermon = ctx.kind === "monday" && !!ctx.sermonNotes?.trim();
  const budget = wordBudget(ctx.minutes, ctx.kind, hasReview, hasSermon);
  const reading = await readingFor(ctx.versionId, ctx.reading.ref, Math.max(40, budget.reading ?? 120));
  if (!reading) throw new Error("reading_not_found");
  const label = formatRefPt(reading.ref, lang);
  // a short passage frees minutes: they go to the explanation (or the recap / meditation), so the episode still lasts what the student chose
  const spare = Math.max(0, (budget.reading ?? 0) - reading.words);
  const main = ctx.kind === "saturday" ? "recap" : ctx.kind === "sunday" ? "heart" : "explanation";
  // measured: models write ~15% less than asked, so the written parts are asked 15% longer (episodes of 10 minutes came out at 8 min 20 s)
  budget[main] = Math.round(((budget[main] ?? 0) + spare) * 1.15);

  // sources for the explanation: a few passages of the library about this text
  let passages = "";
  if (ctx.kind !== "sunday") {
    const found = await searchChunks(`${ctx.reading.title} ${label}`, { lenses: [], limit: 3 } as never).catch(() => ({ chunks: [] as { title_path: string | null; text: string }[] }));
    passages = found.chunks.slice(0, 3).map((c, i) => `[${i + 1}] ${c.title_path ?? ""}\n${take(c.text, 160)}`).join("\n\n");
  }
  const user = [
    `ALUNO: ${ctx.name}. Dia: ${ctx.kind}. Tema: ${ctx.reading.title}.${ctx.reading.goal ? ` Objetivo do dia: ${ctx.reading.goal}` : ""}`,
    `TEXTO BÍBLICO (${label}):\n${reading.text}`,
    passages ? `TRECHOS DO ACERVO:\n${passages}` : "",
    ctx.kind === "saturday" ? `TEMAS DA SEMANA: ${(ctx.weekTitles ?? [ctx.reading.title]).join("; ")}` : "",
    hasSermon ? `ANOTAÇÕES DO CULTO (do aluno):\n${take(ctx.sermonNotes!, 220)}` : "",
  ].filter(Boolean).join("\n\n");

  let parts: z.infer<typeof Parts> | null = null;
  let llm: { endpoint: string; ms: number } | undefined;
  let short: z.infer<typeof Parts> | null = null;
  for (let attempt = 0; attempt < 2 && !parts; attempt++) {
    const r = await completeJson(SYSTEM(lang, ctx.name, ctx.kind, budget), user + (attempt ? `\n\nLembrete: somente o JSON pedido. A explicação anterior ficou curta demais: escreva no tamanho pedido (${budget.explanation ?? budget.recap ?? budget.heart} palavras), com um exemplo concreto do dia a dia.` : ""), { maxTokens: 4500, temperature: 0.5, deadlineMs: 40_000 });
    const p = Parts.safeParse(r.out);
    // too short to fill the minutes chosen: try once more, asking for the full length
    const wanted = ctx.kind === "saturday" ? budget.recap : ctx.kind === "sunday" ? budget.heart : budget.explanation;
    if (p.success && attempt === 0 && wanted && countWords(p.data.explanation) < wanted * 0.85) { parts = null; short = p.data; continue; }
    if (p.success) { parts = p.data; llm = { endpoint: r.endpoint, ms: r.ms }; }
  }
  if (!parts && short) parts = short;
  if (!parts) throw new Error("script_invalid");
  // models tend to write less than asked: when the explanation is still well under its share, one more layer (context, then how traditions read it) fills the minutes
  const target = ctx.kind === "saturday" ? budget.recap : ctx.kind === "sunday" ? budget.heart : budget.explanation;
  const have = countWords(ctx.kind === "saturday" ? (parts.recap ?? parts.explanation) : ctx.kind === "sunday" ? (parts.heart ?? parts.explanation) : parts.explanation);
  if (target && target - have > 120 && ctx.kind !== "sunday") {
    try {
      const gap = Math.min(target - have, 600);
      const more = await completeJson(
        `Você é o Professor Filipe, em um episódio de rádio para ${ctx.name}, em ${LANG_INFO[lang].promptName}. Continue a explicação que já foi dita, acrescentando a PRÓXIMA CAMADA em cerca de ${gap} palavras: o contexto histórico e literário do texto e, se o tema permitir, como tradições cristãs diferentes costumam lê-lo, lado a lado e sem declarar vencedora. Use SOMENTE o TEXTO BÍBLICO e os TRECHOS; não repita o que já foi dito; sem listas nem markdown; sem inventar versículo, autor ou data; frases curtas de voz de rádio; termine com uma pergunta curta ao ouvinte. Responda SOMENTE com JSON: {"more":"..."}`,
        `${user}\n\nJÁ DITO:\n${take(parts.explanation, 400)}`, { maxTokens: 2500, temperature: 0.5, deadlineMs: 30_000 },
      );
      const extra = z.object({ more: z.string().min(40) }).safeParse(more.out);
      if (extra.success) { if (ctx.kind === "saturday" && parts.recap) parts.recap += ` ${extra.data.more}`; else parts.explanation += ` ${extra.data.more}`; }
    } catch { /* the episode is a little shorter than chosen; it still goes out */ }
  }

  // "Conferido no texto": quotations in the written parts are compared with the reading before anything is voiced
  const draft = { speech: [parts.explanation, parts.recap, parts.heart, parts.sermon, parts.prayer].filter(Boolean).join("\n"), display_markdown: "", citations: [{ type: "bible", ref: reading.ref, version_id: ctx.versionId }], visuals: [], next_options: [], pastoral_flag: false } as unknown as TeacherResponse;
  const checked = await verifyQuotes(draft, { getVerses: (v, r) => getVerses(v, r), lang });
  const lines = checked.response.speech.split("\n");
  const fixed = (orig: string | undefined, i: number) => (orig ? lines[i] ?? orig : undefined);
  let li = 0;
  const explanation = fixed(parts.explanation, li++)!;
  const recap = parts.recap ? fixed(parts.recap, li++) : undefined;
  const heart = parts.heart ? fixed(parts.heart, li++) : undefined;
  const sermonPart = parts.sermon ? fixed(parts.sermon, li++) : undefined;
  const prayer = fixed(parts.prayer, li++)!;

  const v = { name: ctx.name, ref: label };
  const segs: { kind: ScriptSegment["kind"]; text: string; ref?: string }[] = [];
  segs.push({ kind: "opening", text: fill(OPENINGS[lang][(now.getUTCDate() + ctx.name.length) % OPENINGS[lang].length], v) });
  segs.push({ kind: "reading", text: `${fill(L[lang].read, v)} ${reading.text}`, ref: reading.ref });
  if (ctx.kind === "saturday" && recap) segs.push({ kind: "recap", text: recap });
  else if (ctx.kind === "sunday" && heart) segs.push({ kind: "heart", text: heart });
  else segs.push({ kind: "explanation", text: explanation });
  if (hasSermon && sermonPart) segs.push({ kind: "sermon", text: `${L[lang].sermon} ${take(ctx.sermonNotes!, 90)} ${sermonPart}` });
  if (hasReview && ctx.kind !== "sunday") {
    const perCard = Math.max(30, Math.floor((budget.review ?? 120) / Math.min(ctx.dueCards.length, 5)));
    const cards = ctx.dueCards.slice(0, 5).map((c) => `${L[lang].q} ${c.question} ... ${L[lang].a} ${take(c.answer, perCard)}`);
    segs.push({ kind: "review", text: `${L[lang].review} ${cards.join(" ")}` });
  }
  segs.push({ kind: "prayer", text: `${L[lang].closeIntro} ${prayer}` });
  segs.push({ kind: "question", text: `${L[lang].questionIntro} ${parts.question} ${fill(L[lang].bye, v)}` });

  // pieces of whole sentences, in speech form (references and names spelled out for the voice)
  const segments: ScriptSegment[] = [];
  for (const s of segs) for (const piece of sentencePieces(prepareForSpeech(s.text, lang))) segments.push({ id: `${segments.length}`, kind: s.kind, text: piece, ref: s.ref });
  return { segments, title: ctx.reading.title, usage: { llm, words: segments.reduce((n, s) => n + countWords(s.text), 0) }, verification: { exact: checked.exact, paraphrased: checked.paraphrased, corrected: checked.corrected } };
}
