import { beforeAll, describe, expect, it } from "vitest";
import { afterFailure, checkPin, hashPin, readKidToken, signKidToken, validPin, MAX_TRIES } from "../../lib/kids/pin";
import { KidsBody, safetyIssues, type KidsBodyT } from "../../lib/kids/schema";

beforeAll(() => { process.env.KIDS_TOKEN_SECRET = "test-secret"; });

const body = (over: Partial<KidsBodyT> = {}): KidsBodyT => ({
  paragraphs: ["Era uma vez um barco muito grande, feito por um homem chamado Noé.", "Os bichinhos entraram de dois em dois, e Deus fechou a porta com carinho.", "Quando o sol voltou, apareceu no céu um lindo arco-íris colorido."],
  central_truth: "Deus cuida de quem confia nele.", verse_ref: "GEN.9.13", verse_rhyme: "Arco-íris no céu, Deus cuida de mim, bem assim.",
  choices: [{ question: "Qual bicho você levaria no barco?", options: [{ text: "O coelho", reply: "Que fofo! Deus cuida de todos." }, { text: "O elefante", reply: "Grande e forte! Deus cuida de todos." }] }],
  activity: { kind: "drawing", title: "Desenhe um arco-íris", steps: ["Pegue lápis de cor.", "Desenhe sete arcos."], materials: ["papel", "lápis de cor"] },
  dinner_question: "Quando você sentiu que Deus cuidou de você esta semana?", source_ref: "GEN.6-9", ...over,
});

describe("kids PIN", () => {
  it("rejects weak PINs and hashes with a salt", () => {
    for (const p of ["123", "1234", "1111", "0000", "abcd", "1234567"]) expect(validPin(p), p).toBe(false);
    expect(validPin("4821")).toBe(true);
    const a = hashPin("4821"), b = hashPin("4821");
    expect(a.hash).not.toBe(b.hash); expect(a.hash).not.toContain("4821");
    expect(checkPin("4821", a.salt, a.hash)).toBe(true); expect(checkPin("4822", a.salt, a.hash)).toBe(false);
  });
  it("locks after five wrong tries", () => {
    let st = { failed: 0, lockedUntil: null as Date | null };
    for (let i = 0; i < MAX_TRIES - 1; i++) { st = afterFailure(st.failed); expect(st.lockedUntil).toBeNull(); }
    st = afterFailure(st.failed, new Date("2026-12-01T10:00:00Z"));
    expect(st.lockedUntil?.toISOString()).toBe("2026-12-01T10:05:00.000Z");
  });
  it("signs kid tokens that expire and cannot be forged", () => {
    const t = signKidToken("g1", "p1", 60, 1_000_000);
    expect(readKidToken(t, 1_000_000 + 59 * 60_000)).toEqual({ guardianId: "g1", profileId: "p1" });
    expect(readKidToken(t, 1_000_000 + 61 * 60_000)).toBeNull();
    const [payload] = t.split(".");
    expect(readKidToken(`${payload}.aaaa`)).toBeNull();
    const forged = Buffer.from(JSON.stringify({ g: "g2", p: "p1", e: 9e15 })).toString("base64url");
    expect(readKidToken(`${forged}.${t.split(".")[1]}`)).toBeNull();
  });
});

describe("kids content", () => {
  it("accepts a well-formed story", () => { expect(KidsBody.safeParse(body()).success).toBe(true); });
  it("a verse is a reference, never text", () => { expect(KidsBody.safeParse(body({ verse_ref: "Deus é amor" })).success).toBe(false); });
  it("flags scary words for 3-5 and nothing for a gentle story", () => {
    expect(safetyIssues("3-5", "O barco de Noé", body())).toEqual([]);
    expect(safetyIssues("3-5", "O gigante", body({ paragraphs: ["Davi matou o gigante com uma pedra e todos ficaram com medo do gigante.", ...body().paragraphs.slice(1)] })).some((i) => i.startsWith("scary_word"))).toBe(true);
    expect(safetyIssues("3-5", "A cruz", body({ central_truth: "Jesus morreu na cruz por amor de nós." })).length).toBeGreaterThan(0);
  });
  it("flags the face of Jesus and God the Father (RA-20), links and long paragraphs", () => {
    expect(safetyIssues("6-8", "x", body({ paragraphs: ["O rosto de Jesus era bondoso, com cabelos compridos e olhos escuros que sorriam.", ...body().paragraphs.slice(1)] }))).toContain("face_of_jesus_or_god");
    expect(safetyIssues("6-8", "x", body({ dinner_question: "Veja mais em www.exemplo.com sobre o assunto de hoje, certo?" }))).toContain("external_link_or_handle");
    expect(safetyIssues("3-5", "x", body({ paragraphs: Array(3).fill("palavra ".repeat(60).trim()) })).some((i) => i.startsWith("paragraphs_too_long"))).toBe(true);
  });
});
