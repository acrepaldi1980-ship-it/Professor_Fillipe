// Drafts of Kids content for the reviewers. The model writes from the Bible text only; a safety net flags problems; a draft is NEVER shown to a child until two humans approve it.
import { LANG_INFO, toLang } from "../i18n/languages";
import { getVerses } from "../knowledge/search";
import { completeJson } from "../llm/router";
import { KidsBody, safetyIssues, type Band, type KidsBodyT } from "./schema";

const BAND_RULES: Record<Band, string> = {
  "3-5": "Crianças de 3 a 5 anos: frases de 5 a 9 palavras, 4 a 6 cenas de 1 a 3 frases, muito carinho e repetição, sons e gestos (\"vamos balançar como o barco\"). NADA assustador: nada de morte, sangue, medo, castigo, violência nem cruz como sofrimento. Adapte as histórias difíceis pelo lado do cuidado de Deus (Dilúvio = o barco, os bichinhos e o arco-íris, sem falar de quem ficou de fora; Golias = Davi confia em Deus, o fim é a alegria do povo, sem falar em morte; a cruz = Jesus ama a todos e voltou a viver, só a alegria da Páscoa).",
  "6-8": "Crianças de 6 a 8 anos: frases curtas, 6 a 8 cenas de 2 a 3 frases, perguntas simples e humor leve. Sem detalhes de violência, sangue ou sofrimento; o difícil é dito com cuidado e rapidez, sempre com a esperança de Deus.",
  "9-11": "Crianças de 9 a 11 anos: frases claras, 8 a 10 cenas de 2 a 4 frases, o porquê das coisas, uma pergunta que faz pensar. Os temas duros (perda, injustiça) podem aparecer com respeito, sem detalhes gráficos e sempre com a esperança de Deus.",
};

const SYSTEM = (band: Band, kind: "story" | "lesson", bedtime: boolean, lang: string) => `Você escreve material do Filipe Kids, para crianças de ${band} anos, em ${lang}, na voz do Professor Filipe: alegre, calmo, acolhedor.
${BAND_RULES[band]}
REGRAS: conte apenas o que está no TEXTO BÍBLICO fornecido; não invente falas, fatos, versículos nem lugares. NUNCA descreva o rosto de Jesus nem represente Deus Pai (se aparecer, só de costas, de longe, em silhueta ou como luz: sem descrever feições). Sem política, sem comparar igrejas, sem links, sem pedir dados, sem anúncios. Termine com esperança e carinho.
${kind === "story" ? "É uma HISTÓRIA narrada (5 a 8 minutos falados: a soma das cenas deve ficar entre 700 e 1100 palavras nos 9-11, 450 e 700 nos 6-8, 250 e 400 nos 3-5)." : "É uma LIÇÃO curta (3 a 5 minutos falados) com UMA verdade central, em 4 a 6 passos curtos, um exemplo do dia a dia da criança e uma pergunta."}
${bedtime ? "É a história DE DORMIR: ritmo lento e tranquilo, voz baixa, nada que desperte, termine com a oração curta (campo prayer) e boa noite." : ""}
Inclua: "choices" (1 a 3 perguntas com 2 ou 3 opções prontas; qualquer escolha recebe uma resposta carinhosa, sem certo ou errado), "verse_ref" (UM versículo curto, código canônico como JHN.3.16 ou PSA.23.1) e "verse_rhyme" (uma rima ou verso cantado de 1 a 2 linhas para decorar, que NÃO substitui o texto do versículo), "activity" para fazer em casa (desenho, dobradura, imprimível ou conversa; com passos simples e materiais caseiros), "dinner_question" (uma pergunta para os pais fazerem no jantar) e "adaptation_note" (o que você suavizou nesta faixa).
Responda SOMENTE com JSON: {"title":"...","paragraphs":["..."],"central_truth":"...","verse_ref":"...","verse_rhyme":"...","choices":[{"question":"...","options":[{"text":"...","reply":"..."}]}],"activity":{"kind":"drawing|folding|printable|talk","title":"...","steps":["..."],"materials":["..."]},"dinner_question":"...","prayer":"...","source_ref":"...","adaptation_note":"..."}`;

export interface DraftRequest { band: Band; kind: "story" | "lesson"; lang?: string; topic: string; ref: string; bedtime?: boolean }
export interface Draft { title: string; body: KidsBodyT; issues: string[]; slug: string }

export const slugOf = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

export async function generateDraft(r: DraftRequest, versionId?: string): Promise<Draft> {
  const lang = toLang(r.lang);
  const verses = await getVerses(versionId ?? LANG_INFO[lang].defaultVersion, [r.ref]).catch(() => []);
  if (!verses.length) throw new Error("passage_not_found");
  const text = verses.sort((a, b) => a.ref.localeCompare(b.ref, undefined, { numeric: true })).slice(0, 40).map((v) => v.text).join(" ");
  for (let attempt = 0; attempt < 3; attempt++) {
    const out = await completeJson(SYSTEM(r.band, r.kind, !!r.bedtime, LANG_INFO[lang].promptName), `TEMA: ${r.topic}\nPASSAGEM: ${r.ref}\nTEXTO BÍBLICO:\n${text}${attempt ? "\n\nLembrete: somente o JSON pedido, no formato exato." : ""}`, { maxTokens: 4000, temperature: 0.6, deadlineMs: 50_000 });
    const o = out.out as { title?: string } | null;
    const parsed = KidsBody.safeParse(o);
    if (!parsed.success || !o?.title) continue;
    const title = String(o.title).slice(0, 90);
    return { title, body: parsed.data, issues: safetyIssues(r.band, title, parsed.data), slug: slugOf(`${r.topic}-${r.kind}`) };
  }
  throw new Error("draft_invalid");
}
