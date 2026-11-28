import { describe, expect, it } from "vitest";
import { DC_BOOKS, anyBook, isDeuterocanonVersion } from "@/lib/knowledge/deuterocanon";
import { BOOK_BY_CODE } from "@/lib/knowledge/books";
import { formatRefPt } from "@/lib/knowledge/refs-parser";

describe("deuterocanonical books", () => {
  it("do not overlap with the 66 books and have names and chapters", () => {
    for (const b of DC_BOOKS) { expect(BOOK_BY_CODE[b.code], b.code).toBeUndefined(); expect(b.pt && b.en && b.chapters > 0, b.code).toBeTruthy(); }
    expect(new Set(DC_BOOKS.map((b) => b.code)).size).toBe(DC_BOOKS.length);
  });
  it("are found by anyBook and shown by name in references", () => {
    expect(anyBook("WIS")?.pt).toBe("Sabedoria");
    expect(anyBook("JHN")?.pt).toBe("João");
    expect(formatRefPt("SIR.3.1")).toBe("Eclesiástico (Sirácida) 3:1");
  });
  it("recognises the deuterocanon-only versions", () => {
    expect(isDeuterocanonVersion("por_mundial_dc")).toBe(true);
    expect(isDeuterocanonVersion("por_mundial")).toBe(false);
  });
});
