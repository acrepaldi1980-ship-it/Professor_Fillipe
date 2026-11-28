import { describe, expect, it } from "vitest";
import { ATLAS, ATLAS_TYPES, atlasGet } from "@/lib/atlas/handler";

describe("Bible atlas data", () => {
  it("has the places with valid coordinates inside the map's region", () => {
    expect(ATLAS.length).toBeGreaterThan(1200);
    for (const p of ATLAS) { expect(Number.isFinite(p.lon) && Number.isFinite(p.lat), p.id).toBe(true); expect(p.lon).toBeGreaterThan(-10); expect(p.lon).toBeLessThan(80); expect(p.lat).toBeGreaterThan(0); expect(p.lat).toBeLessThan(60); }
  });
  it("has unique ids, known types and verse references", () => {
    expect(new Set(ATLAS.map((p) => p.id)).size).toBe(ATLAS.length);
    for (const p of ATLAS) { expect(ATLAS_TYPES as readonly string[]).toContain(p.t); for (const r of p.r) expect(r).toMatch(/^[1-3]?[A-Z]{2,3}\.\d+\.\d+$/); }
  });
  it("knows Jerusalem, Bethel and Capernaum", () => {
    const has = (n: string) => ATLAS.some((p) => p.en === n || p.pt === n);
    expect(has("Jerusalem")).toBe(true); expect(has("Betel")).toBe(true); expect(has("Capernaum")).toBe(true); expect(has("Cafarnaum")).toBe(true);
  });
  it("serves the list publicly with a cache header", async () => {
    const res = await atlasGet();
    expect(res.headers.get("Cache-Control")).toContain("public");
    expect((await res.json()).places.length).toBe(ATLAS.length);
  });
});
