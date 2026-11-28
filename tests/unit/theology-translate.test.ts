import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
vi.mock("@/lib/knowledge/reference-db", () => ({
  shardUrls: () => [],
  refQuery: vi.fn(async (sql: string, params: unknown[]) => {
    if (sql.includes("from chunks where id")) return [{ id: "ccel_hodge1:1.0", work_id: "ccel_hodge1", title_path: "Hodge > Sin", text: "All have sinned. \"For all have sinned\" (Rom. iii. 23).", language: "en", refs: ["ROM.3.23"], kind: "theology" }];
    if (sql.includes("from chunk_translations")) { const b = store.get(String(params[0])); return b ? [{ body: b }] : []; }
    if (sql.includes("insert into chunk_translations")) { store.set(String(params[0]), String(params[2])); return []; }
    if (sql.includes("from theology_glossary")) return [{ concept: "sin", term: "Pecado" }];
    return [];
  }),
}));
const complete = vi.fn(async () => ({ text: "Todos pecaram. ⟦ROM.3.23⟧ Esta é uma tradução de teste da obra de teologia." }));
vi.mock("@/lib/llm/router", () => ({ completeText: (...a: unknown[]) => complete(...(a as [])) }));
vi.mock("@/lib/knowledge/search", () => ({ getVerses: vi.fn(async () => [{ version_id: "por_blivre_2018", ref: "ROM.3.23", text: "pois todos pecaram" }]) }));

describe("on-demand translation of library passages", () => {
  beforeEach(() => { store.clear(); complete.mockClear(); process.env.CORE_DATABASE_URL = "postgresql://x:y@h.example/db"; process.env.CACHE_DATABASE_URL = "postgresql://c:y@h.example/db"; });
  it("translates once, swaps the quoted verse for the student's version and reuses the kept translation", async () => {
    const { passageForStudent } = await import("@/lib/theology/translate");
    const first = await passageForStudent("ccel_hodge1:1.0", "pt-BR", "por_blivre_2018", { allowModel: true });
    expect(first).toMatchObject({ translated: true, from_language: "en" });
    expect((first as { text: string }).text).toContain("“pois todos pecaram” (Romanos 3:23)");
    expect(complete).toHaveBeenCalledTimes(1);
    const again = await passageForStudent("ccel_hodge1:1.0", "pt-BR", "por_blivre_2018", { allowModel: false });
    expect(again).toMatchObject({ translated: true });
    expect(complete).toHaveBeenCalledTimes(1);
  });
  it("asks for the model only when there is nothing kept, and serves the original when the language already matches", async () => {
    const { passageForStudent } = await import("@/lib/theology/translate");
    expect(await passageForStudent("ccel_hodge1:1.0", "it", "ita_diodati_1885", { allowModel: false })).toBe("needs_model");
    const same = await passageForStudent("ccel_hodge1:1.0", "en", "eng_web", { allowModel: false });
    expect(same).toMatchObject({ translated: false, from_language: null });
  });
  it("refuses a translation that came back in the wrong language", async () => {
    complete.mockResolvedValueOnce({ text: "The whole text stayed in English and was not translated at all, which should be refused by the guard." });
    const { passageForStudent } = await import("@/lib/theology/translate");
    expect(await passageForStudent("ccel_hodge1:1.0", "pt-BR", "por_blivre_2018", { allowModel: true })).toBeNull();
  });
});
