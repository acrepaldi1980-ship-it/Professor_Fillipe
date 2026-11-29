# Rádio do Filipe (Prompt 4.4)

Um episódio de áudio por dia, gerado de madrugada a partir da trilha de cada aluno.

## Como funciona
1. **Preferências** (`PUT /study/radio`): ligado/desligado, 5, 10 ou 15 minutos, versão da Bíblia, fuso, idioma.
2. **Fila noturna**: o workflow `.github/workflows/radio.yml` chama `POST /study/radio/tick` de hora em hora e repete até a fila esvaziar. O app só cria o episódio do dia entre 00h e 05h do fuso do aluno, então ele fica pronto até as 5h. Cada chamada trabalha até ~38 s (limite de 60 s da Vercel Hobby): primeiro o roteiro, depois a voz em pedaços.
3. **Roteiro** (`lib/radio/compose.ts`): abertura com o nome; leitura do texto do dia **copiada da Bíblia do aluno, sem alterar**; explicação no formato espelho e graça; revisão falada dos cartões vencidos (modelo fixo, sem IA); oração; pergunta para levar. Sábado: recapitulação da semana (só com pelo menos 2 temas reais estudados; senão vira dia comum); domingo: curto (um terço), preparando o coração para o culto; segunda: retoma a pregação quando houver anotações do culto (Prompt 4.2, ainda sem tabela: o campo existe em `RadioContext.sermonNotes`). Citações do modelo passam pelo verificador "Conferido no texto" (Prompt 4.1) antes de serem faladas.
4. **Voz**: a mesma do professor (Kokoro na Modal, com Piper como reserva), frase por frase, em MP3 de 48 kbps mono feito dentro da função (`@breezystack/lamejs`, sem ffmpeg). Os pedaços têm os mesmos parâmetros, então podem ser juntados; capítulos vêm da duração real de cada pedaço.
5. **Armazenamento**: Neon partição 3, papel próprio `radio_rw` (`neon/0015_radio.sql`). Episódios com mais de 7 dias são apagados. Ver "Limites".
6. **Áudio e feed**: `GET /study/radio/audio/{id}` (login, com Range) e feed RSS privado por aluno (`POST /study/radio/feed`; `rotate:true` troca o link, `DELETE` revoga). O feed inclui capítulos Podcasting 2.0 e `itunes:block` (não aparece em diretórios).

## Custo medido por episódio
Medido em produção-like (Groq gratuito + Kokoro): episódio de 5 min 15 s, 20 pedaços. **Ritmo real da voz: ~210 palavras/minuto** (o plano supunha 140; corrigido para 205).

| Parte | Custo por episódio de 10 min |
| --- | --- |
| Modelo de IA (pool gratuito) | R$ 0,00 (cotas gratuitas; com modelo pago da classe Haiku, ~R$ 0,02 a 0,05) |
| Voz (Modal, preço de tabela: 4 núcleos + 2 GiB, ~1,2 s de CPU por segundo de áudio) | ~R$ 0,22 (≈ US$ 0,04) |
| Armazenamento (3,6 MB por 10 min a 48 kbps, 7 dias) | R$ 0,00 no Neon gratuito, mas ocupa espaço (ver abaixo) |
| **Total** | **~R$ 0,22 a 0,27** |

Os números ficam registrados em `radio_episodes.cost` a cada episódio (duração, palavras, endpoint do modelo, estimativa em reais). O preço da Modal é de tabela e **deve ser conferido na fatura**; o crédito mensal gratuito (US$ 30) cobre ~700 episódios de 10 minutos por mês.

## Android Auto e CarPlay: o caminho para o Prompt 2.5
Pesquisado em 28/11/2026 nas páginas oficiais.
- **Android Auto / Automotive**: apps de mídia precisam de um `MediaLibraryService` (ou `MediaBrowserService`) com `MediaSession`; é exigência para aparecer no carro. Não há como fazer isso num PWA puro. Com o Capacitor (Prompt 2.5) é preciso um **plugin nativo** com o serviço de mídia, que toca o MP3 do feed. Regras: não tocar sozinho sem ação do usuário (MA-1), contraste de ícones (VD-1). Os modelos de tela da Car App Library para mídia estão só em **acesso antecipado** (teste interno/fechado). Fonte: https://developer.android.com/training/cars/media e https://developer.android.com/docs/quality-guidelines/car-app-quality
- **CarPlay**: precisa da permissão `com.apple.developer.carplay-audio` pedida à Apple (aprovação por app, com o aditivo de CarPlay), perfil de provisionamento com CarPlay e uma interface em `CPTemplateApplicationScene`. Também exige app nativo (Capacitor com plugin). Fonte: https://developer.apple.com/documentation/carplay/requesting-carplay-entitlements
- **Caminho barato e já funcionando**: o feed RSS privado toca no carro por qualquer app de podcast que o carro aceite (Spotify, Apple Podcasts, Pocket Casts via Android Auto/CarPlay). Recomendação: lançar com o RSS e só construir o plugin nativo de mídia se o uso no carro justificar.

## Limites e pendências
- **Música de fundo**: o campo existe (`music`), mas não há faixa livre registrada em `docs/LICENSES.md`. Nenhuma música é misturada até haver uma escolha (sugestão: obras CC0 ou CC BY de acervo aberto) e a ficha de licença.
- **Armazenamento**: 3,6 MB × 7 dias × alunos. A partição 3 tem folga hoje (40 MB usados de 1 GB), mas ~40 alunos ativos já ocupam 1 GB. A partir daí: Supabase Storage com chave do servidor, Vercel Blob ou uma nova partição Neon.
- **Comandos de voz**: ver `components/radio` e a seção de comandos em PROGRESS. "Sem tocar na tela" com a tela bloqueada não é possível num PWA (o navegador não deixa ouvir o microfone em segundo plano); os botões do fone (play, próximo, voltar) funcionam pela Media Session.
- **Contexto do aluno**: a trilha e os cartões vêm da função `api_radio_context` (migração `supabase/migrations/0050_radio_context.sql`, **o dono precisa rodar no Supabase**). Sem ela, o episódio usa o nome e uma leitura de rotação (Salmos, Evangelhos, cartas).

## Testes feitos (29/11/2026)
- **3 perfis**, `scripts/radio/profiles.mts`: Ana (pt-BR, 5 min, trilha Panorama do AT, dia 3: Abraão), John (inglês, 10 min, trilha de Paulo: primeira viagem) e Marco (italiano, domingo curto: Salmo 122). Resultado: três roteiros diferentes, cada um no idioma e no texto da própria trilha; citações conferidas (exatas 3, 4 e 0; nenhuma corrigida).
- **Episódios completos** com voz real (Kokoro/Modal), MP3 decodificado sem erro pelo ffmpeg (48 kbps, mono): 5 min 15 s, 7 min 7 s e 8 min 19 s para pedidos de 5, 10 e 10 minutos. Os modelos escrevem ~15% menos do que o pedido, então o roteiro agora pede 15% a mais e, se a explicação ainda ficar curta, acrescenta uma camada (contexto histórico e leituras das tradições).
- `tests/unit/radio-script.test.ts` (dia da semana por fuso, orçamento de palavras, capítulos, custo), `radio-commands.test.ts` (comandos em 4 idiomas), `radio-handler.test.ts` (RSS, Range, capítulos, link revogado).
- **Ainda não testado**: reprodução com tela bloqueada em Android e iPhone (PWA instalado) e o feed dentro de um app de podcast real. Precisam de aparelho; o feed está pronto para ser colado em qualquer app (`POST /study/radio/feed`).
