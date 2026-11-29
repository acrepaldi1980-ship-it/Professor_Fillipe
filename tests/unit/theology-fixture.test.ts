// Every topic page the student can reach: all topics answer, and every related topic, subtopic and sibling it links to answers too (nothing loses its reference).
// Also writes /tmp/theology-fixture.json (the real answers) for the browser reproduction.
import { writeFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
vi.mock("../../lib/auth/server", () => ({ HttpError: class extends Error { constructor(public status: number, m: string) { super(m); } }, errorResponse: (e: { status?: number; message: string }) => Response.json({ error: e.message }, { status: e.status ?? 500 }), requireUser: async () => ({ user: { id: "u" }, db: { from: () => ({ select: () => ({ eq: () => ({ like: async () => ({ data: [] }) }) }) }) } }) }));
vi.mock("../../lib/theology/store", () => ({ topicChunkCounts: async () => ({}), glossaryFor: async () => [] }));
vi.mock("../../lib/theology/translate", () => ({ passageForStudent: async () => null, topicPassages: async () => [] }));
vi.mock("../../lib/theology/quiz", () => ({ cardRows: () => [], quizFor: async () => null }));
vi.mock("../../lib/entitlements/guard", () => ({ enforceLimit: async () => ({}) }));
import { theologyGet } from "../../lib/theology/handler";
import { TOPIC_BY_ID } from "../../lib/knowledge/taxonomy";

const get = async (id: string) => theologyGet(new Request(`https://t/x?lang=pt-BR`), ["topic", id]);
describe("theology topic links", () => {
  it("every topic answers and every topic it links to answers with its own id", async () => {
    const out: Record<string, unknown> = {};
    const broken: string[] = [];
    for (const id of TOPIC_BY_ID.keys()) {
      const r = await get(id);
      if (r.status !== 200) { broken.push(`${id}: ${r.status}`); continue; }
      const j = await r.json() as { id: string; related: { id: string }[]; siblings: { id: string }[]; subtopics: { id: string }[]; verses: string[] };
      out[id] = j;
      expect(j.id).toBe(id);
      for (const l of [...j.related, ...j.siblings, ...j.subtopics]) if (!TOPIC_BY_ID.has(l.id)) broken.push(`${id} -> ${l.id}`);
    }
    writeFileSync("/tmp/theology-fixture.json", JSON.stringify(out));
    expect(broken).toEqual([]);
  });
});
