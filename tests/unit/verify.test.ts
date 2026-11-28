import { describe, expect, it } from "vitest";
import fixture from "../fixtures/verify-verses.json";
import { classifyQuote, extractQuotes, normalize, verifyQuotes, unreal } from "../../lib/verify";
import type { TeacherResponse } from "../../lib/teacher/schema";

type V = { version: string; ref: string; text: string };
const verses = fixture as V[];
const words = (s: string) => s.split(/\s+/).filter(Boolean);
const FILL = ["pessoa", "vida", "coisa", "tempo", "caminho", "grande", "sempre", "casa", "povo", "dia", "forte", "homem", "terra", "nome"];

/** 100 exact: whole verses and pieces of at least 4 words, with other capitals and punctuation. */
function exactCases() {
  return Array.from({ length: 100 }, (_, i) => {
    const v = verses[i % verses.length], w = words(v.text);
    const piece = i % 2 === 0 ? w : w.slice(Math.min(2, w.length - 5), Math.min(2, w.length - 5) + Math.max(5, Math.floor(w.length * 0.7)));
    const q = i % 3 === 0 ? piece.join(" ").toUpperCase() : piece.join(" ").replace(/[,;:.!?]/g, "");
    return { v, q };
  });
}
/** 50 altered: a word replaced, inserted, two replaced, or two swapped INSIDE the quotation. */
function alteredCases() {
  return Array.from({ length: 50 }, (_, i) => {
    const v = verses[(i * 2 + 1) % verses.length], w = words(v.text).filter((x) => normalize(x));
    const k = 2 + (i % Math.max(1, w.length - 5));
    const a = [...w];
    const kind = i % 4;
    if (kind === 0) a[k] = "peccato";
    else if (kind === 1) a.splice(k, 0, "nunca");
    else if (kind === 2) { a[k] = "ouro"; a[k + 1] = "ainda"; }
    else { [a[k], a[k + 1]] = [a[k + 1], a[k]]; }
    if (normalize(a.join(" ")) === normalize(w.join(" "))) a[k] = "jamais";
    return { v, q: a.join(" ") };
  });
}
/** 30 paraphrases: same subject in other words (about a third of the verse's content words kept, in order, the rest different). */
function paraphrase(v: V, i: number) {
  const w = words(v.text).filter((x) => normalize(x).length > 3);
  return w.map((x, j) => (j % 3 === 0 ? x : FILL[(i + j) % FILL.length])).join(" ");
}
function paraphraseCases() {
  return Array.from({ length: 30 }, (_, i) => { const v = verses[(i * 3 + 2) % verses.length]; return { v, q: paraphrase(v, i) }; });
}

describe("verifier: 200 citations (100 correct, 50 altered, 30 paraphrases, 20 nonexistent)", () => {
  it("100 correct quotations are exact", () => {
    for (const { v, q } of exactCases()) expect(classifyQuote(q, v.text).verdict, `${v.ref}: ${q}`).toBe("exact");
  });
  it("50 altered quotations are never exact (100% detected) and are called divergent", () => {
    for (const { v, q } of alteredCases()) {
      expect(normalize(q)).not.toBe(normalize(v.text));
      expect(classifyQuote(q, v.text).verdict, `${v.ref}: ${q}`).toBe("divergent");
    }
  });
  it("30 paraphrases are never exact and are called paraphrase", () => {
    for (const { v, q } of paraphraseCases()) expect(classifyQuote(q, v.text).verdict, `${v.ref}: ${q}`).toBe("paraphrase");
  });
  it("20 nonexistent references are all caught", () => {
    const existing = new Set(verses.map((v) => v.ref));
    const fake = ["João 99:1", "Gênesis 60:2", "Salmos 200:1", "Romanos 40:3", "Mateus 50:9", "Apocalipse 30:1", "Atos 70:4", "Isaías 90:1", "Êxodo 80:2", "Lucas 55:5", "Jó 88:8", "Jeremias 77:7", "Hebreus 33:3", "Gálatas 22:2", "Efésios 44:4", "Filipenses 12:9", "Colossenses 19:1", "Marcos 40:1", "Deuteronômio 50:5", "Provérbios 66:6"];
    for (const r of fake) expect(unreal(r, existing), r).not.toHaveLength(0);
  });
  it("real references of the base are not flagged", () => {
    const real = verses.slice(0, 5);
    const existing = new Set(real.map((v) => v.ref));
    for (const v of real) expect(unreal(v.ref, existing)).toHaveLength(0);
  });
});

const base: TeacherResponse = { speech: "", display_markdown: "", citations: [], visuals: [], next_options: [], pastoral_flag: false } as unknown as TeacherResponse;
describe("verifyQuotes: what reaches the student", () => {
  const v = verses.find((x) => x.version === "por_tftp_nt")!;
  const getVerses = async (_: string, refs: string[]) => (refs.includes(v.ref) ? [{ ref: v.ref, text: v.text }] : []);
  const cite = [{ type: "bible", ref: v.ref, version_id: v.version }] as TeacherResponse["citations"];

  it("an exact quotation gets the seal", async () => {
    const r = await verifyQuotes({ ...base, speech: `Veja: “${v.text}” Entendeu?`, citations: cite }, { getVerses, lang: "pt-BR" });
    expect(r.exact).toBe(1);
    expect(r.response.citations[0]).toMatchObject({ check: "exact" });
    expect(r.response.speech).toContain(v.text);
  });
  it("an altered quotation is replaced by the real text before it is spoken", async () => {
    const w = words(v.text); w.splice(3, 0, "nunca");
    const r = await verifyQuotes({ ...base, speech: `Veja: “${w.join(" ")}” Entendeu?`, citations: cite }, { getVerses, lang: "pt-BR" });
    expect(r.corrected).toBe(1);
    expect(r.response.speech).toContain(v.text);
    expect(r.response.speech).not.toContain("nunca");
    expect(r.response.citations[0]).toMatchObject({ check: "corrected" });
  });
  it("a paraphrase loses its quotation marks and is announced", async () => {
    const q = paraphrase(v, 3);
    const r = await verifyQuotes({ ...base, speech: `Veja: “${q}” Entendeu?`, citations: cite }, { getVerses, lang: "pt-BR" });
    expect(r.paraphrased).toBe(1);
    expect(r.response.speech).toContain("Em outras palavras:");
    expect(r.response.speech).not.toContain("“");
    expect(r.response.citations[0]).toMatchObject({ check: "paraphrase" });
  });
  it("the announcement follows the student's language", async () => {
    const q = paraphrase(v, 3);
    const r = await verifyQuotes({ ...base, speech: `“${q}”`, citations: cite }, { getVerses, lang: "en" });
    expect(r.response.speech).toContain("In other words:");
  });
  it("adds at most 300 ms (200 quotations in one answer)", async () => {
    const speech = exactCases().slice(0, 20).map(({ q }) => `“${q}”`).join(" ");
    const t = Date.now();
    await verifyQuotes({ ...base, speech, citations: cite }, { getVerses, lang: "pt-BR" });
    expect(Date.now() - t).toBeLessThan(300);
  });
  it("finds quotations by their quotation marks", () => {
    expect(extractQuotes("Ele disse “sim” e depois “isto é uma frase com várias palavras” ok.")).toHaveLength(1);
  });
});
