import { describe, expect, it, vi } from "vitest";
vi.mock("../../lib/theology/store", () => ({ topicChunkCounts: async () => ({}), glossaryFor: async () => [], topChunksForTopic: async () => [] }));
vi.mock("../../lib/llm/router", () => ({ completeText: async () => { throw new Error("rate_limited"); } }));
vi.mock("../../lib/knowledge/core-store", () => ({ coreUrl: () => "x" }));
vi.mock("../../lib/knowledge/reference-db", () => ({ shardUrls: () => ["x"], referenceConfigured: () => true, refQuery: async (sql: string) => (/from chunks/i.test(sql) ? [{ id: "w:1", work_id: "w", title_path: "A work", language: "en", text: "In the beginning was the Word, and the Word was with God.", refs: [] }] : []) }));
import { originalOnly, passageForStudent } from "../../lib/theology/translate";

describe("a passage in another language still opens when the translation fails", () => {
  it("asks for the model first, and falls back to the original with a notice", async () => {
    expect(await passageForStudent("w:1", "pt-BR", "por_blivre_2018", { allowModel: false })).toBe("needs_model");
    expect(await passageForStudent("w:1", "pt-BR", "por_blivre_2018", { allowModel: true })).toBeNull();
    const o = await originalOnly("w:1");
    expect(o).toMatchObject({ translation_failed: true, translated: false, from_language: "en" });
    expect(o?.text).toContain("In the beginning");
  });
});
