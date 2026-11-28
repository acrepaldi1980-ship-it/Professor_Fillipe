// The language references are written in by default (the student's). The browser sets it when the language changes (lib/i18n); server code that writes
// text for a student passes the language explicitly instead of relying on this.
import type { Lang } from "@/lib/i18n/languages";

let current: Lang = "pt-BR";
export const getRefLang = (): Lang => current;
export function setRefLang(lang: Lang) { current = lang; }
