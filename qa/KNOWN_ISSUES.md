# QA-REB-001 — Estorno de saldo legado sem histórico detalhado

## Estado anterior reconfirmado
Reserva fictícia com `price=90`, `paid=20` e `payments=[]`. A interface permite estornar R$ 20 e cancelar a reserva, mas a trilha contém só o estorno: soma líquida -R$ 20 para saldo recebido zero.
Último CI anterior: 16/17 cenários aprovados, com a asserção de reconciliação falhando.
https://github.com/Dudu02170/gestao-locacao-reboques/actions/runs/44417365961
Causa: `Rules.addPayment` inicializava saldo-anterior apenas quando `payments` estava ausente, não quando era um array vazio.

## Correção proposta e critérios de aceitação
- Antes do primeiro recebimento/estorno, registrar saldo-anterior quando há valor recebido sem histórico (ausente, nulo ou vazio).
- Preservar o método anterior; quando desconhecido, indicar Não informado. Data e autor anteriores permanecem nulos, pois não são conhecidos.
- Registrar cada operação solicitada, mantendo a soma líquida da trilha igual ao valor recebido em centavos.
- Não duplicar saldo-anterior em operações seguintes nem modificar registros de um histórico já detalhado.
- Preservar os dados ao rejeitar valor/método inválido, estorno superior ao recebido ou pagamento superior ao saldo pendente.
- Manter o fluxo Selenium de estorno/cancelamento e sua asserção de reconciliação sem alterar a fixture.

## Como testar e evidência
`node --test qa/payments.test.cjs` na raiz: 7 casos da regra real. Antes da correção: 5 passaram e 2 falharam (array vazio e sequência financeira); após a correção: 7/7, sem skips.
`cd qa && npm install && npm test`: 17 cenários Selenium existentes. O resultado final do GitHub Actions deve ser conferido no PR da correção.

## Dependências e continuidade
Esta correção parte da versão atual de `qa/test-automation` (PR #1 ainda aberto). O PR #2, de conflitos e inicialização, continua independente: não altera `domain.js` e não é duplicado aqui. Revisar/integrar #1 antes de atualizar a base da correção para main.
A correção normaliza a trilha somente no próximo movimento de um saldo sem detalhamento. Não reconcilia automaticamente históricos não vazios já inconsistentes. Avaliar esses casos separadamente, com evidências e sem alterar dados reais.
Limites: regras e interface reais, com `cloud.js` simulado nos cenários autenticados. Sem Firebase, pagamento ou estorno real, autorização, upload ou concorrência real. Não existe back-end Java neste produto.


## Consulta de disponibilidade por período

Na agenda, o usuário informa retirada e devolução e consulta toda a frota sem criar reservas. A consulta compartilha a validação de intervalo/conflitos com `Rules.rentalError`, preservando a validação de preço do formulário de reserva. Horários adjacentes são permitidos; sobreposição e devolução efetivamente atrasada bloqueiam. Canceladas/concluídas não bloqueiam.

Critérios: mostrar situação por reboque/placa e motivo do bloqueio; rejeitar período ausente/igual/invertido; remover a tabela ao alterar o período; corrigir permite nova consulta. Nenhuma consulta altera a memória, a persistência ou os registros existentes. A disponibilidade deve ser conferida novamente ao reservar.

Seis testes Node novos executam as regras reais, com relógio fixo para atrasos; três cenários Selenium verificam consulta/limites, invalidação/recuperação e estados. O modo QA explícito `?qaAvailability=states` acrescenta somente dados fictícios para atraso/conclusão/cancelamento; a fixture padrão permanece intacta. Controles de data são preenchidos via ISO no DOM + eventos input, sem validar o calendário visual. Validação integral e logs devem ser conferidos no PR #3. Sem Firebase real, autorização, concorrência ou backend Java. O PR #2 independente não foi incorporado.

## Filtros de locações registradas
Entrega: situação e busca por cliente (atual ou snapshot), reboque e placas dos snapshots, ignorando acentos e maiúsculas. Critérios: combinar filtros, exibir contagem e resultado vazio, limpar para restaurar a ordem original e continuar abrindo detalhes. Apenas leitura; não alterar reservas, valores ou persistência. Três cenários Selenium com fixture isolada `?qaRentals=filters`. Filtros são locais à tela: redesenhos mantêm a consulta; sair da agenda e voltar reinicia. Não valida Firebase real.

## Consultar locações registradas por período
Entrega: De/Até por dias inclusivos do intervalo registrado [retirada, devolução], incluindo locação que começa antes/termina depois do período. Cada limite é independente; igualdade consulta um único dia. Combina com busca/situação e mantém ordem original. Canceladas/concluídas seguem consultáveis pelo intervalo original; não é consulta de disponibilidade nem ocupação real.

Critérios: bordas de retirada/devolução e travessia do período incluídas; resultado vazio, período invertido sem linhas antigas, correção/limpeza recuperam consulta. Limpar remove todos os filtros. Sem limites, dados legados mantêm comportamento anterior; com limite, intervalo sem formato ISO válido é excluído da consulta, sem alterar/migrar registro. Datas seguem o texto armazenado, sem conversão de fuso. Filtrar não grava nem altera reservas/financeiro/histórico.

Três novos Selenium, total 26, com os 23 anteriores mantidos e os 13 testes Node existentes. Dados adicionais somente em ?qaRentals=periods; fixtures padrão/estados/filtros anteriores preservadas. Datas são preenchidas via ISO no DOM + input, sem validar calendário visual. Verificação local do render real e fixture; sintaxe/regras/diff; resultado/logs no PR #3/Actions. Firestore/cloud em memória, sem Firebase, autorização, pagamento, concorrência ou backend Java reais. Mesma branch fix/saldo-legado, dependente do PR #1 aberto; PR #2 independente não incorporado; sem merge/force-push.

## Resumo das locações exibidas
A lista filtrada da agenda passa a mostrar quantidades de Reservadas/Em locação/Concluídas/Canceladas e saldo pendente das locações não canceladas. O resumo usa exatamente o conjunto exibido após busca/situação/De/Até; não representa disponibilidade ou movimento de caixa. O saldo considera o valor integral de cada locação, sem rateio pelo período, somando diferenças não negativas em centavos. Inclui saldo de concluídas, como o painel global; canceladas contam como registros, mas não como saldo a receber.

Critérios: filtros combinados atualizam resumo/lista juntos, consulta vazia mostra zeros e Limpar recupera o conjunto completo. Período invertido oculta/limpa totais obsoletos, com recuperação após correção. Pagamento confirmado recalcula saldo; rejeição mantém o anterior. Consulta não altera reservas, valores, histórico ou persistência; o resumo não adiciona ação de cobrança.

Três Selenium novos (29 no total), com os 26 anteriores intactos: todos os estados/busca/vazio/limpeza e exclusão do saldo cancelado; período/interseção/erro/recuperação; pagamento fracionário rejeitado e confirmado com saldo exato de R$ 39,85. Fixtures/adaptador/dependências e 13 regras Node existentes preservados. Valores esperados são referências independentes nas asserções. Sintaxe/regras/diff locais; resultado integral e logs no PR #3/Actions.

Limites: cloud.js em memória e dados fictícios, sem Firebase/autorização/pagamentos/concorrência reais, nem backend Java. Filtros continuam reiniciando ao renderizar a agenda. Sem migração, serviço/dependência nova ou dado real. Branch fix/saldo-legado dependente do PR #1 aberto; PR #2 independente não incorporado, sem merge/force-push.

## Manter consulta ao redesenhar a agenda
Antes, agenda reconstruía os controles vazios em cada render, inclusive após um pagamento confirmado. Agora captura apenas os quatro controles existentes antes de substituir a tela e os restaura por propriedade no novo formulário, antes de consultar. Assim lista/resumo continuam no mesmo conjunto e saldo é recalculado. Não guarda filtros no estado de negócio, Storage ou outra sessão. Sair da agenda remove os controles; voltar mantém o reinício anterior. Limpar deixa os quatro vazios também no redesenho seguinte.

Aceitação: pagamento rejeitado mantém filtros/valores; confirmação mantém busca/situação/datas e atualiza saldo filtrado em centavos. Período invertido continua inválido/sem totais obsoletos após redesenhar. Limpar recupera lista/resumo geral; sair/voltar reinicia. Dois Selenium novos, 31 no total, mantendo os 29 anteriores e 13 regras Node. Fixtures/cloud/suporte/dependências inalterados; estado completo e gravações conferidos. Sintaxe/reprodução isolada/regras locais; resultado/logs no Actions/PR #3.

Limites: preserva somente controles já existentes ao redesenhar a agenda, sem preferência persistente; calendário do dia e disponibilidade mantêm seu comportamento. Não resolve Firebase/autorização/pagamento/concorrência reais; cloud em memória e dados fictícios. Sem backend Java existente, migração/serviço/dependência nova ou mensagens externas. Mesma branch fix/saldo-legado dependente do PR #1 aberto, PR #2 independente não incorporado, sem merge/force-push e fora da main.

### Correção da entrada do cenário novo
Primeiro CI desta etapa: 13/13 regras e 30/31 Selenium aprovados (47133175736). O novo cenário de saída da agenda buscava João, nome exclusivo da fixture filters, mas abria periods, cujo cliente é Cliente QA. A entrada de busca passa a usar o nome realmente declarado em periods, mantendo a asserção exata [102], a limpeza ao sair/voltar e a preservação integral dos dados. Aplicação/fixtures/suporte e 29 regressões anteriores não mudam. Nova execução integral no PR #3.

## QA-REB-002 — Calendário trata devolução futura como atraso
Reconfirmado em e7472d3: drawSchedule aplica held quando uma locação Em locação termina antes do horário consultado, sem comparar com o relógio atual. Assim bloqueia dias posteriores a uma devolução ainda futura, embora Rules.availabilityError já permita essa consulta. A sonda do render real com relógio/DOM mínimos confirmou dois slots indevidamente bloqueados; não é navegador/Firebase.

Correção: held exige fim anterior ao now capturado uma vez no redesenho, além de fim anterior ou igual ao início do slot. Essa igualdade mantém o bloqueio de um atraso real na borda exata, como na regra por período. Sobreposições ativas continuam bloqueadas; concluídas/canceladas continuam sem bloquear. Não registra devolução automaticamente nem reserva/libera dados reais.

Aceitação: calendário de dia posterior ao fim ainda futuro concorda com consulta por período e abre rascunho de reserva na unidade/horários corretos, sem gravar ao cancelar. Sobreposição no dia do fim continua ocupada. Devolução realmente atrasada mantém slots de confirmação, abre a locação existente e concorda com indisponibilidade por período. Dados/snapshots/financeiro permanecem intactos.

Dois Selenium novos, 33 no total, mantêm os 31 anteriores. Usam as fixtures periods/states existentes, sem mudar adaptadores/fixtures/suporte/dependências. Um Node adicional executa o render real com DOM mínimo e relógio fixo em seis vetores, incluindo fim exato às 7h/13h30 e estados inativos; não é integração de navegador. Mantém as 13 regras anteriores: 14 Node ao todo. Sintaxe e reprodução isolada verificadas; conferir Actions/logs no PR #3 antes de declarar aprovado.

Limites: Selenium usa cloud.js em memória e dados fictícios; não valida Firebase/autorização/pagamentos/concorrência reais nem calendário visual nativo (datas ISO + change). Sem backend Java existente, serviço/dependência/migração nova ou mensagem externa. Disponibilidade depende do estado observado e precisa ser conferida novamente ao salvar. Mesma branch fix/saldo-legado/PR #3, dependente do PR #1 aberto e fora da main; PR #2 independente não incorporado, sem merge/force-push.

## Preparar reserva a partir da disponibilidade consultada
Na versão b267f64, a consulta mostrava a frota disponível, mas era necessário abrir reserva separadamente e redigitar unidade/horários. Cada unidade disponível agora oferece Preparar reserva. Ao clicar, confere de novo o intervalo e o estado atual pelas regras existentes; unidade ausente, período inválido ou conflito não abre rascunho. Alterar o período continua removendo os resultados/ações antigos.

A ação abre rentalForm existente com unidade e início/fim exatos, inclusive fora dos horários de referência ou em mais de um dia. Não grava nem infere preço pelo intervalo: o valor começa vazio e é obrigatório informá-lo. A modalidade começa na referência manhã já usada no formulário; revise modalidade, horários e valor antes da confirmação. Alterar modalidade conserva o comportamento anterior do formulário de ajustar horários de referência/preço; não há nova regra de tarifação. Cancelar não grava; erro de persistência conserva o rascunho e permite retry. Confirmação usa a validação de conflito e snapshots existentes, sem registrar pagamento.

Aceitação: somente unidades disponíveis oferecem ação; abertura/cancelamento/valor ausente preservam estado. Intervalo copiado permanece exato; falha/retry salva uma reserva com valor explícito, snapshots e saldo zero, preservando anteriores. Conflito recebido após a consulta bloqueia abertura; conflito após abrir bloqueia confirmação e conserva campos. Dois Selenium novos (35 previstos) com fixtures/adaptador/suporte/dependências intactos e 33 anteriores preservados. Preparação de conflito usa o cloud em memória existente e é contabilizada separadamente, sem alegar evento Firebase real. Um Node novo executa a ação real com DOM mínimo para intervalo/unidade/conflito/preço não inferido/imutabilidade; 15 Node previstos com 14 anteriores mantidos.

Sintaxe e sonda da ação real verificadas; resultado integral/logs no Actions/PR #3 antes de declarar aprovado. Sem backend Java existente, novo serviço/dependência/migração, dado real ou mensagem externa. Consulta é estado observado, não reserva de unidade/exclusão mútua; Firebase Emulator/autorização/pagamentos/concorrência reais seguem pendentes. Mesma branch fix/saldo-legado dependente do PR #1 aberto; PR #2 independente não incorporado, fora da main e sem merge/force-push. Executar cd qa && npm install && npm test e comandos Node do workflow.

## QA-REB-003 — Dia do calendário perdido no redesenho e vazio tratado como disponível
Reconfirmado em 126135e: agenda reconstrói agendaDate sempre com hoje; drawSchedule usa data vazia nas comparações e gera botões rentalForm sem dia. O render real isolado confirmou horários disponíveis para uma consulta sem data.

Correção: captura o dia do controle existente antes de redesenhar a agenda, incluindo valor vazio. Na primeira abertura ou ao sair/voltar, continua usando hoje. Sem dia, a grade mostra erro e remove horários/ações anteriores; escolher data válida recupera a consulta. Não grava a preferência, não altera a consulta independente por período ou os filtros da lista.

Aceitação: dois Selenium novos (37 previstos, 35 anteriores intactos) cobrem redesenho direto, pagamento rejeitado/confirmado com dia/filtros/saldo preservados, reinício ao sair; data apagada/novo redesenho sem ações, consulta por período independente e recuperação com abertura/cancelamento na unidade e horário corretos. Um Node novo executa o render real com DOM mínimo para recusar data vazia sem mutação (16 Node previstos, 15 anteriores mantidos). Fixtures, cloud, suporte, dependências e asserções anteriores intactos. Sintaxe e reprodução isolada verificadas; resultado/logs no Actions/PR #3 antes de declarar aprovado.

Limites: data nativa via ISO/change no Chrome, sem validar calendário visual ou outros navegadores. Cloud em memória; não é Firebase, autorização, pagamento ou concorrência reais. Sem backend Java existente, migração, serviço/dependência nova, dado real ou mensagem externa. Firebase Emulator e concorrência seguem pendentes. Mesma branch fix/saldo-legado dependente do PR #1 aberto, fora da main; PR #2 independente preservado, sem merge/force-push.

## QA-REB-004 — Disponibilidade perde período no redesenho da agenda
Reconfirmado em 0d2440b: agenda captura dia/filtros, mas reconstrói availabilityForm nos horários de hoje e não restaura o período consultado. O novo teste Node do render real com DOM mínimo falha no código anterior, comparando horário consultado com padrão. Não é observação em Firebase real.

Correção: captura os dois horários e se a consulta foi submetida ou editada. Recria os controles por propriedade e recalcula o resultado submetido com a frota/reservas atuais, sem copiar tabela/ações antigas. Intervalo inválido conserva seu erro; período editado sem submit continua pedindo nova consulta, sem ações. Sair da agenda remove os controles; voltar reinicia horários de referência/consulta inicial. Não grava preferências nem reserva dados. Calendário diário e filtros da lista mantêm as regras existentes.

Aceitação: dois Selenium novos (39 previstos) cobrem pagamento rejeitado/confirmado com período, filtros/calendário preservados; reserva confirmada que torna a unidade indisponível no mesmo período; edição/erro/redesenho/recuperação e saída/retorno, com snapshots/estado/gravações completos. Um Node novo executa agenda e binder/render reais com DOM mínimo, conferindo nova reserva recebida, modo editado/inválido/inicial e imutabilidade. Os 37 Selenium/16 Node anteriores e suas asserções, cloud/fixtures/suporte/dependências permanecem. Sintaxe e 17/17 Node locais aprovados; resultado integral/logs no Actions/PR #3 antes de declarar aprovado.

Limites: estado observado e nova consulta não são reserva/trava; revalidação ao confirmar permanece necessária. Cloud em memória e datas ISO/eventos no Chrome, sem Firebase/autorização/pagamento/concorrência reais, calendário visual ou backend Java existente. Firebase Emulator e concorrência seguem pendentes. Sem migração, serviço/dependência nova, dado real ou mensagem externa. Mesma branch fix/saldo-legado, dependente do PR #1 aberto; PR #2 independente preservado, fora da main e sem merge/force-push. Reproduzir: cd qa && npm install && npm test; node --test qa/payments.test.cjs qa/availability.test.cjs na raiz.

## Filtrar locações por unidade de reboque
A lista de locações agora oferece Reboque / Todos os reboques, com as unidades da frota atual identificadas por nome/placa. Compara o identificador exato do registro, aceitando sua representação numérica/textual; não depende de correspondência parcial no nome. Combina com busca, situação e período, mantendo ordem e resumo financeiro da mesma consulta. Não altera disponibilidade/calendário ou grava dados para filtrar.

O redesenho da agenda e pagamento conservam a seleção válida junto aos filtros anteriores. Limpar filtros volta a Todos e mantém o foco na busca. Sair/voltar reinicia a consulta como os outros filtros. Registros de unidade fora da frota atual continuam em Todos, sem criar opção ou migrar snapshots.

Aceitação: dois Selenium novos, 41 previstos com os 39 anteriores intactos, cobrem interseção por unidade/situação/período/busca, vazio/resumo, limpeza/foco e zero escrita; erro de período/redesenho/pagamento rejeitado e confirmado preservam unidade, demais filtros, calendário e consulta por período. Comparam estado/snapshots/gravações completos e saldo somente da unidade escolhida. Um Node novo executa renderRegisteredRentals real com DOM mínimo e distingue IDs 2/12, combinando critérios e preservando dados. Total 18/18 Node aprovados localmente, sem mudar os 17 anteriores ou asserções. Suporte, cloud/fixtures, dependências e regras de domínio intactos; sintaxe aprovada. Conferir Selenium/Node integrais e logs no Actions/PR #3.

Limites: filtro local sobre estado observado, opções da frota atual; não é disponibilidade, reserva ou trava de unidade. Cloud em memória e datas ISO/eventos no Chrome, sem Firebase/autorização/pagamento/concorrência reais, calendário visual ou backend Java existente. Firebase Emulator e concorrência seguem pendentes. Sem migração, serviço/dependência nova, dado real ou mensagem externa. Mesma branch fix/saldo-legado dependente do PR #1 aberto; PR #2 independente preservado, fora da main e sem merge/force-push. Executar cd qa && npm install && npm test; node --test qa/payments.test.cjs qa/availability.test.cjs na raiz.

## QA-REB-005 — Calendários omitiam reservas por tipo de ID e painel fixava quatro unidades
Reconfirmado em 78159ac: grade diária, cartões do painel inicial e células semanais comparam r.fleet===f.id. O filtro da lista aceita a representação numérica/textual exata e as regras de conflito também reconhecem o vínculo, mas uma reserva com fleet="2" pode aparecer como disponível nos calendários da unidade 2. O painel semanal em uso fixa o denominador em 4.

Correção: calendário diário/semanal e cartões usam comparação exata da representação textual do ID, sem confundir 2 com 12. Denominadores/texto da frota usam state.fleet.length, incluindo zero; painel inicial conta no pátio por unidade da frota atual em vez de subtrair IDs de registros desconhecidos. Contagens de locações por status/financeiro mantêm as regras existentes; não migra IDs, altera reservas/pagamentos, cria unidade ou modifica as regras de conflito/preço.

Aceitação: dois Selenium novos, 43 previstos com os 41 anteriores intactos, preparam dados fictícios por save do adaptador existente e verificam reserva textual no painel semanal, detalhe, bloqueio diário e concordância com disponibilidade por período. Frota ampliada somente na fixture distingue unidade 12 de 1/2, total 5 e estado vazio 0; navegação/redesenho não grava e conserva estado/snapshots. Um Node adicional executa dashboard/weekCell reais com DOM mínimo em quatro combinações numérica/textual 2/12 e frota vazia, sem mutação. Suporte, cloud/sandbox, dependências e regras de domínio inalterados; conferir resultado/logs integrais no Actions/PR #3.

Limites: UI real no Chrome com cloud em memória; não é Firebase/autorização/pagamento/concorrência reais. Frota 5/vazia é fixture controlada, sem introduzir cadastro/remoção de unidades na aplicação; carregador de produção mantém sua reconciliação atual com a frota seed. Consultar continua sem reservar unidade/travar escritores; Firebase Emulator/concorrência e calendário visual nativo/outros navegadores seguem pendentes. Não amplia coerção de IDs além de igualdade textual exata nem é saneamento de dados legados. Sem backend Java existente, migração, serviço/dependência nova, dados reais ou mensagem externa. Branch fix/saldo-legado, PR #3 dependente do PR #1 aberto; PR #2 independente preservado, fora da main e sem merge/force-push. Executar cd qa && npm install && npm test; node --test qa/payments.test.cjs qa/availability.test.cjs na raiz.

## Filtro por saldo das locações
A consulta permite Saldo: Todos os saldos, Com saldo (não canceladas) e Sem saldo (não canceladas). Compara valor/pago em centavos, como o resumo existente; um centavo pendente permanece consultável. Canceladas não entram nas duas opções específicas. Não altera valores, histórico de pagamentos ou regras de recebimento e não é relatório de caixa.

Combina unidade, situação, busca e período; lista/contagens/resumo usam os mesmos resultados. Redesenho e pagamento preservam seleção e recalculam a consulta: liquidar saldo remove a locação de Com saldo, mantendo os demais filtros. Limpar filtros volta a Todos; sair/voltar reinicia como os critérios existentes. Não grava preferências ou movimentações ao consultar.

Aceitação: dois Selenium novos, 45 previstos, mantendo os 43 anteriores, cobrem centavo pendente, sem saldo, canceladas, interseções/resumo/vazio/limpeza/foco, pagamento rejeitado e confirmado, manutenção de calendário/disponibilidade e estado/snapshots/gravações completos. Um Node novo (20 previstos, 19 anteriores intactos) executa renderRegisteredRentals real com DOM mínimo, incluindo centavo, unidade/situação/período/busca e ausência de mutação. Suporte/cloud/fixtures/dependências e regras de domínio intactos. Conferir execução e logs integrais no Actions/PR #3.

Limites: consulta local de saldo conforme preço/pago observados, sem conciliação financeira ou inferir registros inválidos; resultados não cancelados com saldo não finito ficam fora das opções específicas. Chrome com cloud em memória, sem Firebase/autorização/pagamento/concorrência reais ou backend Java existente. Firebase Emulator, outros navegadores e concorrência seguem pendentes. Sem migração, dados reais, serviços/dependências novos ou mensagens externas. Branch fix/saldo-legado, dependente do PR #1 aberto; PR #2 independente preservado, fora da main e sem merge/force-push. Executar cd qa && npm install && npm test; node --test qa/payments.test.cjs qa/availability.test.cjs na raiz.

## QA-REB-006 — Clique e hashchange redesenhavam a mesma página duas vezes
Na primeira regressão do filtro de saldo, dois cenários anteriores falharam com StaleElementReferenceError após navegação. Inspeção/reprodução isolada do código real confirma: go muda page/hash e renderiza; onhashchange renderiza de novo mesmo quando a rota já é page. Isso substitui os controles recém-criados sem nova navegação.

Correção: hashchange só redesenha uma rota válida quando ela difere da página atual. go continua redesenhando uma vez, inclusive ao reabrir explicitamente a mesma página; hash externo e retorno de histórico continuam mudando a rota. Não adia UI, retenta ações Selenium ou altera asserções anteriores. Teste Node novo executa go/handler reais, reproduz duas renderizações antes e uma depois, verifica reabertura explícita, hash externo/retorno e rota inválida. Total previsto: 21 Node + 45 Selenium; os 43 Selenium anteriores e os dois do filtro ficam intactos. Sintaxe/21 Node locais aprovados; conferir nova execução/logs integrais no Actions/PR #3.

Limites: teste de navegação usa location mínimo com normalização # como o navegador, sem runtime Firebase; a regressão Selenium completa cobre navegação/controles existentes no Chrome. Não comprova histórico em todos os navegadores. Demais limites de cloud em memória/concorrência preservados. Mesma branch/PR, fora da main.


## Resumo da disponibilidade no período
Após consulta válida, Disponíveis/Indisponíveis/Total resumem toda a frota consultada. A mesma avaliação por unidade gera contagem, linhas, motivos e ações, mantendo sobreposição/bordas, atraso e exclusão de reservas concluídas/canceladas. Lista de locações registrada continua uma consulta independente. Frota vazia mostra totais zero e Nenhum reboque cadastrado para consultar, sem tabela/ações vazias. Não cria unidade ou reserva.

Editar o período ou enviar intervalo inválido remove o resumo anterior. Redesenho recompõe a consulta submetida com estado atual, inclusive após reserva confirmada; recuperação e frota restaurada recalculam totais. Não grava preferências/dados para consultar nem reserva/trava unidade; preparação/confirmação mantêm revalidação existente.

Aceitação: dois Selenium novos, 47 previstos com os 45 anteriores intactos. Conferem totais/linhas/ações para conflito/atraso/inativas/borda, independência dos filtros da lista, edição/invalidez/redesenho/recuperação, reserva real da UI em cloud fictício, frota vazia/restaurada e estado/gravações completos. Preparações de frota são saves explícitos do adaptador existente, contados separadamente. Um Node novo executa renderAvailability real/Rules, total 22 previstos com os 21 anteriores intactos, incluindo vazio/inválido/recuperação e imutabilidade. Cloud/sandbox/suporte/dependências e regras de domínio intactos. Conferir resultado/logs integrais no Actions/PR #3.

Limites: Chrome com cloud em memória, sem Firebase/SDK/regras/autorização/pagamentos/concorrência reais ou backend Java existente. Contagem é estado observado, não garantia de reserva futura ou exclusão mútua. Frota vazia/restaurada é fixture isolada, sem ampliar cadastro/remoção da frota na aplicação; calendário visual nativo/outros navegadores e Firebase Emulator permanecem pendentes. Sem dado real, envio externo, migração ou serviço/dependência nova. Branch fix/saldo-legado dependente do PR #1 aberto; PR #2 independente preservado, fora da main e sem merge/force-push. Executar cd qa && npm install && npm test; node --test qa/payments.test.cjs qa/availability.test.cjs na raiz.

## Exibir somente unidades disponíveis na consulta por período
A opção Somente disponíveis projeta apenas as linhas sem impedimento do período consultado. O resumo continua contando toda a frota, explicitado na ajuda. Desmarcar recompõe unidades/motivos anteriores na ordem da frota. Todas indisponíveis informa Nenhum reboque disponível, com orientação para desmarcar; frota vazia mantém Nenhum reboque cadastrado e totais zero. Não soma valores, cria reserva ou muda Rules.

A seleção permanece ao redesenhar a agenda, inclusive após reserva confirmada, e recalcula as linhas com estado atual. Sair/voltar reinicia desmarcada. Alternar antes da primeira consulta ou após editar horários não submete automaticamente nem recupera ações antigas; período inválido continua sem ações. Filtros da lista registrada/calendário são independentes. Preparar/cancelar não grava; confirmar continua revalidando disponibilidade.

Aceitação: dois Selenium novos (49 previstos), mantendo os 47 anteriores e suas asserções: teclado/atributos, totais completos versus linhas/ações, motivos ao desmarcar, filtros independentes, redesenho, período editado/inválido/recuperação e saída/retorno; preparar/cancelar/confirmar reserva pela UI, nenhuma disponível, frota vazia/restaurada e estado/snapshots/gravações completos. Reservas adicionais e alteração da frota são fixtures explícitas do adaptador existente e contadas separadamente. Um Node novo executa bind/render reais com DOM mínimo, total 23 (22 anteriores intactos), cobrindo seleção, consulta explícita, projeção, erro/recuperação/vazio e imutabilidade. Sintaxe e 23/23 Node locais aprovados; conferir resultado/logs integrais no Actions/PR #3.

Limites: Chrome com cloud em memória; não valida Firebase/SDK/autorização/pagamentos/concorrência reais ou backend Java existente. Seleção só da página, sem persistência em recarga; consulta não garante reserva futura/exclusão mútua. Preparação/confirmação conservam Rules/revalidação existentes. Firebase Emulator, calendário visual nativo e outros navegadores seguem pendentes. Sem dados reais, envio externo, migração ou serviço/dependência nova. Branch fix/saldo-legado, base qa/test-automation e dependente do PR #1 aberto; PR #2 independente preservado, fora da main e sem merge/force-push.


## Unidade exata na disponibilidade por período
Novo seletor Reboque na disponibilidade projeta uma unidade exata da frota carregada e combina Somente disponíveis. O resumo continua contando toda a frota; unidade indisponível filtrada informa estado próprio sem afirmar que toda a frota está ocupada. Rótulos nome/placa são texto literal. IDs numérico/textual são comparados pela representação textual exata, sem confundir 1 com 12.

Seleção acompanha redesenhos e reserva confirmada, junto de período e checkbox; sair/voltar reinicia em Todos. Se a unidade desaparecer da frota, retorna a Todos sem limpar os demais critérios. Alternar antes de consulta ou após editar período não submete automaticamente; intervalo inválido continua sem ações. Preparar/cancelar/confirmar conservam validações existentes, e resumo/lista de locações registradas continuam independentes. Nenhuma consulta grava ou garante uma reserva.

Aceitação: dois Selenium novos (51 previstos, 49 anteriores intactos) cobrem unidade 1/12 com nome literal, motivo/atraso/limites adjacentes, interseção/resumo/independência, edição/erro/recuperação/redesenho/saída-retorno, preparar/cancelar/confirmar e remoção/restauração de opção com estado/snapshots/escritas completos. Alterações da frota são fixtures explícitas do adaptador. Um Node novo do bind/render real com DOM mínimo leva total a 24 (23 anteriores intactos), conferindo identidade exata/projeção/erro/edição/restauração/fallback/imutabilidade. 24/24 Node locais e sintaxe app/specs aprovados. Suporte/cloud/fixtures gerais/dependências e Rules intactos; conferir Actions/logs no PR #3.

Limites: Chrome com cloud em memória, sem Firebase/SDK/regras/autorização/pagamentos/concorrência reais ou backend Java existente. Preferência só da página, sem persistência entre recargas ou exclusão mútua. Firebase Emulator, calendário visual nativo e outros navegadores seguem pendentes. Não cadastra/remove frota de produção, migra dados ou envia mensagens. Branch fix/saldo-legado, base qa/test-automation e dependente do PR #1 aberto; PR #2 independente preservado, fora da main e sem merge/force-push. Executar cd qa && npm install && npm test; node --test qa/payments.test.cjs qa/availability.test.cjs na raiz.


## Limpar filtros da disponibilidade por período — 14/12/2026
O botão Limpar filtros da disponibilidade remove somente unidade exata e Somente disponíveis, preservando os horários. Fica habilitado quando há filtro ativo; ao concluir, foca o seletor de unidade. Consulta já submetida recalcula linhas com totais da frota inteira. Antes de consultar ou depois de editar o período, limpar não submete nem recupera ações antigas; erro de período permanece até correção. Lista de locações registradas e calendário continuam independentes.

Seleção/estado do botão são recompostos ao redesenhar, inclusive após reserva confirmada. Preparar/cancelar/confirmar mantêm regras existentes. Não grava preferências/dados, reserva unidade ou altera domínio, persistência, preço/saldo ou contrato do cloud.

Aceitação: dois Selenium novos, 53 previstos com os 51 anteriores literalmente intactos: habilitação/teclado/foco, primeira consulta/projeção/independência, edição/erro/recuperação/redesenho e horários; preparar/cancelar/confirmar, frota vazia/restaurada e estado/snapshots/escritas completos. Fixtures da frota são alterações explícitas no adaptador já existente e contadas separadamente. Um Node novo do bind/render real com DOM mínimo leva total a 25, mantendo os 24 anteriores: limpeza/estado/periodo/erro/foco/imutabilidade. Sintaxe e 25/25 Node locais aprovados; a primeira cópia local estava sem weekly.js (24/25), completada com o arquivo original sem alterar aplicação/asserções para essa falta. Suporte/cloud/fixtures gerais/dependências/Rules intactos. Conferir integral/logs no Actions/PR #3.

Limites: Chrome com cloud em memória, sem Firebase/SDK/regras/autorização/pagamentos/concorrência reais ou backend Java existente. Consulta não garante reserva futura/exclusão mútua; preferência só nesta página. Firebase Emulator, calendário visual nativo e outros navegadores seguem pendentes. Sem dado real, envio externo, migração ou serviço/dependência nova. Branch fix/saldo-legado, base qa/test-automation dependente do PR #1 aberto; PR #2 independente preservado, fora da main, sem merge/force-push.


### 15/12/2026 — detalhe dos impedimentos de disponibilidade

A consulta passa a relacionar todas as locações que bloqueiam cada unidade conforme Rules, com situação e datas completas. Expandir e abrir/fechar o detalhe preserva registros, filtros e período; ações antigas revalidam o estado em memória. Cobertura: sobreposição múltipla, atraso, bordas, estados não impeditivos, filtros e intervalo inválido. Limite: consulta do estado recebido, sem bloqueio transacional multicliente; Firebase real não é exercitado no sandbox. Publicação em `fix/saldo-legado`, PR #3 para `qa/test-automation`; sem integração automática à main.


### 16/12/2026 — cliente nos impedimentos de disponibilidade

Cada impedimento identifica o cliente na própria lista, usando o nome do cadastro atual; se indisponível, usa o nome guardado na locação e, sem ambos, informa Cliente não encontrado. O texto é escapado, inclusive nomes com marcação HTML. Isso permite distinguir as locações antes de abrir seus detalhes, mantendo a regra de identificação da lista de locações registradas.

Aceitação: nome atual prevalece sobre snapshot; reserva sem cadastro usa snapshot; ausência de ambos não quebra consulta; nomes permanecem texto literal; filtros, horários, detalhe do cadastro existente e limites adjacentes continuam funcionando sem novas gravações. Um Node e um Selenium acrescentados; os 27 Node e 55 Selenium anteriores permanecem intactos. Sintaxe aprovada e 28/28 Node locais; resultado integral do Actions deve ser conferido no PR #3. Fixtures fictícias de cadastros ausentes são explícitas e contadas separadamente.

Limites: consulta em memória, Chrome com adaptador cloud isolado; sem Firebase/SDK/autorização ou concorrência reais. Não acrescenta backend Java, serviço, dependência, migração ou contato externo. A identificação é informativa; o fallback não reconstitui um cadastro ausente e não altera o comportamento do modal existente para esse cadastro. Branch fix/saldo-legado → qa/test-automation, PR #3 dependente do #1 ainda aberto, fora da main.


Validação inicial: Actions 49827676985 confirmou 28/28 Node e 55/56 Selenium. Os 55 cenários anteriores passaram; o novo esperava incorretamente o nome atual também no modal, cujo contrato existente prioriza o snapshot. Corrigida somente essa expectativa recém-adicionada para Nome anterior, com asserção exata no título do corpo do modal. As verificações válidas de nome atual na lista, fallback/escape, filtros, limites e ausência de gravação permanecem. Aplicação e todos os testes anteriores intactos nesta correção de teste; executar novamente a regressão integral. Lista e modal conservam suas prioridades distintas já existentes na lista de locações e no detalhe.


### 17/12/2026 — motivo de cada impedimento de disponibilidade

A lista exibe o motivo calculado para cada locação pelo mesmo conjunto de regras da consulta. O cenário Selenium combina uma devolução atrasada e uma sobreposição no mesmo reboque, muda o período para a borda adjacente e verifica que só o atraso permanece. A consulta preserva registros e gravações.


## Prioridade das devoluções na visão geral (18/12/2026)

O painel apresenta as locações em andamento pela devolução combinada mais próxima, seguindo a ordem do detalhamento “Em locação”. Assim, devoluções de datas e horários anteriores aparecem primeiro mesmo quando a reserva entrou depois. A consulta preserva a ordem dos registros armazenados.


## Ordenar locações registradas pela retirada (19/12/2026)

A ordem padrão de registro permanece disponível. As opções por retirada respeitam os filtros, conservam a ordem padrão em empates e deixam datas não interpretáveis no fim. A seleção é preservada ao redesenhar a agenda e volta ao padrão ao limpar filtros. A consulta não grava locações.


## Usar o dia da agenda na consulta de locações (23/12/2026)

O botão Usar dia da agenda preenche De/Até com o dia selecionado e aplica a interseção inclusiva já existente, mantendo busca, unidade, situação, saldo e ordenação. Sem dia, preserva a consulta anterior e orienta com foco na data da agenda. A disponibilidade por período permanece independente. A seleção é local à tela, sem gravação.

Aceitação: reservas que atravessam o dia e começam nele são incluídas; filtros combinados, redesenho, limpeza, resultado vazio e recuperação da data ausente preservam os registros. Dois cenários Selenium novos usam apenas fixtures existentes e cloud em memória; não validam Firebase real ou o calendário visual nativo. Executar regressão Node e Selenium no Actions/PR #3.


## Cliente ausente nos calendários e resumos (24/12/2026)

Reproduzido TypeError no painel semanal quando uma locação referencia cadastro ausente. Calendário diário, semana, devoluções e resumos passam a usar o fallback já existente: cadastro atual, nome guardado na locação, ou Cliente não encontrado. Nomes continuam escapados; consulta não reconstitui nem grava cadastros. O modal de detalhe mantém seu contrato anterior.

Regressão: novo teste Node executa renderizadores reais com DOM mínimo, verifica os três nomes, escape e imutabilidade. Dois testes existentes carregam também a dependência real de identificação, sem mudar suas asserções. Resultado local: 29/29 Node e sintaxe aprovada. Um cenário Selenium novo cobre painel, três resumos, agenda diária e navegação da semana com estado e gravações completos; total previsto 65, a confirmar nos logs do Actions. Fixture e cloud em memória; não exercita Firebase real, concorrência ou serviços externos. Branch fix/saldo-legado, PR #3 para qa/test-automation; fora da main.


## QA-REB-001 — Retirada com vínculo ausente lançava TypeError (25/12/2026)

O handler pickup acessava r.client mesmo sem a locação e c.id mesmo sem o cliente ao tentar abrir a conferência. Reproduzidos os dois TypeErrors com o handler real em isolamento. Agora recusa antes do formulário: locação ausente orienta reabrir a lista; cliente ausente orienta revisar o vínculo da reserva. Não cria/reconstitui cadastro, registra retirada, altera saldo ou grava dados. Reserva não ativa mantém a recusa anterior; cliente existente sem conferência continua no fluxo de documentos, e veículo ausente mantém a orientação existente.

Aceitação: um Node novo do handler real verifica os dois vínculos ausentes, status não reservado, conferência existente e veículo ausente sem mutação. 30/30 Node locais e sintaxe aprovados. Dois Selenium novos (67 previstos com os 65 anteriores intactos) usam fixtures explícitas para ausência de cliente e locação removida após abrir detalhe; conferem ausência de exceções, modal/estado/gravações preservados, checklist ao recuperar cadastro e consulta após fechar o detalhe antigo. Suporte, Rules, demais ações e dependências preservados. Conferir regressão integral e logs no Actions/PR #3.

Limites: Node com adaptadores mínimos e Chrome com cloud em memória; não valida Firebase/SDK, autorização, concorrência ou pagamentos reais. Guardas valem ao abrir a retirada; não oferecem transação multicliente nem reconstituem dados ausentes. Sem backend Java existente, dado/credencial real, migração ou envio externo. Branch fix/saldo-legado para qa/test-automation, dependente do PR #1 aberto; PR #2 independente preservado, fora da main.


## QA-REB-002 — Detalhe com locação ausente (26/12/2026)

O detalhe acessava r.client antes da guarda de existência e lançava TypeError em uma ação de lista antiga. A guarda agora ocorre antes de consultar o cliente e informa para atualizar a lista. Não recria registros, abre formulário ou grava dados.

Aceitação: um Selenium novo remove a locação da fixture mantendo a tabela antiga, clica Detalhes e verifica aviso, ausência de erro/modal/gravação; depois restaura explicitamente os dados, redesenha e abre o detalhe com as ações existentes. Estado completo e gravações são comparados. Os 67 cenários anteriores e 30 testes Node ficam intactos; 68 Selenium previstos. Sintaxe aprovada e sonda local reproduziu TypeError antes e recusa sem consultar cliente depois. Conferir Actions/logs no PR #3.

Limites: Chrome com cloud em memória, sem Firebase/SDK/autorização/concorrência ou pagamentos reais. Guarda ao abrir a ação, sem proteção transacional posterior. Sem backend Java, migração ou serviço externo. Branch fix/saldo-legado para qa/test-automation, PR #1 aberto e PR #2 independente preservados; fora da main.


## QA-REB-003 — Devolução com locação ausente (27/12/2026)

returnForm acessava status sem conferir a existência da locação, lançando TypeError numa ação de detalhe antigo. Agora recusa com aviso antes do formulário, sem reconstituir registro, alterar saldo ou gravar. Status existente diferente de Em locação mantém a recusa anterior.

Aceitação: um Selenium novo prepara locação ativa, mantém detalhe antigo após removê-la, verifica aviso/ausência de erro e estado completo intacto; restaura explicitamente os dados e abre formulário com adicional zero/checklist existente, sem concluir devolução. Os 68 Selenium e 30 Node anteriores permanecem; 69 Selenium previstos. Sintaxe e reprodução local do erro/recusa aprovadas; conferir Actions/logs no PR #3. Chrome/cloud em memória, sem Firebase/concorrência/pagamento real. Guarda só na abertura, sem proteção transacional posterior. Sem backend Java, migração ou serviço externo. Branch fix/saldo-legado para qa/test-automation, PR #1 aberto e PR #2 independente preservados; fora da main.


## QA-REB-004 — Cancelamento com locação ausente (28/12/2026)

cancelRental acessava status antes de conferir a existência do registro, lançando TypeError numa ação de detalhe antigo. A guarda agora informa para reabrir a lista antes de cancelar. Não recria a locação, abre formulário ou grava; status existente diferente de Reservada mantém a recusa anterior.

Aceitação: um Selenium novo remove explicitamente a locação após abrir o detalhe, verifica aviso, ausência de exceção/formulário e estado/gravações preservados; restaura a fixture e confirma que saldo recebido continua exigindo estorno antes do cancelamento. Os 69 Selenium e 30 Node anteriores ficam intactos; 70 Selenium previstos. Sintaxe e reprodução isolada antes/depois; conferir Actions e logs no PR #3.

Limites: Chrome com cloud em memória; sem Firebase/SDK/autorização/concorrência ou pagamento real. Guarda apenas ao abrir o cancelamento, sem proteção transacional posterior. Sem backend Java compatível, dado real, migração, dependência ou serviço externo. Branch fix/saldo-legado para qa/test-automation, dependente do PR #1 aberto; PR #2 independente preservado; fora da main.


## Filtrar locações pela modalidade registrada — 29/12/2026

A consulta oferece manhã, tarde, integral e Outra ou não informada. Filtra r.mode sem inferir modalidade por datas/horas, converter ou regravar valores legados. Combina busca, reboque, situação, saldo, período e ordenação; resumo considera somente o recorte. Valor é preservado nos redesenhos, inclusive após pagamento; Limpar filtros e sair/voltar da agenda retornam a Todas.

Aceitação: dois Selenium novos, 72 previstos com os 70 anteriores intactos, cobrem modalidades conhecidas/legada/ausente, resumo/ordem/interseção, intervalo inválido/recuperação, limpeza/foco/redesenho/navegação e ausência de gravações por consulta. Pagamento rejeitado mantém seleção/dados e confirmado reaplica a modalidade com saldo exato, uma gravação e outros registros intactos. Um Node novo executa o render real com DOM mínimo, levando o total previsto a 31 com os 30 anteriores preservados; confere modos/tipos legados, interseção e imutabilidade. Conferir regressão integral/logs no Actions/PR #3.

Limites: Chrome e cloud em memória, sem Firebase/SDK/autorização/concorrência/pagamentos reais ou backend Java existente. Sem migração, dado real, dependência ou serviço novo. Branch fix/saldo-legado para qa/test-automation, dependente do PR #1 aberto; PR #2 independente preservado; fora da main.


## 30/12/2026 — Pagamento/estorno com locação ausente

A ação de detalhe antigo retornava silenciosamente quando a locação não existia. Agora informa para reabrir a lista antes de pagar/estornar, sem abrir formulário, recriar ou gravar. Um Selenium novo confere ambos os caminhos e recuperação após restauração explícita da fixture com valores anteriores preservados. Os 72 Selenium e 31 Node anteriores permanecem; 73 Selenium previstos. Sintaxe e sonda do handler real com adaptadores mínimos aprovadas; conferir Actions/logs. Chrome/cloud em memória, sem Firebase/pagamento/concorrência reais, backend Java, dependência ou migração. Guarda somente na abertura, sem transação posterior. Branch fix/saldo-legado, PR #3 para qa/test-automation depende do #1 aberto; PR #2 independente preservado; fora da main.


## 31/12/2026 — Arquivamento com veículo ou cliente ausente

archiveVehicle lia v.archived sem conferir o resultado da busca; cadastro antigo com veículo removido ou cliente ausente lançava TypeError. A guarda avisa para reabrir o cadastro antes de arquivar/reativar. Não abre formulário, recria veículo ou grava dados. Veículo existente mantém o fluxo anterior.

Aceitação: um Selenium novo remove explicitamente veículo e depois cliente após abrir o cadastro, verifica aviso, ausência de exceção/formulário e estado/gravações completos intactos. Restaura a fixture e confirma arquivamento/reativação com uma gravação por ação, auditoria e histórico de locações/frota preservados. Os 73 Selenium e 31 Node anteriores ficam intactos; 74 Selenium previstos. Sonda real antes/depois e sintaxe; conferir Actions/logs no PR #3.

Limites: guarda na abertura, sem proteção transacional contra alterações posteriores. Chrome com cloud em memória e fixtures fictícias, sem Firebase/SDK/autorização/concorrência ou integração de pagamentos reais. Sem backend Java, migração, serviço/dependência nova ou envio externo. Branch fix/saldo-legado para qa/test-automation, dependente do PR #1 aberto; PR #2 independente preservado; fora da main.


## 01/01/2027 — Formulário com cliente ou veículo ausente

vehicleForm acessava c.name quando o cliente não existia e abria edição vazia para veículo removido (fallback para objeto vazio). Agora avisa para reabrir a lista/cadastro antes de cadastrar/editar. Não abre formulário, recria registros ou grava. Cadastro novo com cliente existente e edição existente mantêm fluxo anterior.

Aceitação: um Selenium novo remove explicitamente veículo e cliente após abrir cadastro, confere três recusas, ausência de erro/formulário e estado/escritas completos intactos; restaura a fixture e reabre edição com placa/modelo originais, sem gravar. Os 74 Selenium e 31 Node anteriores preservados; 75 Selenium previstos. Conferir Actions/logs no PR #3.

Guarda apenas na abertura, sem proteção transacional posterior. Chrome/cloud em memória, sem Firebase/SDK/autorização/concorrência ou pagamento reais, backend Java, migração, dependência ou envio externo. Branch fix/saldo-legado para qa/test-automation, dependente do #1 aberto; PR #2 independente preservado; fora da main.


## 02/01/2027 — Edição com cliente ausente

clientForm acessava c.name sem conferir a busca. O botão Editar dados de um cadastro antigo lançava TypeError se o cliente fosse removido. Agora informa para reabrir a lista antes de editar, preservando o detalhe aberto e sem recriar cliente ou gravar.

Aceitação: um Selenium novo remove explicitamente o cliente da fixture após abrir o cadastro, confere aviso, ausência de exceção/formulário e estado/gravações completos intactos; restaura a fixture e reabre a edição com nome e telefone originais, sem gravar. Os 75 Selenium e 31 Node anteriores ficam intactos; 76 Selenium previstos. Sonda do handler real reproduz a falha antes da correção; conferir CI e logs no PR #3.

Limites: guarda na abertura, sem proteção transacional posterior. Chrome/cloud em memória com dados fictícios, sem Firebase, SDK, autorização ou concorrência reais. Sem backend Java, migração, dependência ou envio externo. Branch fix/saldo-legado para qa/test-automation, dependente do #1 aberto; PR #2 independente preservado; fora da main.
