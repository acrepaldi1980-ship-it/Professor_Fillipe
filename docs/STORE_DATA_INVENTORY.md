# Inventário de dados coletados (base das fichas de privacidade da Apple e do Google)

Atualizar a cada módulo novo (regra de portabilidade f). Situação: **protótipo e fundação (Prompt 1.1, em andamento)**.

| Dado | Onde fica | Finalidade | Ligado ao usuário? | Sensível? |
| --- | --- | --- | --- | --- |
| E-mail | Supabase Auth | Login e contato | Sim | Não |
| Nome de exibição e de tratamento | `profiles` | Personalizar a conversa | Sim | Não |
| Data de nascimento / menor de idade | `profiles` | Regras para menores (RN-09) | Sim | Não |
| Denominação, função ministerial | `profiles.ministry_role_enc` (criptografado) | Adaptar o ensino | Sim | **Sim: convicção religiosa (LGPD art. 5º, II)** |
| Lente teológica | `preferences.lenses_enc` (criptografado) | Orientar as explicações | Sim | **Sim** |
| Objetivos, experiência, formatos, tema inicial, nível | `profiles` | Entrevista e adaptação do nível | Sim | Não |
| Conversas (texto das perguntas e respostas) | `messages` | Histórico, resumos, revisão | Sim | Pode conter dado religioso |
| Áudio da voz do aluno | **Não é guardado**: é transcrito e descartado (RF-M02-03) | Reconhecimento de fala | — | — |
| Resumos de sessão, cartões, caderno, marcadores | tabelas do usuário | Revisão e estudo | Sim | Não |
| Eventos de crise pastoral | `pastoral_events` | Métrica de segurança; **sem texto** | Sim (apenas data) | Tratado como sensível |
| Consentimentos (termos, privacidade, dado religioso) | `consent_records` | Prova de consentimento (LGPD) | Sim | Não |
| Assinatura, direitos de acesso, pagamentos | `subscriptions`, `entitlements`, `payment_events` | Cobrança e liberação de recursos | Sim | Não (cartão não passa pelo app: fica no meio de pagamento) |
| Contadores de uso e custo | `usage_counters` | Limites de plano | Sim | Não |
| Token de notificações, plataforma, versão | `devices` | Notificações | Sim | Não |
| Avaliações do protótipo (nota e comentário) | `feedback` | Melhorar o produto | **Não** (anônimo) | Não |
| Erros e latência | logs estruturados / Sentry (a configurar) | Estabilidade | Não (sem texto de conversa) | Não |

**Fornecedores que recebem dados:** modelo de linguagem (texto das perguntas; hoje Groq, no futuro Anthropic), reconhecimento de fala (áudio enviado e descartado), síntese de voz (texto da resposta). Preferência por quem não usa os dados para treino (a confirmar em contrato antes do lançamento).

**Direitos do titular:** exportar, corrigir, revogar consentimento e excluir conta (RF-M01-03 e RF-M02-04), a implementar neste prompt e no 1.13.

## Fala no dispositivo (`lib/platform` → `speech`)
- Usa a síntese de voz do sistema (Web Speech API / equivalente nativo). O texto falado não sai do aparelho para essa etapa e nada é armazenado.

## Banco de referência (Neon)
- Só conteúdo público (palavras dos originais, léxicos, referências cruzadas, versificação). Não guarda dado de usuário, então não entra no formulário de privacidade das lojas.

## Voz escolhida
- A voz do professor escolhida na tela Conta fica só no aparelho (armazenamento local, chave `prefs.v1`); não vai para o servidor.

## Notas de Estudo Pentecostais (Prompt 1.4)
- Tabelas `own_notes` e `own_note_comments`: conteúdo editorial e comentários de revisores (usuário com papel `reviewer` ou `admin`). Nenhum dado de aluno. Os comentários guardam apenas o `user_id` do revisor e o texto. Não entra no formulário de privacidade das lojas além do que já consta para contas de revisor.

## Entrevista guiada e configuração (Prompt 1.7)
- Em `profiles`: tempo de estudo bíblico, objetivos, minutos por dia, formatos preferidos, primeiro tema e nível estimado. A **função no ministério** e a **faixa etária que ensina** são dado religioso: só são gravadas com o consentimento de dado sensível, a função criptografada (AES-256-GCM). Em `preferences`: lentes (criptografadas, só com consentimento) e versões da Bíblia. Entram no formulário de privacidade das lojas como "preferências e dados de uso do app, ligados à conta".

## Modos guiados (Prompt 1.8)
- `sessions.context` guarda a configuração do modo (tema, texto-base, faixa etária, minutos, tipo de sermão). `lesson_plans` e `sermon_outlines` guardam os planos de aula e esboços de sermão do usuário (conteúdo criado por ele, ligado à conta). O PDF é gerado na hora e não é guardado.

## Visuais (Prompt 1.9)
- Mapas, linhas do tempo e modelos 3D são conteúdo público, sem dado do aluno. Ilustrações: o texto da cena (em inglês, sem dado pessoal) vai ao fornecedor de imagem (Google); a imagem fica em cache compartilhado (`illustrations`). `usage_counters.illustrations` conta o uso diário por aluno.

## Fechamento, revisão e caderno (Prompt 1.10)
- Tabelas do aluno, protegidas por RLS: `session_closings` (resumo, mapa mental), `review_cards` e `review_logs` (cartões e notas da revisão), `notebook_items` (sessões, notas pessoais), `bookmarks` (versículos marcados). O texto das conversas é enviado ao modelo de linguagem para gerar o fechamento e corrigir respostas da revisão (nunca em sessões com evento pastoral). Cache offline no aparelho (service worker): Bíblia aberta, caderno, cartões do dia e perfil; apagado ao sair da conta.

## Planos e cobrança (Prompt 1.11)
- `subscriptions`, `entitlements`, `payment_events` e `usage_counters`: plano, situação, datas de cobrança, uso diário (mensagens, segundos de voz, ilustrações, custo estimado) por aluno. O pagamento em si (cartão, Pix, boleto) é tratado só pelo Asaas; o app não guarda dados de cartão. Nome e e-mail do aluno vão ao Asaas ao assinar. Compras nas lojas (Fase 2) gravarão em `entitlements`.

## Administração e analytics (Prompt 1.12)
- `analytics_events`: nome do evento, id do usuário e até alguns números/textos curtos (modo, nível, plano, latência). Nunca texto digitado. `audit_logs`: quem (administrador) fez o quê. `answer_flags`: a resposta sinalizada ou amostrada (1%) pode ser lida por revisores junto com a pergunta que a originou, sem o restante da conversa. Os revisores precisam estar cobertos pela política de privacidade como "equipe de qualidade".

## Segurança e LGPD (Prompt 1.13)
- `rate_limits`: chave (usuário ou hash do IP) e contagem por janela; apagada sozinha em 1 dia. `app_errors`: rota, código curto e contagem por hora, sem texto de usuário. Exportação dos dados do aluno: arquivo JSON gerado na hora e salvo pelo aluno (`lib/platform` files); nada fica no servidor. Backup diário dos dados de usuário com retenção de 30 dias (artefato privado do GitHub).

## Plano Igreja (Prompt 2.2)
- `churches` (nome, CNPJ opcional, responsável, plano, lente e versão padrão), `church_members` (quem é responsável, professor ou aluno), `classes` (nome, faixa etária, código de convite), `class_members`, `church_lessons` (tema, texto, data e orientação do professor). O professor e a igreja **não têm acesso** a mensagens, sessões, resumos, cadernos ou perfis dos alunos (RLS). O painel devolve só números e temas agregados com no mínimo 5 alunos. O vínculo `sessions.church_lesson_id` liga uma sessão à lição só para contar participação.

## Ensaio do sermão (Prompt 2.4)
- `rehearsals`: transcrição do ensaio (fala do próprio pregador), métricas (tempo, ritmo, pausas, vícios de linguagem, tempo por parte), retorno gerado por IA e, só se o pregador optar, o caminho da gravação no bucket privado `rehearsals` (pasta com o id do usuário). Por padrão **o áudio é descartado após a análise**. Consentimento específico `rehearsal_audio`. Uso do microfone por `lib/platform` (`Microphone.start({ bitsPerSecond })`). Incluído na exportação dos dados e apagado junto com a conta (cascade). Nas lojas: declarar "áudio" e "conteúdo do usuário" como dados coletados e vinculados ao usuário, finalidade "funcionalidade do app", sem rastreamento nem publicidade.

## Trilhas, sequência, indicação, lembretes e idioma (Prompt 2.7)
- `path_progress` (trilha, dias concluídos), `user_milestones` (marcos alcançados): uso do app, vinculados ao usuário. A "sequência" é calculada a partir dos dias em que o aluno enviou mensagem (só datas; o texto não é lido).
- `referral_codes` e `referrals`: código do aluno e quem indicou quem (ids de usuário, estado e datas). Dá dias de Premium (`entitlements`, fonte `referral`). Declarar como "identificadores" e "conteúdo do usuário" nas lojas; não há rastreamento publicitário.
- `notification_prefs` (ligado, hora, fuso, tipos, idioma, último envio) e `devices` (token de push do aparelho). O token só serve para avisos do app, nunca para publicidade; é apagado ao sair da conta e quando o serviço de push o recusa.
- `profiles.locale`: idioma da interface e do professor.
- Cartão para compartilhar: gerado no aparelho; nada é enviado ao servidor até o aluno escolher compartilhar.
- Nas lojas: notificações push exigem a declaração do uso de permissão de notificações e, no iOS, as chaves APNs (2.5).

## Ambientes imersivos (Prompts 3.1 a 3.4)
- **Vida dos Personagens** (`/personagens`): conteúdo do produto, sem dado pessoal. As vidas ilustradas vêm do código; as fichas, do grafo bíblico (`kg_entities`, `kg_relations`). A narração usa a voz do servidor pelo mesmo caminho do professor e `lib/platform` (áudio). Não guarda progresso nem posição do aluno.
- **Flávio Josefo** (`/josefo`): conteúdo do produto, sem dado pessoal (tabelas `josephus_sections` e `josephus_chapters` no banco de referência). A pergunta sobre o capítulo segue como mensagem normal da conversa; o capítulo aberto é enviado junto com cada pergunta e não é guardado à parte. A narração usa a voz do servidor e `lib/platform`.
- **Historiadores** (`/historiadores`): conteúdo estático do produto, sem dado pessoal; o autor ou a passagem em estudo vai junto com cada pergunta ao professor e não é guardado à parte.
- `environments` (pacote de ambiente e relatório de desempenho) e bucket público `environments` (modelos .glb): conteúdo do produto, sem dado pessoal. As perguntas ao professor dentro da cena seguem como mensagens da conversa (mesmas regras de privacidade); a posição do aluno na cena é enviada só junto com cada pergunta e não é guardada. O microfone da cena usa `lib/platform`. O som ambiente é sintetizado no aparelho. Os ambientes novos (Arca de Noé, Tabernáculo enriquecido) usam texturas e modelos gerados no próprio aparelho, sem baixar arquivos nem coletar dados novos.
- Realidade virtual (3.5): nenhum dado novo. O WebXR usa os sensores de pose do óculos só na sessão e nada é enviado ou guardado; microfone e voz seguem as regras de cima. Nas lojas (Quest/visionOS), seria preciso declarar o uso de sensores de movimento.
- Tours de fotos 360° e panorâmicas (3.5b a 3.5f): as fotos ficam em `public/panos/` (conteúdo do produto, sem dado pessoal, ≈ 16 MB, baixadas só quando o aluno abre o local). Cada foto mostra autor, licença e link da fonte. As perguntas ao professor enviam só o id do tour, da cena e do ponto e para onde o aluno olha; o contexto do lugar vem do servidor. Nada é guardado além da conversa normal. Nas lojas: o pacote do app cresce ≈ 16 MB (considerar baixar sob demanda).
- **Trilha personalizada** (`personal_paths`, `path_progress`): guarda as escolhas do aluno (objetivo, papel, nível, minutos, duração) e o plano gerado, com RLS (só o próprio aluno lê e grava); entra na exclusão de conta (`on delete cascade`) e na exportação. Sem dado sensível além do objetivo escolhido.
- **Pesquisa fora do app** (`lib/websearch`): quando o acervo não responde, o texto da pergunta (sem o nome do aluno e sem dados do perfil) é enviado como consulta à API pública da Wikipédia (`pt.wikipedia.org`, `en.wikipedia.org`) e, se `TAVILY_API_KEY` estiver definida, ao Tavily. Nada é guardado fora do app. Não ocorre para menores de idade, nem nos modos Aula, Sermão e Ensaio, nem para perguntas fora do contexto bíblico. A resposta guarda só o título, o link e a licença das páginas usadas (`structured.external_sources`).
- **Conteúdo próprio indexado** (`app_*` em `chunks`): conteúdo do produto, sem dado pessoal.


## Índice de entidades bíblicas (25/11/2026)
- `lib/knowledge/entity-index.json`: nomes (pt/en) e versículos de pessoas, lugares e eventos da Bíblia, gerado do grafo de conhecimento. Dado público, empacotado no app; **nenhum dado pessoal**, nenhuma coleta nova.

## Leitor da Bíblia (M24, 25/11/2026)
- **Dados pessoais novos (religiosos por natureza):** versão e posição de leitura (`reader_state`), versículos lidos (`bible_reads`), planos de leitura (`reading_plans`), anotações de versículos com contexto e etiquetas (`verse_notes`) e explicações guardadas por aluno (`verse_help`). Todos com Row Level Security por usuário, exclusão em cascata com a conta e inclusão na exportação de dados.
- **Compartilhar versículo:** o texto vai pelo compartilhamento do aparelho (ou é copiado); nada é enviado ao servidor do app.
- **Sem coleta nova de terceiros.** A explicação do professor usa o mesmo provedor de IA do estudo (RA-09: só com as fontes do acervo).

## Cache compartilhado de respostas (28/11/2026)
- Tabela `answer_cache` no Neon (partição 2), acessada por um papel próprio (`cache_rw`) que só enxerga essa tabela. Guarda a **resposta já conferida** a uma pergunta avulsa de estudo livre, com chave = hash (SHA-256) do assunto e das configurações que mudam a resposta (idioma, versão, lentes, nível, menor de idade). **Não guarda o texto da pergunta, o nome do aluno, nem o histórico.**
- Antes de guardar: o nome vira um marcador; respostas que repetem metas, função ministerial ou o resumo de sessões anteriores do aluno **não são guardadas**; tampouco as de aluno cujo nome é nome bíblico, as degradadas, as pastorais, as com pesquisa fora do app e as sem fonte citada. Validade de 14 dias (limpeza após 30).
- Desligar: variável `ANSWER_CACHE=off`. Limpar tudo: `delete from answer_cache`.

## Busca central no Neon (28/11/2026)
- Tabelas `core_works` e `core_chunks` (partição 2 do Neon): janelas da Bíblia (domínio público ou licença aberta, já fichadas) e verbetes do Easton (CC BY-SA 4.0, crédito em `docs/LICENSES.md`). **Conteúdo público; nenhum dado pessoal.** Acesso do app só por leitura (`app_reader`).

## M25 Teologia Sistemática (28/11/2026)
- Dados públicos, sem dado pessoal: taxonomia (`seed/taxonomia`), `chunk_topics`, `chunk_translations`, `theology_glossary`, `lesson_cache`, `source_catalog`, `bible_versions_x`, `bible_verses_x` (Neon).
- Dado do aluno: só o progresso por tema, em `path_progress` (`path_id = teologia:<matéria>`, Supabase, com RLS); a sessão de aula guarda `context.theology = {topic_id, level}`.
- Acesso só pelo `lib/api-client` (`/study/theology/*`); nenhum recurso do aparelho novo.
## Selo "Conferido no texto" (4.1)
- Tabela `verification_log` (Neon, partição 2, papel `cache_rw`): modo, idioma, versão, resultado e similaridade de cada citação conferida. **Sem texto de pergunta, de resposta nem identificação do aluno.** Uso: painel de taxas semanais.
- Nenhum recurso do aparelho novo; a tela só lê o campo `check` da resposta.
## Rádio do Filipe (4.4)
- Dados no Neon (partição 3, papel `radio_rw`): `radio_prefs` (duração, fuso, idioma, versão, primeiro nome usado na abertura), `radio_episodes` (roteiro, capítulos, custo medido), `radio_segments` (áudio MP3 do episódio, apagado após 7 dias), `radio_feeds` (token secreto e revogável do feed RSS). A chave é o identificador da conta; **não** há texto de perguntas nem dados da criança. "Salvar isto" grava uma nota no caderno do aluno (Supabase, com RLS).
- Recursos do aparelho novos, todos por `lib/platform`: **Media Session** (tela bloqueada, fone, carro; interface `mediaSession`), microfone (comando de voz por toque), armazenamento local (posição de retomada). O áudio para uso offline fica no cache do service worker (apagado ao sair da conta).
- Feed RSS privado: o link contém um segredo; quem tiver o link ouve os episódios. Pode ser trocado ou desligado. O feed pede `noindex` e `itunes:block`.
