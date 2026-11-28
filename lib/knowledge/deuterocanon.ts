// Deuterocanonical books (M25, D-32) of the Bíblia Portuguesa Mundial hosted on Neon (version por_mundial_dc). They are not part of the 66 books of
// lib/knowledge/books.ts (its totals, 1,189 chapters and 31,102 verses, are used by the reading progress), so they live in their own list.
import { BOOK_BY_CODE } from "./books";

export interface DcBook { code: string; pt: string; en: string; chapters: number }
export const DC_BOOKS: DcBook[] = [
  { code: "TOB", pt: "Tobias", en: "Tobit", chapters: 14 },
  { code: "JDT", pt: "Judite", en: "Judith", chapters: 16 },
  { code: "ESG", pt: "Ester (grego)", en: "Esther (Greek)", chapters: 10 },
  { code: "1MA", pt: "1 Macabeus", en: "1 Maccabees", chapters: 16 },
  { code: "2MA", pt: "2 Macabeus", en: "2 Maccabees", chapters: 15 },
  { code: "3MA", pt: "3 Macabeus", en: "3 Maccabees", chapters: 7 },
  { code: "4MA", pt: "4 Macabeus", en: "4 Maccabees", chapters: 18 },
  { code: "WIS", pt: "Sabedoria", en: "Wisdom", chapters: 19 },
  { code: "SIR", pt: "Eclesiástico (Sirácida)", en: "Sirach", chapters: 51 },
  { code: "BAR", pt: "Baruque", en: "Baruch", chapters: 6 },
  { code: "DAG", pt: "Daniel (com acréscimos)", en: "Daniel (with additions)", chapters: 14 },
  { code: "MAN", pt: "Oração de Manassés", en: "Prayer of Manasseh", chapters: 1 },
  { code: "PS2", pt: "Salmo 151", en: "Psalm 151", chapters: 1 },
  { code: "1ES", pt: "1 Esdras", en: "1 Esdras", chapters: 9 },
  { code: "2ES", pt: "2 Esdras", en: "2 Esdras", chapters: 16 },
];
export const DC_BY_CODE: Record<string, DcBook> = Object.fromEntries(DC_BOOKS.map((b) => [b.code, b]));

/** Any book of the app (the 66 or a deuterocanonical one). */
export const anyBook = (code: string): { code: string; pt: string; en: string; chapters: number } | undefined => BOOK_BY_CODE[code] ?? DC_BY_CODE[code];
/** Versions whose id ends in "_dc" carry only deuterocanonical books. */
export const isDeuterocanonVersion = (versionId: string) => /_dc$/.test(versionId);
