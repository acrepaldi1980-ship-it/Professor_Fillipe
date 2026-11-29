import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashPin } from "../../lib/kids/pin";

process.env.KIDS_TOKEN_SECRET = "t"; process.env.KIDS_ENABLED = "on"; process.env.KIDS_DATABASE_URL = "postgres://x";
const h = hashPin("4821");
const testerFlag = { on: false };
const db = {
  guardian: { user_id: "g1", pin_hash: h.hash, pin_salt: h.salt, failed: 0, locked_until: null as string | null, consent_at: "x", consent_version: "v", daily_limit_min: 30, tz: "America/Sao_Paulo" },
  profiles: [{ id: "11111111-1111-4111-8111-111111111111", guardian_id: "g1", nickname: "Lu", age_band: "3-5", created_at: "" }, { id: "22222222-2222-4222-8222-222222222222", guardian_id: "other", nickname: "X", age_band: "9-11", created_at: "" }],
  content: new Map<string, Record<string, unknown>>(),
  used: 0,
  states: [] as [number, Date | null][],
};
const body = { paragraphs: ["Era uma vez um barco muito grande, feito por um homem chamado Noé.", "Os bichinhos entraram de dois em dois, e Deus fechou a porta com carinho.", "Quando o sol voltou, apareceu no céu um lindo arco-íris colorido."], central_truth: "Deus cuida de quem confia nele.", verse_ref: "GEN.9.13", verse_rhyme: "Arco-íris no céu, Deus cuida de mim, bem assim.", choices: [{ question: "Qual bicho você levaria no barco?", options: [{ text: "O coelho", reply: "Que fofo!" }, { text: "O elefante", reply: "Grande e forte!" }] }], activity: { kind: "drawing", title: "Desenhe um arco-íris", steps: ["Pegue lápis.", "Desenhe sete arcos."], materials: ["papel"] }, dinner_question: "Quando você sentiu que Deus cuidou de você?", source_ref: "GEN.6-9" };
db.content.set("c1", { id: "c1", kind: "story", band: "3-5", lang: "pt-BR", slug: "s", title: "Barco", body, bedtime: false, status: "published", educator_by: "a", theology_by: "b", published_at: "x" });
db.content.set("c2", { id: "c2", kind: "story", band: "9-11", lang: "pt-BR", slug: "s2", title: "Outro", body, bedtime: false, status: "published", educator_by: "a", theology_by: "b", published_at: "x" });
db.content.set("33333333-3333-4333-8333-333333333333", { id: "33333333-3333-4333-8333-333333333333", kind: "story", band: "3-5", lang: "pt-BR", slug: "s3", title: "Rascunho", body, bedtime: false, status: "draft", educator_by: null, theology_by: null, published_at: null });

vi.mock("../../lib/kids/store", () => ({
  kidsEnabled: () => true, kidsConfigured: () => true, kidsAllowed: () => true, isKidsTester: () => testerFlag.on,
  getGuardian: async (u: string) => (u === "g1" ? db.guardian : null),
  setPinState: async (_u: string, f: number, l: Date | null) => { db.guardian.failed = f; db.guardian.locked_until = l ? l.toISOString() : null; db.states.push([f, l]); },
  listProfiles: async (g: string) => db.profiles.filter((p) => p.guardian_id === g),
  getProfile: async (id: string) => db.profiles.find((p) => p.id === id) ?? null,
  minutesToday: async () => db.used,
  publishedOne: async (id: string, band: string, tester = false) => { const c = db.content.get(id); return c && (c.status === "published" || tester) && c.band === band ? c : null; },
  publishedList: async (band: string, _l: string, tester = false) => [...db.content.values()].filter((c) => (c.status === "published" || tester) && c.band === band),
  logActivity: async () => undefined, learnVerse: async () => undefined, pruneActivity: async () => undefined,
  adminOne: async (id: string) => db.content.get(id) ?? null,
  approve: async (id: string, role: string, user: string) => { const c = db.content.get(id)!; c[role === "educator" ? "educator_by" : "theology_by"] = user; },
  setStatus: async (id: string, s: string) => { db.content.get(id)!.status = s; },
}));
let user = { id: "g1" }; let role = "admin";
vi.mock("../../lib/auth/server", () => ({
  HttpError: class extends Error { constructor(public status: number, m: string, public data: Record<string, unknown> = {}) { super(m); } },
  errorResponse: (e: { status?: number; message: string; data?: object }) => Response.json({ error: e.message, ...(e.data ?? {}) }, { status: e.status ?? 500 }),
  requireUser: async () => ({ user, db: {} }), requireAdmin: async () => ({ user }), requireReviewer: async () => ({ user, role }),
}));
vi.mock("../../lib/entitlements/guard", () => ({ requireFeature: async () => ({}) }));
import { kidsGet, kidsPost } from "../../lib/kids/handler";

const post = (rest: string[], b: unknown, headers: Record<string, string> = {}) => kidsPost(new Request("https://t/x", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(b) }), rest);
const get = (rest: string[], headers: Record<string, string> = {}) => kidsGet(new Request("https://t/x?lang=pt-BR", { headers }), rest);
beforeEach(() => { db.guardian.failed = 0; db.guardian.locked_until = null; db.used = 0; user = { id: "g1" }; role = "admin"; });
const unlock = async () => (await (await post(["unlock"], { pin: "4821", profileId: db.profiles[0].id })).json()).token as string;

describe("Kids PIN and session", () => {
  it("a wrong PIN does not unlock and five wrong tries lock", async () => {
    for (let i = 0; i < 4; i++) expect((await post(["unlock"], { pin: "0000", profileId: db.profiles[0].id })).status).toBe(403);
    expect((await post(["unlock"], { pin: "0000", profileId: db.profiles[0].id })).status).toBe(429);
    db.guardian.locked_until = new Date(Date.now() + 60_000).toISOString();
    expect((await post(["unlock"], { pin: "4821", profileId: db.profiles[0].id })).status).toBe(429);
  });
  it("leaving the Kids area needs the PIN", async () => {
    expect((await post(["exit"], { pin: "9999" })).status).toBe(403);
    expect((await post(["exit"], { pin: "4821" })).status).toBe(200);
  });
  it("cannot unlock another guardian's child", async () => { expect((await post(["unlock"], { pin: "4821", profileId: db.profiles[1].id })).status).toBe(404); });
  it("child endpoints refuse without the signed token, or with another guardian's", async () => {
    expect((await get(["home"])).status).toBe(401);
    const t = await unlock();
    user = { id: "g2" };
    expect((await get(["home"], { "x-kids-token": t })).status).toBe(401);
  });
});

describe("Kids content for the child", () => {
  it("shows only published content of the child's own age band, never the parents' notes", async () => {
    const t = await unlock();
    const home = await (await get(["home"], { "x-kids-token": t })).json();
    expect(home.stories.map((s: { id: string }) => s.id)).toEqual(["c1"]);
    expect((await get(["content", "c2"], { "x-kids-token": t })).status).toBe(404);
    expect((await get(["content", "33333333-3333-4333-8333-333333333333"], { "x-kids-token": t })).status).toBe(404);
    const c = await (await get(["content", "c1"], { "x-kids-token": t })).json();
    expect(c.body.dinner_question).toBeUndefined();
    expect(c.body.paragraphs.length).toBeGreaterThan(2);
  });
  it("stops when the daily time is over", async () => {
    const t = await unlock();
    db.used = 31;
    expect((await (await get(["home"], { "x-kids-token": t })).json()).minutes_left).toBe(0);
  });
});

describe("Kids test accounts", () => {
  it("a tester also sees the unreviewed drafts, everybody else does not", async () => {
    const t = await unlock();
    const draft = "33333333-3333-4333-8333-333333333333";
    db.content.get(draft)!.status = "draft";
    testerFlag.on = false;
    expect((await get(["content", draft], { "x-kids-token": t })).status).toBe(404);
    testerFlag.on = true;
    const c = await (await get(["content", draft], { "x-kids-token": t })).json();
    expect(c.review_status).toBe("draft");
    const home = await (await get(["home"], { "x-kids-token": t })).json();
    expect(home.stories.some((s: { id: string }) => s.id === draft)).toBe(true);
    testerFlag.on = false;
  });
});

describe("Kids production line: two different humans", () => {
  const approve = (id: string, r: string) => post(["admin", "approve"], { id, role: r });
  it("the same person cannot give both approvals; publishing needs both", async () => {
    user = { id: "edu" };
    expect((await approve("33333333-3333-4333-8333-333333333333", "educator")).status).toBe(200);
    expect((await post(["admin", "publish"], { id: "33333333-3333-4333-8333-333333333333" })).status).toBe(409);
    expect((await approve("33333333-3333-4333-8333-333333333333", "theology")).status).toBe(409);
    user = { id: "council" }; role = "reviewer";
    const r = await (await approve("33333333-3333-4333-8333-333333333333", "theology")).json();
    expect(r.status).toBe("reviewed");
    user = { id: "edu" }; role = "admin";
    expect((await post(["admin", "publish"], { id: "33333333-3333-4333-8333-333333333333" })).status).toBe(200);
    expect(db.content.get("33333333-3333-4333-8333-333333333333")!.status).toBe("published");
  });
  it("a draft with safety issues cannot be approved", async () => {
    db.content.set("44444444-4444-4444-8444-444444444444", { ...db.content.get("c1")!, id: "44444444-4444-4444-8444-444444444444", status: "draft", educator_by: null, theology_by: null, body: { ...body, central_truth: "Jesus morreu na cruz por amor de nós." } });
    expect((await approve("44444444-4444-4444-8444-444444444444", "educator")).status).toBe(422);
  });
});
