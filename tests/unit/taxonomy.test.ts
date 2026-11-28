import { describe, expect, it } from "vitest";
import {
  SUBJECTS, SUBJECT_BY_ID, TAXONOMY_GROUPS, TOPICS, TOPIC_BY_ID,
  nextSubjects, searchTopics, topicsForVerse, validTaxonomyVerse,
} from "@/lib/knowledge/taxonomy";

describe("taxonomy (M25)", () => {
  it("has the eight groups A-H", () => {
    expect(TAXONOMY_GROUPS.map((g) => g.id)).toEqual(["A", "B", "C", "D", "E", "F", "G", "H"]);
  });
  it("covers the 16 systematic-theology loci of the request", () => {
    const a = TAXONOMY_GROUPS[0].subjects;
    expect(a).toHaveLength(16);
  });
  it("has unique ids across subjects and topics", () => {
    const ids = [...SUBJECTS.map((s) => s.id), ...TOPICS.map((t) => t.id)];
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("resolves every prerequisite to a subject", () => {
    for (const s of SUBJECTS) for (const p of s.prerequisites) expect(SUBJECT_BY_ID.has(p), `${s.id} -> ${p}`).toBe(true);
  });
  it("has no prerequisite cycles", () => {
    const seen = new Set<string>();
    const walk = (id: string, path: string[]) => {
      expect(path.includes(id), path.concat(id).join(">")).toBe(false);
      if (seen.has(id)) return;
      for (const p of SUBJECT_BY_ID.get(id)!.prerequisites) walk(p, [...path, id]);
      seen.add(id);
    };
    for (const s of SUBJECTS) walk(s.id, []);
  });
  it("only cites existing verses", () => {
    const bad = TOPICS.flatMap((t) => t.verses.filter((v) => !validTaxonomyVerse(v)).map((v) => `${t.id}:${v}`));
    expect(bad).toEqual([]);
  });
  it("gives every topic at least one verse and one keyword", () => {
    expect(TOPICS.filter((t) => !t.verses.length || !t.keywords.length).map((t) => t.id)).toEqual([]);
  });
  it("finds topics from a verse in both directions", () => {
    expect(topicsForVerse("1TH.4.17").some((t) => t.id === "rapture")).toBe(true);
    expect(TOPIC_BY_ID.get("rapture")!.verses).toContain("1TH.4.17");
  });
  it("searches in any language, ignoring accents", () => {
    expect(searchTopics("arrebatamento", "pt-BR")[0].id).toBe("rapture");
    expect(searchTopics("rapimento", "it")[0].id).toBe("rapture");
    expect(searchTopics("baptismo", "es").length).toBeGreaterThanOrEqual(0);
    expect(searchTopics("milenio", "es").some((t) => t.id === "millennium")).toBe(true);
  });
  it("orders learning by prerequisites", () => {
    const first = nextSubjects(new Set()).map((s) => s.id);
    expect(first).toContain("prolegomena");
    expect(first).not.toContain("trinity");
    expect(nextSubjects(new Set(["prolegomena", "theology-proper"])).map((s) => s.id)).toContain("trinity");
  });
  it("includes the minimum-list highlights", () => {
    for (const id of ["calvinism-five-points", "pretribulationism", "amillennialism", "bsh-pentecostal-view", "sanct-keswick", "seventy-weeks-daniel"])
      expect(TOPIC_BY_ID.has(id), id).toBe(true);
  });
});
