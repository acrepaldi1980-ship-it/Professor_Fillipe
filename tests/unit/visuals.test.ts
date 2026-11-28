import { describe, expect, it } from "vitest";
import { sanitizeVisuals, visualsCatalogPrompt } from "../../lib/visuals/catalog";
import { ROUTES } from "../../lib/visuals/route-data";
import { TIMELINES } from "../../lib/visuals/timeline-data";
import { dateLabel } from "../../components/visuals/TimelineView";
import { findReferences } from "../../lib/knowledge/refs-parser";
import { expandRefs } from "../../lib/knowledge/refs-parser";

describe("route data", () => {
  it("has the 44 routes (11 of the MVP, 19 of Prompt 2.6 and 14 generated from the atlas) with unique ids and plausible Mediterranean coordinates", () => {
    expect(ROUTES).toHaveLength(44);
    expect(new Set(ROUTES.map((r) => r.id)).size).toBe(44);
    for (const r of ROUTES) {
      expect(r.steps.length, r.id).toBeGreaterThanOrEqual(3);
      expect(new Set(r.steps.map((s) => s.id)).size, r.id).toBe(r.steps.length);
      for (const s of r.steps) {
        expect(s.lat, s.id).toBeGreaterThan(5); expect(s.lat, s.id).toBeLessThan(52);
        expect(s.lon, s.id).toBeGreaterThan(-12); expect(s.lon, s.id).toBeLessThan(62);
        expect(s.refs.length, s.id).toBeGreaterThan(0);
        expect(s.note.length, s.id).toBeGreaterThan(10);
      }
    }
  });
  it("every verse reference is a real canonical reference", () => {
    for (const r of ROUTES) for (const s of r.steps) for (const ref of s.refs) {
      const [a] = ref.split("-");
      expect(/^[0-9A-Z]{3}\.\d+(\.\d+)?$/.test(a), `${r.id}/${s.id} ${ref}`).toBe(true);
      expect(expandRefs([ref]).length).toBeGreaterThan(0);
    }
    expect(findReferences("Atos 13:4").length).toBe(1);
  });
});

describe("timelines", () => {
  it("shows approximate dates with their uncertainty", () => {
    expect(dateLabel({ year: 30 })).toBe("c. 30 d.C.");
    expect(dateLabel({ year: 30, from: 30, to: 33 })).toBe("c. 30 d.C. a 33 d.C.");
    expect(dateLabel({ year: -5, from: -7, to: -4 })).toBe("c. 7 a.C. a 4 a.C.");
  });
  it("has the 23 timelines (6 of the MVP, 9 of Prompt 2.6 and 8 on neighbouring empires, the Persian period, the Herods, the Jewish wars, the post-apostolic church and discoveries), 12 of them for the Old Testament (D-07)", () => {
    expect(TIMELINES.map((t) => t.id).sort()).toEqual(["assyria_israel", "babylon_judah", "between_testaments", "bible_history", "church_after_apostles", "david_solomon", "discoveries", "early_church", "egypt_bible", "exile_return", "exodus_wilderness", "jerusalem_history", "jesus_life", "jewish_wars", "judges", "kings", "maccabees_herods", "nt_writings", "patriarchs", "paul_life", "persian_period", "prophets", "rome_judea"]);
    expect(TIMELINES.filter((t) => t.era === "ot")).toHaveLength(12);
    expect(TIMELINES.find((t) => t.id === "patriarchs")!.events.find((x) => x.id === "exodus")).toMatchObject({ year: -1446, to: -1260 });
  });
  it("events are in chronological order and ranges contain the year", () => {
    for (const t of TIMELINES) {
      const years = t.events.map((e) => e.year);
      expect([...years].sort((a, b) => a - b), t.id).toEqual(years);
      for (const e of t.events) if (e.from !== undefined && e.to !== undefined) { expect(e.from).toBeLessThanOrEqual(e.year); expect(e.to).toBeGreaterThanOrEqual(e.year); }
    }
  });
});

describe("visuals from the model", () => {
  it("lists the catalog for the prompt", () => {
    const p = visualsCatalogPrompt();
    expect(p).toContain("paul2: A 2ª viagem missionária de Paulo");
    expect(p).toContain("jesus_life");
  });
  it("drops unknown ids, keeps valid ones, trims places and limits to 2", () => {
    const out = sanitizeVisuals([
      { kind: "map", map_id: "paul2", highlight_place_ids: ["troas", "atlantis"] },
      { kind: "map", map_id: "narnia", highlight_place_ids: [] },
      { kind: "timeline", timeline_id: "early_church", focus_event_id: "council" },
      { kind: "timeline", timeline_id: "jesus_life", focus_event_id: "nope" },
    ]);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ map_id: "paul2", highlight_place_ids: ["troas"] });
    expect(out[1]).toMatchObject({ timeline_id: "early_church", focus_event_id: "council" });
  });
});

import { needsVisuals, VISUALS_OFF_NOTE } from "../../lib/visuals/catalog";
describe("visuals catalog only when needed", () => {
  it("free study asks for it only about places, journeys, time, objects and images", () => {
    for (const q of ["Mostre a rota de Paulo", "Onde fica Belém?", "Em que época viveu Davi?", "Quero ver o tabernáculo em 3D", "Faça uma linha do tempo do Êxodo", "Como era a arca?"]) expect(needsVisuals(q), q).toBe(true);
    for (const q of ["Quem foi Zaqueu?", "O que é a graça?", "Explique Romanos 8", "Me fale sobre oração"]) expect(needsVisuals(q), q).toBe(false);
  });
  it("guided modes and a named place always get it", () => {
    expect(needsVisuals("Explique", { mode: "lesson" })).toBe(true);
    expect(needsVisuals("Fale de Jericó", { placeNamed: true })).toBe(true);
    expect(VISUALS_OFF_NOTE).toContain("visuals: []");
  });
});
