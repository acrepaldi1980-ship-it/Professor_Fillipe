// A Kids scene: a sky, a ground, a sound in the background and the pieces of art standing in it. Scenes come from the content (the reviewers see them) or, when a text has none,
// they are composed from the words of the text, so every paragraph of every story has pictures. Only pieces of the catalog can appear (RA-20: Jesus only as light and silhouette, no face).
import { z } from "zod";
import { ART_IDS, type ArtName } from "./art-ids";

export const SKIES = ["day", "dawn", "sunset", "night", "sea", "storm", "desert", "indoor"] as const;
export const GROUNDS = ["grass", "sand", "water", "hills", "none"] as const;
export const AMBIENTS = ["none", "birds", "waves", "wind", "rain", "night", "fire"] as const;
export const SceneItem = z.object({ id: z.enum(ART_IDS), x: z.number().min(0).max(100), y: z.number().min(10).max(100), s: z.number().min(5).max(70), flip: z.boolean().optional(), c: z.string().max(9).optional() });
export const SceneSpec = z.object({ sky: z.enum(SKIES), ground: z.enum(GROUNDS), ambient: z.enum(AMBIENTS).default("none"), items: z.array(SceneItem).min(1).max(9) });
export type SceneT = z.infer<typeof SceneSpec>;
export type SceneItemT = z.infer<typeof SceneItem>;

// accents, capitals and the many kinds of dash (the model writes "arco‑íris" with a non-breaking hyphen) are ignored when looking for words
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[\u2010-\u2015\u2212]/g, "-").replace(/[\u2018\u2019\u201c\u201d]/g, "'");
const has = (t: string, re: RegExp) => re.test(t);
// deterministic pseudo random from the text, so the same paragraph always makes the same picture
const seed = (s: string) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 10000) / 10000; }; };

type Rule = { re: RegExp; ids: ArtName[]; layer: "sky" | "back" | "mid" | "front"; max?: number };
// words (without accents) -> pieces. The order is the priority when a paragraph has more words than room.
const RULES: Rule[] = [
  { re: /\b(arca|noe)\b/, ids: ["ark"], layer: "back" },
  { re: /\b(arco[- ]?iris)\b/, ids: ["rainbow"], layer: "sky" },
  { re: /\b(baleia|grande peixe|jonas)\b/, ids: ["whale"], layer: "mid" },
  { re: /\b(barco|barcos|barca|barquinho|barquinhos|pescador|pescadores|pescar|redes?)\b/, ids: ["boat"], layer: "mid" },
  { re: /\b(peixes?|peixinhos?)\b/, ids: ["fish", "fish"], layer: "front" },
  { re: /\b(ovelhas?|ovelhinhas?|cordeiros?|rebanho|pastor(es)?)\b/, ids: ["sheep", "shepherd", "sheep"], layer: "front" },
  { re: /\b(le(ao|oes)|leaozinho)\b/, ids: ["lion"], layer: "front" },
  { re: /\b(coelhos?)\b/, ids: ["rabbit"], layer: "front" },
  { re: /\b(elefantes?)\b/, ids: ["elephant"], layer: "front" },
  { re: /\b(girafas?)\b/, ids: ["giraffe"], layer: "front" },
  { re: /\b(patos?|patinhos?)\b/, ids: ["duck"], layer: "front" },
  { re: /\b(bichos?|bichinhos?|animais|animal)\b/, ids: ["rabbit", "elephant", "duck", "giraffe"], layer: "front", max: 3 },
  { re: /\b(passaros?|passarinhos?|aves?)\b/, ids: ["bird", "bird"], layer: "mid" },
  { re: /\b(pombas?|pombinhas?)\b/, ids: ["dove"], layer: "mid" },
  { re: /\b(sapos?|ras?)\b/, ids: ["frog"], layer: "front" },
  { re: /\b(borboletas?)\b/, ids: ["butterfly"], layer: "mid" },
  { re: /\b(burros?|jumentos?|jumentinhos?)\b/, ids: ["donkey"], layer: "front" },
  { re: /\b(camelos?)\b/, ids: ["camel"], layer: "front" },
  { re: /\b(anjos?|anjinhos?)\b/, ids: ["angel"], layer: "mid" },
  { re: /\b(manjedoura|bebe|menino jesus|belem)\b/, ids: ["manger", "baby"], layer: "mid" },
  { re: /\b(jesus)\b/, ids: ["jesus"], layer: "mid" },
  { re: /\b(criancas?|criancinhas?|meninos?|meninas?|menininho|menininha|garoto|garota|filhos?)\b/, ids: ["child", "child"], layer: "front" },
  { re: /\b(rei|davi|saul|salomao|daniel|moises|abrao|isaque|jose|homem|noe|zaqueu|joao|pedro|paulo)\b/, ids: ["person"], layer: "front" },
  { re: /\b(mulher|mae|maria|sara|ester|rute|ana)\b/, ids: ["person"], layer: "front" },
  { re: /\b(estrelas?|estrelinhas?)\b/, ids: ["stars"], layer: "sky" },
  { re: /\b(estrela de belem|estrela guia)\b/, ids: ["bethlehem_star"], layer: "sky" },
  { re: /\b(lua|luar)\b/, ids: ["moon"], layer: "sky" },
  { re: /\b(sol|ensolarado|amanhecer|manha)\b/, ids: ["sun"], layer: "sky" },
  { re: /\b(chuva|chovia|chover|dilu(vio)?|pingos?)\b/, ids: ["rain", "cloud"], layer: "sky" },
  { re: /\b(nuvens?|ceu)\b/, ids: ["cloud"], layer: "sky" },
  { re: /\b(montanha|monte|serra|sinai)\b/, ids: ["mountain"], layer: "back" },
  { re: /\b(muralhas?|torre|cidade|jerico|babilonia)\b/, ids: ["tower"], layer: "back" },
  { re: /\b(casa|lar|casinha)\b/, ids: ["house"], layer: "back" },
  { re: /\b(tendas?|acampamento|deserto)\b/, ids: ["tent"], layer: "back" },
  { re: /\b(poco)\b/, ids: ["well"], layer: "back" },
  { re: /\b(paes?|pao|comida|comer|fome)\b/, ids: ["bread", "basket"], layer: "front" },
  { re: /\b(cesta|cestos?)\b/, ids: ["basket"], layer: "front" },
  { re: /\b(rolo|escritura|palavra de deus|lei|livro)\b/, ids: ["scroll"], layer: "front" },
  { re: /\b(tesouro|presentes?|ouro)\b/, ids: ["chest"], layer: "front" },
  { re: /\b(coracao|amor|ama|amou|amado|carinho|abraco|abracou)\b/, ids: ["heart"], layer: "sky" },
  { re: /\b(harpa|cantou|cantar|musica|louvor|canto)\b/, ids: ["harp"], layer: "front" },
  { re: /\b(coroa|rei)\b/, ids: ["crown"], layer: "front" },
  { re: /\b(fogueira|fogo|sarca)\b/, ids: ["campfire"], layer: "front" },
  { re: /\b(lamparina|lampada|candeia)\b/, ids: ["lamp"], layer: "front" },
  { re: /\b(pedras?|pedrinhas?|estilingue|funda)\b/, ids: ["stone", "stone"], layer: "front" },
  { re: /\b(cajado)\b/, ids: ["staff"], layer: "front" },
  { re: /\b(oliveira|ramo|raminho)\b/, ids: ["olive"], layer: "front" },
  { re: /\b(arvores?|figueira|sicomoro|jardim|floresta)\b/, ids: ["tree", "bush"], layer: "back" },
  { re: /\b(palmeiras?|oasis)\b/, ids: ["palm"], layer: "back" },
  { re: /\b(flores?|lirios?|campo)\b/, ids: ["flower", "flower", "flower"], layer: "front" },
];

/** Composes the picture of a paragraph from its words. Always returns something pleasant: a sky, a ground, and between 2 and 7 pieces. */
export function composeScene(text: string, opts: { bedtime?: boolean; band?: "3-5" | "6-8" | "9-11" } = {}): SceneT {
  const t = fold(text);
  const rnd = seed(t);
  const sky: SceneT["sky"] = opts.bedtime ? "night"
    : has(t, /\b(tempestade|vendaval|ventania|trovao|raios?)\b/) ? "storm"
    : has(t, /\b(noite|lua|estrelas?|escuro|dormir|dormiu|sono)\b/) ? "night"
    : has(t, /\b(entardecer|por do sol|tarde)\b/) ? "sunset"
    : has(t, /\b(amanhecer|manha|alvorada)\b/) ? "dawn"
    : has(t, /\b(mar|ondas?|barco|barcos|barca|barquinho|lago|galileia|peixe|peixes|baleia)\b/) ? "sea"
    : has(t, /\b(deserto|areia|camelos?|tendas?)\b/) ? "desert"
    : "day";
  const ground: SceneT["ground"] = has(t, /\b(mar|ondas?|barco|barcos|barca|barquinho|barquinhos|lago|rio|galileia|baleia|nadou|nadar|arca|dilu(vio)?|chuva forte)\b/) ? "water" : sky === "desert" ? "sand" : has(t, /\b(montanha|monte|colina|serra)\b/) ? "hills" : "grass";

  const picked: { id: ArtName; layer: Rule["layer"] }[] = [];
  const seen = new Map<ArtName, number>();
  for (const r of RULES) {
    if (!r.re.test(t)) continue;
    const take = r.max ? r.ids.slice(0, r.max) : r.ids;
    for (const id of take) {
      // a story about three fish shows two, not seven: a piece appears at most twice
      if ((seen.get(id) ?? 0) >= 2) continue;
      seen.set(id, (seen.get(id) ?? 0) + 1);
      picked.push({ id, layer: r.layer });
    }
  }
  // sky pieces that the sky itself already carries (sun by day, moon and stars by night) are added by the sky choice
  const has_ = (id: ArtName) => picked.some((p) => p.id === id);
  if (sky === "night" || opts.bedtime) { if (!has_("moon")) picked.push({ id: "moon", layer: "sky" }); if (!has_("stars")) picked.push({ id: "stars", layer: "sky" }); }
  if ((sky === "day" || sky === "dawn" || sky === "desert" || sky === "sea") && !has_("sun") && !has_("rain")) picked.push({ id: "sun", layer: "sky" });
  if (picked.filter((p) => p.layer !== "sky").length < 2) { for (const id of (ground === "water" ? ["fish", "boat"] : ["tree", "flower", "bush"]) as ArtName[]) { if (!has_(id)) picked.push({ id, layer: id === "fish" ? "front" : id === "boat" ? "mid" : "back" }); if (picked.filter((p) => p.layer !== "sky").length >= 3) break; } }

  // no more than 4 pieces on screen for the little ones (the picture must be clear), 7 for the others
  const cap = opts.band === "3-5" ? 4 : 7;
  const skyItems = picked.filter((p) => p.layer === "sky").slice(0, 2);
  const rest = picked.filter((p) => p.layer !== "sky").slice(0, Math.max(2, cap - skyItems.length));
  const items: SceneItemT[] = [];
  skyItems.forEach((p, i) => {
    const big = p.id === "rainbow" ? 46 : p.id === "stars" ? 52 : p.id === "cloud" ? 30 : p.id === "rain" ? 36 : 20;
    const x = p.id === "rainbow" ? 52 : skyItems.length === 1 ? (rnd() < 0.5 ? 20 : 78) : i === 0 ? 18 : 74;
    const y = p.id === "rainbow" ? 60 : p.id === "stars" ? 34 : p.id === "rain" ? 40 : 26 + rnd() * 6;
    items.push({ id: p.id, x, y, s: big });
  });
  const ys: Record<Rule["layer"], number> = { sky: 30, back: 66, mid: 80, front: 94 };
  const size = (id: ArtName, layer: Rule["layer"]) => {
    const base: Partial<Record<ArtName, number>> = { whale: 40, ark: 42, mountain: 40, tower: 24, house: 24, tent: 26, boat: 30, manger: 28, giraffe: 26, elephant: 26, tree: 24, palm: 22, well: 20, camel: 26, person: 20, shepherd: 22, child: 16, jesus: 24, angel: 22, baby: 18, stone: 10, fish: 14, bird: 12, dove: 14, butterfly: 11, flower: 10, rabbit: 15, sheep: 18, lion: 20, duck: 15, frog: 13, donkey: 24, bread: 14, basket: 14, scroll: 13, chest: 16, heart: 14, harp: 14, crown: 14, campfire: 14, lamp: 12, olive: 16, bush: 20, staff: 9 };
    return base[id] ?? (layer === "back" ? 26 : 16);
  };
  const n = rest.length;
  rest.forEach((p, i) => {
    const slot = (i + 0.5) / n; // spread along the picture, then shake a little so it does not look like a row
    const x = Math.max(14, Math.min(86, slot * 100 + (rnd() - 0.5) * 8));
    const y = ys[p.layer] + (rnd() - 0.5) * 4;
    items.push({ id: p.id, x, y: Math.min(98, y), s: size(p.id, p.layer), flip: rnd() < 0.35 });
  });
  const ambient: SceneT["ambient"] = sky === "night" ? "night" : sky === "storm" ? "rain" : ground === "water" ? "waves" : has(t, /\b(chuva|dilu(vio)?)\b/) ? "rain" : has(t, /\b(fogueira|fogo)\b/) ? "fire" : has(t, /\b(vento|ventania)\b/) ? "wind" : sky === "day" || sky === "dawn" ? "birds" : "none";
  return { sky, ground, ambient, items: items.slice(0, 9) };
}
