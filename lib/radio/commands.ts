// Spoken commands of the player ("Filipe, repete", "explica melhor", "próximo", "salva isso"), in the four languages of the app. Pure: the text comes from the transcription.
export type RadioCommand = "repeat" | "explain" | "next" | "back" | "save" | "pause" | "play" | null;
const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();

const RULES: [Exclude<RadioCommand, null>, RegExp][] = [
  ["save", /\b(salva|salve|salvar|guarda|guardar|anota|anotar|save|bookmark|keep|guardalo|guarda eso|anotalo|salvalo|salva questo|salvare|annota)\b/],
  ["explain", /\b(explica|explique|explicar|melhor|explain|more|elaborate|explicalo|explica mejor|mejor|spiega|spiegalo|meglio)\b/],
  ["repeat", /\b(repete|repita|repetir|de novo|outra vez|repeat|again|say that again|repite|otra vez|de nuevo|ripeti|ripetere|di nuovo)\b/],
  ["back", /\b(volta|voltar|anterior|back|previous|go back|atras|anterior|indietro|precedente)\b/],
  ["next", /\b(proximo|proxima|pula|pular|avanca|avancar|seguinte|next|skip|siguiente|salta|saltar|avanti|prossimo|salta)\b/],
  ["pause", /\b(pausa|pausar|para|parar|pare|pause|stop|detente|ferma|fermati)\b/],
  ["play", /\b(continua|continuar|segue|toca|tocar|play|resume|continue|continuar|reanuda|riprendi|continua)\b/],
];
export function matchRadioCommand(text: string): RadioCommand {
  const n = norm(text);
  if (!n) return null;
  for (const [cmd, re] of RULES) if (re.test(n)) return cmd;
  return null;
}
