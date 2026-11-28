import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (f: string) => new Map(readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => { const [k, ...c] = l.split("\t"); return [k, c] as const; }));

describe("theological glossary seed", () => {
  const terms = read("seed/glossario.tsv"), defs = read("seed/glossario-definicoes.tsv");
  it("has a term and a definition in the four languages for every concept", () => {
    expect([...terms.keys()].sort()).toEqual([...defs.keys()].sort());
    for (const [k, c] of terms) { expect(c, k).toHaveLength(4); expect(c.every((x) => x.trim()), k).toBe(true); }
    for (const [k, c] of defs) { expect(c, k).toHaveLength(4); expect(c.every((x) => x.trim().length >= 15 && x.length <= 200), k).toBe(true); }
  });
  it("gives each term once per language", () => {
    for (let i = 0; i < 4; i++) { const seen = [...terms.values()].map((c) => c[i].toLowerCase()); expect(new Set(seen).size).toBe(seen.length); }
  });
  it("has no doubled letters typos from drafting", () => {
    for (const [k, c] of defs) expect(c.join(" "), k).not.toMatch(/\bn{2}ature|\b(\w)\1{3,}/i);
  });
});
