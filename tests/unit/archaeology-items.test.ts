import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import base from "@/lib/archaeology/items.json";
import extra from "@/lib/archaeology/items-extra.json";
import { validTaxonomyVerse } from "@/lib/knowledge/taxonomy";

type Item = { id: string; name: string; period: string; place: string; lat: number; lng: number; refs: string[]; wiki: string; text: string; image?: string; credit?: { title: string; author: string; license: string; page: string } };
const ALL = [...(base as Item[]), ...(extra as Item[])];
const FREE = /^(public domain|cc0|cc by(?!-n[cd])(-sa)?\b|pd\b)/i;

describe("archaeology items", () => {
  it("have unique ids, a name, a period, a place and a real text", () => {
    expect(new Set(ALL.map((i) => i.id)).size).toBe(ALL.length);
    for (const i of ALL) { expect(i.name.length, i.id).toBeGreaterThan(3); expect(i.period && i.place, i.id).toBeTruthy(); expect(i.text.length, i.id).toBeGreaterThan(60); }
  });
  it("sit inside the region of the Bible and cite existing verses", () => {
    for (const i of ALL) {
      expect(i.lat, i.id).toBeGreaterThan(5); expect(i.lat, i.id).toBeLessThan(55); expect(i.lng, i.id).toBeGreaterThan(-10); expect(i.lng, i.id).toBeLessThan(75);
      for (const r of i.refs) expect(validTaxonomyVerse(r), `${i.id} ${r}`).toBe(true);
    }
  });
  it("show only images with a free license, with author and the Commons page as the credit", () => {
    for (const i of ALL.filter((x) => x.image)) {
      expect(existsSync(`public${i.image}`), `${i.id} image file`).toBe(true);
      expect(i.credit?.license, i.id).toMatch(FREE);
      expect(i.credit?.page, i.id).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
      expect(i.credit?.title, i.id).toBeTruthy();
    }
  });
});
