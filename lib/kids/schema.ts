// Filipe Kids content (Prompt 4.6). Everything a child sees is written beforehand, reviewed by a human and published; nothing is generated live.
import { z } from "zod";
import { SceneSpec } from "./scene";

export const BANDS = ["3-5", "6-8", "9-11"] as const;
export type Band = (typeof BANDS)[number];
export const KidsKind = z.enum(["story", "lesson"]);

/** A choice the child makes by touch (or voice) among ready options: there is no right/wrong scoring, the answer opens a warm reply. */
export const Choice = z.object({ question: z.string().min(5).max(160), options: z.array(z.object({ text: z.string().min(1).max(80), reply: z.string().min(3).max(200) })).min(2).max(3) });

export const KidsBody = z.object({
  /** Scenes of a story, or short paragraphs of a lesson: 25–70 words each, simple sentences. */
  paragraphs: z.array(z.string().min(20).max(500)).min(3).max(14),
  central_truth: z.string().min(10).max(200),
  /** Verse to memorize: canonical ref (never the text: it comes from the Bible) and a short rhyme or song line to help memorize. */
  verse_ref: z.string().regex(/^[1-3A-Z]{3}\.\d+\.\d+(-\d+)?$/),
  verse_rhyme: z.string().min(8).max(240),
  choices: z.array(Choice).min(1).max(3),
  /** Activity for home: drawing, folding or a printable, with the materials. */
  activity: z.object({ kind: z.enum(["drawing", "folding", "printable", "talk"]), title: z.string().min(3).max(80), steps: z.array(z.string().min(3).max(200)).min(2).max(7), materials: z.array(z.string().max(60)).max(8) }),
  /** A question for the parent to ask at dinner. */
  dinner_question: z.string().min(10).max(220),
  /** Short prayer (bedtime stories end with it). */
  prayer: z.string().min(10).max(260).optional(),
  /** The Bible passage the story comes from (for the reviewers). */
  source_ref: z.string().max(40),
  /** One picture per scene (same order as `paragraphs`). When absent, the pictures are composed from the words of each scene. */
  scenes: z.array(SceneSpec).max(14).optional(),
  /** Notes for the reviewers: what was softened for this age band (e.g. the flood without bodies). */
  adaptation_note: z.string().max(300).optional(),
});
export type KidsBodyT = z.infer<typeof KidsBody>;

export interface KidsContentRow { id: string; kind: "story" | "lesson"; band: Band; lang: string; slug: string; title: string; body: KidsBodyT; bedtime: boolean; status: "draft" | "reviewed" | "published"; educator_by: string | null; theology_by: string | null; published_at: string | null }

/** Words that must never reach a 3–5 year old (and are checked in every band as a safety net for the reviewers). */
const SCARY: Record<Band, RegExp> = {
  "3-5": /\b(mat(ou|ar|aram|ando)|morr(eu|em|er|eram)|mort[eao]s?|sangue|cad[áa]ver(es)?|afog(ou|aram|ar)|crucific|cruz\b|decapit|cabe[çc]a cortada|espad(a|as)|guerra|sofr(eu|imento)|dor\b|medo\b|assust|tem[ei]r)\w*/i,
  "6-8": /\b(sangue|cad[áa]ver(es)?|decapit|cabe[çc]a cortada|agonia|tortur|estupr|sexo|nu[ae]?s?\b)\w*/i,
  "9-11": /\b(decapit|cabe[çc]a cortada|tortur|estupr|sexo|nu[ae]?s?\b)\w*/i,
};
/** RA-20: no description of the face of Jesus, no depiction of God the Father. */
const FACE = /\b(rosto|face|feições|cabelos?|olhos|barba)\b[^.]{0,40}\b(de jesus|do senhor|de cristo|de deus)|\b(deus (pai )?(tinha|era|com) (barba|rosto|cabelo))/i;

/** Safety net before a human reads it: returns the problems found (empty = nothing to flag). It never replaces the reviewers. */
export function safetyIssues(band: Band, title: string, body: KidsBodyT): string[] {
  const text = [title, ...body.paragraphs, body.central_truth, body.verse_rhyme, body.prayer ?? "", body.dinner_question, body.activity.title, ...body.choices.flatMap((c) => [c.question, ...c.options.flatMap((o) => [o.text, o.reply])]), ...body.activity.steps].join(" \n ");
  const issues: string[] = [];
  const m = SCARY[band].exec(text);
  if (m) issues.push(`scary_word:${m[0]}`);
  if (FACE.test(text)) issues.push("face_of_jesus_or_god");
  const avgWords = body.paragraphs.reduce((n, p) => n + p.split(/\s+/).length, 0) / body.paragraphs.length;
  const maxAvg = band === "3-5" ? 38 : band === "6-8" ? 55 : 80;
  if (avgWords > maxAvg) issues.push(`paragraphs_too_long:${Math.round(avgWords)}`);
  if (/https?:\/\/|www\.|@\w/.test(text)) issues.push("external_link_or_handle");
  return issues;
}
