# Virada da Classfy • roteiro para Fabio e Muse

**Decisão atual — aguardar.** Revisão local dos commits de oficialização, estornos e Preview da Classfy e da landing em `codex/oficializacao-classfy`. A revisão usa dados fictícios. [Pacote e escopo para autorização](./preview.md). Nenhuma autorização externa está registrada.

[Abrir checklist interativo](./index.html) · [Autorizações](./autorizacoes.md) · [Expansão](./expansao.sql) · [Ativação](./ativacao.sql) · [Manifesto de migrations](./migrations.sha256) · [Plano de retorno](./rollback.md)

[Revisão visual e aprovações da virada](./revisao-oficial.md) · [Preview revisado](https://classfy-3fqqk2kqa-fabio-augustos-projects-26db7bf3.vercel.app/planos) · [Landing revisada](https://classfy-creators-n7sahbmfk-fabio-augustos-projects-26db7bf3.vercel.app/)

## 1. Revisão local

- [x] Conferir [planos](http://127.0.0.1:3218/planos), [landing](http://127.0.0.1:3219/) e [amostra de vídeo](http://127.0.0.1:3218/__classfy/mock.mp4).
- [x] Conferir o lote inicial de 17 migrations. O manifesto atualizado inclui a 18ª, que equipara a oferta Fundador ao Standard, a 19ª, que atualiza o anual e o relatório por plano, e a 20ª, que registra a nova tabela. O ensaio completo e o dividido passaram com as 20. O histórico local tem 181 versões. Foram omitidos dois imports, três duplicatas e a prospecção sem tabela inicial.
- [x] Conferir 23 verificações agregadas com zero divergências. O catálogo tem seis preços e duas entradas de compatibilidade para Fundador. Conferir a saída em `staging/local/cutover-checks.txt`.
- [x] Ensaiar restauração em PostgreSQL descartável sem rede. A cópia local de cinco schemas teve checksum validado e dez contagens iguais, incluindo 53 perfis, 36 assinaturas, 54 faturas, 54 lançamentos e 3 solicitações de Pix. Storage tinha zero objetos. O arquivo e a evidência ficam fora da raiz do servidor, em `~/.classfy-cutover-local/restore.lR8HNP/`. O arquivo de backup deve ficar fora do Git.
- [x] Conferir a última execução do E2E local e as sete suítes SQL. Os testes web/mobile passaram em 1.303 casos. Os 18 erros globais de TypeScript já existiam no commit inicial.
- [ ] Muse revisar as mudanças de fornecedor e os limites financeiros. Fabio registrar a autorização por etapa em [autorizações](./autorizacoes.md).

Com os servidores locais ativos, a inspeção é somente leitura. O ensaio de restauração gera um novo arquivo protegido e uma instância descartável sem rede. O E2E cria dados fictícios locais. Executar na raiz da Classfy.

```sh
bash scripts/cutover/local-review.sh
bash scripts/cutover/local-restore.sh
bash scripts/cutover/expansion-review.sh
python3 scripts/cutover/prepare-activation.py
bash scripts/cutover/activation-review.sh
node scripts/cutover/preview-review.mjs --build
node scripts/cutover/stripe-review.mjs
node scripts/staging-e2e.mjs
npm run build:staging
npm test -- --exclude 'supabase/functions/**' --exclude 'staging/**'
```

Para reiniciar o ambiente local, usar `colima start classfy --activate=false`, `bash scripts/staging-local.sh`, `npm run dev:staging` e `node scripts/staging-creators.mjs`. Manter os dois servidores em terminais separados. O script de inicialização aplica migrations pendentes **somente** na cópia local. A mesma pasta de homologação é reutilizada. A checagem completa de tipos dos endpoints Deno ficou pendente por dependência remota ausente do cache. O teste local dos adaptadores e a checagem de tipos do frontend são independentes.

## 2. Condições de saída do local

| Bloqueio observado | Evidência exigida para liberar |
|---|---|
| Checkout, cancelamento e landing têm configuração de Preview isolada. | Executar testes autorizados no Stripe de teste e no Preview protegido. Confirmar os oito preços, retorno, assinatura do webhook, cancelamento e elegibilidade do parcelamento. |
| O novo ledger reconcilia reembolsos e disputas em testes locais. | Confirmar o vínculo fatura/pagamento com o Stripe e testar estornos reais de sandbox. Validar recebimento antes da fatura e resolução de disputas. |
| Expansão e ativação deram o mesmo esquema e permissões que a sequência completa em ensaio isolado. | Validar o histórico e o volume real em cópia representativa. Repetir o ensaio com operadores, grants e credenciais do destino. |
| O Mux exige teste explícito no Preview. Identidade e Pix seguem simulados. | Validar o upload marcado como teste e o provedor de identidade e Pix antes de qualquer operação financeira. |
| A nova modalidade é registrada apenas na aprovação nova. Os perfis antigos e o catálogo atual não foram inventariados remotamente. | Conferir a associação de creators, acesso legado, publicações, indicações e assinantes. Bloquear conflitos e dados sem classificação. |
| O arquivo `.env` está versionado. Vite lê variáveis do diretório raiz no build padrão. | Verificar por nome quais variáveis são públicas e remover qualquer entrada confidencial do pacote autorizado. Conferir logs, artefatos e origem do banco antes de abrir o Preview. |

**Parar** se houver divergência financeira, perda de acesso, referência a produção em teste, falta de backup verificável, custo imprevisto ou autorização incompleta.

## 3. Backup e ensaio de recuperação

- [ ] Após autorização específica, registrar projeto, horário UTC, janela, responsável, versão de PostgreSQL e ponto de recuperação. Verificar retenção, disponibilidade e custo de PITR antes de depender dele.
- [ ] Registrar versão publicada de cada site, configurações por nome, rotas, funções Edge, webhooks, tarefas agendadas, permissões, políticas RLS e histórico de migrations. Guardar os dados em destino privado com acesso restrito.
- [ ] Obter cópia consistente antes da virada, com inventário de usuários, perfis, termos, assinaturas, invoices, eventos, wallet, Pix, Points, creators, conteúdos e metadados. Anotar checksum, hora e operador. Separar os objetos de Storage e o inventário de assets Mux. Não copiar originais pesados para Storage.
- [ ] Restaurar em ambiente isolado autorizado, com disparos externos e cron desativados. Conferir totais monetários, contagens, chaves, permissões, leitura por usuário e acesso a uma amostra de mídia. Registrar duração e janela máxima de perda acordada.
- [ ] Registrar os eventos posteriores ao backup para reprocessar por identificador de origem. Validar a retomada sem duplicação. O ensaio local usou `--no-owner` e não exercitou a recuperação de objetos.

[Backups Supabase](https://supabase.com/docs/guides/platform/backups) · [Restauração com CLI](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)

## 4. Migrations e compatibilidade

O [lote de expansão](./expansao.sql) acrescenta seis colunas opcionais, 16 tabelas com RLS e oito preços. As tabelas novas ficam sem acesso da aplicação até a [ativação](./ativacao.sql). O pacote é gerado a partir dos arquivos verificados pelo [manifesto](./migrations.sha256). Os dois lotes ficam fora do caminho automático de migrations. São uma alternativa à sequência integral, com histórico próprio a revisar antes da execução. Não misturar os dois métodos.

O ensaio reconstrói uma base mínima a partir do esquema local, sem copiar dados de usuários. Compara a sequência integral com expansão seguida de ativação em dois bancos descartáveis. Um terceiro banco testa o bloqueio com um curso Free incompatível. Passaram a comparação de esquema, permissões e verificações agregadas, a preservação do assinante Pro e os testes transacionais. A base é sintética e não representa o volume ou o histórico remoto.

A lista abaixo é um inventário do candidato. **Nenhum lote está aprovado para aplicação remota.** Não aplicar todo o diretório. Verificar a árvore, as versões realmente presentes no destino e o [manifesto](./migrations.sha256). Os números indicam o sufixo após `20261228`.

| Versões | Efeito e ordem de revisão |
|---|---|
| 140000, 141000 | Proposta da candidatura, restrições de Free e prévia. A coluna `pitch` é aditiva. Isolar as restrições e o gatilho para a ativação. |
| 142000 | Troca o fundo e as funções de fechamento, atualiza ciclos abertos e revoga RPCs antigas. Exige pausa coordenada do fechamento e validação das chamadas legadas. |
| 143000, 144000 | Termos, atribuição, ledger, relatório e royalty inicial. A RPC de royalty direto é revogada no lote posterior. |
| 150000, 151000, 152000 | Catálogo, cotações, assinaturas, invoices, pontos, identidade, Pix, royalties e liquidação. O gatilho de identidade já muda o saque antigo. |
| 153000, 154000 | Vínculo da candidatura, etapas de creators, acesso, classificação, eventos e fechamento dos fundos. O índice único de pedidos pendentes exige pré-checagem. |
| 155000, 160000 | Reconciliação, revogações e proteção de eventos. Validar permissões e fechamento com a versão final. |
| 165000 | Reserva identificada por comprovante, proteção das missões e teto por fatura. |
| 161000, 162000, 163000, 164000 | Vínculo de pagamento, estornos, fundos líquidos, ordem do fechamento e saldo de Points com RLS. |

- [x] Separar expansão e ativação, preservando os arquivos já aplicados. O lote de ativação incorpora gatilhos, restrições, revogações e mudanças de configuração. Conferir os hashes antes da revisão.
- [ ] Verificar o histórico do destino e escolher uma única sequência. A ativação recusa duplicidade de pedidos pendentes, catálogo Free incompatível, ciclo em distribuição, ciclo aberto com pontos e Pix pendente.
- [ ] Ensaiar em cópia com mesmo histórico e volume. Medir tempo e bloqueios. Conferir duplicatas em solicitações pendentes, aulas Free, usuários antigos, ciclos abertos, saques pendentes e privilégios. Evitar alteração automática de saldos anteriores.
- [ ] Confirmar explicitamente permissões de leitura e escrita, RLS, isolamento de creator e ausência de RPC privilegiada para anon/authenticated. Revalidar as rotas antigas e novas antes de ativar.
- [ ] Preservar a decisão de acesso dos assinantes antigos. Aplicar mudanças de comportamento somente na janela aprovada, com plano de retorno compatível. Revalidar a integridade das linhas e a contagem de eventos após cada lote.

## 5. Stripe, migração de assinantes e estornos

Usar somente o ambiente de teste autorizado. O código resolve os seis preços atuais e mantém os anteriores para contratos existentes. O ensaio local executou os handlers de checkout, webhook e cancelamento com adaptadores em memória. Isso cobre roteamento e rejeições, sem comprovar assinaturas reais, respostas de rede ou elegibilidade de cartão. Conferir preço ativo, moeda BRL, intervalo 1 ano ou 1 mês e valor em centavos. Guardar IDs e segredos exclusivamente nos serviços autorizados.

| Plano e oferta | Anual em parcela única no Preview | Mensal sem fidelidade |
|---|---:|---:|
| Standard com selo Fundador | R$ 99,00 · `STRIPE_STANDARD_ANNUAL_V2_PRICE_ID` | R$ 9,90 · `STRIPE_STANDARD_MONTHLY_V2_PRICE_ID` |
| Pro | R$ 199,00 · `STRIPE_PLUS_ANNUAL_V2_PRICE_ID` | R$ 19,90 · `STRIPE_PLUS_MONTHLY_V2_PRICE_ID` |
| Premium | R$ 399,00 · `STRIPE_PREMIUM_ANNUAL_V2_PRICE_ID` | R$ 39,90 · `STRIPE_PREMIUM_MONTHLY_V2_PRICE_ID` |

- [ ] Validar no sandbox o pagamento de cada oferta, recusa, tentativa repetida, sessão expirada e troca de usuário. Confirmar autorização do titular e mesmo valor do catálogo até o ledger. Provar que o retorno do navegador sozinho não concede acesso.
- [ ] Validar assinatura do corpo bruto do webhook e a rejeição de assinaturas inválidas. Confirmar `checkout.session.completed`, `invoice.payment_succeeded`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded` e `charge.dispute.created`. Repetir e inverter eventos. Uma invoice paga deve criar um único crédito e uma única vigência.
- [ ] Testar 1x, 2x e 12x no anual quando a conta, moeda, cartão e modalidade recorrente permitirem. Registrar opções reais devolvidas pelo provedor e conferir soma das parcelas. A simulação local de 12x não garante disponibilidade no Stripe. Se indisponível, manter a oferta parcelável bloqueada até decisão de Fabio.
- [ ] Validar cancelamento sem cobrança seguinte e acesso até o vencimento. Simular renovação com relógio de teste, primeiro ano, aniversário, falha, nova tentativa e expiração. Confirmar a prioridade do código sobre o clique e a manutenção da atribuição.
- [ ] Simular reembolso parcial repetido, cumulativo, integral e contestação. Cobrir entrada fora de ordem e estorno depois de saque ou fechamento. Conciliar valores líquidos, crédito de creator, reserva de 25%, royalty de 5% e saldos. Registrar diferenças como lançamentos compensatórios, sem apagar o histórico.
- [ ] Inventariar por origem e situação: Stripe Pro/Premium, lojas mobile, concessões administrativas, cancelados com vigência, inadimplência, alterações pendentes e acesso gratuito. Conciliar cada caso com vínculo e término do período. Isolar duplicidades.
- [ ] Manter o acesso contratado até migração aceita ou renovação. A autorização de mudança de preço e plano precisa ser rastreável. Confirmar o mapa por coorte, sem converter Pro automaticamente. Não criar outra assinatura ativa nem cobrar duas vezes. Respeitar a loja de origem.
- [ ] Fazer ensaio por coorte, comparar acessos antes/depois, contar cobranças, conferir cancelamento e reconciliação. Obter aprovação para cada lote. O mecanismo de migração em massa ainda precisa ser definido e ensaiado.

[Stripe Checkout](https://docs.stripe.com/api/checkout/sessions/create) · [Parcelamento](https://docs.stripe.com/payments/installments) · [Webhooks](https://docs.stripe.com/webhooks) · [Estornos](https://docs.stripe.com/refunds)

### Política de estorno ensaiada

A liquidação vincula o pagamento à invoice na mesma transação. O webhook usa o identificador do pagamento e rejeita uma invoice contraditória. O estorno parcial é cumulativo por fatura e desconta proporcionalmente o líquido original. A exposição por disputa é somada até o limite bruto. Eventos repetidos e fora de ordem não repetem o débito. Os lançamentos originais e as fotos de fechamento permanecem preservados. O relatório mensal considera os ajustes de comissão e royalties, e a carteira desconta os Points da conversão original.

O teto de novas emissões é 25% do líquido elegível. A indicação também respeita o teto da própria fatura, em Points inteiros. Missões, prêmios e base exigem cobertura independente registrada antes do crédito. A reserva só cobre a diferença após estornos e não financia novas emissões. O relatório mantém o teto de assinatura, a cobertura usada e o déficit descoberto em colunas distintas. Ver [pacote de revisão](./preview.md).

## 6. Mux, Points e Pix

- [ ] Mux em ambiente de teste isolado. Exigir `test=true` no nível principal do upload e validar a mesma marcação na resposta. Usar apenas vídeo sintético de até 10 segundos e 20 MB (limite local). Os assets de teste recebem marca d’água e expiram em 24 horas. Bloquear upload se faltar a marcação de teste.
- [ ] Validar upload, processamento, webhook assinado, duplicação, erro e recuperação, reprodução assinada, expiração e bloqueio de acesso. Testar amostra Free, masterclass paga, primeira lição, janela de 12 meses e três peças de probação. Conferir status do asset no banco e ausência de originais pesados.
- [ ] Verificar 100 Points por R$ 1, mínimo de R$ 10 e identidade confirmada. Testar menor valor, saldo insuficiente, identidade ausente/revogada, tentativa repetida, saque simultâneo, reserva e devolução por rejeição. Conferir autorização de operador e conciliação de resposta do provedor.
- [ ] Validar 25% sobre receita líquida de assinaturas e 5% em royalties de conclusões elegíveis. Excluir boost e venda avulsa do fundo. Testar centavos, teto diário, antifraude e fechamento idempotente. Conferir 80/20 em compras e produtos. A calibração local de emissão requer aceite antes do uso real.
- [ ] Confirmar provedor e sandbox de identidade/Pix. O Pix local registra uma solicitação em análise, sem transferência. O fluxo automático de royalties cobre aulas concluídas de cursos. Validar separadamente os demais formatos antes da liberação.

[Assets de teste Mux](https://www.mux.com/docs/webhook-reference)

## 7. Vercel Preview e autorização da virada

- [ ] Depois do aceite de Fabio, identificar os dois projetos e a conta correta. Verificar plano, custo, automações Git, domínios e proteção de acesso. Aprovar o método de publicação do Preview e o commit exato. Push e deploy precisam de autorizações próprias.
- [ ] Separar variáveis por ambiente. Conferir a configuração da branch e o destino de Auth, APIs, mídia, formulário e webhooks. O modo `staging` exige loopback. O Preview exige `npm run build:preview` com saída `dist-preview`, origens Vercel exatas, Supabase dedicado e chave pública. O build padrão é recusado se Vercel indicar Preview. O teste local usou valores sintéticos, e nenhum serviço externo foi chamado.
- [ ] Validar em Preview protegido a home, planos, termos, privacidade, onboarding, candidatura e painel. Conferir endpoints de rede, callback de autenticação, transações de teste e ausência de credenciais de servidor no navegador. Repetir a jornada em desktop e mobile.
- [ ] Muse assinar a revisão do diff e da evidência. Fabio autorizar separadamente backup, migrations, Edge, sites, eventual gasto, virada e rollback. Registrar versão de retorno e operador de plantão.
- [ ] Na janela autorizada, congelar alterações concorrentes, registrar o último evento, pausar novas compras e saques durante a troca sem perder webhooks, tirar backup fresco, validar expansão, publicar componentes compatíveis, ativar o lote autorizado e verificar uma coorte antes de ampliar.
- [ ] Manter o caminho anterior até reconciliar os eventos e os acessos. Exigir nova autorização se o escopo, o custo ou o destino mudar. Sem essa autorização, encerrar a janela.

[Ambientes Vercel](https://vercel.com/docs/deployments/environments) · [Retorno de deployment](https://vercel.com/docs/instant-rollback)

## 8. Monitoramento e retorno

[Plano de rollback e critérios de interrupção](./rollback.md). Registrar hora UTC, operador, versão, contagens e resultado de cada etapa. O painel de decisão continua **aguardar** até todos os bloqueios externos terem evidência e aprovação.
