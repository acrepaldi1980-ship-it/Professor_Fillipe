# Filipe Kids: análise de conformidade (para revisão jurídica)

> **Este documento não é parecer jurídico.** É um resumo técnico das regras que encontrei em 29/11/2026, de como o produto foi desenhado para cumpri-las e do que ainda precisa de advogado. **O Filipe Kids não deve ser publicado (nem liberado a nenhum usuário real) antes da revisão jurídica.** Por isso a área vem desligada por padrão: ela só abre quando `KIDS_ENABLED=on` no ambiente (ver "Trava de publicação").
> Fontes secundárias (artigos de escritórios e guias) foram usadas onde não consegui o texto oficial; cada ponto abaixo diz o que precisa ser conferido na lei.

## 1. Regras que se aplicam

### Brasil
- **LGPD, art. 14** (dados de crianças e adolescentes): tratamento no **melhor interesse** da criança; para crianças (até 12 anos incompletos, ECA art. 2º) exige **consentimento específico e em destaque de pelo menos um dos pais ou responsável legal**; a empresa deve **manter pública** a informação sobre os dados coletados e como são usados; **não pode condicionar** o uso do serviço a dados além dos estritamente necessários; deve **fazer esforços razoáveis** para verificar que o consentimento foi dado pelo responsável; informações em linguagem **simples, clara e acessível**, adequada à criança. *A conferir:* o entendimento da ANPD sobre as bases legais (art. 7º e 11) para crianças e adolescentes.
- **ECA Digital (Lei 15.211/2025)**, em vigor desde **17/03/2026**, regulamentada pelo Decreto 12.880/2026 e fiscalizada pela **ANPD** (fontes: [Demarest](https://www.demarest.com.br/en/eca-digital-entrada-em-vigor-em-17-de-marco-de-2026/), [Lefosse](https://lefosse.com/noticias/alerta/eca-digital-entra-em-vigor-em-17-de-marco-como-se-preparar/), [FADC](https://www.fadc.org.br/noticias/eca-digital-entenda-nova-lei)). Aplica-se a produtos e serviços digitais **destinados a crianças e adolescentes ou de acesso provável por eles**, mesmo sem exclusividade. Pontos relevantes: verificação de idade por mecanismos confiáveis e auditáveis (a **autodeclaração** é apontada como insuficiente), **configurações protetivas por padrão**, **ferramentas de supervisão parental**, proibição de **publicidade baseada em perfilamento** e de **design manipulativo**. *A conferir com advogado:* (a) se o fluxo "adulto cria o perfil e confirma ser responsável" cumpre a exigência de verificação (o app hoje tem login com e-mail e data de nascimento autodeclarada); (b) o texto sobre consentimento dos pais e o prazo de adequação; (c) as orientações finais da ANPD (a fonte cita fases a partir de agosto de 2026, não verifiquei).
- **ECA (Lei 8.069/1990)**: proteção integral e prioridade absoluta; usado como pano de fundo do "melhor interesse".

### Estados Unidos
- **COPPA** (16 CFR Parte 312), regra atualizada pela FTC em 2025, com **conformidade total exigida desde 22/04/2026** (fontes: [Finnegan](https://www.finnegan.com/en/insights/articles/coppas-amended-rule-is-now-in-full-effect-what-operators-need-to-know.html), [Davis Polk](https://www.davispolk.com/insights/client-update/ftc-prioritizes-coppa-enforcement-new-compliance-obligations-take-effect)). Vale para serviços **dirigidos a menores de 13** ou com conhecimento de que coletam dados deles. Exige **consentimento parental verificável** antes de coletar dados pessoais; a definição de dado pessoal inclui **identificadores persistentes** (cookie, ID de aparelho); **consentimento separado** para repassar dados a terceiros (salvo o integral ao serviço); **política escrita de retenção** (e ela precisa constar no aviso de privacidade); minimização. *A conferir:* se um apelido e a faixa etária são "informação pessoal" (por si só, em geral não identificam, mas um identificador persistente de conta pode ser).

### Itália e Espanha (GDPR)
- **GDPR art. 8**: para serviços da sociedade da informação oferecidos diretamente a crianças, o consentimento do titular da responsabilidade parental é exigido abaixo da idade de consentimento digital (padrão 16; cada Estado pode baixar até 13). **Itália: 14** (Código de Proteção de Dados, art. 2-quinquies) e **Espanha: 14** (LOPDGDD, Lei Orgânica 3/2018, art. 7) (fonte secundária: [guias](https://alphabetaminds.com/articles/digital-age-of-consent-europe); conferir nas leis). O Filipe Kids atende de 3 a 11 anos, **sempre abaixo** desse limite: todo consentimento é do responsável. Também valem os princípios dos arts. 5 e 25 (minimização, proteção desde a concepção), a avaliação de impacto (**DPIA**, art. 35) quando há dados de crianças em escala, e o direito de apagar (art. 17). *A conferir:* como provar o consentimento (registro) e qual autoridade (Garante / AEPD).

### Lojas
- **Apple, categoria Crianças** (fonte secundária: [Censuus](https://censuus.com/blog/for-developers/how-to-market-a-kids-app)): sem análises e publicidade de terceiros que coletem identificadores, nada de enviar dados pessoais ou do aparelho a terceiros, e **portão parental** antes de links externos e compras. *Conferir* o texto atual da diretriz 1.3 e 5.1.4.
- **Google Play, política Famílias** (fonte: [Play Console](https://support.google.com/googleplay/android-developer/answer/12918983)): apps só para crianças não podem enviar o ID de publicidade nem usar SDKs não aprovados para crianças; anúncios só de SDKs autocertificados e sem interesse. *Conferir* o formulário de público-alvo e o questionário de segurança de dados.
- **Decisão de produto que simplifica tudo:** o Filipe Kids **não tem anúncios, nem análise de terceiros, nem compras, nem links externos dentro da área infantil.**

## 2. Como o produto foi desenhado para cumprir

| Regra | O que o código faz |
| --- | --- |
| Só adulto cria o perfil | O perfil infantil só nasce dentro da conta de um adulto logado, com confirmação "sou o responsável legal" (registro com data). Nenhuma conta, e-mail, telefone, foto ou localização da criança. |
| Minimização (LGPD art. 14 §4º, COPPA, GDPR art. 5) | Do perfil infantil guardamos **apenas** apelido e faixa etária (3-5, 6-8, 9-11). O apelido é livre para o responsável não usar o nome verdadeiro (a tela diz isso). Não há data de nascimento. |
| Sem conversa livre com IA | A área Kids **não tem campo de texto nem microfone aberto para a IA**. Todo conteúdo é pré-produzido e revisado; nada é gerado ao vivo. As respostas da criança são toques em opções prontas. |
| Entrada e saída por PIN | O responsável define um PIN de 4 a 6 dígitos (guardado só como hash `scrypt` com sal). Entrar e **sair** da área Kids pedem o PIN; erros seguidos bloqueiam por alguns minutos. Dentro da área não há link para o resto do app, para a conta, para o chat com o professor, nem para fora. |
| Sem anúncios, compras, notificações, rankings | Não existem no código da área. Nenhuma notificação é enviada à criança; os avisos (ex.: limite de tempo) vão ao responsável. Sem pontuação comparativa entre crianças. |
| Sem rastreio | Nenhum SDK de terceiros, nenhum identificador de publicidade; o registro de uso é por perfil, só agregado para o painel do responsável, e não vai para a telemetria geral. |
| Painel do responsável (supervisão parental) | O responsável vê o que a criança ouviu, os versículos aprendidos, define o **limite diário de tempo**, edita, **exporta e apaga** o perfil e todos os dados dele. |
| Retenção | O histórico de uso do perfil é guardado por **90 dias** (depois só contadores semanais) e apagado com o perfil. Texto da política em linguagem simples a escrever com o advogado. |
| Conteúdo adequado | Histórias adaptadas por faixa (nada assustador de 3-5 anos: Dilúvio, Golias e a cruz são contados com cuidado), **sem rosto de Jesus e sem representar Deus Pai** (RA-20). Revisão por educador e pelo conselho teológico antes de publicar. |
| Consentimento do responsável (LGPD art. 14 §1º, COPPA, GDPR art. 8) | Tela de consentimento específica e em destaque, em linguagem simples, antes de criar o primeiro perfil, com registro (quem, quando, versão do texto). *Falta* a revisão do texto pelo advogado e o método de verificação do responsável. |

## 3. O que o advogado precisa decidir ou revisar
1. **Verificação do responsável** (ECA Digital, LGPD art. 14 §5º, COPPA): hoje é a conta de um adulto + confirmação. Basta? Será exigido método adicional (cartão, documento, terceiro verificador)? O plano **Família** é pago, o que já dá um sinal, mas não é verificação.
2. **Texto do consentimento** e da **política de privacidade infantil** em português, inglês, espanhol e italiano (inclusive a política de retenção por escrito, exigida pelo COPPA).
3. **Bases legais** e o conteúdo mínimo do **Relatório de Impacto (RIPD/DPIA)**.
4. **Controladores e transferência internacional**: os dados ficam em Neon e Supabase (EUA); revisar cláusulas e a necessidade de representante na UE.
5. **Aplicabilidade do COPPA** e da lei italiana e espanhola, dado que o app é vendido pela web.
6. **Questionários das lojas** (público-alvo, segurança de dados) antes de publicar via Capacitor (Prompt 2.5).
7. **Termos de uso** do plano Família e o que acontece com os perfis ao cancelar.

## 4. Trava de publicação
- A variável `KIDS_ENABLED` vem **desligada**. Sem ela, a API do Kids devolve 404 e as telas mostram "em breve". Para ligar é preciso uma decisão registrada do dono em `docs/PROGRESS.md` (tabela "Decisões tomadas") **depois** da revisão jurídica.
- O conteúdo só aparece com status **publicado**; o status muda em `/admin/kids` por duas aprovações diferentes (**educador** e **conselho teológico**). O sistema não deixa o mesmo usuário dar as duas.

## 5. Checklist de entrega
- [x] Resumo das regras (LGPD, ECA Digital, COPPA, GDPR Itália/Espanha, lojas) com fontes e pontos a conferir
- [x] Perfil infantil só com apelido e faixa etária
- [x] PIN do responsável para entrar e sair; hash `scrypt`; bloqueio por tentativas
- [x] Sem conversa livre com a IA, sem anúncios, compras, notificações à criança, rankings, links externos ou SDKs de terceiros
- [x] Exportar e apagar os dados do perfil
- [x] Conteúdo só publicado após duas aprovações humanas
- [ ] Revisão jurídica (pendente, bloqueia a publicação)
- [ ] Texto de consentimento e política de privacidade infantil revisados (pendente)
- [ ] Método de verificação do responsável decidido (pendente)
- [ ] Questionários da Apple e do Google Play (pendente, Prompt 2.5)
- [ ] 10 histórias e 10 lições por faixa etária **revisadas por educador e conselho teológico** (rascunhos gerados; a revisão é humana)

## 6. Estado da implementação (29/11/2026)
- **Código:** `lib/kids` (esquema do conteúdo, PIN com `scrypt`, token assinado da sessão da criança, API, geração de rascunhos), telas `/kids` (criança), `/kids/responsavel` (adulto) e `/admin/kids` (produção), trava do aparelho em `app/(app)/layout.tsx` (enquanto há uma criança logada, só `/kids` abre; sair pede o PIN). Dados no Neon (partição 3, papel `kids_rw`, `neon/0016_kids.sql`): apelido, faixa etária, atividade (90 dias) e versículos aprendidos.
- **Plano Família:** `supabase/migrations/0051_family_plan.sql` cria o plano **inativo e com preço 0** (decisão do dono); o recurso `kids` exige o plano `family`.
- **Limite honesto da trava:** é uma trava de interface e de servidor (o servidor só entrega conteúdo infantil com o token assinado do responsável, mas o login do adulto continua no aparelho). Para impedir que uma criança esperta saia por outro caminho (fechar o app, abrir outra aba), o ideal é combinar com **Acesso Guiado** (iPhone) ou **Fixar tela** (Android). Dizer isso na tela do responsável é recomendação para a revisão.
- **Conteúdo:** 60 rascunhos (10 histórias e 10 lições por faixa) foram gerados por IA, **todos em rascunho**. Um verificador automático sinaliza palavras assustadoras (principalmente de 3 a 5 anos), rosto de Jesus ou de Deus Pai, links e parágrafos longos; **uma peça sinalizada não pode ser aprovada**. A leitura humana (educador e conselho teológico, pessoas diferentes) é obrigatória e **não foi feita**: nada está publicado.
- **Narração em áudio:** ainda não gerada (depende da aprovação do texto).
- **Fora do escopo desta entrega:** ligação com o culto doméstico (Prompt 4.5, que não existe ainda), exportação dos dados em arquivo e a política de privacidade infantil nos 4 idiomas (aguardam o advogado).
