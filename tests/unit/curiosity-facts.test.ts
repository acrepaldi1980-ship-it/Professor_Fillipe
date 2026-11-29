import { describe, expect, it } from "vitest";
import { FACTS, FACT_CATEGORIES } from "../../lib/curiosities/facts";
import { validTaxonomyVerse } from "../../lib/knowledge/taxonomy";

describe("curiosity facts (Você sabia?)", () => {
  it("has at least 50 facts, unique ids, every category used, and a real text, title and source", () => {
    expect(FACTS.length).toBeGreaterThanOrEqual(50);
    expect(new Set(FACTS.map((f) => f.id)).size).toBe(FACTS.length);
    for (const c of FACT_CATEGORIES) expect(FACTS.some((f) => f.cat === c), c).toBe(true);
    for (const f of FACTS) {
      expect(f.title.length, f.id).toBeGreaterThan(8); expect(f.text.length, f.id).toBeGreaterThan(120); expect(f.text.length, f.id).toBeLessThan(700);
      expect(f.source.length, f.id).toBeGreaterThan(8); expect(f.refs.length, f.id).toBeGreaterThan(0);
    }
  });
  it("every verse cited exists (both ends of a range)", () => {
    const bad: string[] = [];
    for (const f of FACTS) for (const r of f.refs) for (const end of r.split("-")) if (!validTaxonomyVerse(end)) bad.push(`${f.id} ${end}`);
    expect(bad).toEqual([]);
  });
  it("never describes the face of Jesus or God the Father (RA-20)", () => {
    for (const f of FACTS) expect(/\b(rosto|face|feições)\b[^.]{0,40}\b(de jesus|do senhor|de cristo|de deus)/i.test(`${f.title} ${f.text}`), f.id).toBe(false);
  });
});
