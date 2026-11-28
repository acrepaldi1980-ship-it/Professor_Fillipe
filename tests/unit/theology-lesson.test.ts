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

import { blockOf, theologyBlockKey } from "@/lib/teacher/theology";
describe("kept blocks of a lesson", () => {
  it("recognises which block a short message asks for", () => {
    expect(blockOf("Quero ver a base bíblica")).toBe("bible");
    expect(blockOf("Mostre as visões das tradições lado a lado")).toBe("views");
    expect(blockOf("show me the application")).toBe("application");
    expect(blockOf("resumo, por favor")).toBe("summary");
  });
  it("leaves free questions and long messages alone", () => {
    expect(blockOf("Por que Paulo escreveu aos tessalonicenses sobre isso, e o que dizem os pais da igreja sobre a morte?")).toBeNull();
    expect(blockOf("Como a base bíblica se liga às visões das tradições?")).toBeNull(); // two blocks at once
    expect(blockOf("não entendi")).toBeNull();
  });
  it("keys a block by topic, language, level, lenses, version and block", () => {
    const base = { topicId: "rapture", locale: "pt-BR", level: "intermediate", lenses: ["baptist", "reformed"], versionId: "por_blivre_2018", minor: false, block: "views" as const };
    expect(theologyBlockKey(base)).toBe(theologyBlockKey({ ...base, lenses: ["reformed", "baptist"] }));
    expect(theologyBlockKey(base)).not.toBe(theologyBlockKey({ ...base, block: "bible" }));
    expect(theologyBlockKey(base)).not.toBe(theologyCacheKey(base));
  });
});
