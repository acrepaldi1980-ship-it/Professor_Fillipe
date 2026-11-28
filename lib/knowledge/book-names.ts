// Names of the Bible books and the words "chapter" and "verse" in the student's language (pt-BR, en, es, it).
// The 66 books of lib/knowledge/books.ts keep their Portuguese and English names there; Spanish and Italian live here.
import { BOOK_BY_CODE } from "./books";
import { DC_BY_CODE } from "./deuterocanon";
import type { Lang } from "@/lib/i18n/languages";

const ES: Record<string, string> = {
  GEN: "Génesis", EXO: "Éxodo", LEV: "Levítico", NUM: "Números", DEU: "Deuteronomio", JOS: "Josué", JDG: "Jueces", RUT: "Rut", "1SA": "1 Samuel", "2SA": "2 Samuel",
  "1KI": "1 Reyes", "2KI": "2 Reyes", "1CH": "1 Crónicas", "2CH": "2 Crónicas", EZR: "Esdras", NEH: "Nehemías", EST: "Ester", JOB: "Job", PSA: "Salmos", PRO: "Proverbios",
  ECC: "Eclesiastés", SNG: "Cantares", ISA: "Isaías", JER: "Jeremías", LAM: "Lamentaciones", EZK: "Ezequiel", DAN: "Daniel", HOS: "Oseas", JOL: "Joel", AMO: "Amós",
  OBA: "Abdías", JON: "Jonás", MIC: "Miqueas", NAM: "Nahúm", HAB: "Habacuc", ZEP: "Sofonías", HAG: "Hageo", ZEC: "Zacarías", MAL: "Malaquías",
  MAT: "Mateo", MRK: "Marcos", LUK: "Lucas", JHN: "Juan", ACT: "Hechos", ROM: "Romanos", "1CO": "1 Corintios", "2CO": "2 Corintios", GAL: "Gálatas", EPH: "Efesios",
  PHP: "Filipenses", COL: "Colosenses", "1TH": "1 Tesalonicenses", "2TH": "2 Tesalonicenses", "1TI": "1 Timoteo", "2TI": "2 Timoteo", TIT: "Tito", PHM: "Filemón", HEB: "Hebreos",
  JAS: "Santiago", "1PE": "1 Pedro", "2PE": "2 Pedro", "1JN": "1 Juan", "2JN": "2 Juan", "3JN": "3 Juan", JUD: "Judas", REV: "Apocalipsis",
  TOB: "Tobías", JDT: "Judit", ESG: "Ester (griego)", "1MA": "1 Macabeos", "2MA": "2 Macabeos", "3MA": "3 Macabeos", "4MA": "4 Macabeos", WIS: "Sabiduría", SIR: "Eclesiástico (Sirácida)",
  BAR: "Baruc", DAG: "Daniel (con añadidos)", MAN: "Oración de Manasés", PS2: "Salmo 151", "1ES": "1 Esdras", "2ES": "2 Esdras",
};
const IT: Record<string, string> = {
  GEN: "Genesi", EXO: "Esodo", LEV: "Levitico", NUM: "Numeri", DEU: "Deuteronomio", JOS: "Giosuè", JDG: "Giudici", RUT: "Rut", "1SA": "1 Samuele", "2SA": "2 Samuele",
  "1KI": "1 Re", "2KI": "2 Re", "1CH": "1 Cronache", "2CH": "2 Cronache", EZR: "Esdra", NEH: "Neemia", EST: "Ester", JOB: "Giobbe", PSA: "Salmi", PRO: "Proverbi",
  ECC: "Ecclesiaste", SNG: "Cantico dei Cantici", ISA: "Isaia", JER: "Geremia", LAM: "Lamentazioni", EZK: "Ezechiele", DAN: "Daniele", HOS: "Osea", JOL: "Gioele", AMO: "Amos",
  OBA: "Abdia", JON: "Giona", MIC: "Michea", NAM: "Naum", HAB: "Abacuc", ZEP: "Sofonia", HAG: "Aggeo", ZEC: "Zaccaria", MAL: "Malachia",
  MAT: "Matteo", MRK: "Marco", LUK: "Luca", JHN: "Giovanni", ACT: "Atti", ROM: "Romani", "1CO": "1 Corinzi", "2CO": "2 Corinzi", GAL: "Galati", EPH: "Efesini",
  PHP: "Filippesi", COL: "Colossesi", "1TH": "1 Tessalonicesi", "2TH": "2 Tessalonicesi", "1TI": "1 Timoteo", "2TI": "2 Timoteo", TIT: "Tito", PHM: "Filemone", HEB: "Ebrei",
  JAS: "Giacomo", "1PE": "1 Pietro", "2PE": "2 Pietro", "1JN": "1 Giovanni", "2JN": "2 Giovanni", "3JN": "3 Giovanni", JUD: "Giuda", REV: "Apocalisse",
  TOB: "Tobia", JDT: "Giuditta", ESG: "Ester (greco)", "1MA": "1 Maccabei", "2MA": "2 Maccabei", "3MA": "3 Maccabei", "4MA": "4 Maccabei", WIS: "Sapienza", SIR: "Siracide",
  BAR: "Baruc", DAG: "Daniele (con aggiunte)", MAN: "Preghiera di Manasse", PS2: "Salmo 151", "1ES": "1 Esdra", "2ES": "2 Esdra",
};

export function bookName(code: string, lang: Lang): string {
  if (lang === "es" && ES[code]) return ES[code];
  if (lang === "it" && IT[code]) return IT[code];
  const b = BOOK_BY_CODE[code];
  if (lang === "en") return b?.en ?? DC_BY_CODE[code]?.en ?? code;
  return b?.pt ?? DC_BY_CODE[code]?.pt ?? code;
}

/** "chapter" and "verse" in each language, singular and plural, plus the connectors used when a reference is spoken aloud. */
export const REF_WORDS: Record<Lang, { chapter: string; chapters: string; verse: string; verses: string; to: string; and: string; untilChapter: string; first: string; second: string; third: string }> = {
  "pt-BR": { chapter: "capítulo", chapters: "capítulos", verse: "versículo", verses: "versículos", to: "a", and: "e", untilChapter: "até o capítulo", first: "Primeiro", second: "Segundo", third: "Terceiro" },
  en: { chapter: "chapter", chapters: "chapters", verse: "verse", verses: "verses", to: "to", and: "and", untilChapter: "through chapter", first: "First", second: "Second", third: "Third" },
  es: { chapter: "capítulo", chapters: "capítulos", verse: "versículo", verses: "versículos", to: "al", and: "y", untilChapter: "hasta el capítulo", first: "Primera de", second: "Segunda de", third: "Tercera de" },
  it: { chapter: "capitolo", chapters: "capitoli", verse: "versetto", verses: "versetti", to: "a", and: "e", untilChapter: "fino al capitolo", first: "Prima", second: "Seconda", third: "Terza" },
};
