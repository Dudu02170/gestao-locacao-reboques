# Gestão de Locação de Reboques

Sistema web para uma locadora de reboques controlar **agenda, clientes, frota e recebimentos** em um só lugar. Desenvolvido como freelance para uma empresa real.

> Este repositório é uma versão de portfólio: o nome, a identidade visual e as credenciais do cliente foram removidos. Nenhum dado real está aqui.

## Funcionalidades

- **Visão geral:** retiradas e devoluções do dia, locações em andamento, atrasos e saldo a receber, com navegação por semana.
- **Agenda e locações:** reserva por reboque e por período (meio período ou integral), com bloqueio de conflito de horário e de reboque com devolução atrasada.
- **Disponibilidade por período:** consulta da frota por retirada/devolução desejadas, com conflitos de horário e devoluções atrasadas. Unidades disponíveis oferecem **Preparar reserva**, que revalida e copia unidade/horários para um rascunho. Informe o valor combinado e revise a modalidade antes de confirmar; consultar, abrir ou cancelar não grava uma reserva.
- **Locações registradas:** filtros combinados por situação e busca sem distinção de acentos/maiúsculas por cliente, reboque e placas; contagem, estado vazio e limpeza sem alterar reservas ou valores.
- **Período das locações registradas:** filtros De/Até inclusivos, pelas datas de retirada/devolução, incluindo locações que atravessam o intervalo. Combine com situação e busca; limites independentes, erro de período invertido e limpeza sem alterar dados.
- **Clientes:** cadastro com dois telefones, contato extra e endereço; vários veículos por cliente (placa no padrão antigo ou Mercosul); conferência da CNH com validade.
- **Retirada e devolução:** checklists obrigatórios (documentos, placa, engate, iluminação, pneus), registro do horário real e de adicionais combinados.
- **Recebimentos:** pagamentos parciais e estornos (Pix, dinheiro, cartão, transferência), com saldo calculado em centavos para evitar erro de arredondamento.
- **Frota:** reboques com valores de meio período e integral. Alterar um valor não muda as locações já registradas, porque cada locação guarda uma cópia (snapshot) do reboque e do veículo.
- **Usuários e permissões:** perfis **Atendimento** e **Administrador**; só administradores gerenciam acessos.
- **Auditoria:** cada alteração registra quem fez e quando.

## Arquitetura

```
index.html                 tela única (login + área de gestão)
domain.js                  regras de negócio puras (validações, pagamentos), sem dependência do Firebase
app.js / weekly.js         painel, agenda e visão semanal
management.js              clientes, veículos, frota, locações, retirada e devolução
documents.js               ficha do cliente, conferência e anexos
users.js                   gestão de usuários e perfis
cloud.js                   login, leitura e gravação no Firebase
firebase-config.example.js modelo de configuração
```

- **Front-end em JavaScript puro**, sem framework e sem etapa de build.
- **Firebase Authentication** para login e **Cloud Firestore** para os dados. O acesso depende do login e das regras de segurança do projeto.
- **Controle de concorrência:** cada gravação confere a revisão dos dados. Se outra pessoa salvou antes, o sistema recarrega e pede para repetir a alteração, em vez de sobrescrever.
- Mensagens de erro em português claro para falta de permissão, conflito e falta de conexão.

## Como rodar

1. Crie um projeto no [Firebase](https://console.firebase.google.com) com **Authentication (e-mail e senha)** e **Cloud Firestore**.
2. Copie `firebase-config.example.js` para `firebase-config.js` e preencha com os dados do seu app da Web.
3. Sirva a pasta com qualquer servidor estático:

```bash
npx serve .
# ou publique com: firebase deploy --only hosting
```

Sem o `firebase-config.js`, o sistema abre em modo "em preparação" e não grava nada.

## Tecnologias

JavaScript · HTML · CSS · Firebase Authentication · Cloud Firestore · Firebase Hosting

## Autor

**Eduardo Consul** · [LinkedIn](https://www.linkedin.com/in/eduardo-consul/) · [GitHub](https://github.com/Dudu02170)

Na agenda, o resumo das locações exibidas acompanha busca, situação e período: quantidade por situação e saldo pendente das não canceladas, incluindo concluídas. O saldo usa o valor integral de cada locação, sem rateio pelos dias consultados; não é um relatório de caixa.

Ao redesenhar a agenda após uma gravação, a consulta de locações mantém busca, situação e período, recalculando lista e resumo com os dados atuais. Limpar filtros continua removendo todos os critérios; sair da agenda e voltar reinicia a consulta. Os critérios não são gravados nem persistem entre recargas.

O calendário diário só exige confirmar uma devolução pendente como atraso quando o horário previsto já passou. Uma devolução ainda futura não bloqueia automaticamente os horários posteriores; sobreposições de reservas continuam impedidas. A consulta por período e a validação ao reservar mantêm suas regras existentes.

O dia consultado no calendário permanece ao redesenhar a agenda, inclusive após registrar um pagamento. Sair e voltar reinicia em hoje; a seleção não é gravada. Apagar a data remove os horários e pede um dia válido, sem oferecer reserva para uma data vazia. A disponibilidade por período continua sendo uma consulta independente.

A disponibilidade por período também mantém os horários ao redesenhar a agenda. Uma consulta já submetida é recalculada com os dados atuais, inclusive após pagamento ou nova reserva. Período editado sem consulta continua pedindo nova consulta; intervalo inválido conserva o erro. Sair da agenda e voltar reinicia os horários de referência. Nada disso grava a preferência ou reserva uma unidade.

A lista de **Locações registradas** permite filtrar por unidade exata da frota atual, combinando reboque, busca, situação e período. Contagens e saldo resumem somente os resultados encontrados. A seleção permanece nos redesenhos da agenda; Limpar filtros retorna a Todos os reboques. Consultar não reserva unidade nem altera registros.

Os calendários diário e semanal reconhecem a mesma unidade pelo ID numérico ou por sua representação textual exata, como a lista de locações. O total exibido no painel acompanha a frota carregada. Consultar não converte nem regrava IDs, não cria unidades e não substitui a revalidação de disponibilidade ao confirmar uma reserva.

Na lista de locações, o filtro **Saldo** permite consultar **Com saldo** ou **Sem saldo**, sempre excluindo canceladas dessas duas opções. Usa centavos e combina com unidade, situação, busca e período. Ao registrar um pagamento, mantém os filtros e recalcula lista/resumo; liquidar o valor retira a locação da consulta Com saldo. Consultar não grava dados nem realiza cobrança.

A consulta de disponibilidade por período mostra totais de unidades disponíveis e indisponíveis para a frota inteira, junto às linhas e ações. Período editado ou inválido remove os totais anteriores; nova consulta e redesenho os recalculam com o estado atual. Frota vazia informa que não há reboques cadastrados. Consultar não grava nem garante uma reserva futura; a confirmação continua revalidando disponibilidade.

Em Disponibilidade por período, marque **Somente disponíveis** para ver apenas as unidades sem impedimento. O resumo continua mostrando toda a frota; desmarque para conferir os motivos das indisponíveis. A seleção acompanha redesenhos/reserva confirmada e reinicia ao sair/voltar da agenda. Alterar o filtro não submete um período ainda não consultado ou editado, não grava dados e não garante uma reserva futura.

Em **Disponibilidade por período**, o seletor **Reboque na disponibilidade** consulta uma unidade exata e combina com Somente disponíveis. O resumo mantém o total da frota inteira. Seleção acompanha redesenhos/reservas e reinicia ao sair/voltar; unidade removida volta a Todos. Trocar o filtro não submete um período editado ou ainda não consultado. Nenhuma consulta grava dados ou substitui a revalidação ao confirmar reserva.

Em **Disponibilidade por período**, **Limpar filtros da disponibilidade** retorna a todas as unidades e desmarca Somente disponíveis, preservando horários e a consulta de locações registradas. Não submete um período editado ou ainda não consultado; período inválido continua pedindo correção. Ao concluir, o foco volta ao seletor de reboque. Limpar não grava nem reserva uma unidade.


### Impedimentos na consulta de disponibilidade

Cada unidade indisponível permite expandir as locações que impedem o período, com situação, retirada/devolução (incluindo ano) e acesso ao detalhe existente. A relação segue as mesmas regras de sobreposição e atraso da consulta. Abrir o detalhe revalida o impedimento; consultar e abrir/fechar não grava dados.


Em **Locações registradas**, o filtro **Modalidade** consulta manhã, tarde, integral ou outra/não informada a partir do valor registrado, sem inferir pelos horários. Combina os demais filtros e o resumo; permanece ao redesenhar após pagamento. Limpar filtros ou sair/voltar da agenda restaura Todas as modalidades. Consultar não altera reservas nem valores.
