import { describe, expect, it } from "vitest";
import { layerTheology, theologyCacheKey, theologyOf, theologyRetrievalHints } from "@/lib/teacher/theology";
import { buildSystemParts } from "@/lib/teacher/prompts";

const ctx = { theology: { topic_id: "millennium", level: "advanced" } };

describe("Systematic Theology lesson layer", () => {
  it("reads the topic from our taxonomy and ignores unknown ids", () => {
    expect(theologyOf(ctx)?.topic.id).toBe("millennium");
    expect(theologyOf({ theology: { topic_id: "nope" } })).toBeNull();
    expect(theologyOf({})).toBeNull();
  });
  it("defaults the level from the topic", () => {
    expect(theologyOf({ theology: { topic_id: "rapture" } })?.level).toBe("intermediate");
  });
  it("puts the lesson structure and the neutrality rule in the prompt", () => {
    const t = layerTheology(ctx);
    expect(t).toContain("Milênio");
    expect(t).toContain("RA-14");
    expect(t).toContain("Fontes desta aula");
    expect(t).toContain("AVANÇADO");
    expect(layerTheology({})).toBe("");
  });
  it("is part of the system prompt only inside a lesson", () => {
    const withCtx = buildSystemParts({ chunks: [], verses: [], modeContext: ctx }).stable;
    const without = buildSystemParts({ chunks: [], verses: [] }).stable;
    expect(withCtx).toContain("TEOLOGIA SISTEMÁTICA");
    expect(without).not.toContain("TEOLOGIA SISTEMÁTICA");
  });
  it("steers retrieval with keywords and key verses", () => {
    const h = theologyRetrievalHints(ctx);
    expect(h.text).toContain("Milênio");
    expect(h.refs).toContain("REV.20.4");
  });
  it("keys the cached opening by topic, language, level, lenses and version only", () => {
    const base = { topicId: "millennium", locale: "pt-BR", level: "advanced", lenses: ["reformed", "baptist"], versionId: "por_blivre_2018", minor: false };
    expect(theologyCacheKey(base)).toBe(theologyCacheKey({ ...base, lenses: ["baptist", "reformed"] }));
    expect(theologyCacheKey(base)).not.toBe(theologyCacheKey({ ...base, locale: "en" }));
    expect(theologyCacheKey(base)).not.toBe(theologyCacheKey({ ...base, level: "beginner" }));
  });
});
