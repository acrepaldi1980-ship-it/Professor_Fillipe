// The source catalog on Neon (table source_catalog): the license sheet of every work or Bible version that is not recorded in Supabase `works`.
import { coreUrl } from "./core-store";
import { refQuery } from "./reference-db";

export interface CatalogWork {
  id: string; title: string; authors: string[]; pub_year: number | null; language: string; kind: string; tradition: string;
  license: string; credit_text: string | null; source_url: string | null;
}

type Row = { id: string; title: string; author: string | null; year: number | null; language: string | null; kind: string; tradition: string | null; license: string; attribution: string | null; origin_url: string | null; is_derivation: boolean };

/** Approved works of the Neon catalog in the shape of the public list; [] if the database is unavailable. */
export async function catalogSources(): Promise<CatalogWork[]> {
  const url = coreUrl();
  if (!url) return [];
  try {
    const rows = await refQuery<Row>("select id, title, author, year, language, kind, tradition, license, attribution, origin_url, is_derivation from source_catalog where license_status = 'approved' order by kind, title", [], url);
    return rows.map((r) => ({
      id: r.id, title: r.title, authors: r.author ? r.author.split("; ") : [], pub_year: r.year, language: r.language ?? "en", kind: r.kind, tradition: r.tradition ?? "general",
      license: r.license, credit_text: r.is_derivation ? `${r.attribution ?? ""} Obra derivada: a licença CC BY-SA se aplica a ela.`.trim() : r.attribution, source_url: r.origin_url,
    }));
  } catch {
    return [];
  }
}

/** Title, authors and link of works by id (for bibliographies), from the catalog. */
export async function catalogByIds(ids: string[]): Promise<Map<string, CatalogWork>> {
  const all = await catalogSources();
  return new Map(all.filter((w) => ids.includes(w.id)).map((w) => [w.id, w]));
}
