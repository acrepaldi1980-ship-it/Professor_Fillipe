// Systematic Theology endpoints (M25, spec 8.25), served by the /api/v1/study/[...path] function (Vercel Hobby allows 12 functions):
//   GET  /study/theology?lang=            -> groups A-H with their subjects and the student's progress
//   GET  /study/theology/subject/:id      -> one subject with its topics (done flags), prerequisites and the next topic
//   GET  /study/theology/topic/:id        -> one topic: key verses, subtopics, related topics, how many library passages it has
//   GET  /study/theology/search?q=        -> topics by name (any language) or keyword
//   GET  /study/theology/verse/:ref       -> topics that cite a verse (ref like ROM.3.23)
//   POST /study/theology/progress {topicId, done}
// Progress reuses path_progress with path_id "teologia:<subject>" and the topic's position (1-based, among the subject's main topics) as the "day".
import { z } from "zod";
import { errorResponse, HttpError, requireUser } from "@/lib/auth/server";
import { toLang, type Lang } from "@/lib/i18n/languages";
import { SUBJECT_BY_ID, TAXONOMY_GROUPS, TOPIC_BY_ID, searchTopics, tName, topicsForVerse, type TopicEntry } from "@/lib/knowledge/taxonomy";
import { enforceLimit } from "@/lib/entitlements/guard";
import { topicChunkCounts, glossaryFor } from "./store";
import { originalOnly, passageForStudent, topicPassages } from "./translate";
import { cardRows, quizFor } from "./quiz";
import { cachedExplain, sourcesFor, writeExplain } from "./explain";
import { THEOLOGY_LEVELS, type TheologyLevel } from "@/lib/teacher/theology";

type Db = Awaited<ReturnType<typeof requireUser>>["db"];
export const THEOLOGY_PATH_PREFIX = "teologia:";
const langOf = (req: Request): Lang => toLang(new URL(req.url).searchParams.get("lang"));

async function doneBySubject(db: Db, userId: string): Promise<Map<string, number[]>> {
  const { data } = await db.from("path_progress").select("path_id, done_days").eq("user_id", userId).like("path_id", `${THEOLOGY_PATH_PREFIX}%`);
  return new Map((data as { path_id: string; done_days: number[] }[] | null ?? []).map((r) => [r.path_id.slice(THEOLOGY_PATH_PREFIX.length), r.done_days ?? []]));
}

const topicView = (t: TopicEntry, lang: Lang) => ({ id: t.id, subject_id: t.subjectId, group: t.group, parent_id: t.parentId, name: tName(t.name, lang), min_level: t.minLevel });

export async function theologyGet(req: Request, parts: string[]) {
  try {
    const lang = langOf(req);
    const [kind, arg] = parts;
    if (kind === "search") {
      const q = new URL(req.url).searchParams.get("q") ?? "";
      return Response.json({ results: searchTopics(q, lang, 20).map((t) => topicView(t, lang)) });
    }
    if (kind === "explain" && arg) {
      // the written explanation of a topic (kept and shared) plus what it rests on, so the page always has something to read: the key verses with their text and the best passages of the library
      if (!TOPIC_BY_ID.has(arg)) throw new HttpError(404, "not_found");
      const [article, src] = await Promise.all([cachedExplain(arg, lang), sourcesFor(arg, lang)]);
      return Response.json({ article, verses: src.verses, passages: src.passages.map((p) => ({ id: p.id, title: p.title, text: p.text.slice(0, 700) })) });
    }
    if (kind === "verse" && arg) {
      if (!/^[1-3]?[A-Z]{2,3}\.\d{1,3}\.\d{1,3}$/.test(arg)) throw new HttpError(400, "invalid_request");
      return Response.json({ topics: topicsForVerse(arg).slice(0, 12).map((t) => topicView(t, lang)) });
    }
    if (kind === "glossary") return Response.json({ terms: await glossaryFor(lang) }, { headers: { "Cache-Control": "public, max-age=3600" } });
    if (kind === "passages" && arg) {
      if (!TOPIC_BY_ID.has(arg)) throw new HttpError(404, "not_found");
      return Response.json({ passages: await topicPassages(arg, lang, 8) });
    }
    const { user, db } = await requireUser(req);
    const done = await doneBySubject(db, user.id);
    if (!kind) {
      return Response.json({
        groups: TAXONOMY_GROUPS.map((g) => ({
          id: g.id, name: tName(g.name, lang),
          subjects: g.subjects.map((s) => ({ id: s.id, name: tName(s.name, lang), summary: tName(s.summary, lang), min_level: s.minLevel, topics: s.topics.length, done: (done.get(s.id) ?? []).length })),
        })),
      });
    }
    if (kind === "subject" && arg) {
      const s = SUBJECT_BY_ID.get(arg);
      if (!s) throw new HttpError(404, "not_found");
      const d = done.get(s.id) ?? [];
      const topics = s.topics.map((t, i) => ({ id: t.id, name: tName(t.name, lang), min_level: t.minLevel, done: d.includes(i + 1), subtopics: t.subtopics.map((u) => ({ id: u.id, name: tName(u.name, lang) })) }));
      const next = topics.find((t) => !t.done) ?? null;
      return Response.json({
        id: s.id, group: s.group, name: tName(s.name, lang), summary: tName(s.summary, lang), min_level: s.minLevel,
        prerequisites: s.prerequisites.map((p) => ({ id: p, name: tName(SUBJECT_BY_ID.get(p)!.name, lang) })),
        topics, next_topic: next?.id ?? null, done: d.length, total: topics.length,
      });
    }
    if (kind === "topic" && arg) {
      const t = TOPIC_BY_ID.get(arg);
      if (!t) throw new HttpError(404, "not_found");
      const s = SUBJECT_BY_ID.get(t.subjectId)!;
      const main = t.parentId ? TOPIC_BY_ID.get(t.parentId)! : t;
      const mainDef = s.topics.find((x) => x.id === main.id)!;
      const siblings = s.topics.filter((x) => x.id !== main.id).map((x) => ({ id: x.id, name: tName(x.name, lang) }));
      const related = [...new Set(t.verses)].flatMap((v) => topicsForVerse(v)).filter((x) => x.id !== t.id && x.parentId !== t.id).reduce<Map<string, TopicEntry>>((m, x) => m.set(x.id, x), new Map());
      const counts = await topicChunkCounts([t.id, ...mainDef.subtopics.map((u) => u.id)]);
      return Response.json({
        ...topicView(t, lang), subject: { id: s.id, name: tName(s.name, lang) },
        verses: t.verses, keywords: t.keywords,
        subtopics: mainDef.subtopics.filter(() => !t.parentId).map((u) => ({ id: u.id, name: tName(u.name, lang), verses: u.verses })),
        related: [...related.values()].slice(0, 8).map((x) => topicView(x, lang)), siblings,
        library_passages: counts[t.id] ?? 0,
        done: ((done.get(s.id) ?? []).includes(s.topics.findIndex((x) => x.id === main.id) + 1)),
      });
    }
    throw new HttpError(404, "not_found");
  } catch (e) {
    return errorResponse(e);
  }
}

const progressBody = z.object({ topicId: z.string().max(80), done: z.boolean() });
export async function theologyProgressPost(req: Request) {
  try {
    const { user, db } = await requireUser(req);
    const parsed = progressBody.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "invalid_request");
    const t = TOPIC_BY_ID.get(parsed.data.topicId);
    if (!t) throw new HttpError(404, "not_found");
    const s = SUBJECT_BY_ID.get(t.subjectId)!;
    const mainId = t.parentId ?? t.id;
    const day = s.topics.findIndex((x) => x.id === mainId) + 1;
    const pathId = `${THEOLOGY_PATH_PREFIX}${s.id}`;
    const { data: row } = await db.from("path_progress").select("id, done_days").eq("user_id", user.id).eq("path_id", pathId).maybeSingle();
    const current = new Set<number>((row?.done_days as number[] | undefined) ?? []);
    if (parsed.data.done) current.add(day); else current.delete(day);
    const done_days = [...current].sort((a, b) => a - b);
    const completed_at = done_days.length >= s.topics.length ? new Date().toISOString() : null;
    const patch = { done_days, completed_at, updated_at: new Date().toISOString() };
    if (row) await db.from("path_progress").update(patch).eq("id", row.id);
    else await db.from("path_progress").insert({ user_id: user.id, path_id: pathId, ...patch });
    return Response.json({ ok: true, done: done_days.length, total: s.topics.length, completed: !!completed_at });
  } catch (e) {
    return errorResponse(e);
  }
}

const translateBody = z.object({ chunkId: z.string().min(3).max(120), version: z.string().regex(/^[a-z0-9_]{2,60}$/i).default("por_blivre_2018") });
/** POST /study/theology/translate {chunkId, version}: the passage in the student's language (kept translation, or a new one that counts as a text message). */
export async function theologyTranslatePost(req: Request) {
  try {
    const { user, db } = await requireUser(req);
    const parsed = translateBody.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "invalid_request");
    const lang = langOf(req);
    let r = await passageForStudent(parsed.data.chunkId, lang, parsed.data.version, { allowModel: false });
    if (r === "needs_model") {
      // the daily limit or a busy model must not leave the student without the text: the original opens, with a notice
      const allowed = await enforceLimit(db, user.id, "text_messages_day").then(() => true, () => false);
      r = allowed ? await passageForStudent(parsed.data.chunkId, lang, parsed.data.version, { allowModel: true }) : null;
      if (!r || r === "needs_model") r = await originalOnly(parsed.data.chunkId);
    }
    if (!r) throw new HttpError(404, "not_found");
    return Response.json(r);
  } catch (e) {
    return errorResponse(e);
  }
}

const explainBody = z.object({ topicId: z.string().max(80) });
/** POST /study/theology/explain {topicId}: writes the explanation when it does not exist yet (it is then kept for every student; a new one counts as a text message). */
export async function theologyExplainPost(req: Request) {
  try {
    const { user, db } = await requireUser(req);
    const parsed = explainBody.safeParse(await req.json().catch(() => null));
    if (!parsed.success || !TOPIC_BY_ID.has(parsed.data.topicId)) throw new HttpError(400, "invalid_request");
    const lang = langOf(req);
    let article = await cachedExplain(parsed.data.topicId, lang);
    if (!article) {
      await enforceLimit(db, user.id, "text_messages_day");
      article = await writeExplain(parsed.data.topicId, lang);
    }
    if (!article) throw new HttpError(503, "explain_unavailable");
    return Response.json({ article });
  } catch (e) {
    return errorResponse(e);
  }
}

const quizBody = z.object({ topicId: z.string().max(80), level: z.enum(THEOLOGY_LEVELS).default("intermediate"), version: z.string().regex(/^[a-z0-9_]{2,60}$/i).optional(), addCards: z.boolean().default(false) });
/** POST /study/theology/quiz {topicId, level, addCards?}: the verification questions of a topic (kept ones are free; a new set counts as a text message) and, on request, review cards for them. */
export async function theologyQuizPost(req: Request) {
  try {
    const { user, db } = await requireUser(req);
    const parsed = quizBody.safeParse(await req.json().catch(() => null));
    if (!parsed.success || !TOPIC_BY_ID.has(parsed.data.topicId)) throw new HttpError(400, "invalid_request");
    const { topicId, level, version, addCards } = parsed.data;
    const lang = langOf(req);
    let quiz = await quizFor(topicId, lang, level as TheologyLevel, { generate: false, versionId: version });
    if (quiz === "needs_model") {
      await enforceLimit(db, user.id, "text_messages_day");
      quiz = await quizFor(topicId, lang, level as TheologyLevel, { generate: true, versionId: version });
    }
    if (!quiz || quiz === "needs_model") throw new HttpError(503, "quiz_unavailable");
    let added = 0;
    if (addCards) {
      const { data: have } = await db.from("review_cards").select("question").eq("user_id", user.id).is("session_id", null).in("question", quiz.questions.map((q) => q.question));
      const known = new Set((have ?? []).map((r) => r.question as string));
      const rows = cardRows(user.id, quiz).filter((r) => !known.has(r.question));
      if (rows.length) { const { error } = await db.from("review_cards").insert(rows); if (error) throw new HttpError(500, "save_failed"); }
      added = rows.length;
    }
    return Response.json({ questions: quiz.questions, added });
  } catch (e) {
    return errorResponse(e);
  }
}
