import { describe, expect, it } from "vitest";
import { chaptersOf, chapterTitle, dayKind, localDay, sentencePieces, wordBudget, secondsFor } from "../../lib/radio/script";
import { estimateEpisode } from "../../lib/radio/cost";

describe("radio script", () => {
  it("knows the day of the week in the student's time zone", () => {
    expect(dayKind(new Date("2026-11-28T12:00:00Z"), "America/Sao_Paulo")).toBe("saturday");
    expect(dayKind(new Date("2026-11-29T12:00:00Z"), "America/Sao_Paulo")).toBe("sunday");
    expect(dayKind(new Date("2026-11-30T12:00:00Z"), "America/Sao_Paulo")).toBe("monday");
    expect(dayKind(new Date("2026-12-01T12:00:00Z"), "Europe/Rome")).toBe("weekday");
    // 02:00 UTC of Sunday is still Saturday night in Brazil
    expect(dayKind(new Date("2026-11-29T02:00:00Z"), "America/Sao_Paulo")).toBe("saturday");
    expect(localDay(new Date("2026-11-29T02:00:00Z"), "America/Sao_Paulo")).toBe("2026-11-28");
  });
  it("budgets the words of each length, Sunday short, and drops the review when there is none", () => {
    const w = (m: 5 | 10 | 15) => Object.values(wordBudget(m, "weekday", true, false)).reduce((a, b) => a + b, 0);
    expect(w(10)).toBeGreaterThan(1300); expect(w(10)).toBeLessThan(1500);
    expect(w(5)).toBeLessThan(w(10)); expect(w(15)).toBeGreaterThan(w(10));
    const sun = Object.values(wordBudget(15, "sunday", true, false)).reduce((a, b) => a + b, 0);
    expect(sun).toBeLessThan(w(5) + 100);
    expect(wordBudget(10, "weekday", false, false).review).toBe(0);
    expect(wordBudget(10, "monday", true, true).sermon).toBeGreaterThan(0);
    expect(wordBudget(10, "monday", true, false).sermon).toBe(0);
  });
  it("builds chapters from the real durations", () => {
    const ch = chaptersOf([{ kind: "opening", duration_s: 10 }, { kind: "reading", duration_s: 30 }, { kind: "reading", duration_s: 20 }, { kind: "prayer", duration_s: 15 }], "en");
    expect(ch.map((c) => [c.title, c.start_s])).toEqual([["Opening", 0], ["Today's reading", 10], ["Prayer", 60]]);
    expect(chapterTitle("prayer", "pt-BR")).toBe("Oração");
  });
  it("cuts text into pieces of whole sentences", () => {
    const text = Array.from({ length: 30 }, (_, i) => `Esta é a frase número ${i} do texto.`).join(" ");
    const pieces = sentencePieces(text, 200);
    expect(pieces.length).toBeGreaterThan(3);
    for (const p of pieces) { expect(p.length).toBeLessThanOrEqual(240); expect(p).toMatch(/[.!?]$/); }
    expect(pieces.join(" ")).toBe(text);
    expect(secondsFor("palavra ".repeat(140))).toBeCloseTo(60, 0);
  });
  it("estimates the cost of a 10-minute episode in the order of cents", () => {
    const free = estimateEpisode(10);
    expect(free.llmUsd).toBe(0);
    expect(free.totalBrl).toBeGreaterThan(0.05); expect(free.totalBrl).toBeLessThan(1.5);
    expect(estimateEpisode(10, { llmPaid: true }).totalBrl).toBeGreaterThan(free.totalBrl);
  });
});
