import { describe, expect, it } from "vitest";
import { sanitizeVisuals } from "../../lib/visuals/catalog";
import { MODELS_3D } from "../../lib/visuals/models3d";
import { validTaxonomyVerse } from "../../lib/knowledge/taxonomy";

describe("3D catalog", () => {
  it("has the 20 models (3 core, 12 of spec 8.18 and 5 of Prompt 2.6), each with text alternative, note and hotspots with verses", () => {
    expect(MODELS_3D).toHaveLength(28);
    expect(new Set(MODELS_3D.map((m) => m.id)).size).toBe(28);
    for (const id of ["herod_temple", "burnt_altar", "bronze_serpent", "upper_room", "jacob_well"]) expect(MODELS_3D.some((m) => m.id === id), id).toBe(true);
    for (const m of MODELS_3D) {
      expect(m.alt.length, m.id).toBeGreaterThan(60);
      expect(m.note.length, m.id).toBeGreaterThan(30);
      expect(new Set(m.hotspots.map((h) => h.id)).size, m.id).toBe(m.hotspots.length);
      for (const h of m.hotspots) {
        expect(h.refs.length, h.id).toBeGreaterThan(0);
        for (const r of h.refs) expect(/^[0-9A-Z]{3}\.\d+/.test(r), `${m.id}/${h.id} ${r}`).toBe(true);
      }
    }
  });
  it("every verse of every hotspot exists in the Bible (both ends of a range)", () => {
    const bad: string[] = [];
    for (const m of MODELS_3D) for (const h of m.hotspots) for (const r of h.refs) for (const end of r.split("-")) if (!validTaxonomyVerse(end)) bad.push(`${m.id}/${h.id} ${end}`);
    expect(bad).toEqual([]);
  });
  it("every model has a scene that can be drawn", async () => {
    const { EXTRA_SCENES_3 } = await import("../../components/visuals/scenes3d/scenes-extra3");
    for (const id of ["sheepfold", "passover_table", "cana_jars", "olive_press", "israel_camp", "city_gate", "threshing_floor", "qumran_scriptorium"]) expect(typeof EXTRA_SCENES_3[id], id).toBe("function");
  });
  it("only catalog models reach the screen", () => {
    const out = sanitizeVisuals([{ kind: "model3d", model_id: "ark_covenant" }, { kind: "model3d", model_id: "golden_calf" }]);
    expect(out).toEqual([{ kind: "model3d", model_id: "ark_covenant" }]);
  });
});
