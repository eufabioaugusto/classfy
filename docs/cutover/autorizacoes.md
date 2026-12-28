# Autorizações de Fabio • Classfy

**Estado inicial — todas as operações externas aguardam autorização.** O registro local é uma minuta de revisão. A confirmação explícita de Fabio deve ocorrer na conversa de oficialização ou na ferramenta de aprovação vinculada à ação, antes da execução. Registrar aqui o identificador da decisão e seu escopo. Não colar chaves, tokens, senhas, URLs assinadas, dados pessoais ou credenciais de conexão.

| Etapa | Onde Fabio autoriza e configura | Escopo a aprovar |
|---|---|---|
| Supabase | Conversa de oficialização e painel do projeto correto, com acesso restrito por projeto. | Leitura, backup, restauração em ambiente isolado e execução de cada lote são autorizações distintas. Conferir o projeto de destino. O staging antigo fica fora da operação. |
| Stripe teste | Conversa de oficialização e Dashboard Stripe no ambiente de teste. Configurar segredos nas Edge Functions de teste. | Sandbox, oito preços, webhook, testes de pagamento e estorno. Modo real exige nova autorização. |
| Mux | Conversa de oficialização e painel Mux no ambiente de teste. Configurar segredos no servidor de teste. | Upload sintético, asset marcado como teste, webhook e reprodução. Qualquer custo exige aprovação separada. |
| Identidade e Pix | Conversa de oficialização e console do provedor escolhido, com credenciais no servidor. | Sandbox, autenticação, análise de risco, reserva e cancelamento. Liquidação financeira real exige autorização específica. |
| Vercel | Conversa de oficialização e painel Vercel de cada projeto, em Settings → Environment Variables → Preview. | Destino, branch, commit, proteção, custo, prazo e método de publicação. Aprovar push e deploy separadamente. |
| Virada e rollback | Conversa de oficialização, após a revisão da Muse. | Janela, versões, ponto de recuperação, responsáveis, limite de gasto, coortes, critérios para pausar e ações de retorno permitidas. |

**Campos para cada decisão** — etapa, ambiente, projeto, commit, ação, responsável, hora UTC, prazo, limite de custo, referência da autorização, evidência e resultado. Um aceite de revisão não autoriza a execução. Se a autorização expirar ou o escopo mudar, parar.

## Nomes de variáveis para conferência

- Vercel Preview do produto — `VITE_SUPABASE_PROJECT_ID`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`. Adicionar `VITE_CLASSFY_PREVIEW_ORIGIN`, `VITE_CLASSFY_CREATORS_ORIGIN` e `CLASSFY_PREVIEW_PROJECT_ID`. Confirmar `VERCEL_ENV=preview` e `VERCEL_URL`. Só credenciais públicas no navegador.
- Landing Preview — `CLASSFY_PREVIEW_ORIGIN`, `CLASSFY_PREVIEW_PROJECT_ID`, `CLASSFY_PREVIEW_SUPABASE_URL` e `CLASSFY_PREVIEW_PUBLIC_KEY`. A origem é a da própria landing. O modo local usa as variáveis `CLASSFY_STAGING_URL` e `CLASSFY_STAGING_PUBLIC_KEY`.
- Edge — `CLASSFY_ENV=preview`, `CLASSFY_PREVIEW_ORIGIN` (origem do produto), `CLASSFY_PREVIEW_PROJECT_ID`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, oito nomes de preço listados no [roteiro](./README.md). Conferir origem e URLs por ambiente antes de ativar.
- Mux — `MUX_TEST_ASSETS=true`, `VIDEO_PROVIDER=mux`, `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`, `MUX_WEBHOOK_SECRET`, `MUX_SIGNING_KEY_ID`, `MUX_SIGNING_PRIVATE_KEY`. A marcação do asset como teste é requisito do payload.
- Pix e identidade — provedor ainda não conectado. Registrar somente nomes e escopos depois de escolhido.

## Registro de aceite

| Etapa | Ambiente | Referência de autorização | Janela | Custo autorizado | Resultado |
|---|---|---|---|---|---|
| Revisão local | Local | Pedido de preparação | 28/12/2026 | Zero | Checagens e ensaio local concluídos |
| Operações externas | Pendente | Aguardando Fabio | Pendente | Zero | Bloqueadas |
