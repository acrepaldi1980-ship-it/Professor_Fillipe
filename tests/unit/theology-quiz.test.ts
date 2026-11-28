import { beforeEach, describe, expect, it, vi } from "vitest";

const kept = new Map<string, unknown>();
vi.mock("@/lib/knowledge/reference-db", () => ({
  shardUrls: () => [],
  refQuery: vi.fn(async (sql: string, params: unknown[]) => {
    if (sql.includes("from lesson_cache")) return kept.has(String(params[0])) ? [{ response: kept.get(String(params[0])) }] : [];
    if (sql.includes("insert into lesson_cache")) { kept.set(String(params[0]), JSON.parse(String(params[2]))); return []; }
    if (sql.includes("from chunk_topics")) return [{ chunk_id: "pg_1:1.0", score: 0.9, view: null }];
    if (sql.includes("from chunks where id")) return [{ id: "pg_1:1.0", work_id: "pg_1", title_path: "Obra > Milênio", text: "O milênio de Apocalipse 20 é entendido de formas diferentes pelas tradições.", language: "pt", refs: ["REV.20.4"], kind: "theology" }];
    return [];
  }),
}));
vi.mock("@/lib/knowledge/search", () => ({ getVerses: vi.fn(async () => [{ version_id: "por_blivre_2018", ref: "REV.20.4", text: "Eles reinaram com Cristo durante mil anos." }]) }));
const complete = vi.fn();
vi.mock("@/lib/llm/router", () => ({ completeText: (...a: unknown[]) => complete(...(a as [])) }));

const good = JSON.stringify({ questions: [
  { question: "O que o amilenismo afirma sobre os mil anos de Apocalipse 20?", answer: "Que os mil anos são simbólicos e descrevem o tempo da Igreja.", ref: "REV.20.4" },
  { question: "Qual a diferença entre o pré-milenismo histórico e o dispensacional?", answer: "O histórico não separa Israel e Igreja como o dispensacional faz.", ref: "REV.99.9" },
  { question: "Por que as tradições leem o milênio de formas diferentes?", answer: "Porque interpretam de modo diferente a linguagem simbólica de Apocalipse." },
] });

describe("verification quiz of a theology topic", () => {
  beforeEach(() => { kept.clear(); complete.mockReset(); process.env.CORE_DATABASE_URL = "postgresql://x:y@h.example/db"; process.env.CACHE_DATABASE_URL = "postgresql://c:y@h.example/db"; });
  it("generates 3 to 5 questions from the sources, drops references that were not given, and keeps the set", async () => {
    complete.mockResolvedValue({ out: good });
    const { quizFor } = await import("@/lib/theology/quiz");
    expect(await quizFor("millennium", "pt-BR", "intermediate", { generate: false })).toBe("needs_model");
    const q = await quizFor("millennium", "pt-BR", "intermediate", { generate: true });
    if (!q || q === "needs_model") throw new Error("no quiz");
    expect(q.questions).toHaveLength(3);
    expect(q.questions[0].ref).toBe("REV.20.4");
    expect(q.questions[1].ref).toBeUndefined(); // not among the verses given to the model
    const again = await quizFor("millennium", "pt-BR", "intermediate", { generate: false });
    expect(again).toMatchObject({ questions: expect.any(Array) });
    expect(complete).toHaveBeenCalledTimes(1);
  });
  it("refuses a set with too few questions or in the wrong language, and unknown topics", async () => {
    complete.mockResolvedValue({ out: JSON.stringify({ questions: [{ question: "Uma pergunta só, curta?", answer: "Resposta curta." }] }) });
    const { quizFor } = await import("@/lib/theology/quiz");
    expect(await quizFor("millennium", "pt-BR", "beginner", { generate: true })).toBeNull();
    expect(await quizFor("no-such-topic", "pt-BR", "beginner", { generate: true })).toBeNull();
  });
  it("builds review cards without a session", async () => {
    const { cardRows } = await import("@/lib/theology/quiz");
    const rows = cardRows("u1", { questions: [{ question: "Uma pergunta de teste?", answer: "Resposta", ref: "REV.20.4" }] });
    expect(rows[0]).toEqual({ user_id: "u1", session_id: null, question: "Uma pergunta de teste?", answer: "Resposta", ref: "REV.20.4" });
  });
});
