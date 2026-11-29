# Migração Vercel → Cloudflare

## Por quê
Em 28/11/2026 a Vercel bloqueou o time (plano Hobby) por `FAIR_USE_LIMITS_EXCEEDED` (excesso de CPU das funções). Todas as rotas respondem 402 até 28/12/2026. Ver `docs/PROGRESS.md`.

## Como o app roda na Cloudflare
- **Adaptador:** `@opennextjs/cloudflare` (OpenNext) transforma o build do Next.js 15 em um **Worker** com os arquivos estáticos como *assets* (`wrangler.jsonc`, `open-next.config.ts`).
- **Build:** `npm run build:cf` (com `CF_BUILD=1`: troca os módulos que não rodam em Workers por um substituto, `lib/cloudflare/unavailable.ts`).
- **O que não existe na Cloudflare e como o app se vira:**
  | Peça | Na Vercel | Na Cloudflare |
  | --- | --- | --- |
  | Voz Piper (sherpa-onnx, nativa) | reserva da voz | indisponível; a voz do professor é o Kokoro na Modal (`VOICE_PROVIDER=remote`); se a Modal cair, o app usa a voz do aparelho |
  | Busca com modelo local (transformers.js/ONNX) | reserva | indisponível; a busca usa o índice no Neon (`CORE_SEARCH=1`) |
  | PDF (pdfkit, fontes) | no servidor | **indisponível por enquanto**: os botões de PDF avisam. Alternativa a fazer: gerar o PDF no navegador |
  | Ilustrações com `sharp` | redimensiona | indisponível; a imagem vai como veio do provedor |
- **Limites da Cloudflare a conhecer:** Workers **gratuito**: script até 3 MB comprimido, 10 ms de CPU por requisição, 100 mil requisições por dia. Workers **pago** (US$ 5 por mês): script até 10 MB, 30 s de CPU por requisição. O tempo esperando respostas de Neon, Supabase ou das IAs **não conta** como CPU.

## Tamanho medido (29/11/2026)
| Build | Bruto | Comprimido (gzip) |
| --- | --- | --- |
| Completo (`npm run build:cf` sem `CF_BUILD`) | 20,0 MB | 3,80 MB |
| Enxuto (`CF_BUILD=1`, sem modelo local, voz Piper, PDF e `sharp`) | 18,0 MB | **3,49 MB** |

O limite do plano gratuito é **3 MB comprimidos**, então **o app não cabe no Workers gratuito** como está; cabe folgado no plano pago (10 MB). Para caber no gratuito seria preciso dividir a API em vários Workers (cada um com até 3 MB) ou mover dados embutidos (índice de entidades, textos do Atlas, dados de arqueologia) para fora do código. Além disso, o limite de 10 ms de CPU por requisição do gratuito é arriscado para o pipeline do professor. **Recomendação:** Workers pago (US$ 5 por mês, bem abaixo do Vercel Pro de US$ 20), ou, para continuar 100% gratuito, uma divisão em vários Workers (trabalho maior, a combinar).

## Como publicar sem entregar token ao Claude
1. No painel da Cloudflare: **Workers & Pages → Create → Import a repository** (GitHub, repositório `acrepaldi1980-ship-it/Professor_Fillipe`, branch `cloudflare-migration`; depois `main`).
2. Build command: `CF_BUILD=1 npx opennextjs-cloudflare build`. Deploy command: `npx wrangler deploy`. Root: `/`. Node 22.
3. Em **Settings → Variables and secrets**, crie as variáveis abaixo (os mesmos valores do `.env.local`). As marcadas (S) são segredos.
   - Públicas: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_APP_VERSION`, `VOICE_PROVIDER=remote`, `CORE_SEARCH=1`, `REMOTE_TTS_URL`, `REMOTE_TTS_TIMEOUT_MS=14000`, `PAYMENT_PROVIDER`, `ASAAS_ENV`, `VAPID_PUBLIC_KEY`, `TEACHER_LLM_PROVIDER`.
   - Segredos (S): `GROQ_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY` (se houver), `REFERENCE_DATABASE_URL`, `REFERENCE_DATABASE_URL_2`, `REFERENCE_DATABASE_URL_3`, `CACHE_DATABASE_URL`, `RADIO_DATABASE_URL`, `REMOTE_TTS_TOKEN`, `BILLING_SERVER_SECRET`, `PAYMENT_WEBHOOK_TOKEN`, `ASAAS_API_KEY`, `VOICE_API_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`, `FIELD_ENCRYPTION_KEY`, `SENTRY_DSN`.
4. Anote o endereço `https://professor-filipe.<sua-conta>.workers.dev` e me diga: eu atualizo os agendamentos do GitHub (`notify.yml`, `radio.yml`), o webhook de pagamento e o redirecionamento do Supabase Auth (login) para o novo endereço.
5. Domínio próprio (opcional): Workers → Settings → Domains.

## Depois do primeiro deploy, conferir
- `/api/v1/health` responde; `/inicio` abre logado; o professor responde; a voz toca; o Atlas, a Teologia e a Rádio abrem.
- Supabase Auth: **URL Configuration → Site URL e Redirect URLs** incluem o novo endereço (senão o login por link mágico volta para a Vercel).
- Webhook do Asaas (quando ligar pagamentos): apontar para o novo endereço.
