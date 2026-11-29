import { describe, expect, it } from "vitest";
import { matchRadioCommand } from "../../lib/radio/commands";

describe("radio voice commands", () => {
  it.each([
    ["Filipe, repete", "repeat"], ["repita isso de novo", "repeat"], ["explica melhor", "explain"], ["Filipe, explique melhor, por favor", "explain"],
    ["próximo", "next"], ["pula essa parte", "next"], ["salva isso", "save"], ["guarda isso no caderno", "save"], ["volta", "back"], ["pausa", "pause"], ["continua", "play"],
    ["say that again", "repeat"], ["explain more", "explain"], ["next", "next"], ["save this", "save"],
    ["repite eso", "repeat"], ["explica mejor", "explain"], ["siguiente", "next"], ["guárdalo", "save"],
    ["ripeti", "repeat"], ["spiega meglio", "explain"], ["prossimo", "next"], ["salva questo", "save"],
  ])("%s → %s", (text, cmd) => expect(matchRadioCommand(text)).toBe(cmd));
  it("ignores talk that is not a command", () => {
    expect(matchRadioCommand("")).toBeNull();
    expect(matchRadioCommand("bom dia a todos")).toBeNull();
  });
});
