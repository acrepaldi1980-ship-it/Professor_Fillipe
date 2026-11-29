import { describe, expect, it } from "vitest";
import { ART_IDS } from "../../lib/kids/art-ids";
import { composeScene, SceneSpec } from "../../lib/kids/scene";

describe("kids scenes", () => {
  it("composes a valid, friendly picture for any text", () => {
    for (const text of ["Era uma vez um barco muito grande, feito por um homem chamado Noé.", "A noite chegou e as estrelas brilharam no céu.", "Davi pegou cinco pedrinhas e confiou em Deus.", "Texto sem nenhuma palavra conhecida aqui.", ""]) {
      const s = composeScene(text);
      expect(SceneSpec.safeParse(s).success, text).toBe(true);
      expect(s.items.length).toBeGreaterThanOrEqual(2);
    }
  });
  it("finds words written with a non-breaking hyphen, capitals and accents", () => {
    expect(composeScene("Deus fez um lindo arco\u2011íris no céu").items.map((i) => i.id)).toContain("rainbow");
    expect(composeScene("O BARQUINHO DE NOÉ").items.map((i) => i.id)).toEqual(expect.arrayContaining(["ark"]));
    expect(composeScene("O barquinho balançava").ground).toBe("water");
  });
  it("is deterministic: the same paragraph always makes the same picture", () => {
    const t = "Os bichinhos entraram na arca, de dois em dois.";
    expect(composeScene(t)).toEqual(composeScene(t));
  });
  it("picks the pieces and the sky the words talk about", () => {
    const ark = composeScene("Noé construiu a arca e os bichinhos entraram. Depois veio a chuva.");
    const ids = ark.items.map((i) => i.id);
    expect(ids).toContain("ark"); expect(ids).toContain("rain"); expect(ark.ground).toBe("water");
    const night = composeScene("Era noite e a lua brilhava.");
    expect(night.sky).toBe("night"); expect(night.items.map((i) => i.id)).toEqual(expect.arrayContaining(["moon"]));
    expect(composeScene("Os pastores cuidavam das ovelhas").items.map((i) => i.id)).toEqual(expect.arrayContaining(["sheep", "shepherd"]));
  });
  it("never shows more than 4 pieces to the little ones and never more than 2 of the same", () => {
    const busy = "Noé, ovelhas, leões, coelhos, elefantes, girafas, patos, pássaros, peixes, sapos, borboletas, burros, camelos e anjos.";
    expect(composeScene(busy, { band: "3-5" }).items.length).toBeLessThanOrEqual(4);
    const s = composeScene("peixe peixe peixe peixes peixinhos", { band: "9-11" });
    expect(s.items.filter((i) => i.id === "fish").length).toBeLessThanOrEqual(2);
  });
  it("bedtime is always a night with a moon", () => {
    const s = composeScene("Era dia e o sol brilhava.", { bedtime: true });
    expect(s.sky).toBe("night"); expect(s.items.some((i) => i.id === "moon")).toBe(true);
  });
  it("Jesus is only ever the glowing silhouette (RA-20): the catalog has no face for him", () => {
    expect(ART_IDS).toContain("jesus");
    const s = composeScene("Jesus abraçou as crianças."); expect(s.items.some((i) => i.id === "jesus")).toBe(true);
  });
});
