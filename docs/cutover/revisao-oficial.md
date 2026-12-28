# Classfy | Revisão visual e autorização da virada

28/12/2026 · Produto 68e6aa5 · Landing e715390 · Branch codex/oficializacao-classfy

[Preview protegido](https://classfy-3fqqk2kqa-fabio-augustos-projects-26db7bf3.vercel.app/) · [Planos](https://classfy-3fqqk2kqa-fabio-augustos-projects-26db7bf3.vercel.app/planos) · [Landing](https://classfy-creators-n7sahbmfk-fabio-augustos-projects-26db7bf3.vercel.app/) · [Checklist](./index.html)

**Estado da virada** — Aguardar autorização. O Preview usa CLASSFY-PREVIEW, a Área restrita do Stripe e mídia de teste. A referência visual foi a página pública de planos e a landing pública, além do código anterior. Produção e staging antigo ficam fora do ensaio.

## Conferência visual

- Desktop no Preview protegido e celular a 390 × 844 no build local de Preview, com a mesma conta de teste. Landing também verificada a 360 px. A navegação e a tipografia foram comparadas com as páginas indicadas por Fabio.
- Planos recuperaram o cabeçalho, a hierarquia de preços, os cards largos, os ícones, a lista de benefícios e a tabela comparativa. Standard, Pro e Premium ficam lado a lado no desktop e em uma coluna no celular. O anual é cobrado em parcela única no Preview.
- **Standard** usa preto. **Fundador** é o selo de lançamento no Standard, com acesso idêntico. **Pro** usa a coroa amarela e mantém o preço e o acesso do Plus, identificado internamente por `plus`. **Premium** conserva a coroa vermelha. Conferidos planos, checkout, conta, menu, conteúdo e onboarding. A tabela tem uma coluna Standard e os dois preços.
- Home e aula usam o nível real da assinatura e o nível mínimo do conteúdo. A oferta de upgrade recuperou o CSS na abertura direta. O player reproduziu quatro segundos de mídia Mux de teste para a conta Fundador. A aula sintética permanece no Preview para revisão. O Studio oferece os três níveis.
- Login e cadastro usam a imagem local de apoio e texto sobre a plataforma. A contagem fictícia de alunos foi removida. Conferidos onboarding, termos, FAQ, carteira, relatório e modal Creator. O relatório foi conferido com a conta sem lançamentos. O saldo de experiência aparece separado dos Points liberados para Pix.
- Landing recuperou Bebas Neue, Inter e Cormorant Garamond, as oito fotos da referência e o vídeo original. Atalhos Vantagens e Aplicar agora corrigidos. O formulário foi inspecionado e o transporte foi testado com adaptador local.
- Build de Preview, 27 testes de acesso e cobrança, ensaio completo e dividido das 20 migrations e 23 verificações agregadas passaram. A compra autenticada de R$ 19,90, renovação e estornos foram testados no sandbox na revisão anterior. Nesta revisão, seis sessões de checkout confirmaram os valores da tabela. A compra autenticada do Standard anual por R$ 99,00 no sandbox ativou o acesso até 28/12/2027. A fatura de R$ 99,00 bruto e R$ 94,66 líquido tem um pagamento vinculado. As 23 verificações do Preview passaram.

## Validação do Pro no sandbox com a tabela anterior

- Na revisão anterior, oito sessões foram conferidas. A compra anual autenticada do Pro por R$ 399,00 retornou à Classfy e ativou o acesso até 28/12/2027. O nome Pro aparece no perfil, na carteira e no relatório do assinante.
- Assinatura registrada com chave plus. Acesso permitido para Standard e Pro e bloqueado para Premium. A aula Standard reproduziu o vídeo de teste do Mux. A verificação das três faixas usou uma transação revertida.
- Fatura vinculada ao pagamento. Líquido de R$ 382,69. A indicação de Perfil Creator gerou R$ 76,54 (20%) e apareceu no relatório mensal como Pro. Os 23 controles e o ensaio das 20 migrations passaram.
- No sandbox, o anual custa 10 mensalidades. Economia de R$ 19,80 no Standard, R$ 39,80 no Pro e R$ 79,80 no Premium. O preço anual é cobrado em parcela única. Os novos preços requerem aprovação antes da virada.

## Preços e contrato

Os cards seguem a referência enviada por Fabio com coroa preta, amarela e vermelha. O selo Fundador aparece no Standard. A tabela e os cards compartilham oito benefícios. Download offline aparece na segunda linha, exclusivo do Premium.

| Oferta | Anual | Mensal sem fidelidade | Acesso |
|---|---:|---:|---|
| Standard com selo Fundador | R$ 99,00 | R$ 9,90 | Standard |
| Pro | R$ 199,00 | R$ 19,90 | Standard e Pro |
| Premium | R$ 399,00 | R$ 39,90 | Todos os níveis |

O anual equivale a dez mensalidades. A tabela atual usa seis preços do sandbox. Os identificadores anteriores permanecem disponíveis para conciliar renovações de contratos existentes. O Pro usa a chave interna plus. O relatório por plano mostra créditos líquidos de estornos do próprio creator.

O identificador de cobrança fundador fica preservado para faturas e renovações. A migration 170000 equipara os níveis de acesso e lê classificações antigas sem alterar lançamentos. O seletor de preço é demonstrativo. Antes da abertura, definir critério, limite, encerramento e política de renovação da primeira leva. Exigir validação no servidor na geração da cotação e antes do pagamento.

## Dispositivos e modo offline

- Migration 20261228173000 e função video-playback no CLASSFY-PREVIEW. A vaga identifica o perfil do navegador por uma chave aleatória com hash no banco. A gestão fica em Planos.
- Testes com contas sintéticas e requisições simultâneas aprovaram 1 vaga no Standard, 2 no Pro e 4 no Premium. Excesso recusado, repetição idempotente e troca após remoção. Free, Standard e Pro receberam 403 no download. Premium recebeu autorização.
- Preview fd0485d. Teste Chrome com rede desligada apenas na aba. A biblioteca, o manifesto e os dois segmentos vieram do service worker. A aula do Mux chegou ao final (4 s). Remover o dispositivo liberou a vaga e a biblioteca ficou vazia após sair. Passaram 22 testes Vitest, 23 verificações no Preview e o ensaio local das 21 migrations.
- A licença expira em até 24 horas ou no vencimento da assinatura. A remoção remota passa a valer no próximo acesso ao servidor. Uma cópia já salva e desconectada pode durar até o fim da licença. Vídeos compatíveis usam HLS do Mux e armazenamento cifrado no navegador. O modo offline não oferece proteção DRM.
- Antes da virada, publicar a migration, a interface e a função de reprodução de forma coordenada. Testar os clientes que ainda não enviam a chave de dispositivo.

## Biblioteca e selo Fundador

- Downloads disponível no menu e pelo Histórico. Busca, remoção e reprodução integral com o player Classfy validadas no Chrome sem rede na aba. Comparação web verificada de 320 a 430 px. Aplicativo iPhone adiado.
- Migration 20261228174000. O pagamento da oferta inicial concede a estrela. Pro e Premium mantêm a estrela e mudam a coroa. Cancelamento retira o selo sem interromper o acesso pago. Registro separado de outras conquistas.
- A sequência Standard, Pro, Premium e cancelamento passou em transação de teste no Preview e no ensaio local das 22 migrations. A conta sintética cancelada manteve acesso e perdeu a estrela. As 23 verificações do Preview passaram.

## Autorizações independentes de Fabio

- [ ] **Inventário e recuperação.** Autorizar leitura do projeto oficial CLASSFY-SUPA, escopo e destino protegido da cópia. Conferir versão, schemas, Auth, RLS, funções, dados financeiros, objetos do Storage e ativos Mux. Registrar ponto UTC, checksum, contagens e tempo de recuperação. Restaurar em destino isolado e validar antes de avançar. Backup do banco e inventário dos arquivos são etapas distintas.
- [ ] **Migrations.** Aprovar cada lote após comparar o histórico oficial com o [manifesto](./migrations.sha256). Repetir o ensaio em cópia representativa. [Expansão](./expansao.sql) primeiro, [ativação](./ativacao.sql) depois. Revisar catálogo Free, pagamentos antigos, Pix, solicitações duplicadas, permissões e os 23 controles. Parar com qualquer divergência. A ativação revoga a comissão anterior e exige webhook compatível.
- [ ] **Cobrança e oferta.** Definir elegibilidade e renovação do Fundador. Aprovar anual à vista ou avaliar provedor com parcelamento. O Stripe recusou a configuração de parcelas para assinatura em BRL no sandbox. Validar seis preços, moeda, intervalos, correspondência da fatura, webhook assinado, duplicidade, renovação, cancelamento, estorno e disputa. Aprovar separadamente o teste financeiro real e o limite de custo.
- [ ] **Assinantes atuais.** Inventariar Stripe, lojas, concessões, cancelados ainda vigentes e inadimplência. Manter o acesso contratado até migração aceita ou renovação. Aprovar mapa, comunicação, preço e lote por coorte. Verificar uma cobrança por ciclo, datas, reembolso e atribuição antes de ampliar.
- [ ] **Mux e Pix.** Aprovar conta, limite de gasto e amostra real. Verificar webhook, processamento, acesso assinado, expiração, bloqueio por plano e mídia legada. Inventariar originais sem copiar arquivos pesados ao Storage. Aprovar verificação de identidade, Pix, reserva financeira e conferência dos fundos de Points e royalties.
- [ ] **Domínios e publicação.** Aprovar versões, janela e destino de www.classfy.com.br, classfy.com.br e sejacreator.classfy.com.br. Registrar DNS, TLS, redirecionamentos, URLs de Auth, origens permitidas, retorno de pagamento e versão anterior. Validar links cruzados, login, candidatura e compra antes de liberar tráfego.
- [ ] **Monitoramento e retorno.** Aprovar responsáveis, condições de pausa e retorno. Conferir a cada cinco minutos nos primeiros 30 minutos, depois em 1h, 4h, 24h e no primeiro fechamento. Suspender operações afetadas em caso de perda de acesso, duplicidade, erro de mídia ou déficit. Preservar eventos, ledger e faturas. Voltar à versão compatível e reconciliar antes da retomada. [Procedimento de rollback](./rollback.md).

## Bloqueios técnicos antes da publicação oficial

O checkout, o cancelamento e a página de retorno exigem o ambiente Preview. A validação de URL aceita apenas sessões de teste. A API de candidatura da landing aceita Preview ou localhost. O build atual de produção também reexpõe opções legadas na conta, no texto do parcelamento e no gerenciamento da assinatura. Preparar uma versão específica para produção, com origens, contas e modos verificados, elegibilidade Fundador, compatibilidade dos assinantes e testes de regressão. Repetir a validação completa antes de promover. A revisão visual não autoriza a publicação.

[Guia operacional](./README.md) · [Registro de autorizações](./autorizacoes.md) · [Verificações financeiras](../../scripts/cutover/preflight.sql)
