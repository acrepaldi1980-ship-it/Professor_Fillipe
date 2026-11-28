import { describe, expect, it } from "vitest";

import { dropCutSentence, ensureClosingQuestion as ensureQ, FOLLOW_UP as FU } from "@/lib/teacher/speech";
describe("answers cut in the middle of a sentence", () => {
  it("ends at the last complete sentence before the follow-up question", () => {
    const cut = "Atos 2:4 mostra o sinal inicial. A leitura reformada vê o dom na conversão. Eu não tenho, nos trechos, a formulação exata; posso mostrar o que os textos e a obra";
    expect(dropCutSentence(cut)).toBe("Atos 2:4 mostra o sinal inicial. A leitura reformada vê o dom na conversão.");
    expect(ensureQ(cut)).toBe(`Atos 2:4 mostra o sinal inicial. A leitura reformada vê o dom na conversão. ${FU}`);
  });
  it("leaves complete sentences alone", () => {
    expect(dropCutSentence("Tudo certo.")).toBe("Tudo certo.");
  });
});
