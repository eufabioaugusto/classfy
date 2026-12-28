# Monitoramento e rollback • Classfy

**Plano de resposta para aprovação.** Os critérios e intervalos abaixo são propostos. A execução depende da janela e da autorização de Fabio, inclusive para retorno do site, alteração do banco e custo.

## Antes da janela

- [ ] Registrar versão, commit e domínio dos dois sites, artefato anterior de cada Edge Function, lista de variáveis por nome, configuração de webhooks, cron, permissões, preços e tipos de assinatura.
- [ ] Validar um caminho de retorno compatível com a expansão do banco. A versão antiga do webhook chama a RPC de comissão que a versão nova revoga. O retorno isolado da aplicação pode interromper pagamentos.
- [ ] Definir como pausar checkout, publicação, saques e fechamento, mantendo a recepção dos eventos. Ensaiar a fila de reprocessamento e registrar o último evento conciliado. Não presumir que existam flags remotas.
- [ ] Ter o backup verificado, plano de recuperação, responsável pelo incidente, responsável financeiro e acesso confirmado. Documentar o tempo máximo aceitável para retomada e perda de dados.

## Painel de acompanhamento

Coletar uma referência antes da troca. Revisar a cada 5 minutos na primeira meia hora, depois em 1h, 4h, 24h e no primeiro fechamento mensal. Registrar contagens agregadas, horário UTC, versão e decisão. Não registrar payloads, tokens, dados pessoais ou chaves Pix.

| Área | Evidência | Interromper a expansão quando |
|---|---|---|
| Site e landing | HTTP, erros de aplicação, login, cadastro, navegação, candidatura e confirmação de persistência. | Aparecer erro reproduzível em um fluxo essencial ou configuração cruzada de ambiente. |
| Assinaturas | Eventos pendentes e falhos, tempo até ativação, faturas pagas, inscrições e vigências. | Houver cobrança repetida, fatura sem acesso, perda de acesso legado ou renovação após cancelamento. |
| Economia | Invoice → ledger → receita, estornos, pontos emitidos, fundos, créditos e reservas. | Qualquer divergência de centavos, crédito duplicado, emissão acima do teto ou estorno órfão. |
| Pix | Identidade, chave validada no provedor, solicitações, reserva, rejeição e confirmação. | Houver saque sem identidade, pagamento duplicado ou diferença entre saldo e reserva. |
| Vídeo | Upload, processamento, webhook, reprodução e recusa de acesso. | Houver mídia paga acessível no Free, amostra bloqueada, janela vencida disponível ou processamento travado. |
| Banco | Locks, latência, falhas, conexões, RLS, cron e versão aplicada. | Uma migration ficar incompleta, surgir violação de permissão ou houver divergência na reconciliação. |

## Retorno controlado

1. **Conter.** Registrar incidente e autoridade. Pausar novas operações afetadas pelos controles aprovados. Preservar recepção, assinatura e trilha de webhooks. Capturar contagens e horários sem dados privados.
2. **Delimitar.** Identificar última versão saudável, momento da falha, invoices, saques e assets aceitos depois da troca. Conferir se há lançamentos irreversíveis ou clientes ativos na versão nova.
3. **Restaurar o serviço.** Se o problema estiver na interface e houver compatibilidade, reverter apenas o site afetado para o deployment previamente validado. Se houver falha de Edge, retornar o conjunto compatível de funções e configurações. Conferir variáveis, domínios e roteamento após o retorno. O rollback da Vercel não reverte o banco, o Stripe ou o Mux.
4. **Preservar o banco.** Manter tabelas e colunas novas. Corrigir com migration aditiva que reponha a compatibilidade necessária. Nunca apagar ledger, baixar versão da base ou reativar o rateio antigo sobre os mesmos eventos. Manter fechamentos e saques suspensos até a reconciliação.
5. **Reconciliar.** Confirmar pagamentos, reembolsos, disputas e Pix no provedor. Consultar o vínculo em classfy_invoice_payments, os ajustes em classfy_invoice_reversals e classfy_royalty_reversals e os déficits em classfy_fund_reconciliation. Preservar snapshots fechados. Reprocessar por identificador idempotente. Usar lançamentos compensatórios para diferenças. Revalidar acessos e saldo. Não repetir cobranças nem transferências.
6. **Recuperação excepcional.** Se o banco estiver indisponível ou corrompido, obter autorização específica para restaurar o ponto escolhido em destino isolado. Comparar dados, permissões, Storage e eventos posteriores. Só trocar o destino após validação e nova autorização. Nunca sobrescrever o banco ativo como primeira resposta.
7. **Retomar.** Repetir os testes críticos em uma coorte autorizada. Confirmar ausência de divergências e obter novo aceite de Fabio. Registrar o incidente, evidência e hora de encerramento.

[Instant Rollback da Vercel](https://vercel.com/docs/instant-rollback) · [Backups Supabase](https://supabase.com/docs/guides/platform/backups) · [Webhooks Stripe](https://docs.stripe.com/webhooks)
