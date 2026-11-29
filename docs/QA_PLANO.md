# Plano da bateria de testes (QA profunda)

Objetivo: **cada clique funciona e nada perde a referência** (versículo, obra, lugar, tema, episódio, perfil).

## Camadas
| Camada | Como roda | Precisa de login? | Estado |
| --- | --- | --- | --- |
| Estática: lint (0 avisos), tipos, portabilidade, build estático | `node scripts/qa-all.mjs` (início) | não | roda |
| Unidade (Vitest, ~1.000 testes: parser de referências, verificador "Conferido no texto", PIN do Kids, roteiro da Rádio, comandos de voz, atlas, arqueologia, i18n em 4 idiomas) | `npx vitest run` | não | roda |
| Páginas públicas: todo link interno resolve, todo botão clica sem erro, imagens carregam, sem rolagem lateral, nomes acessíveis, 101 itens da arqueologia com imagem | `tests/e2e/public-click-sweep.mjs` | não | roda |
| API: contrato de todas as rotas com 3 papéis | `tests/e2e/api-contract.mjs` | **sim** (usuários de teste) | bloqueado: token do Supabase inválido |
| Páginas do app (todas as telas, 3 papéis, celular e computador) | `tests/e2e/pages-smoke.mjs` | **sim** | bloqueado |
| Fluxos (primeiro acesso, estudo, aula, sermão, revisão, trilhas, Atlas, Teologia, Rádio, Kids, planos, igreja) | `tests/e2e/*.mjs` com IA simulada | **sim** | bloqueado |

## Por que as camadas com login estão bloqueadas
Os testes criam usuários descartáveis pela API de gestão do Supabase (`scripts/db.mjs`, token de acesso injetado pelo ambiente). O token salvo no ambiente (`Supabase access token - acesso total`) responde **401 Invalid access token**. Para liberar: o dono gera um novo token em `supabase.com/dashboard/account/tokens` e **edita o valor** do segredo `api.supabase.com` nas configurações do ambiente; uma **sessão nova** então roda `node scripts/qa-all.mjs`.

## Roteiro de "nada perde a referência" (as verificações que cada tela precisa passar)
1. **Chip de versículo** (Estudo): abre o quadro com o texto exato da versão; com ✓ só quando o texto foi conferido; fechar e abrir de novo mantém a mesma referência.
2. **Atlas**: tocar no pino e escolher o lugar na busca abrem a mesma folha (nome, nota, referências); cada referência leva a `/biblia?r=` com o mesmo versículo; "Perto daqui" troca o lugar sem perder o filtro.
3. **Teologia**: tema → temas relacionados → voltar do navegador; as abas (Aula, Base bíblica, Visões, Biblioteca, Glossário, Prática, Fontes) mantêm o tema; o versículo da base bíblica abre o mesmo texto.
4. **Arqueologia**: cada item abre a foto, o crédito (autor, licença, página do Commons) e os versículos certos.
5. **Rádio**: episódio de ontem e de hoje tocam o áudio certo; capítulos pulam para o tempo certo; "repetir", "próximo" e "salvar" agem na peça que está tocando; a nota salva traz o trecho.
6. **Kids**: o perfil escolhido é o do conteúdo mostrado; a faixa etária filtra o conteúdo; sair só com PIN; o tempo gasto aparece no painel do responsável.
7. **Caderno e revisão**: o que se salva em qualquer tela volta intacto no Caderno, com a referência.
8. **Idiomas**: trocar entre português, inglês, espanhol e italiano mantém a tela e traduz os nomes dos livros nas referências.
9. **Voltar/avançar do navegador e recarregar** em cada tela com parâmetro na URL (`?id=`, `?r=`, `?e=`): o conteúdo continua o mesmo.
