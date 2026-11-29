# Próximos passos: modelos 3D (para a próxima sessão)

**Situação (29/11/2026):** o token do Sketchfab foi salvo nas configurações do ambiente (segredo de rede para `api.sketchfab.com`, cabeçalho `Authorization`), mas a sessão em que isso foi feito não o recebeu (a chamada `GET https://api.sketchfab.com/v3/me` respondia 401). Uma sessão nova deve receber o segredo.

## Primeiro passo
`curl -s https://api.sketchfab.com/v3/me` deve devolver os dados da conta (200). Se vier 401, o valor do segredo está incompleto: o formato é `Token <código>`. Peça ao dono que edite o segredo; não peça o token no chat.

## O que fazer
1. **Buscar** modelos com licença aberta (CC0 e CC BY; **rejeitar NC e ND**, como no portão de licenças `lib/knowledge/licenses.ts`): `GET /v3/search?type=models&downloadable=true&license=cc0` e `license=by`, para os temas: tabernáculo, templo de Salomão e de Herodes, arca da aliança, Jerusalém antiga, muralhas, portas de cidade, barco do mar da Galileia, casa e aldeia do século I, lâmpada de azeite, rolos do Mar Morto, Stonehenge-tipo de altar de pedra, cerâmica e selos do antigo Oriente Próximo.
2. **Baixar** o glTF/GLB de cada modelo escolhido (`GET /v3/models/{uid}/download`, exige o token; o link vale poucos minutos) e **reduzir** para caber no limite do app (até 3,5 MB por arquivo, como em `docs/MODELOS_3D.md`; use `gltf-transform` ou `gltfpack` para comprimir texturas e geometria).
3. **Registrar a licença** de cada modelo em `docs/LICENSES.md` (autor, licença, link da página, data) e guardar o crédito no catálogo.
4. **RA-20:** nenhum modelo pode mostrar o rosto de Jesus nem representar Deus Pai. Recusar figuras humanas religiosas detalhadas.
5. **Publicar** no catálogo 3D pelo admin `/admin/modelos-3d` (a rota existe) ou pelo mesmo fluxo de `docs/MODELOS_3D.md`, com pontos de toque e versículos.
6. Atualizar `docs/PROGRESS.md` e `docs/STORE_DATA_INVENTORY.md`.

## Alternativa sem Epic/Sketchfab
Smithsonian Open Access (3D): chave gratuita em `api.data.gov/signup`; host `api.si.edu` (precisa liberar na rede e guardar a chave como segredo de rede).

## Outras frentes abertas (ver docs/PROGRESS.md)
- Arqueologia: `node scripts/build-archaeology.mjs` retoma de onde parou; gera `lib/archaeology/items-extra.json` e as imagens (o Wikimedia limita o IP; respeitar o Retry-After).
- Biblioteca (Gutenberg, partição 3 do Neon): `bash /tmp/runlib3.sh` (idempotente) e depois classificar por tema e conferir a busca.
- Curiosidades narradas: planejar custo antes (geração de áudio e imagem).
- Kids: aguardam a revisão jurídica e a leitura dos 60 rascunhos (`docs/KIDS_RASCUNHOS.docx`).
