# Regressão de locações
JavaScript, Selenium, Chrome e Node.js 22+.
```sh
cd qa
npm install
npm test
```
39 cenários Selenium e 17 testes Node previstos: bloqueio sem configuração Firebase (cloud.js real), busca por placa, contatos duplicados, reserva com snapshots, limites e sobreposição de intervalos, pagamento, limite de saldo, falha de persistência, estorno antes do cancelamento, reconciliação da trilha financeira e disponibilidade por período (limites, erro/recuperação, atraso e estados inativos).
Nas rotas normais, o servidor substitui apenas cloud.js por persistência em memória com cliente/veículo/reserva fictícios; app.js, domain.js, management.js e telas são reais. Não modifica arquivos da aplicação.
O modo ?qaMode=locked usa o cloud.js original sem configuração Firebase. Nenhum dado real é usado.
Limites: a sessão do cenário simulado não testa autenticação/autorização do Firebase nem concorrência real ou upload. Testes de integração desses serviços ficam para um ambiente Firebase Emulator.
JUnit e evidências nas falhas em reports/. CI automática em PR.

## Regressão de pagamentos
`node --test qa/payments.test.cjs` a partir da raiz executa sete testes da regra real de `domain.js`, sem navegador ou Firebase. Cobre histórico ausente/nulo/vazio, saldo zero, recebimentos e estornos sucessivos, preservação da trilha detalhada e rejeições sem alterar dados.

QA-REB-001: no primeiro movimento de um saldo legado com histórico vazio, a regra registra o saldo anterior uma vez, sem inventar data ou autor, e então acrescenta o recebimento/estorno solicitado. Não reescreve um histórico já detalhado.

No CI, as regras e o Selenium são executados em etapas distintas. Relatórios em `reports/payments.xml` e `reports/results.xml`; a aprovação local de regras não substitui a validação de interface.

## Regressão de disponibilidade
`node --test qa/payments.test.cjs qa/availability.test.cjs` executa 13 testes de regras reais: sete financeiros existentes e seis da consulta/validação compartilhada. Abrange limites adjacentes, sobreposição de um minuto, intervalo envolvente, estados inativos, outro reboque, atraso real com relógio fixo, períodos inválidos, exclusão da própria reserva em edição, preço e imutabilidade. CI executa ambos em `reports/payments.xml` e 29 cenários Selenium em `reports/results.xml`.

## Filtros de locações
Três cenários novos verificam os quatro estados, abertura dos detalhes, busca normalizada por cliente/reboque/placas, combinação de filtros, resultado vazio e limpeza. Cada cenário compara estado em memória, persistido e chamadas de gravação. Dados extras somente em `?qaRentals=filters`; fixture padrão preservada. Filtros reiniciam ao sair da agenda; redesenhos da própria agenda mantêm a consulta.

## Período das locações registradas
Três regressões novas (26 Selenium no total): bordas/travessia/limites independentes/resultado vazio; combinação com situação/busca e limpeza; inversão sem resultado obsoleto e recuperação. Cada cenário compara memória, persistência e gravações. Fixture explícita ?qaRentals=periods, mantendo os modos anteriores e dependências. Controles ISO no DOM + input, sem validar calendário visual ou fuso diferente; 13 regras Node existentes permanecem. Consulta não altera dados nem valida Firebase real. Critérios/limites em KNOWN_ISSUES.md.

## Resumo do resultado da consulta
Três cenários adicionais (29 Selenium + 13 regras Node) verificam quantidades por estado e saldo não cancelado do conjunto filtrado, incluindo vazio/limpeza, datas inválidas sem totais obsoletos e pagamento fracionário com falha/retry. Os 26 anteriores, fixtures e adaptador existentes permanecem. Consulta sem escrita e preservação integral de estado são conferidas; pagamento é simulado em cloud.js, sem serviço financeiro/Firebase real. Critérios/limites em KNOWN_ISSUES.md; evidências no PR #3/Actions.

## Consulta mantida no redesenho
Total vigente: 31 Selenium e 13 regras Node. Dois cenários novos cobrem pagamento com rejeição/recuperação e saldo do conjunto filtrado preservado; redesenho com período inválido, limpeza e saída/retorno da agenda. Comparam filtros, lista, resumo, estado integral e gravações. Os 29 anteriores e fixtures/adaptador/suporte/dependências permanecem intactos. Cloud em memória não valida Firebase/pagamento/concorrência reais; critérios em KNOWN_ISSUES.md e evidências no Actions/PR #3.

## Preparar reserva pelo resultado da disponibilidade
Ação copia unidade/período exatos para o formulário existente após revalidar disponibilidade. Valor começa vazio para preenchimento explícito; modalidade mantém referência inicial existente e deve ser revisada. Não cria reserva/pagamento ao consultar ou abrir; cancelar não grava. Dois Selenium novos cobrem cancelamento/valor obrigatório, falha/retry e snapshots; conflito recebido antes da abertura e antes da confirmação. Um Node executa a ação real com DOM mínimo. Total previsto: 35 Selenium + 15 Node, mantendo os 33/14 anteriores sem alterar asserções, fixtures, cloud, suporte ou dependências. Dados/estado do conflito são preparados no adaptador, não Firebase/concorrência reais. Critérios/limites em KNOWN_ISSUES.md; resultado integral/logs no Actions/PR #3.

## Dia do calendário preservado e consulta vazia (QA-REB-003)
37 Selenium e 16 Node previstos: dois cenários de UI e um de render real isolado acrescentados, mantendo 35 Selenium/15 Node anteriores. Conferem dia mantido após redesenho/pagamento, filtros/saldo/dados preservados, reinício ao sair, data apagada sem ações e recuperação, sem afetar consulta por período. Fixtures, cloud em memória, suporte/dependências e asserções intactos. Não valida Firebase/pagamento/concorrência reais ou calendário visual. Critérios/limites em KNOWN_ISSUES.md; resultado e logs no Actions/PR #3.

## Consulta de disponibilidade mantida no redesenho (QA-REB-004)
39 Selenium + 17 Node previstos: dois cenários de UI e um de agenda/bind/render reais com DOM mínimo, mantendo os 37 Selenium/16 Node anteriores. Cobrem período consultado após pagamento rejeitado/confirmado e nova reserva (resultado recalculado, sem ação disponível antiga), filtros/calendário independentes, período editado/inválido, recuperação e reinício ao sair. Conferem estado/snapshots/gravações; cloud, suporte, fixtures e dependências intactos. Teste Node novo falha no app anterior pelo reset dos horários; 17/17 Node passam localmente com a correção. Selenium/logs integrais no Actions/PR #3 antes de declarar aprovado. Não valida Firebase/pagamento/concorrência real ou calendário visual.

## Filtro exato por unidade
41 Selenium previstos (dois novos, 39 anteriores intactos) e 18 Node (um novo): unidade exata por ID, interseção com busca/situação/período, resumo/vazio/limpeza/foco, persistência da seleção no redesenho/pagamento e dados completos preservados. Opções vêm da frota atual; consulta não grava. 18/18 Node locais e sintaxe aprovados; conferir execução integral/logs no Actions/PR #3. Cloud/fixtures/suporte/dependências inalterados. Não é teste de Firebase ou pagamentos reais. Critérios/limites em KNOWN_ISSUES.md.

## Identificação consistente da unidade e tamanho da frota (QA-REB-005)
Dois Selenium novos, 43 previstos mantendo os 41 anteriores, cobrem IDs textuais nas agendas semanal/diária, detalhe e disponibilidade por período, total real e frota vazia sem gravações de consulta. A preparação explícita usa o save do cloud em memória existente, sem alterar o sandbox. Um Node novo executa dashboard/weekCell reais com DOM mínimo para IDs 2/12 numéricos/textuais e frota vazia, preservando estado. Regras de domínio, dependências e asserções anteriores intactas. Critérios/limites em KNOWN_ISSUES.md; logs e resultado integral no Actions/PR #3.

## Filtro por saldo
Dois Selenium novos (45 previstos, 43 anteriores intactos) verificam centavo pendente/sem saldo, exclusão de canceladas, interseções/resumo/limpeza e pagamento rejeitado/confirmado com consulta mantida e recalculada. Um Node novo (20 previstos) executa a renderização real sem mutar estado. Suporte, cloud em memória, fixtures, dependências e domínio intactos. Não é integração financeira/Firebase real; critérios e limites em KNOWN_ISSUES.md. Conferir logs/resultados no Actions/PR #3.

## Redesenho único por navegação (QA-REB-006)
A primeira execução passou 20 Node e 43/45 Selenium; dois cenários anteriores sofreram elemento obsoleto. go e hashchange redesenhavam a mesma página em sequência. O handler agora ignora a rota já exibida, mantendo navegação externa/retorno e reabertura explícita. Um Node novo comprova duas renderizações antes e uma depois. 21 Node locais aprovados; 45 Selenium intactos aguardam regressão integral no Actions/PR #3. Asserções/suporte anteriores preservados.


## Resumo da disponibilidade no período
Após consulta válida, Disponíveis/Indisponíveis/Total resumem toda a frota consultada. A mesma avaliação por unidade gera contagem, linhas, motivos e ações, mantendo sobreposição/bordas, atraso e exclusão de reservas concluídas/canceladas. Lista de locações registrada continua uma consulta independente. Frota vazia mostra totais zero e Nenhum reboque cadastrado para consultar, sem tabela/ações vazias. Não cria unidade ou reserva.

Editar o período ou enviar intervalo inválido remove o resumo anterior. Redesenho recompõe a consulta submetida com estado atual, inclusive após reserva confirmada; recuperação e frota restaurada recalculam totais. Não grava preferências/dados para consultar nem reserva/trava unidade; preparação/confirmação mantêm revalidação existente.

Aceitação: dois Selenium novos, 47 previstos com os 45 anteriores intactos. Conferem totais/linhas/ações para conflito/atraso/inativas/borda, independência dos filtros da lista, edição/invalidez/redesenho/recuperação, reserva real da UI em cloud fictício, frota vazia/restaurada e estado/gravações completos. Preparações de frota são saves explícitos do adaptador existente, contados separadamente. Um Node novo executa renderAvailability real/Rules, total 22 previstos com os 21 anteriores intactos, incluindo vazio/inválido/recuperação e imutabilidade. Cloud/sandbox/suporte/dependências e regras de domínio intactos. Conferir resultado/logs integrais no Actions/PR #3.

Limites: Chrome com cloud em memória, sem Firebase/SDK/regras/autorização/pagamentos/concorrência reais ou backend Java existente. Contagem é estado observado, não garantia de reserva futura ou exclusão mútua. Frota vazia/restaurada é fixture isolada, sem ampliar cadastro/remoção da frota na aplicação; calendário visual nativo/outros navegadores e Firebase Emulator permanecem pendentes. Sem dado real, envio externo, migração ou serviço/dependência nova. Branch fix/saldo-legado dependente do PR #1 aberto; PR #2 independente preservado, fora da main e sem merge/force-push. Executar cd qa && npm install && npm test; node --test qa/payments.test.cjs qa/availability.test.cjs na raiz.

## Somente disponíveis na consulta por período
Dois Selenium novos (49 previstos) e um Node novo (23 no total) mantêm todos os anteriores: projeção das linhas sem reduzir totais, teclado, motivos/nenhuma disponível/frota vazia, seleção em redesenho/reserva, consulta editada/inválida, independência e estado/gravações completos. Seleção fora do formulário não submete nem valida horários automaticamente. UI/reserva em cloud fictício; frota e reservas adicionais são fixtures explícitas, sem integração real. Sintaxe e 23/23 Node locais aprovados; conferir Actions/logs no PR #3. Cloud/suporte/dependências e Rules intactos; critérios/limites em KNOWN_ISSUES.md.


## Unidade exata na disponibilidade
Dois Selenium novos (51 previstos, 49 anteriores intactos) verificam nome/placa literal e unidade 1/12, interseção com Somente disponíveis e resumo global, consulta independente, edição/erro/recuperação, redraw/saída-retorno, reserva e unidade removida/restaurada com dados completos e escritas separadas da fixture. Um Node novo de bind/render reais (24 no total) valida projeção/identidade/fallback/erro/imutabilidade. 24/24 Node locais e sintaxe aprovados; conferir regressão integral/logs no Actions/PR #3. Cloud/suporte/adaptadores/dependências/Rules intactos; sem Firebase/autorização/pagamento/concorrência reais ou Java/backend. Critérios e limites em KNOWN_ISSUES.md.


## Limpar filtros da disponibilidade por período — 14/12/2026
O botão Limpar filtros da disponibilidade remove somente unidade exata e Somente disponíveis, preservando os horários. Fica habilitado quando há filtro ativo; ao concluir, foca o seletor de unidade. Consulta já submetida recalcula linhas com totais da frota inteira. Antes de consultar ou depois de editar o período, limpar não submete nem recupera ações antigas; erro de período permanece até correção. Lista de locações registradas e calendário continuam independentes.

Seleção/estado do botão são recompostos ao redesenhar, inclusive após reserva confirmada. Preparar/cancelar/confirmar mantêm regras existentes. Não grava preferências/dados, reserva unidade ou altera domínio, persistência, preço/saldo ou contrato do cloud.

Aceitação: dois Selenium novos, 53 previstos com os 51 anteriores literalmente intactos: habilitação/teclado/foco, primeira consulta/projeção/independência, edição/erro/recuperação/redesenho e horários; preparar/cancelar/confirmar, frota vazia/restaurada e estado/snapshots/escritas completos. Fixtures da frota são alterações explícitas no adaptador já existente e contadas separadamente. Um Node novo do bind/render real com DOM mínimo leva total a 25, mantendo os 24 anteriores: limpeza/estado/periodo/erro/foco/imutabilidade. Sintaxe e 25/25 Node locais aprovados; a primeira cópia local estava sem weekly.js (24/25), completada com o arquivo original sem alterar aplicação/asserções para essa falta. Suporte/cloud/fixtures gerais/dependências/Rules intactos. Conferir integral/logs no Actions/PR #3.

Limites: Chrome com cloud em memória, sem Firebase/SDK/regras/autorização/pagamentos/concorrência reais ou backend Java existente. Consulta não garante reserva futura/exclusão mútua; preferência só nesta página. Firebase Emulator, calendário visual nativo e outros navegadores seguem pendentes. Sem dado real, envio externo, migração ou serviço/dependência nova. Branch fix/saldo-legado, base qa/test-automation dependente do PR #1 aberto; PR #2 independente preservado, fora da main, sem merge/force-push.


### Impedimentos na disponibilidade — 15/12/2026

Aceitação: listar todas as locações impeditivas da unidade; excluir canceladas, concluídas e bordas adjacentes; incluir devolução atrasada segundo Rules; exibir ano/horários e abrir o detalhe correto; preservar período, filtros e estado ao abrir/fechar. Ação antiga deve revalidar antes de abrir.

Regressão acrescentada: 2 testes Node e 2 cenários Selenium. Um teste Node existente passa a carregar também os novos auxiliares; suas asserções foram preservadas. O sandbox usa dados fictícios e persistência em memória; não valida Firebase real, concorrência entre clientes ou backend Java. A mutação explícita de fixture é separada das verificações de ausência de gravação da consulta.
