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
