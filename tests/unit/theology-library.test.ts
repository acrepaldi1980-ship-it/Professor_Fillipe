import { afterEach, describe, expect, it, vi } from "vitest";

const calls: string[] = [];
vi.mock("@/lib/knowledge/reference-db", () => ({
  shardUrls: () => ["postgresql://a:b@s1.example/db"],
  refQuery: vi.fn(async (sql: string) => {
    calls.push(sql);
    if (sql.includes("from source_catalog")) return [{ id: "bible_ita_diodati_1885", title: "Diodati (1885)", author: null, year: 1885, language: "it", kind: "bible_text", tradition: null, license: "public_domain", attribution: "Pubblico dominio", origin_url: "https://ebible.org/x", is_derivation: false },
      { id: "bible_por_tftp_nt", title: "TfTP", author: "Ellis W. Deibler, Jr.", year: 2018, language: "pt", kind: "bible_text", tradition: null, license: "cc_by_sa", attribution: "CC BY-SA 4.0", origin_url: null, is_derivation: true }];
    if (sql.includes("from chunk_topics")) return [{ chunk_id: "pg_45283:1.0", score: 0.9 }, { chunk_id: "gone", score: 0.8 }];
    if (sql.includes("from chunks")) return [{ id: "pg_45283:1.0", work_id: "pg_45283", text: "A segunda vinda...", title_path: "Strong > Escatologia", refs: ["1TH.4.17"], tradition: "general", kind: "theology", language: "pt", tokens: 10, rrf: 0, signals: [] }];
    return [];
  }),
}));

describe("source catalog and topic passages", () => {
  afterEach(() => { calls.length = 0; });
  it("maps the catalog to the public list and flags derivations", async () => {
    process.env.CORE_DATABASE_URL = "postgresql://x:y@h.example/db";
    const { catalogSources } = await import("@/lib/knowledge/catalog");
    const list = await catalogSources();
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ id: "bible_ita_diodati_1885", language: "it", tradition: "general", pub_year: 1885 });
    expect(list[1].credit_text).toContain("CC BY-SA");
    expect(list[1].authors).toEqual(["Ellis W. Deibler, Jr."]);
  });
  it("brings the classified passages of a topic as retrieved chunks, skipping ids it cannot find", async () => {
    process.env.CORE_DATABASE_URL = "postgresql://x:y@h.example/db";
    const { topicRetrievedChunks } = await import("@/lib/theology/chunks");
    const out = await topicRetrievedChunks("rapture", [], 5);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: "pg_45283:1.0", signals: ["topic"] });
    expect(out[0].layer).toBeGreaterThan(0);
  });
});
