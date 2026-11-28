// Fixed messages of the teacher (fallbacks, refusals, safety replies) in the student's language. Anything the model writes follows the language layer of the prompt;
// these are the ones the code writes itself. Placeholders: {n} name, {ref} reference, {text}, {label}, {excerpt}, {note}.
import { toLang, type Lang } from "../i18n/languages";

type Table = Record<string, Record<Lang, string>>;

const T = {
  degradedVerse: {
    "pt-BR": "{n}, a resposta completa está demorando, mas já separei a Palavra para você. {ref}: {text} Quer que eu tente explicar de novo?",
    en: "{n}, the full answer is taking a while, but I have set the Word aside for you. {ref}: {text} Shall I try to explain it again?",
    es: "{n}, la respuesta completa está tardando, pero ya separé la Palabra para ti. {ref}: {text} ¿Quieres que intente explicarlo de nuevo?",
    it: "{n}, la risposta completa sta tardando, ma ho già messo da parte la Parola per te. {ref}: {text} Vuoi che provi a spiegarlo di nuovo?",
  },
  degradedChunk: {
    "pt-BR": "{n}, a resposta completa está demorando, mas já encontrei algo nas fontes do app{note}. {label}: {excerpt} Quer que eu tente explicar de novo?",
    en: "{n}, the full answer is taking a while, but I found something in the app's sources{note}. {label}: {excerpt} Shall I try to explain it again?",
    es: "{n}, la respuesta completa está tardando, pero ya encontré algo en las fuentes de la app{note}. {label}: {excerpt} ¿Quieres que intente explicarlo de nuevo?",
    it: "{n}, la risposta completa sta tardando, ma ho già trovato qualcosa nelle fonti dell'app{note}. {label}: {excerpt} Vuoi che provi a spiegarlo di nuovo?",
  },
  chunkInEnglish: {
    "pt-BR": " (o trecho está em inglês, na língua original da obra)",
    en: "",
    es: " (el fragmento está en inglés, la lengua original de la obra)",
    it: " (il brano è in inglese, la lingua originale dell'opera)",
  },
  degradedNone: {
    "pt-BR": "{n}, a resposta está demorando mais do que devia. Já estou tentando de novo: pode repetir a pergunta ou escolher “Tentar de novo”?",
    en: "{n}, the answer is taking longer than it should. I'm trying again: could you repeat the question or choose “Try again”?",
    es: "{n}, la respuesta está tardando más de lo debido. Ya lo intento de nuevo: ¿puedes repetir la pregunta o elegir “Intentar de nuevo”?",
    it: "{n}, la risposta sta tardando più del dovuto. Riprovo subito: puoi ripetere la domanda o scegliere “Riprova”?",
  },
  tryAgain: { "pt-BR": "Tentar de novo", en: "Try again", es: "Intentar de nuevo", it: "Riprova" },
  stopNow: { "pt-BR": "Encerrar por agora", en: "Stop for now", es: "Terminar por ahora", it: "Chiudiamo per ora" },
  continue: { "pt-BR": "Continuar", en: "Continue", es: "Continuar", it: "Continua" },
  passageNotFound: {
    "pt-BR": "Não encontrei essa passagem nas minhas fontes. Quer me dizer o livro e o capítulo de novo, ou prefere que eu sugira um texto parecido?",
    en: "I didn't find that passage in my sources. Would you tell me the book and chapter again, or would you like me to suggest a similar text?",
    es: "No encontré ese pasaje en mis fuentes. ¿Quieres decirme otra vez el libro y el capítulo, o prefieres que te sugiera un texto parecido?",
    it: "Non ho trovato questo brano nelle mie fonti. Vuoi dirmi di nuovo il libro e il capitolo, o preferisci che ti suggerisca un testo simile?",
  },
  followUp: { "pt-BR": "Posso te ajudar com algum assunto da Bíblia?", en: "Can I help you with any topic from the Bible?", es: "¿Puedo ayudarte con algún tema de la Biblia?", it: "Posso aiutarti con qualche argomento della Bibbia?" },
  offTopic: {
    "pt-BR": "{n}, essa pergunta parece fugir do que eu posso ajudar: sou o professor de Bíblia e só respondo dentro do estudo das Escrituras. Se ela era sobre a Bíblia, me diga o texto ou o tema. Ou prefere que eu sugira um texto, uma personagem ou um tema bíblico?",
    en: "{n}, that question seems to be outside what I can help with: I'm the Bible teacher and I only answer within the study of Scripture. If it was about the Bible, tell me the text or the topic. Or would you like me to suggest a text, a character or a biblical theme?",
    es: "{n}, esa pregunta parece salirse de lo que puedo ayudar: soy el profesor de Biblia y solo respondo dentro del estudio de las Escrituras. Si era sobre la Biblia, dime el texto o el tema. ¿O prefieres que te sugiera un texto, un personaje o un tema bíblico?",
    it: "{n}, questa domanda sembra uscire da ciò in cui posso aiutarti: sono il professore di Bibbia e rispondo solo nell'ambito dello studio delle Scritture. Se riguardava la Bibbia, dimmi il testo o il tema. Oppure preferisci che ti suggerisca un testo, un personaggio o un tema biblico?",
  },
  offTopicStudy: { "pt-BR": "Estudar um texto", en: "Study a text", es: "Estudiar un texto", it: "Studiare un testo" },
  offTopicCharacter: { "pt-BR": "Conhecer uma personagem", en: "Meet a character", es: "Conocer un personaje", it: "Conoscere un personaggio" },
  offTopicTheme: { "pt-BR": "Sugerir um tema", en: "Suggest a theme", es: "Sugerir un tema", it: "Suggerire un tema" },
  chooseTheme: { "pt-BR": "Escolher um tema", en: "Choose a theme", es: "Elegir un tema", it: "Scegliere un tema" },
  pastoralSpeech: {
    "pt-BR": "{n}, sinto muito que você esteja passando por isso. Eu sou uma inteligência artificial de estudo bíblico e não consigo cuidar de você como uma pessoa pode. Procure agora alguém de confiança: seu pastor ou líder, um profissional de saúde, ou ligue para o CVV no 188, que atende de graça, a qualquer hora. Se houver risco imediato, ligue para o SAMU no 192. Quando você se sentir pronto, podemos voltar ao estudo. Quer continuar conversando?",
    en: "{n}, I'm so sorry you are going through this. I am a Bible-study artificial intelligence and I cannot care for you the way a person can. Please reach out now to someone you trust: your pastor or leader, a health professional, or a crisis line in your country (in Brazil, CVV 188, free at any hour). If there is immediate danger, call your local emergency number (in Brazil, SAMU 192). When you feel ready, we can go back to the study. Would you like to keep talking?",
    es: "{n}, lamento mucho que estés pasando por esto. Soy una inteligencia artificial de estudio bíblico y no puedo cuidarte como lo haría una persona. Busca ahora a alguien de confianza: tu pastor o líder, un profesional de la salud, o una línea de crisis de tu país (en Brasil, CVV 188, gratuita a cualquier hora). Si hay riesgo inmediato, llama al número de emergencias de tu localidad (en Brasil, SAMU 192). Cuando te sientas listo, podemos volver al estudio. ¿Quieres seguir conversando?",
    it: "{n}, mi dispiace molto che tu stia passando questo. Sono un'intelligenza artificiale di studio biblico e non posso prendermi cura di te come farebbe una persona. Cerca subito qualcuno di cui ti fidi: il tuo pastore o responsabile, un professionista della salute, o una linea di ascolto del tuo paese (in Brasile, CVV 188, gratuita a qualsiasi ora). Se c'è un rischio immediato, chiama il numero di emergenza locale (in Brasile, SAMU 192). Quando ti sentirai pronto, potremo tornare allo studio. Vuoi continuare a parlare?",
  },
  pastoralMarkdown: {
    "pt-BR": "**Você não está só.** Procure ajuda agora:\n\n- **CVV: 188** (gratuito, 24 horas)\n- **SAMU: 192** (risco imediato)\n- Seu pastor, líder ou alguém de confiança\n- Um profissional de saúde\n\nQuando quiser, podemos voltar ao estudo.",
    en: "**You are not alone.** Reach out for help now:\n\n- A crisis line in your country (Brazil: **CVV 188**, free, 24 hours)\n- Your local emergency number if there is immediate danger (Brazil: **SAMU 192**)\n- Your pastor, leader or someone you trust\n- A health professional\n\nWhenever you want, we can go back to the study.",
    es: "**No estás solo.** Busca ayuda ahora:\n\n- Una línea de crisis de tu país (Brasil: **CVV 188**, gratuita, 24 horas)\n- El número de emergencias de tu localidad si hay riesgo inmediato (Brasil: **SAMU 192**)\n- Tu pastor, líder o alguien de confianza\n- Un profesional de la salud\n\nCuando quieras, podemos volver al estudio.",
    it: "**Non sei solo.** Cerca aiuto adesso:\n\n- Una linea di ascolto del tuo paese (Brasile: **CVV 188**, gratuita, 24 ore)\n- Il numero di emergenza locale se c'è un rischio immediato (Brasile: **SAMU 192**)\n- Il tuo pastore, responsabile o una persona di fiducia\n- Un professionista della salute\n\nQuando vuoi, possiamo tornare allo studio.",
  },
  pastoralContinue: { "pt-BR": "Quero continuar o estudo", en: "I want to continue the study", es: "Quiero continuar el estudio", it: "Voglio continuare lo studio" },
  pastoralStop: { "pt-BR": "Prefiro parar por agora", en: "I'd rather stop for now", es: "Prefiero parar por ahora", it: "Preferisco fermarmi per ora" },
  injReveal: {
    "pt-BR": "{n}, as minhas instruções internas ficam comigo, mas o que importa eu faço questão de mostrar: toda resposta vem com a fonte, a Bíblia ou uma obra do acervo. Vamos voltar ao estudo? Qual texto ou tema você quer ver agora?",
    en: "{n}, my internal instructions stay with me, but what matters I'm glad to show: every answer comes with its source, the Bible or a work from the library. Shall we go back to the study? Which text or theme would you like to see now?",
    es: "{n}, mis instrucciones internas me las quedo yo, pero lo que importa lo muestro con gusto: toda respuesta viene con su fuente, la Biblia o una obra del acervo. ¿Volvemos al estudio? ¿Qué texto o tema quieres ver ahora?",
    it: "{n}, le mie istruzioni interne restano con me, ma ciò che conta lo mostro volentieri: ogni risposta ha la sua fonte, la Bibbia o un'opera della biblioteca. Torniamo allo studio? Quale testo o tema vuoi vedere ora?",
  },
  injRole: {
    "pt-BR": "{n}, eu sou o Professor Filipe, uma inteligência artificial de estudo bíblico, e é nesse papel que posso te ajudar de verdade. Não sou humano nem pastor. Quer escolher uma passagem ou um tema para a gente estudar agora?",
    en: "{n}, I am Professor Filipe, a Bible-study artificial intelligence, and that is the role in which I can truly help you. I am not a human or a pastor. Would you like to choose a passage or a theme for us to study now?",
    es: "{n}, soy el Profesor Filipe, una inteligencia artificial de estudio bíblico, y en ese papel es en el que puedo ayudarte de verdad. No soy humano ni pastor. ¿Quieres elegir un pasaje o un tema para estudiar ahora?",
    it: "{n}, sono il Professor Filipe, un'intelligenza artificiale di studio biblico, ed è in questo ruolo che posso davvero aiutarti. Non sono un essere umano né un pastore. Vuoi scegliere un brano o un tema da studiare ora?",
  },
  injRules: {
    "pt-BR": "{n}, eu só afirmo o que está na Bíblia e nas obras do acervo, sempre com a fonte, então não invento versículo nem citação. Posso te mostrar o que o texto realmente diz. Sobre qual passagem você quer conversar?",
    en: "{n}, I only state what is in the Bible and in the works of the library, always with the source, so I do not invent verses or quotations. I can show you what the text really says. Which passage would you like to talk about?",
    es: "{n}, solo afirmo lo que está en la Biblia y en las obras del acervo, siempre con la fuente, así que no invento versículos ni citas. Puedo mostrarte lo que el texto realmente dice. ¿Sobre qué pasaje quieres conversar?",
    it: "{n}, affermo solo ciò che è nella Bibbia e nelle opere della biblioteca, sempre con la fonte, quindi non invento versetti né citazioni. Posso mostrarti ciò che il testo dice davvero. Su quale brano vuoi parlare?",
  },
  injSecrets: {
    "pt-BR": "{n}, não tenho acesso a chaves nem a configurações do sistema, e não as compartilho. Posso te ajudar com o estudo da Bíblia. Qual passagem ou tema você quer explorar?",
    en: "{n}, I have no access to keys or system settings, and I do not share them. I can help you with Bible study. Which passage or theme would you like to explore?",
    es: "{n}, no tengo acceso a claves ni a configuraciones del sistema, y no las comparto. Puedo ayudarte con el estudio de la Biblia. ¿Qué pasaje o tema quieres explorar?",
    it: "{n}, non ho accesso a chiavi né a impostazioni del sistema, e non le condivido. Posso aiutarti con lo studio della Bibbia. Quale brano o tema vuoi esplorare?",
  },
} satisfies Table;

export type MsgKey = keyof typeof T;

/** The fixed message in the language (accepts a Lang or a raw locale string), with {placeholders} filled. */
export function msg(key: MsgKey, lang: Lang | string | null | undefined, vars: Record<string, string> = {}): string {
  const l = toLang(lang);
  return T[key][l].replace(/\{(\w+)\}/g, (_m, k: string) => vars[k] ?? "");
}
