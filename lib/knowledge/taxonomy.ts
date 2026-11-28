// Systematic Theology taxonomy (M25, spec 8.25): groups A-H, subjects, topics, subtopics.
// Source of truth: seed/taxonomia/*.json (built from seed/taxonomia/src by scripts/build-taxonomy.mjs).
import { z } from "zod";
import { BOOK_BY_CODE } from "./books";
import type { Lang } from "@/lib/i18n/languages";
import A from "@/seed/taxonomia/A.json";
import B from "@/seed/taxonomia/B.json";
import C from "@/seed/taxonomia/C.json";
import D from "@/seed/taxonomia/D.json";
import E from "@/seed/taxonomia/E.json";
import F from "@/seed/taxonomia/F.json";
import G from "@/seed/taxonomia/G.json";
import H from "@/seed/taxonomia/H.json";

const Names = z.object({
  "pt-BR": z.string().min(1),
  en: z.string().min(1),
  es: z.string().min(1),
  it: z.string().min(1),
});
const Level = z.number().int().min(1).max(3);
const Slug = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
/** USFM-like verse reference such as "ROM.3.23" (a book from the 66 plus 2MA). */
export const VerseRef = z.string().regex(/^[1-3]?[A-Z]{2,3}\.\d{1,3}\.\d{1,3}$/);

const Subtopic = z.object({
  id: Slug, name: Names, minLevel: Level, verses: z.array(VerseRef), keywords: z.array(z.string()),
});
const Topic = Subtopic.extend({ subtopics: z.array(Subtopic) });
const Subject = z.object({
  id: Slug, name: Names, summary: Names, order: z.number().int().positive(),
  minLevel: Level, prerequisites: z.array(Slug), topics: z.array(Topic),
});
const Group = z.object({ id: z.enum(["A", "B", "C", "D", "E", "F", "G", "H"]), name: Names, subjects: z.array(Subject) });
const File = z.object({ version: z.string(), group: Group });

export type Subtopic = z.infer<typeof Subtopic>;
export type Topic = z.infer<typeof Topic>;
export type Subject = z.infer<typeof Subject> & { group: string };
export type TaxGroup = z.infer<typeof Group>;

export const TAXONOMY_GROUPS: TaxGroup[] = [A, B, C, D, E, F, G, H].map((f) => File.parse(f).group);
export const TAXONOMY_VERSION = (A as { version: string }).version;

export const SUBJECTS: Subject[] = TAXONOMY_GROUPS.flatMap((g) => g.subjects.map((s) => ({ ...s, group: g.id })));
export const SUBJECT_BY_ID = new Map(SUBJECTS.map((s) => [s.id, s]));

export interface TopicEntry {
  id: string; subjectId: string; group: string; parentId: string | null;
  name: Topic["name"]; minLevel: number; verses: string[]; keywords: string[];
}

/** Flat list of topics and subtopics (subtopics point to their topic through parentId). */
export const TOPICS: TopicEntry[] = SUBJECTS.flatMap((s) =>
  s.topics.flatMap((t) => [
    { id: t.id, subjectId: s.id, group: s.group, parentId: null, name: t.name, minLevel: t.minLevel, verses: t.verses, keywords: t.keywords },
    ...t.subtopics.map((u) => ({ id: u.id, subjectId: s.id, group: s.group, parentId: t.id, name: u.name, minLevel: u.minLevel, verses: u.verses, keywords: u.keywords })),
  ]),
);
export const TOPIC_BY_ID = new Map(TOPICS.map((t) => [t.id, t]));

const LANG_KEY = (l: Lang) => l;
export const tName = (n: Topic["name"], lang: Lang) => n[LANG_KEY(lang)] ?? n["pt-BR"];

export function validTaxonomyVerse(ref: string): boolean {
  const m = /^([1-3]?[A-Z]{2,3})\.(\d+)\.(\d+)$/.exec(ref);
  if (!m) return false;
  const book = BOOK_BY_CODE[m[1]];
  if (!book) return m[1] === "2MA";
  return Number(m[2]) >= 1 && Number(m[2]) <= book.chapters;
}

/** Topics that cite a chapter verse (exact) or any verse of the chapter, best matches first. */
export function topicsForVerse(ref: string): TopicEntry[] {
  const m = /^([1-3]?[A-Z]{2,3})\.(\d+)\.(\d+)$/.exec(ref);
  if (!m) return [];
  const chapter = `${m[1]}.${m[2]}.`;
  const scored: Array<[number, TopicEntry]> = [];
  for (const t of TOPICS) {
    if (t.verses.includes(ref)) scored.push([2, t]);
    else if (t.verses.some((v) => v.startsWith(chapter))) scored.push([1, t]);
  }
  return scored.sort((a, b) => b[0] - a[0] || a[1].minLevel - b[1].minLevel).map(([, t]) => t);
}

/** Simple accent-insensitive search over names (4 languages) and keywords. */
export function searchTopics(q: string, lang: Lang, limit = 20): TopicEntry[] {
  const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const needle = fold(q.trim());
  if (needle.length < 2) return [];
  const scored: Array<[number, TopicEntry]> = [];
  for (const t of TOPICS) {
    const own = fold(tName(t.name, lang));
    const anyName = Object.values(t.name).map(fold);
    let score = 0;
    if (own === needle) score = 100;
    else if (own.startsWith(needle)) score = 80;
    else if (own.includes(needle)) score = 60;
    else if (anyName.some((n) => n.includes(needle))) score = 40;
    else if (t.keywords.some((k) => fold(k).includes(needle))) score = 20;
    if (score) scored.push([score - (t.parentId ? 1 : 0), t]);
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, limit).map(([, t]) => t);
}

/** Teaching order: subjects whose prerequisites come first. */
export function nextSubjects(done: Set<string>): Subject[] {
  return SUBJECTS.filter((s) => !done.has(s.id) && s.prerequisites.every((p) => done.has(p)));
}
