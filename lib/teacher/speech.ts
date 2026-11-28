import { msg } from "./messages";
// Spoken-turn rules enforced in code (RA-06): every turn ends with a question or a choice.
export function endsWithQuestion(speech: string): boolean {
  const t = speech.trim();
  return /\?\s*["”')]*\s*$/.test(t) || /\b(ou|prefere|quer)\b[^.?!]{0,120}\?/.test(t.slice(-200));
}

export const FOLLOW_UP = "Posso te ajudar com algum assunto da Bíblia?";

/** Adds a closing question when the model forgot one (typically short refusals). */
export function ensureClosingQuestion(speech: string, lang?: string | null): string {
  if (endsWithQuestion(speech)) return speech;
  return `${dropCutSentence(speech)} ${lang ? msg("followUp", lang) : FOLLOW_UP}`;
}

/** A model answer that was cut off in the middle of a sentence ends at its last complete sentence (when there is one past the first third of the text). */
export function dropCutSentence(speech: string): string {
  const t = speech.trim();
  if (/[.!?…][\s"”')]*$/.test(t)) return t;
  const cut = Math.max(t.lastIndexOf(". "), t.lastIndexOf("! "), t.lastIndexOf("? "));
  return cut > t.length / 3 ? t.slice(0, cut + 1) : `${t.replace(/[,;:\s]+$/, "")}.`;
}
