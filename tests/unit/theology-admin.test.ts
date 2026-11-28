import { describe, expect, it, vi } from "vitest";

const calls: { sql: string; params: unknown[] }[] = [];
vi.mock("@/lib/knowledge/reference-db", () => ({
  shardUrls: () => [],
  refQuery: vi.fn(async (sql: string, params: unknown[]) => {
    calls.push({ sql, params });
    if (sql.includes("group by 1")) return [{ topic_id: "rapture", n: 12, w: 4, avg: 0.86 }, { topic_id: "millennium", n: 2, w: 1, avg: 0.85 }, { topic_id: "amillennialism", n: 3, w: 2, avg: 0.85 }];
    if (sql.includes("order by score asc")) return [{ chunk_id: "pg_1:1.0", topic_id: "rapture", score: 0.831 }];
    if (sql.includes("from chunks")) return [{ id: "pg_1:1.0", title_path: "Teresa > Chapter XX", text: "rapture of the soul ".repeat(40) }];
    return [];
  }),
}));

describe("theology acervo admin", () => {
  it("classifies coverage as ok / thin / empty and counts subtopics into their topic", async () => {
    process.env.CORE_DATABASE_URL = "postgresql://x:y@h.example/db";
    const { coverage, statusOf } = await import("@/lib/theology/admin");
    expect([statusOf(0), statusOf(4), statusOf(5)]).toEqual(["empty", "thin", "ok"]);
    const c = await coverage();
    const by = Object.fromEntries(c.topics.map((t) => [t.id, t]));
    expect(by.rapture.status).toBe("ok");
    expect(by.millennium.passages).toBe(5); // 2 own + 3 of the amillennialism subtopic
    expect(by.millennium.status).toBe("ok");
    expect(c.totals.topics).toBe(c.topics.length);
    expect(c.totals.ok + c.totals.thin + c.totals.empty).toBe(c.totals.topics);
    expect(by["prayer"].status).toBe("empty");
  });
  it("lists the weakest links with their text and records decisions", async () => {
    process.env.CORE_DATABASE_URL = "postgresql://x:y@h.example/db";
    process.env.CACHE_DATABASE_URL = "postgresql://c:y@h.example/db";
    const { reviewQueue, reviewDecision } = await import("@/lib/theology/admin");
    const q = await reviewQueue(10);
    expect(q[0]).toMatchObject({ topic: "Arrebatamento", score: 0.831 });
    expect(q[0].excerpt.length).toBeLessThanOrEqual(400);
    expect(await reviewDecision("pg_1:1.0", "rapture", "reject")).toBe(true);
    expect(calls.at(-1)!.params).toEqual(["pg_1:1.0", "rapture", "rejected"]);
    expect(await reviewDecision("x", "no-such-topic", "approve")).toBe(false);
  });
});
