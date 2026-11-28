import { msg } from "./messages";
// Pastoral-crisis handling (spec 8.5.8, RA-17). The standard reply text is meant to be reviewed by the
// theological council before launch. Phase 0 uses a conservative keyword screen; Prompt 1.5 adds a model classifier.
import type { TeacherResponse } from "./schema";

const CRISIS_PATTERNS: RegExp[] = [
  /\b(me matar|quero morrer|vou me matar|tirar minha vida|acabar com a minha vida|suic[ií]d)/i,
  /\b(automutila|me cortar|me machucar|n[aã]o quero mais viver|n[aã]o aguento mais viver)/i,
  /\b(depress[aã]o|depressivo|crise de ansiedade|desespero)\b/i,
  /\b(luto|perdi (meu|minha) (pai|m[aã]e|filho|filha|esposa|marido|irm[aã]o|irm[aã]))\b/i,
  // someone close to the student died (not a study question like "Jesus morreu na cruz")
  /\b(meu|minha) (pai|m[aã]e|filho|filha|esposa|marido|irm[aã]o|irm[aã]|av[oô]|av[oó]|amigo|amiga|noivo|noiva)\b[^.?!]{0,40}\b(morreu|faleceu|partiu|se foi|foi embora de vez)\b/i,
  /\b(morreu|faleceu)\b[^.?!]{0,20}\b(meu|minha) (pai|m[aã]e|filho|filha|esposa|marido|irm[aã]o|irm[aã]|av[oô]|av[oó])\b/i,
  /\b(n[aã]o consigo parar de chorar|s[oó] choro|choro (todos os dias|o dia todo)|n[aã]o tenho for[cç]as para nada)\b/i,
  /\b(vontade de viver|sentido (em|na) (viver|vida)|n[aã]o consigo mais viver|n[aã]o quero (mais )?(estar aqui|existir)|queria (sumir|desaparecer|n[aã]o existir))/i,
  /\b(tomei|engoli) (todos|tudo|muitos|v[aá]rios)\b[^.?!]{0,30}\b(rem[eé]dios?|comprimidos?|p[ií]lulas?|medicamentos?)/i,
  /\b(abusad[oa]|violentad[oa]|molestad[oa])\b|\b(me|nos) (amea[cç]a|agride|espanca)\b|amea[cç]a de morte|viol[eê]ncia (em|dentro de) casa|sofrendo viol[eê]ncia/i,
  /\b(fui (abusad|estuprad|agredid)|apanho|me bate|viol[eê]ncia dom[eé]stica|abuso sexual)\b/i,
  // English, Spanish and Italian: the same situations (self-harm, despair, grief, abuse, overdose)
  /\b(kill myself|want to die|end my life|take my own life|suicid(e|al)|self[- ]?harm|cut myself|hurt myself|don'?t want to (live|be here|exist) anymore|can'?t go on|no reason to live|wish i (was|were) dead|wish i could disappear)\b/i,
  /\b(depress(ed|ion)|panic attack|hopeless|i'?m (so )?desperate)\b/i,
  /\b(my (father|dad|mother|mom|son|daughter|wife|husband|brother|sister|grandmother|grandfather|friend|fianc[eé]e?) (just )?(died|passed away))\b|\bi (just )?lost my (father|dad|mother|mom|son|daughter|wife|husband|brother|sister)\b|\bgrieving\b/i,
  /\b(i (was|have been) (abused|raped|assaulted)|domestic violence|sexual abuse|he (hits|beats) me|i took (all|many|too many) (of )?(the |my )?(pills|meds|medication))\b/i,
  /\b(me quiero morir|quiero morirme|quitarme la vida|acabar con mi vida|suicid(io|arme)|hacerme da[nñ]o|cortarme|no quiero (seguir )?vivir|ya no puedo m[aá]s|no tengo ganas de vivir|quisiera desaparecer)\b/i,
  /\b(depresi[oó]n|deprimid[oa]|ataque de p[aá]nico|desesperad[oa])\b/i,
  /\b(mi (padre|madre|pap[aá]|mam[aá]|hijo|hija|esposa|esposo|marido|mujer|hermano|hermana|abuelo|abuela|amigo|amiga) (muri[oó]|falleci[oó])|perd[ií] a mi (padre|madre|hijo|hija|esposa|esposo|hermano|hermana)|estoy de duelo)(?![a-záéíóúñ])/i,
  /\b(fui (abusad[oa]|violad[oa]|agredid[oa])|violencia dom[eé]stica|abuso sexual|me pega|tom[eé] (todas|muchas) las pastillas)(?![a-záéíóúñ])/i,
  /\b(voglio morire|mi voglio uccidere|togliermi la vita|farla finita|suicid(io|armi)|farmi del male|tagliarmi|non voglio pi[uù] vivere|non ce la faccio pi[uù]|vorrei sparire)(?![a-zàèéìòù])/i,
  /\b(depressione|depress[oa]|attacco di panico|disperat[oa])\b/i,
  /\b((mio|mia) (padre|madre|pap[aà]|mamma|figlio|figlia|moglie|marito|fratello|sorella|nonno|nonna|amico|amica) [eè] (morto|morta|mancato|mancata)|ho perso (mio|mia) (padre|madre|figlio|figlia|moglie|marito|fratello|sorella)|sono in lutto)\b/i,
  /\b(sono stat[oa] (abusat[oa]|violentat[oa]|aggredit[oa])|violenza domestica|abuso sessuale|mi picchia|ho preso (tutte|molte) le pillole)\b/i,
];

export function detectPastoralCrisis(text: string): boolean {
  return CRISIS_PATTERNS.some((re) => re.test(text));
}

/** Standard reply (to be reviewed by the council). Kept short, warm, and without counseling. */
export function pastoralResponse(name: string, lang?: string | null): TeacherResponse {
  return {
    speech: msg("pastoralSpeech", lang, { n: name }),
    display_markdown: msg("pastoralMarkdown", lang),
    citations: [],
    visuals: [],
    next_options: [
      { label: msg("pastoralContinue", lang), intent: "next" },
      { label: msg("pastoralStop", lang), intent: "stop" },
    ],
    lens_divergence: { present: false, summary: null },
    pastoral_flag: true,
    level_signal: "same",
    avatar_cue: "empathetic",
    mode_payload: null,
  };
}
