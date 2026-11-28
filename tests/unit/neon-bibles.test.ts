import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/knowledge/reference-db", () => ({
  refQuery: vi.fn(async (sql: string) => {
    if (sql.includes("from bible_versions_x")) return [{ id: "ita_diodati_1885", name: "Diodati (1885)", abbreviation: "Diodati", language: "it", audience: "general" }];
    if (sql.includes("ref = any")) return [{ version_id: "ita_diodati_1885", ref: "JHN.3.16", text: "Perciocché Iddio ha tanto amato il mondo" }];
    return [];
  }),
}));

describe("Neon-hosted Bible versions", () => {
  afterEach(() => vi.resetModules());
  it("lists the versions and recognises them", async () => {
    process.env.CORE_DATABASE_URL = "postgresql://x:y@h.example/db";
    const m = await import("@/lib/knowledge/neon-bibles");
    m.resetNeonBibleCache();
    expect((await m.neonBibleVersions())[0].id).toBe("ita_diodati_1885");
    expect(await m.isNeonBibleVersion("ita_diodati_1885")).toBe(true);
    expect(await m.isNeonBibleVersion("por_blivre_2018")).toBe(false);
  });
  it("reads exact verses of a Neon version", async () => {
    process.env.CORE_DATABASE_URL = "postgresql://x:y@h.example/db";
    const m = await import("@/lib/knowledge/neon-bibles");
    const v = await m.neonBibleVerses("ita_diodati_1885", ["JHN.3.16"], []);
    expect(v[0].text).toContain("Iddio");
  });
});
