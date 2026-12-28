# Classfy | Revisão de Preview para Fabio e Muse

[Revisão atual e decisões pendentes](./revisao-oficial.md). O material abaixo registra a etapa anterior à publicação dos Previews.

**Aguardando autorização.** Escopo proposto para a primeira decisão de Fabio: revisar o pacote e identificar os destinos de teste isolados. Limite de gasto R$ 0. Sem push, deploy, acesso remoto, transferência ou execução de SQL externo. Cada operação exige autorização própria em [autorizações](./autorizacoes.md).

## Evidência local

- Branch `codex/oficializacao-classfy` nos dois repositórios. Landing `350804a`. O manifesto do pacote identifica a revisão do app.
- 17 migrations conferidas, 23 verificações sem divergências. Expansão e ativação ensaiadas em PostgreSQL descartável sem rede. Sequência completa e lotes separados produziram o mesmo esquema, permissões e verificações.
- E2E local com oito preços, renovação, duplicidade simultânea, estorno, Pix fictício e Mux simulado. Build Preview com variáveis sintéticas. Stripe e formulário com transporte simulado.
- A [migration 165000](../../supabase/migrations/20261228165000_classfy_points_reserve.sql) cria a tabela de reserva vazia. O [teste de reserva](../../supabase/tests/classfy_points_reserve.sql) cobre nove valores cumulativos, repetição de cada evento, ausência de cobertura, limites por fatura e acesso. O [teste de conciliação](../../supabase/tests/classfy_invoice_reconciliation.sql) verifica o fechamento, royalties e o crédito de missão após estorno total.

| Cenário | Teto de assinatura | Points líquidos | Reserva usada | Déficit |
|---|---:|---:|---:|---:|
| R$ 100 líquidos e missão de 100 | 2.500 | 1.100 | 0 | 0 |
| Estorno cumulativo de 50% | 1.250 | 600 | 0 | 0 |
| Estorno total e repetição | 0 | 100 | 100 | 0 |

O participante da missão mantém R$ 1 na carteira. A indicação estornada volta a zero. Os testes SQL terminam com rollback. O staging recebeu uma única simulação de cobertura de 6.687 Points, incluindo 6.182 de exposição histórica e 505 para o E2E. Essa referência pertence somente ao staging local. O E2E consumiu a margem de teste. Para repetir, é necessária cobertura simulada adicional de 505 Points em ambiente exclusivamente sintético.

## Regra e condição financeira

O limite de novas emissões é o piso de 25% do líquido elegível em centavos. Cada indicação respeita também a capacidade da fatura de origem. O estorno cumulativo reduz apenas a indicação vinculada, com arredondamento limitado pelo teto do líquido restante. Os créditos de missão, prêmio e base exigem reserva independente. A exposição excedente de indicações antigas entra na mesma conferência.

A reserva exige comprovante único por ciclo e valor em centavos. Apenas o proprietário do banco pode registrar a cobertura verificada. O relatório mostra `subscription_cap`, `protected_points`, `reserve_points`, `reserve_used`, `points_cap` e `points_deficit`. O teto efetivo soma ao teto de assinatura apenas a parcela de reserva usada para cobrir a insuficiência. A reserva nunca amplia a capacidade para novas emissões.

**Condição para ativação financeira.** Fabio precisa aprovar a política de cobertura e confirmar a origem do saldo independente. Com receita líquida zero, 25% equivale a zero. Sem cobertura é impossível garantir simultaneamente a missão já paga e o teto exclusivo de assinaturas. Sem reserva disponível, novos créditos definitivos retornam zero. Se houver exposição antiga sem cobertura suficiente, o preflight bloqueia a liberação e o sistema interrompe novas emissões no ciclo. Nenhum valor real foi reservado.

## Autorização por etapa

1. Fabio identifica o projeto Supabase isolado e os dois destinos Vercel protegidos, valida custo zero e automações. O projeto antigo e a produção ficam fora do escopo.
2. Muse confere o manifesto, os limites e o [plano de retorno](./rollback.md). Fabio autoriza separadamente leitura, backup e restauração de teste, expansão e ativação. Verificar a reserva antes da abertura das emissões.
3. Aprovar Stripe teste, oito preços, webhook assinado, parcelamento e estornos. Aprovar Mux teste somente com custo confirmado. Identidade e Pix permanecem simulados.
4. Autorizar push e deploy de Preview separadamente. Usar as variáveis por nome de [autorizações](./autorizacoes.md). Conferir domínios e destino de cada integração antes de testar.
5. Parar se houver custo, destino incorreto, ausência de comprovante, divergência de saldo, déficit, crédito repetido ou exposição de dados. Preservar eventos e comprovantes para reconciliação.

O build sintético serve para revisão. O Preview autorizado exige uma nova compilação com os destinos aprovados. O pacote exclui arquivos de ambiente, credenciais, dumps, logs, dados de usuários e o vídeo original pesado.
