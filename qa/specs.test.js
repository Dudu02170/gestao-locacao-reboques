import { scenario, assert } from './support.js';
async function open(p){await p.open();await p.waitText('#cloud-status','Sandbox QA');}
async function dates(p,start,end){
 await p.driver.executeScript(`for(const [name,value] of Object.entries(arguments[0])){const e=document.querySelector('#rf [name="'+name+'"]');e.value=value;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}`,{start,end});
}
async function detail(p){
 await p.click('button[onclick="openSummary(\'saldo\')"]');
 await p.click('button[onclick="summaryDetail(100,\'saldo\')"]');
}
scenario('sem configuracao Firebase mantem acesso bloqueado',async p=>{
 await p.open('/?qaMode=locked');await p.waitText('#access-note','Falta conectar o projeto Firebase');
 assert.equal(await p.driver.executeScript("return document.body.classList.contains('locked')"),true);
});
scenario('busca encontra cliente por placa',async p=>{
 await open(p);await p.click('[data-page="clientes"]');await p.fill('#search','DEF1G23');
 await p.waitText('#clientList','Cliente QA');
 await p.fill('#search','inexistente');await p.waitText('#clientList','Nenhum cliente encontrado.');
});
scenario('cadastro rejeita telefones iguais',async p=>{
 await open(p);await p.click('[data-page="clientes"]');await p.click('button[onclick="clientForm()"]');
 for(const [name,value]of Object.entries({name:'Outro QA',phone:'51911112222',extra:'51911112222',contact:'Contato QA',address:'Rua QA'})) await p.fill('#cf [name="'+name+'"]',value);
 await p.click('#cf button.primary');await p.waitText('#formError','telefone extra deve ser diferente');
 assert.equal(await p.driver.executeScript('return window.__qaSaves.length'),0);
});
scenario('nova reserva grava veiculo e reboque do cliente',async p=>{
 await open(p);await p.click('#newRental');await p.element('#rf');
 await dates(p,'2099-01-11T07:00','2099-01-11T13:00');
 await p.click('#rf button.primary');
 await p.driver.wait(async()=>await p.driver.executeScript('return window.__qaSaves.length===1'),10000);
 const s=await p.driver.executeScript('return window.__qaState()');
 assert.equal(s.rentals.length,2);assert.equal(s.rentals[1].status,'Reservada');
 assert.equal(s.rentals[1].vehicleSnapshot.plate,'DEF1G23');assert.equal(s.rentals[1].trailerSnapshot.plate,'ABC1D23');
});
scenario('reserva sobreposta e bloqueada sem gravar',async p=>{
 await open(p);await p.click('#newRental');await p.element('#rf');
 await dates(p,'2099-01-10T08:00','2099-01-10T12:00');
 await p.click('#rf button.primary');await p.waitText('#formError','já está reservado');
 assert.equal(await p.driver.executeScript('return window.__qaSaves.length'),0);
});
scenario('pagamento atualiza saldo e trilha financeira',async p=>{
 await open(p);await detail(p);await p.click('button[onclick="payment(100)"]');
 await p.fill('#pay [name="amount"]',10);await p.click('#pay button.primary');
 await p.driver.wait(async()=>await p.driver.executeScript('return window.__qaSaves.length===1'),10000);
 const s=await p.driver.executeScript('return window.__qaState()');
 assert.equal(s.rentals[0].paid,30);assert.equal(s.rentals[0].payments.at(-1).amount,10);
 assert.equal(s.rentals[0].payments.at(-1).method,'Pix');
});
scenario('pagamento acima do saldo e impedido pelo formulario',async p=>{
 await open(p);await detail(p);await p.click('button[onclick="payment(100)"]');
 await p.fill('#pay [name="amount"]',71);await p.click('#pay button.primary');
 assert.equal(await p.driver.executeScript('return document.querySelector("#pay").checkValidity()'),false);
 assert.equal(await p.driver.executeScript('return window.__qaSaves.length'),0);
});
scenario('erro ao salvar mantem valores persistidos',async p=>{
 await open(p);await p.click('[data-page="frota"]');await p.click('button[onclick="fleetForm(1)"]');
 await p.fill('#ff [name="half"]',70);await p.driver.executeScript('window.__qaFailNext=true');
 await p.click('#ff button.primary');await p.waitText('#formError','Falha simulada');
 const s=await p.driver.executeScript('return window.__qaState()');
 assert.equal(s.fleet[0].half,50);assert.equal(await p.driver.executeScript('return window.__qaSaves.length'),0);
});

const adjacentReservations=[
 ['devolucao coincide com a proxima retirada','2099-01-10T06:00','2099-01-10T07:00'],
 ['retirada coincide com a devolucao anterior','2099-01-10T13:00','2099-01-10T14:00']
];
for(const [name,start,end] of adjacentReservations){
 scenario(name+' permite reserva sem alterar a anterior',async p=>{
  await open(p);
  const original=await p.driver.executeScript('return window.__qaState().rentals[0]');
  await p.click('#newRental');await p.element('#rf');await dates(p,start,end);
  await p.click('#rf button.primary');
  await p.driver.wait(async()=>await p.driver.executeScript('return window.__qaSaves.length===1'),10000);
  const saved=await p.driver.executeScript('return window.__qaState()');
  assert.equal(saved.rentals.length,2);
  assert.deepEqual(saved.rentals[0],original,'reserva anterior deve ser preservada');
  assert.equal(saved.rentals[1].start,start);assert.equal(saved.rentals[1].end,end);
  assert.equal(saved.rentals[1].fleet,original.fleet);
  assert.equal(saved.rentals[1].status,'Reservada');
 });
}
const rejectedIntervals=[
 ['sobreposicao de um minuto na retirada','2099-01-10T06:00','2099-01-10T07:01','já está reservado'],
 ['sobreposicao de um minuto na devolucao','2099-01-10T12:59','2099-01-10T14:00','já está reservado'],
 ['intervalo engloba reserva existente','2099-01-10T06:00','2099-01-10T14:00','já está reservado'],
 ['devolucao igual a retirada','2099-01-11T07:00','2099-01-11T07:00','posterior à retirada'],
 ['devolucao anterior a retirada','2099-01-11T13:00','2099-01-11T07:00','posterior à retirada']
];
for(const [name,start,end,error] of rejectedIntervals){
 scenario(name+' rejeita sem persistir',async p=>{
  await open(p);
  const original=await p.driver.executeScript('return window.__qaState()');
  await p.click('#newRental');await p.element('#rf');await dates(p,start,end);
  await p.click('#rf button.primary');await p.waitText('#formError',error);
  assert.equal(await p.driver.executeScript('return window.__qaSaves.length'),0);
  assert.deepEqual(await p.driver.executeScript('return window.__qaState()'),original,
   'tentativa rejeitada deve preservar o estado persistido');
  assert.equal(await (await p.element('#rf [name="start"]')).getAttribute('value'),start);
  assert.equal(await (await p.element('#rf [name="end"]')).getAttribute('value'),end);
 });
}

scenario('reserva paga exige estorno antes de cancelar e preserva trilha financeira',async p=>{
 await open(p);const original=await p.driver.executeScript('return window.__qaState()');
 await detail(p);await p.click('button[onclick="cancelRental(100)"]');
 await p.waitText('#modal','Registre a devolução desse valor antes de cancelar');
 assert.equal(await p.driver.executeScript('return window.__qaSaves.length'),0);
 assert.deepEqual(await p.driver.executeScript('return window.__qaState()'),original);
 await p.click('button[onclick="payment(100,true)"]');
 await p.fill('#pay [name="amount"]',20);await p.fill('#pay [name="note"]','Estorno fictício QA');
 await p.click('#pay input[type="checkbox"]');await p.click('#pay button.primary');
 await p.driver.wait(()=>p.driver.executeScript('return window.__qaSaves.length===1'),10000);
 const refunded=await p.driver.executeScript('return window.__qaState().rentals[0]');
 assert.equal(refunded.paid,0);assert.equal(refunded.status,'Reservada');
 assert.equal(refunded.price,original.rentals[0].price);
 assert.equal(refunded.payments.at(-1).note,'Estorno fictício QA');
 assert.equal(refunded.payments.at(-1).method,'Pix');
 await p.click('button[onclick="cancelRental(100)"]');
 await p.fill('#cancelForm [name="reason"]','Cancelamento fictício QA');
 await p.click('#cancelForm button.primary');
 await p.driver.wait(()=>p.driver.executeScript('return window.__qaSaves.length===2'),10000);
 const cancelled=await p.driver.executeScript('return window.__qaState()');
 assert.equal(cancelled.rentals.length,1,'cancelamento mantém o histórico da reserva');
 assert.equal(cancelled.rentals[0].status,'Cancelada');
 assert.equal(cancelled.rentals[0].cancelReason,'Cancelamento fictício QA');
 assert.equal(cancelled.rentals[0].paid,0);
 assert.deepEqual(cancelled.rentals[0].payments,refunded.payments);
 assert.deepEqual(cancelled.clients,original.clients);assert.deepEqual(cancelled.fleet,original.fleet);
 // Reconcile only after validating cancellation, so this defect does not block the lifecycle checks.
 const ledger=cancelled.rentals[0].payments.reduce((sum,payment)=>
  sum+(payment.kind==='estorno'?-payment.amount:payment.amount),0);
 assert.equal(ledger,cancelled.rentals[0].paid,
  'QA-REB-001: a soma líquida da trilha deve reconciliar com o saldo recebido após cancelar');
 assert.deepEqual(refunded.payments.map(x=>[x.kind,x.amount]),[['saldo-anterior',20],['estorno',20]]);
});
scenario('estorno superior ao recebido bloqueia formulario sem gravar',async p=>{
 await open(p);const original=await p.driver.executeScript('return window.__qaState()');
 await detail(p);await p.click('button[onclick="payment(100,true)"]');
 await p.fill('#pay [name="amount"]',21);await p.fill('#pay [name="note"]','Tentativa fictícia QA');
 await p.click('#pay input[type="checkbox"]');await p.click('#pay button.primary');
 assert.equal(await p.driver.executeScript('return document.querySelector("#pay [name=amount]").validity.rangeOverflow'),true);
 assert.equal(await p.driver.executeScript('return document.querySelector("#pay").checkValidity()'),false);
 assert.equal(await p.driver.executeScript('return window.__qaSaves.length'),0);
 assert.deepEqual(await p.driver.executeScript('return window.__qaState()'),original,
  'estorno rejeitado não deve mudar saldo nem pagamentos');
});

async function availability(p,start,end){
 await p.driver.executeScript(`for(const [name,value] of Object.entries(arguments[0])){
  const input=document.querySelector('#availabilityForm [name="'+name+'"]');input.value=value;
  input.dispatchEvent(new Event('input',{bubbles:true}));
 }`,{start,end});
 await p.click('#availabilityForm button[type="submit"]');
}
async function availabilityState(p){
 return p.driver.executeScript('return {saved:window.__qaState(),memory:state,saves:window.__qaSaves}');
}
async function availabilityStatuses(p){
 return p.driver.executeScript(`return [...document.querySelectorAll('#availabilityResults tbody tr')].map(r=>r.cells[1].textContent)`);
}
scenario('consulta de disponibilidade combina intervalo e frota sem gravar reservas',async p=>{
 await open(p);await p.click('[data-page="agenda"]');const before=await availabilityState(p);
 await availability(p,'2099-01-10T08:00','2099-01-10T12:00');
 assert.deepEqual(await availabilityStatuses(p),['Indisponível','Disponível','Disponível','Disponível']);
 await p.waitText('#availabilityResults','ABC1D23');await p.waitText('#availabilityResults','já está reservado');
 await availability(p,'2099-01-10T13:00','2099-01-10T14:00');
 assert.deepEqual(await availabilityStatuses(p),Array(4).fill('Disponível'));
 await availability(p,'2099-01-10T12:59','2099-01-10T14:00');
 assert.deepEqual(await availabilityStatuses(p),['Indisponível','Disponível','Disponível','Disponível']);
 assert.deepEqual(await availabilityState(p),before,'consultar nao altera memoria nem persistencia');
});
scenario('alterar periodo remove resultado antigo e consulta invalida permite recuperar',async p=>{
 await open(p);await p.click('[data-page="agenda"]');const before=await availabilityState(p);
 await availability(p,'2099-01-10T13:00','2099-01-10T14:00');assert.equal((await availabilityStatuses(p)).length,4);
 // Controles de data usam ISO + input, como os cenários existentes, sem depender do calendário regional.
 await p.driver.executeScript(`const input=document.querySelector('#availabilityForm [name="start"]');input.value='2098-01-01T07:00';input.dispatchEvent(new Event('input',{bubbles:true}));`);
 await p.waitText('#availabilityResults','Período alterado');assert.deepEqual(await availabilityStatuses(p),[]);
 for(const [start,end] of [['2099-01-10T14:00','2099-01-10T13:00'],['2099-01-10T13:00','2099-01-10T13:00'],['','2099-01-10T13:00']]){
  await availability(p,start,end);await p.waitText('#availabilityResults [role="alert"]','posterior à retirada');
  assert.deepEqual(await availabilityStatuses(p),[]);
 }
 await availability(p,'2099-01-11T07:00','2099-01-11T13:00');assert.deepEqual(await availabilityStatuses(p),Array(4).fill('Disponível'));
 assert.deepEqual(await availabilityState(p),before);
});
scenario('consulta bloqueia devolucao atrasada e ignora concluidas e canceladas',async p=>{
 await p.open('/?qaAvailability=states');await p.waitText('#cloud-status','Sandbox QA');
 await p.click('[data-page="agenda"]');const before=await availabilityState(p);
 await availability(p,'2099-01-10T08:00','2099-01-10T12:00');
 assert.deepEqual(await availabilityStatuses(p),['Indisponível','Indisponível','Disponível','Disponível']);
 await p.waitText('#availabilityResults','Confirme a devolução atrasada');
 assert.deepEqual(await availabilityState(p),before);
});

async function openRentalFilters(p){
 await p.open('/?qaRentals=filters');await p.waitText('#cloud-status','Sandbox QA');
 await p.click('[data-page="agenda"]');
}
async function rentalIds(p){
 return p.driver.executeScript(`return [...document.querySelectorAll('#registeredRentals [data-rental-id]')].map(r=>Number(r.dataset.rentalId))`);
}
scenario('locacoes filtram cada situacao e preservam dados financeiros',async p=>{
 await openRentalFilters(p);const before=await availabilityState(p);
 assert.deepEqual(await rentalIds(p),[103,102,101,100]);
 for(const [status,id] of [['Reservada',100],['Em locação',101],['Concluída',102],['Cancelada',103]]){
  await p.select('#rentalStatus',status);assert.deepEqual(await rentalIds(p),[id]);
  await p.waitText('#rentalCount','1 de 4 locações');
 }
 await p.click('#registeredRentals button');await p.waitText('#modal','Cancelada');
 assert.deepEqual(await availabilityState(p),before);
});
scenario('busca de locacoes combina cliente sem acentos placa e situacao',async p=>{
 await openRentalFilters(p);const before=await availabilityState(p);
 await p.fill('#rentalSearch','  JOAO  ');assert.deepEqual(await rentalIds(p),[103,102,101]);
 await p.select('#rentalStatus','Concluída');assert.deepEqual(await rentalIds(p),[102]);
 await p.fill('#rentalSearch','xyz3a45');assert.deepEqual(await rentalIds(p),[102]);
 await p.fill('#rentalSearch','car3b67');assert.deepEqual(await rentalIds(p),[102]);
 await p.select('#rentalStatus','');await p.fill('#rentalSearch','fazendinha 01');assert.deepEqual(await rentalIds(p),[100]);
 assert.deepEqual(await availabilityState(p),before);
});
scenario('busca vazia de locacoes informa resultado e limpar restaura lista',async p=>{
 await openRentalFilters(p);const before=await availabilityState(p);
 await p.fill('#rentalSearch','<img src=x onerror=alert(1)>');await p.select('#rentalStatus','Reservada');
 assert.deepEqual(await rentalIds(p),[]);await p.waitText('#registeredRentals','Nenhuma locação encontrada');
 await p.waitText('#rentalCount','0 de 4 locações');
 await p.click('#clearRentalFilters');assert.deepEqual(await rentalIds(p),[103,102,101,100]);
 assert.equal(await (await p.element('#rentalSearch')).getAttribute('value'),'');
 assert.equal(await (await p.element('#rentalStatus')).getAttribute('value'),'');
 await p.waitText('#rentalCount','4 de 4 locações');
 assert.deepEqual(await availabilityState(p),before);
});

async function openRentalPeriods(p){
 await p.open('/?qaRentals=periods');await p.waitText('#cloud-status','Sandbox QA');await p.click('[data-page="agenda"]');
}
async function rentalPeriod(p,from,until){
 await p.driver.executeScript(`for(const [id,value] of Object.entries(arguments[0])){
  const input=document.getElementById(id);input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));
 }`,{rentalFrom:from,rentalUntil:until});
}
scenario('periodo de locacoes inclui bordas travessia e limites independentes sem alterar dados',async p=>{
 await openRentalPeriods(p);const before=await availabilityState(p);
 for(const [from,until,ids] of [
  ['2099-01-12','2099-01-12',[101,100]],
  ['2099-01-11','2099-01-11',[100]],
  ['2099-01-09','2099-01-10',[103,100]],
  ['2099-01-13','',[102]],
  ['','2099-01-09',[103]],
  ['2099-01-14','2099-01-14',[102]],
  ['2099-01-15','2099-01-15',[]]
 ]){
  await rentalPeriod(p,from,until);assert.deepEqual(await rentalIds(p),ids);
  await p.waitText('#rentalCount',ids.length+' de 4 locações');
 }
 await p.waitText('#registeredRentals','Nenhuma locação encontrada');assert.deepEqual(await availabilityState(p),before);
});
scenario('periodo combina situacao busca e limpar restaura filtros e ordem',async p=>{
 await openRentalPeriods(p);const before=await availabilityState(p);await rentalPeriod(p,'2099-01-12','2099-01-12');
 await p.select('#rentalStatus','Reservada');assert.deepEqual(await rentalIds(p),[100]);
 await p.select('#rentalStatus','Em locação');assert.deepEqual(await rentalIds(p),[101]);
 await p.fill('#rentalSearch','FAZENDINHA 02');assert.deepEqual(await rentalIds(p),[101]);
 await p.fill('#rentalSearch','Fazendinha 01');assert.deepEqual(await rentalIds(p),[]);
 await p.click('#clearRentalFilters');assert.deepEqual(await rentalIds(p),[103,102,101,100]);
 for(const id of ['rentalFrom','rentalUntil','rentalSearch','rentalStatus'])assert.equal(await (await p.element('#'+id)).getAttribute('value'),'');
 assert.equal(await p.driver.executeScript('return document.getElementById("rentalPeriodError").hidden'),true);
 assert.deepEqual(await availabilityState(p),before);
});
scenario('periodo invertido remove resultado antigo e correcao ou limpeza recuperam consulta',async p=>{
 await openRentalPeriods(p);const before=await availabilityState(p);await rentalPeriod(p,'2099-01-12','2099-01-12');assert.deepEqual(await rentalIds(p),[101,100]);
 await rentalPeriod(p,'2099-01-14','2099-01-10');await p.waitText('#rentalPeriodError','igual ou posterior');assert.deepEqual(await rentalIds(p),[]);
 await p.waitText('#rentalCount','Período inválido');await p.waitText('#registeredRentals','Corrija o período');
 await rentalPeriod(p,'2099-01-14','2099-01-14');assert.deepEqual(await rentalIds(p),[102]);assert.equal(await p.driver.executeScript('return document.getElementById("rentalPeriodError").hidden'),true);
 await rentalPeriod(p,'2099-01-14','2099-01-10');await p.click('#clearRentalFilters');assert.deepEqual(await rentalIds(p),[103,102,101,100]);
 assert.equal(await p.driver.executeScript('return document.getElementById("rentalPeriodError").hidden'),true);assert.deepEqual(await availabilityState(p),before);
});

async function rentalSummary(p){
 return p.driver.executeScript(`const summary=document.getElementById('rentalSummary');return {
  hidden:summary.hidden,counts:[...summary.querySelectorAll('[data-summary-status]')].map(e=>Number(e.textContent)),
  balance:summary.querySelector('[data-summary-balance]')?.textContent.replace(/\\s/g,'')??null
 };`);
}
scenario('resumo das locacoes acompanha situacao e busca sem incluir saldo de canceladas',async p=>{
 await openRentalFilters(p);const before=await availabilityState(p);
 assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,1,1,1],balance:'R$210,00'});
 for(const [status,counts,balance] of [
  ['Reservada',[1,0,0,0],'R$70,00'],['Em locação',[0,1,0,0],'R$70,00'],
  ['Concluída',[0,0,1,0],'R$70,00'],['Cancelada',[0,0,0,1],'R$0,00']
 ]){
  await p.select('#rentalStatus',status);assert.deepEqual(await rentalSummary(p),{hidden:false,counts,balance});
 }
 await p.select('#rentalStatus','');await p.fill('#rentalSearch','JOAO');
 assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[0,1,1,1],balance:'R$140,00'});
 await p.fill('#rentalSearch','sem correspondencia QA');assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[0,0,0,0],balance:'R$0,00'});
 await p.click('#clearRentalFilters');assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,1,1,1],balance:'R$210,00'});
 assert.deepEqual(await availabilityState(p),before);
});
scenario('resumo respeita periodo remove totais obsoletos na inversao e recupera consulta',async p=>{
 await openRentalPeriods(p);const before=await availabilityState(p);
 await rentalPeriod(p,'2099-01-12','2099-01-12');assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,1,0,0],balance:'R$140,00'});
 await p.select('#rentalStatus','Reservada');assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,0,0,0],balance:'R$70,00'});
 await rentalPeriod(p,'2099-01-14','2099-01-10');assert.deepEqual(await rentalSummary(p),{hidden:true,counts:[],balance:null});
 await p.waitText('#rentalPeriodError','igual ou posterior');
 await p.select('#rentalStatus','Concluída');await rentalPeriod(p,'2099-01-14','2099-01-14');
 assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[0,0,1,0],balance:'R$70,00'});
 await p.click('#clearRentalFilters');assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,1,1,1],balance:'R$210,00'});
 assert.deepEqual(await availabilityState(p),before);
});
scenario('resumo conserva saldo quando pagamento falha e recalcula centavos apos confirmar',async p=>{
 await open(p);await p.click('[data-page="agenda"]');const before=await availabilityState(p);
 assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,0,0,0],balance:'R$70,00'});
 await p.click('#registeredRentals button');await p.click('button[onclick="payment(100)"]');await p.fill('#pay [name="amount"]','30.15');
 await p.driver.executeScript('window.__qaFailNext=true');await p.click('#pay button.primary');await p.waitText('#formError','Falha simulada de persistência');
 assert.deepEqual(await availabilityState(p),before);assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,0,0,0],balance:'R$70,00'});
 await p.click('#pay button.primary');await p.waitText('#toast','Pagamento registrado.');
 const after=await availabilityState(p);assert.equal(after.saved.rentals[0].paid,50.15);assert.equal(after.saves.length,1);
 assert.deepEqual(after.saved.clients,before.saved.clients);assert.deepEqual(after.saved.fleet,before.saved.fleet);assert.deepEqual(after.memory,after.saved);
 assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,0,0,0],balance:'R$39,85'});
 await p.click('#modal button[aria-label="Fechar"]');await p.select('#rentalStatus','Reservada');
 assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,0,0,0],balance:'R$39,85'});assert.deepEqual(await availabilityState(p),after);
});

const rentalFilterValues=p=>p.driver.executeScript('return Object.fromEntries(["rentalSearch","rentalStatus","rentalFrom","rentalUntil"].map(id=>[id,document.getElementById(id).value]))');
scenario('pagamento conserva filtros da consulta e atualiza somente seu saldo apos confirmar',async p=>{
 await openRentalPeriods(p);await rentalPeriod(p,'2099-01-12','2099-01-12');await p.select('#rentalStatus','Reservada');await p.fill('#rentalSearch','FAZENDINHA 01');
 const filters=await rentalFilterValues(p),before=await availabilityState(p);
 assert.deepEqual(await rentalIds(p),[100]);assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,0,0,0],balance:'R$70,00'});
 await p.click('#registeredRentals button');await p.click('button[onclick="payment(100)"]');await p.fill('#pay [name="amount"]','30.15');
 await p.driver.executeScript('window.__qaFailNext=true');await p.click('#pay button.primary');await p.waitText('#formError','Falha simulada de persistência');
 assert.deepEqual(await availabilityState(p),before);assert.deepEqual(await rentalFilterValues(p),filters);
 await p.click('#pay button.primary');await p.waitText('#toast','Pagamento registrado.');
 const after=await availabilityState(p);assert.equal(after.saves.length,1);assert.equal(after.saved.rentals.find(r=>r.id===100).paid,50.15);
 for(const rental of before.saved.rentals)if(rental.id!==100)assert.deepEqual(after.saved.rentals.find(r=>r.id===rental.id),rental);
 assert.deepEqual(after.saved.clients,before.saved.clients);assert.deepEqual(after.saved.fleet,before.saved.fleet);assert.deepEqual(after.memory,after.saved);
 assert.deepEqual(await rentalFilterValues(p),filters);assert.deepEqual(await rentalIds(p),[100]);
 assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,0,0,0],balance:'R$39,85'});
 await p.click('#modal button[aria-label="Fechar"]');await p.click('#clearRentalFilters');
 assert.deepEqual(await rentalIds(p),[103,102,101,100]);assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,1,1,1],balance:'R$179,85'});
 assert.deepEqual(await availabilityState(p),after);
});
scenario('redesenho conserva periodo invalido e limpar ou sair da agenda reinicia consulta',async p=>{
 await openRentalPeriods(p);const before=await availabilityState(p);
 await p.fill('#rentalSearch','  JOAO  ');await p.select('#rentalStatus','Em locação');await rentalPeriod(p,'2099-01-14','2099-01-10');
 const filters=await rentalFilterValues(p);await p.click('[data-page="agenda"]');
 assert.deepEqual(await rentalFilterValues(p),filters);await p.waitText('#rentalPeriodError','igual ou posterior');
 assert.deepEqual(await rentalIds(p),[]);assert.deepEqual(await rentalSummary(p),{hidden:true,counts:[],balance:null});
 await p.click('#clearRentalFilters');await p.click('[data-page="agenda"]');
 const empty={rentalSearch:'',rentalStatus:'',rentalFrom:'',rentalUntil:''};assert.deepEqual(await rentalFilterValues(p),empty);
 assert.deepEqual(await rentalIds(p),[103,102,101,100]);assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,1,1,1],balance:'R$210,00'});
 await p.fill('#rentalSearch','Cliente QA');await p.select('#rentalStatus','Concluída');await rentalPeriod(p,'2099-01-14','2099-01-14');
 assert.deepEqual(await rentalIds(p),[102]);await p.click('[data-page="frota"]');await p.click('[data-page="agenda"]');
 assert.deepEqual(await rentalFilterValues(p),empty);assert.deepEqual(await rentalIds(p),[103,102,101,100]);
 assert.deepEqual(await availabilityState(p),before);
});

async function calendarDay(p,value){
 await p.driver.executeScript('const e=document.getElementById("agendaDate");e.value=arguments[0];e.dispatchEvent(new Event("change",{bubbles:true}));',value);
}
const calendarSlots=p=>p.driver.executeScript('return [...document.querySelectorAll("#schedule .slot")].map(e=>({busy:e.classList.contains("busy"),action:e.getAttribute("onclick"),text:e.textContent}))');
async function clickCalendarSlot(p,index){
 const slots=await p.driver.findElements({css:'#schedule .slot'});
 await p.driver.executeScript('arguments[0].scrollIntoView({block:"center",inline:"nearest"})',slots[index]);await slots[index].click();
}
scenario('calendario permite periodo apos devolucao ainda futura e concorda com consulta',async p=>{
 await openRentalPeriods(p);const before=await availabilityState(p);
 await calendarDay(p,'2099-01-12');
 assert.deepEqual((await calendarSlots(p)).map(s=>s.busy),[true,false,false,true,false,false,false,false],'sobreposicoes reais continuam bloqueadas');
 await calendarDay(p,'2099-01-13');
 const slots=await calendarSlots(p);assert.equal(slots.length,8);assert.deepEqual(slots.map(s=>s.busy),Array(8).fill(false));
 assert.equal(slots.some(s=>s.text.includes('Confirmar devolução')),false);
 await availability(p,'2099-01-13T07:00','2099-01-13T13:00');
 assert.deepEqual(await availabilityStatuses(p),Array(4).fill('Disponível'));
 assert.deepEqual(await availabilityState(p),before);
 await clickCalendarSlot(p,2);await p.element('#rf');
 for(const [name,value]of Object.entries({fleet:'2',start:'2099-01-13T07:00',end:'2099-01-13T13:00',mode:'manha'}))
  assert.equal(await (await p.element('#rf [name="'+name+'"]')).getAttribute('value'),value);
 await p.click('#rf button[type="button"][onclick="closeModal()"]');
 assert.deepEqual(await availabilityState(p),before,'abrir e cancelar reserva nao grava');
});
scenario('calendario conserva bloqueio de devolucao realmente atrasada sem afetar inativas',async p=>{
 await p.open('/?qaAvailability=states');await p.waitText('#cloud-status','Sandbox QA');await p.click('[data-page="agenda"]');
 const before=await availabilityState(p);await calendarDay(p,'2099-01-13');
 const slots=await calendarSlots(p);assert.deepEqual(slots.map(s=>s.busy),[false,false,true,true,false,false,false,false]);
 for(const slot of slots.slice(2,4)){assert.ok(slot.text.includes('Confirmar devolução'));assert.equal(slot.action,'detail(101)');}
 await availability(p,'2099-01-13T07:00','2099-01-13T13:00');
 assert.deepEqual(await availabilityStatuses(p),['Disponível','Indisponível','Disponível','Disponível']);await p.waitText('#availabilityResults','Confirme a devolução atrasada');
 await clickCalendarSlot(p,2);await p.waitText('#modal','Em locação');assert.equal((await p.driver.findElements({css:'#rf'})).length,0);
 await p.click('#modal button[aria-label="Fechar"]');assert.deepEqual(await availabilityState(p),before);
});

const prepareButton=id=>'#availabilityResults button[data-prepare-rental="'+id+'"]';
const rentalDraftValues=p=>p.driver.executeScript('return Object.fromEntries(["fleet","start","end","price","notes"].map(name=>[name,document.querySelector("#rf [name="+name+"]").value]))');
scenario('preparar reserva copia unidade e horarios sem gravar e falha permite confirmar o mesmo rascunho',async p=>{
 await open(p);await p.click('[data-page="agenda"]');const before=await availabilityState(p);
 const start='2099-01-10T08:15',end='2099-01-11T18:45';
 await availability(p,start,end);
 assert.deepEqual(await p.driver.executeScript('return [...document.querySelectorAll("#availabilityResults button[data-prepare-rental]")].map(e=>e.dataset.prepareRental)'),['2','3','4']);
 await p.click(prepareButton(2));await p.element('#rf');
 assert.deepEqual(await rentalDraftValues(p),{fleet:'2',start,end,price:'',notes:''});
 await p.waitText('#quote','Informe o valor combinado');await p.click('#rf button.primary');
 assert.equal(await p.driver.executeScript('return document.querySelector("#rf [name=price]").validity.valueMissing'),true);
 assert.deepEqual(await availabilityState(p),before,'abrir rascunho e exigir preço não grava reserva');
 await p.click('#rf button[type="button"][onclick="closeModal()"]');assert.deepEqual(await availabilityState(p),before);
 await p.click(prepareButton(2));await p.fill('#rf [name="price"]','110.25');await p.fill('#rf [name="notes"]','Período combinado QA');
 const draft=await rentalDraftValues(p);
 await p.driver.executeScript('window.__qaFailNext=true');await p.click('#rf button.primary');await p.waitText('#formError','Falha simulada de persistência');
 assert.deepEqual(await availabilityState(p),before);assert.deepEqual(await rentalDraftValues(p),draft);
 await p.click('#rf button.primary');await p.waitText('#toast','Reserva registrada.');
 const after=await availabilityState(p);assert.equal(after.saves.length,1);assert.deepEqual(after.memory,after.saved);
 assert.deepEqual(after.saved.clients,before.saved.clients);assert.deepEqual(after.saved.fleet,before.saved.fleet);
 assert.equal(after.saved.rentals.length,before.saved.rentals.length+1);
 for(const previous of before.saved.rentals)assert.deepEqual(after.saved.rentals.find(r=>r.id===previous.id),previous);
 const created=after.saved.rentals.find(r=>!before.saved.rentals.some(old=>old.id===r.id));
 assert.equal(created.fleet,2);assert.equal(created.client,1);assert.equal(created.vehicleId,10);
 assert.equal(created.start,start);assert.equal(created.end,end);assert.equal(created.price,110.25);assert.equal(created.paid,0);
 assert.equal(created.status,'Reservada');assert.equal(created.notes,'Período combinado QA');assert.deepEqual(created.payments,[]);
 assert.deepEqual(created.trailerSnapshot,{id:2,name:'Fazendinha 02',plate:''});
 assert.deepEqual(created.vehicleSnapshot,{id:10,plate:'DEF1G23',model:'Carro QA',brand:'',color:'',document:null});
 assert.deepEqual(created.clientSnapshot,{name:'Cliente QA',phone:'51911112222'});
});
async function receiveRentalFixture(p,id,start,end){
 const result=await p.driver.executeAsyncScript('const done=arguments[arguments.length-1],next=structuredClone(state);next.rentals.push({...structuredClone(next.rentals[0]),id:arguments[0],fleet:2,start:arguments[1],end:arguments[2],status:"Reservada",paid:0,payments:[],trailerSnapshot:{id:2,name:"Fazendinha 02",plate:""}});window.rvCloud.save(next).then(()=>{state=next;done("ok");},error=>done(String(error)));',id,start,end);
 assert.equal(result,'ok');
}
scenario('preparacao e confirmacao recusam conflito recebido depois da consulta sem gravacao adicional',async p=>{
 await open(p);await p.click('[data-page="agenda"]');
 const start='2099-01-10T08:15',end='2099-01-10T12:45';await availability(p,start,end);
 assert.equal(await (await p.element(prepareButton(2))).isEnabled(),true);
 // Estado fictício atualizado pelo adaptador sem redesenhar o resultado antigo; não é Firebase real.
 await receiveRentalFixture(p,999,start,end);const before=await availabilityState(p);
 await p.click(prepareButton(2));await p.waitText('#availabilityResults [role="alert"]','já está reservado');
 assert.equal(await p.driver.executeScript('return document.getElementById("modal").open'),false);
 assert.deepEqual(await availabilityState(p),before);
 const nextStart='2099-01-11T08:15',nextEnd='2099-01-11T12:45';await availability(p,nextStart,nextEnd);
 await p.click(prepareButton(2));await p.fill('#rf [name="price"]','95.50');
 await receiveRentalFixture(p,1000,nextStart,nextEnd);const changed=await availabilityState(p),draft=await rentalDraftValues(p);
 await p.click('#rf button.primary');await p.waitText('#formError','já está reservado');
 assert.deepEqual(await availabilityState(p),changed);assert.deepEqual(await rentalDraftValues(p),draft);
 await p.click('#rf button[type="button"][onclick="closeModal()"]');
 await availability(p,nextStart,nextEnd);assert.equal((await p.driver.findElements({css:prepareButton(2)})).length,0);
 assert.deepEqual(await availabilityState(p),changed);
});

scenario('dia consultado permanece apos redesenho e pagamento sem alterar filtros da lista',async p=>{
 await openRentalPeriods(p);await calendarDay(p,'2099-01-12');
 await p.fill('#rentalSearch','Cliente QA');await p.select('#rentalStatus','Reservada');await rentalPeriod(p,'2099-01-10','2099-01-12');
 const filters=await rentalFilterValues(p),before=await availabilityState(p),slots=await calendarSlots(p);
 await p.click('[data-page="agenda"]');
 assert.equal(await (await p.element('#agendaDate')).getAttribute('value'),'2099-01-12');
 assert.deepEqual(await calendarSlots(p),slots);assert.deepEqual(await rentalFilterValues(p),filters);
 assert.deepEqual(await availabilityState(p),before);assert.deepEqual(await rentalIds(p),[100]);
 await p.click('#registeredRentals button');await p.click('button[onclick="payment(100)"]');await p.fill('#pay [name="amount"]','30.15');
 await p.driver.executeScript('window.__qaFailNext=true');await p.click('#pay button.primary');await p.waitText('#formError','Falha simulada de persistência');
 assert.deepEqual(await availabilityState(p),before);
 assert.equal(await (await p.element('#agendaDate')).getAttribute('value'),'2099-01-12');
 await p.click('#pay button.primary');await p.waitText('#toast','Pagamento registrado.');
 const after=await availabilityState(p);assert.equal(after.saves.length,1);
 assert.equal(after.saved.rentals.find(r=>r.id===100).paid,50.15);assert.deepEqual(after.memory,after.saved);
 assert.deepEqual(after.saved.clients,before.saved.clients);assert.deepEqual(after.saved.fleet,before.saved.fleet);
 for(const rental of before.saved.rentals)if(rental.id!==100)assert.deepEqual(after.saved.rentals.find(r=>r.id===rental.id),rental);
 assert.equal(await (await p.element('#agendaDate')).getAttribute('value'),'2099-01-12');
 assert.deepEqual(await calendarSlots(p),slots);assert.deepEqual(await rentalFilterValues(p),filters);
 assert.deepEqual(await rentalIds(p),[100]);assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,0,0,0],balance:'R$39,85'});
 await p.click('#modal button[aria-label="Fechar"]');await p.click('[data-page="frota"]');await p.click('[data-page="agenda"]');
 assert.equal(await (await p.element('#agendaDate')).getAttribute('value'),await p.driver.executeScript('return today()'));
 assert.deepEqual(await availabilityState(p),after);
});
scenario('calendario sem dia nao oferece reservas e corrigir data recupera consulta sem gravar',async p=>{
 await openRentalPeriods(p);const before=await availabilityState(p),ids=await rentalIds(p);
 await calendarDay(p,'');await p.waitText('#schedule [role="alert"]','Escolha um dia válido');
 assert.deepEqual(await calendarSlots(p),[]);assert.deepEqual(await rentalIds(p),ids);
 await p.click('[data-page="agenda"]');
 assert.equal(await (await p.element('#agendaDate')).getAttribute('value'),'');
 await p.waitText('#schedule [role="alert"]','Escolha um dia válido');assert.deepEqual(await calendarSlots(p),[]);
 await availability(p,'2099-01-13T07:00','2099-01-13T13:00');assert.deepEqual(await availabilityStatuses(p),Array(4).fill('Disponível'));
 assert.deepEqual(await calendarSlots(p),[]);assert.deepEqual(await availabilityState(p),before);
 await calendarDay(p,'2099-01-13');assert.equal((await calendarSlots(p)).length,8);
 assert.deepEqual((await calendarSlots(p)).map(s=>s.busy),Array(8).fill(false));
 assert.equal((await p.driver.findElements({css:'#schedule [role="alert"]'})).length,0);
 await clickCalendarSlot(p,2);await p.element('#rf');
 assert.equal(await (await p.element('#rf [name="fleet"]')).getAttribute('value'),'2');
 assert.equal(await (await p.element('#rf [name="start"]')).getAttribute('value'),'2099-01-13T07:00');
 await p.click('#rf button[type="button"][onclick="closeModal()"]');assert.deepEqual(await availabilityState(p),before);
});

const availabilityValues=p=>p.driver.executeScript('const f=document.getElementById("availabilityForm");return {start:f.elements.start.value,end:f.elements.end.value};');
scenario('disponibilidade conserva periodo no pagamento e recalcula conflito apos reserva confirmada',async p=>{
 await open(p);await p.click('[data-page="agenda"]');
 const start='2099-01-10T08:15',end='2099-01-10T12:45';
 await calendarDay(p,'2099-01-12');await p.fill('#rentalSearch','Cliente QA');await p.select('#rentalStatus','Reservada');await rentalPeriod(p,'2099-01-10','2099-01-10');
 await availability(p,start,end);
 const before=await availabilityState(p),filters=await rentalFilterValues(p),slots=await calendarSlots(p);
 const expected=['Indisponível','Disponível','Disponível','Disponível'];
 assert.deepEqual(await availabilityStatuses(p),expected);
 await p.click('#registeredRentals button');await p.click('button[onclick="payment(100)"]');await p.fill('#pay [name="amount"]','10.15');
 await p.driver.executeScript('window.__qaFailNext=true');await p.click('#pay button.primary');await p.waitText('#formError','Falha simulada de persistência');
 assert.deepEqual(await availabilityValues(p),{start,end});assert.deepEqual(await availabilityStatuses(p),expected);assert.deepEqual(await availabilityState(p),before);
 await p.click('#pay button.primary');await p.waitText('#toast','Pagamento registrado.');
 assert.deepEqual(await availabilityValues(p),{start,end});assert.deepEqual(await availabilityStatuses(p),expected);
 assert.deepEqual(await rentalFilterValues(p),filters);assert.deepEqual(await calendarSlots(p),slots);
 const paid=await availabilityState(p);assert.equal(paid.saves.length,1);assert.equal(paid.saved.rentals[0].paid,30.15);assert.deepEqual(paid.memory,paid.saved);
 await p.click('#modal button[aria-label="Fechar"]');
 await p.click(prepareButton(2));await p.fill('#rf [name="price"]','110.25');
 await p.click('#rf button.primary');await p.waitText('#toast','Reserva registrada.');
 assert.deepEqual(await availabilityValues(p),{start,end});
 assert.deepEqual(await availabilityStatuses(p),['Indisponível','Indisponível','Disponível','Disponível']);
 assert.equal((await p.driver.findElements({css:prepareButton(2)})).length,0);
 assert.deepEqual(await rentalFilterValues(p),filters);assert.equal(await (await p.element('#agendaDate')).getAttribute('value'),'2099-01-12');
 const saved=await availabilityState(p);assert.equal(saved.saves.length,2);assert.deepEqual(saved.memory,saved.saved);
 assert.deepEqual(saved.saved.clients,before.saved.clients);assert.deepEqual(saved.saved.fleet,before.saved.fleet);assert.deepEqual(saved.saved.rentals[0],paid.saved.rentals[0]);
 const created=saved.saved.rentals.find(r=>r.id!==100);assert.equal(created.fleet,2);assert.equal(created.start,start);assert.equal(created.end,end);assert.equal(created.price,110.25);assert.equal(created.paid,0);
 await p.click('[data-page="agenda"]');assert.deepEqual(await availabilityValues(p),{start,end});assert.deepEqual(await availabilityState(p),saved);
});
scenario('periodo alterado ou invalido permanece no redesenho sem acoes antigas e sair reinicia consulta',async p=>{
 await open(p);await p.click('[data-page="agenda"]');const before=await availabilityState(p);
 await availability(p,'2099-01-10T08:00','2099-01-10T12:00');
 const changed={start:'2099-01-11T14:00',end:'2099-01-11T13:00'};
 await p.driver.executeScript('const f=document.getElementById("availabilityForm");for(const [key,value]of Object.entries(arguments[0])){f.elements[key].value=value;f.elements[key].dispatchEvent(new Event("input",{bubbles:true}));}',changed);
 await p.waitText('#availabilityResults','Período alterado. Consulte novamente.');
 await p.click('[data-page="agenda"]');assert.deepEqual(await availabilityValues(p),changed);await p.waitText('#availabilityResults','Período alterado. Consulte novamente.');
 assert.deepEqual(await availabilityStatuses(p),[]);assert.equal((await p.driver.findElements({css:'#availabilityResults button'})).length,0);
 await p.click('#availabilityForm button[type="submit"]');await p.waitText('#availabilityResults [role="alert"]','A devolução deve ser posterior');
 await p.click('[data-page="agenda"]');assert.deepEqual(await availabilityValues(p),changed);await p.waitText('#availabilityResults [role="alert"]','A devolução deve ser posterior');
 assert.deepEqual(await availabilityStatuses(p),[]);assert.deepEqual(await availabilityState(p),before);
 await availability(p,'2099-01-11T14:00','2099-01-11T17:00');assert.deepEqual(await availabilityStatuses(p),Array(4).fill('Disponível'));
 await p.click('[data-page="agenda"]');assert.deepEqual(await availabilityValues(p),{start:'2099-01-11T14:00',end:'2099-01-11T17:00'});assert.deepEqual(await availabilityStatuses(p),Array(4).fill('Disponível'));
 await p.click('[data-page="frota"]');await p.click('[data-page="agenda"]');
 assert.deepEqual(await availabilityValues(p),await p.driver.executeScript('return {start:today()+"T07:00",end:today()+"T13:00"}'));
 await p.waitText('#availabilityResults','Informe o período e consulte a frota.');assert.deepEqual(await availabilityStatuses(p),[]);
 assert.equal((await p.driver.findElements({css:'#availabilityResults button'})).length,0);assert.deepEqual(await availabilityState(p),before);
});

scenario('unidade exata combina periodo situacao busca e resumo sem alterar reservas',async p=>{
 await openRentalPeriods(p);const before=await availabilityState(p);
 assert.equal(await (await p.element('#rentalFleet')).getAttribute('value'),'');
 const ids=await p.driver.executeScript('return [...document.getElementById("rentalFleet").options].map(o=>o.value)');
 assert.deepEqual(ids,['','1','2','3','4']);
 await p.select('#rentalFleet','2');assert.deepEqual(await rentalIds(p),[101]);
 assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[0,1,0,0],balance:'R$70,00'});
 await rentalPeriod(p,'2099-01-12','2099-01-12');await p.select('#rentalStatus','Em locação');await p.fill('#rentalSearch','PER2A45');
 assert.deepEqual(await rentalIds(p),[101]);await p.waitText('#rentalCount','1 de 4 locações');
 await p.select('#rentalStatus','Reservada');assert.deepEqual(await rentalIds(p),[]);
 assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[0,0,0,0],balance:'R$0,00'});
 await p.select('#rentalStatus','Em locação');await p.fill('#rentalSearch','PER3A45');
 await p.waitText('#registeredRentals','Nenhuma locação encontrada');
 await p.click('#clearRentalFilters');
 for(const id of ['rentalSearch','rentalFleet','rentalStatus','rentalFrom','rentalUntil'])assert.equal(await (await p.element('#'+id)).getAttribute('value'),'');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'rentalSearch');
 assert.deepEqual(await rentalIds(p),[103,102,101,100]);
 assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,1,1,1],balance:'R$210,00'});
 assert.deepEqual(await availabilityState(p),before);
});
scenario('filtro por reboque permanece apos erro de periodo redesenho e pagamento confirmado',async p=>{
 await openRentalPeriods(p);await p.select('#rentalFleet','1');await p.select('#rentalStatus','Reservada');
 await p.fill('#rentalSearch','Cliente QA');await rentalPeriod(p,'2099-01-12','2099-01-12');
 await calendarDay(p,'2099-01-14');await availability(p,'2099-01-15T08:00','2099-01-15T12:00');
 const before=await availabilityState(p),filters=await rentalFilterValues(p),period=await availabilityValues(p);
 await rentalPeriod(p,'2099-01-13','2099-01-12');await p.waitText('#rentalPeriodError','A data final deve ser igual ou posterior');
 assert.equal(await (await p.element('#rentalFleet')).getAttribute('value'),'1');assert.deepEqual(await rentalIds(p),[]);
 await rentalPeriod(p,'2099-01-12','2099-01-12');await p.click('[data-page="agenda"]');
 assert.equal(await (await p.element('#rentalFleet')).getAttribute('value'),'1');assert.deepEqual(await rentalFilterValues(p),filters);
 assert.deepEqual(await rentalIds(p),[100]);assert.deepEqual(await availabilityState(p),before);
 await p.click('#registeredRentals button');await p.click('button[onclick="payment(100)"]');await p.fill('#pay [name="amount"]','30.15');
 await p.driver.executeScript('window.__qaFailNext=true');await p.click('#pay button.primary');await p.waitText('#formError','Falha simulada de persistência');
 assert.deepEqual(await availabilityState(p),before);assert.equal(await (await p.element('#rentalFleet')).getAttribute('value'),'1');
 await p.click('#pay button.primary');await p.waitText('#toast','Pagamento registrado.');
 assert.equal(await (await p.element('#rentalFleet')).getAttribute('value'),'1');assert.deepEqual(await rentalFilterValues(p),filters);
 assert.deepEqual(await rentalIds(p),[100]);assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,0,0,0],balance:'R$39,85'});
 assert.deepEqual(await availabilityValues(p),period);assert.equal(await (await p.element('#agendaDate')).getAttribute('value'),'2099-01-14');
 const saved=await availabilityState(p);assert.equal(saved.saves.length,1);assert.deepEqual(saved.memory,saved.saved);
 assert.equal(saved.saved.rentals.find(r=>r.id===100).paid,50.15);
 for(const rental of before.saved.rentals)if(rental.id!==100)assert.deepEqual(saved.saved.rentals.find(r=>r.id===rental.id),rental);
 assert.deepEqual(saved.saved.clients,before.saved.clients);assert.deepEqual(saved.saved.fleet,before.saved.fleet);
 await p.click('#modal button[aria-label="Fechar"]');await p.click('[data-page="frota"]');await p.click('[data-page="agenda"]');
 assert.equal(await (await p.element('#rentalFleet')).getAttribute('value'),'');
 assert.deepEqual(await rentalIds(p),[103,102,101,100]);assert.deepEqual(await availabilityState(p),saved);
});

async function dashboardFleetFixture(p,extra=false){
 await open(p);
 const result=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],extra=arguments[0],next=structuredClone(state);
  const key=dateKey(weekDates()[0]);
  if(extra)next.fleet.push({id:12,name:'Unidade Extra QA',type:'QA',plate:'EXT1A23',half:70,full:120});
  const fleet=extra?'12':'2';
  next.rentals.push({...structuredClone(next.rentals[0]),id:200,fleet,status:'Reservada',start:key+'T07:00',end:key+'T13:00',paid:0,payments:[],
   trailerSnapshot:structuredClone(next.fleet.find(f=>String(f.id)===fleet))});
  window.rvCloud.save(next).then(()=>{state=next;render();done({key,fleet});},error=>done({error:String(error)}));`,extra);
 assert.equal(result.error,undefined);return result;
}
scenario('ID textual da unidade aparece no painel semanal e bloqueia mesmo horario na agenda diaria',async p=>{
 const {key}=await dashboardFleetFixture(p),before=await availabilityState(p);
 assert.equal(await p.text('.statdenom'),'/ 4');
 assert.equal((await p.driver.findElements({css:'.booking[onclick="detail(200)"]'})).length,1);
 await p.click('.booking[onclick="detail(200)"]');await p.waitText('#modal','Fazendinha 02');
 await p.click('#modal button[aria-label="Fechar"]');
 await p.click('[data-page="agenda"]');await calendarDay(p,key);
 assert.deepEqual((await calendarSlots(p)).map(s=>s.busy),[false,false,true,false,false,false,false,false]);
 await availability(p,key+'T07:00',key+'T13:00');
 assert.deepEqual(await availabilityStatuses(p),['Disponível','Indisponível','Disponível','Disponível']);
 await p.click('[data-page="painel"]');
 assert.equal((await p.driver.findElements({css:'.booking[onclick="detail(200)"]'})).length,1);
 assert.equal(await p.text('.statdenom'),'/ 4');assert.deepEqual(await availabilityState(p),before);
});
scenario('painel mostra tamanho atual da frota identifica unidade 12 sem confundir 1 ou 2 e aceita frota vazia',async p=>{
 const {key}=await dashboardFleetFixture(p,true),before=await availabilityState(p);
 assert.equal(await p.text('.statdenom'),'/ 5');
 assert.equal((await p.driver.findElements({css:'.unitlabel'})).length,5);
 assert.equal((await p.driver.findElements({css:'.booking[onclick="detail(200)"]'})).length,1);
 await p.click('[data-page="agenda"]');await calendarDay(p,key);
 assert.deepEqual((await calendarSlots(p)).map(s=>s.busy),[false,false,false,false,false,false,false,false,true,false]);
 await availability(p,key+'T07:00',key+'T13:00');
 assert.deepEqual(await availabilityStatuses(p),['Disponível','Disponível','Disponível','Disponível','Indisponível']);
 await p.click('[data-page="painel"]');assert.equal(await p.text('.statdenom'),'/ 5');assert.deepEqual(await availabilityState(p),before);
 const result=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);next.fleet=[];next.rentals=[];
  window.rvCloud.save(next).then(()=>{state=next;render();done('ok');},error=>done(String(error)));`);assert.equal(result,'ok');
 const empty=await availabilityState(p);assert.equal(empty.saves.length,before.saves.length+1);
 assert.equal(await p.text('.statdenom'),'/ 0');assert.equal((await p.driver.findElements({css:'.unitlabel,.booking'})).length,0);
 await p.click('[data-page="frota"]');await p.click('[data-page="painel"]');
 assert.equal(await p.text('.statdenom'),'/ 0');assert.deepEqual(await availabilityState(p),empty);
});

async function rentalBalanceFixture(p){
 await openRentalPeriods(p);
 const result=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);
  next.rentals.find(r=>r.id===101).paid=90;next.rentals.find(r=>r.id===102).paid=89.99;
  window.rvCloud.save(next).then(()=>{state=next;render();done('ok');},error=>done(String(error)));`);
 assert.equal(result,'ok');
}
scenario('filtro de saldo distingue centavo pendente de sem saldo e combina consulta sem gravar',async p=>{
 await rentalBalanceFixture(p);const before=await availabilityState(p);
 await p.select('#rentalBalance','pendente');assert.deepEqual(await rentalIds(p),[102,100]);
 assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,0,1,0],balance:'R$70,01'});
 await p.select('#rentalBalance','quitado');assert.deepEqual(await rentalIds(p),[101]);
 assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[0,1,0,0],balance:'R$0,00'});
 await p.select('#rentalStatus','Cancelada');assert.deepEqual(await rentalIds(p),[]);
 assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[0,0,0,0],balance:'R$0,00'});
 await p.select('#rentalStatus','Concluída');await p.select('#rentalBalance','pendente');await p.select('#rentalFleet','3');
 await rentalPeriod(p,'2099-01-14','2099-01-14');await p.fill('#rentalSearch','PER3A45');
 assert.deepEqual(await rentalIds(p),[102]);assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[0,0,1,0],balance:'R$0,01'});
 await p.click('#clearRentalFilters');assert.deepEqual(await rentalIds(p),[103,102,101,100]);
 assert.equal(await (await p.element('#rentalBalance')).getAttribute('value'),'');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'rentalSearch');
 assert.deepEqual(await availabilityState(p),before);
});
scenario('consulta com saldo permanece apos pagamento rejeitado e confirmado recalculando lista e resumo',async p=>{
 await rentalBalanceFixture(p);await p.select('#rentalBalance','pendente');await p.select('#rentalFleet','1');
 await rentalPeriod(p,'2099-01-10','2099-01-12');await p.select('#rentalStatus','Reservada');
 await p.fill('#rentalSearch','Cliente QA');await calendarDay(p,'2099-01-14');
 await availability(p,'2099-01-15T07:00','2099-01-15T13:00');
 const before=await availabilityState(p),filters=await rentalFilterValues(p),period=await availabilityValues(p);
 assert.deepEqual(await rentalIds(p),[100]);assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,0,0,0],balance:'R$70,00'});
 await p.click('#registeredRentals button');await p.click('button[onclick="payment(100)"]');await p.fill('#pay [name="amount"]','70');
 await p.driver.executeScript('window.__qaFailNext=true');await p.click('#pay button.primary');await p.waitText('#formError','Falha simulada de persistência');
 assert.deepEqual(await availabilityState(p),before);assert.deepEqual(await rentalFilterValues(p),filters);
 assert.equal(await (await p.element('#rentalBalance')).getAttribute('value'),'pendente');
 await p.click('#pay button.primary');await p.waitText('#toast','Pagamento registrado.');
 assert.equal(await (await p.element('#rentalBalance')).getAttribute('value'),'pendente');
 assert.equal(await (await p.element('#rentalFleet')).getAttribute('value'),'1');assert.deepEqual(await rentalFilterValues(p),filters);
 assert.deepEqual(await rentalIds(p),[]);assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[0,0,0,0],balance:'R$0,00'});
 assert.deepEqual(await availabilityValues(p),period);assert.equal(await (await p.element('#agendaDate')).getAttribute('value'),'2099-01-14');
 const saved=await availabilityState(p);assert.equal(saved.saves.length,before.saves.length+1);assert.deepEqual(saved.memory,saved.saved);
 assert.equal(saved.saved.rentals.find(r=>r.id===100).paid,90);
 for(const rental of before.saved.rentals)if(rental.id!==100)assert.deepEqual(saved.saved.rentals.find(r=>r.id===rental.id),rental);
 assert.deepEqual(saved.saved.clients,before.saved.clients);assert.deepEqual(saved.saved.fleet,before.saved.fleet);
 await p.click('#modal button[aria-label="Fechar"]');await p.select('#rentalBalance','quitado');assert.deepEqual(await rentalIds(p),[100]);
 await p.click('[data-page="frota"]');await p.click('[data-page="agenda"]');
 assert.equal(await (await p.element('#rentalBalance')).getAttribute('value'),'');assert.deepEqual(await availabilityState(p),saved);
});


async function availabilitySummary(p){
 return p.text('#availabilitySummary');
}
async function noAvailabilitySummary(p){
 assert.equal((await p.driver.findElements({css:'#availabilitySummary'})).length,0);
}
scenario('resumo de disponibilidade conta frota completa e some em periodo editado ou invalido sem gravar',async p=>{
 await p.open('/?qaAvailability=states');await p.waitText('#cloud-status','Sandbox QA');await p.click('[data-page="agenda"]');
 const before=await availabilityState(p);await noAvailabilitySummary(p);
 for(const [start,end,summary,statuses] of [
  ['2099-01-10T08:00','2099-01-10T12:00','Disponíveis: 2 · Indisponíveis: 2 · Total: 4',['Indisponível','Indisponível','Disponível','Disponível']],
  ['2099-01-10T13:00','2099-01-10T14:00','Disponíveis: 3 · Indisponíveis: 1 · Total: 4',['Disponível','Indisponível','Disponível','Disponível']]
 ]){
  await availability(p,start,end);assert.equal(await availabilitySummary(p),summary);
  assert.deepEqual(await availabilityStatuses(p),statuses);
  assert.equal((await p.driver.findElements({css:'#availabilityResults [data-prepare-rental]'})).length,statuses.filter(s=>s==='Disponível').length);
  assert.equal(await (await p.element('#availabilitySummary')).getAttribute('role'),'status');
  await p.click('[data-page="agenda"]');assert.equal(await availabilitySummary(p),summary);
 }
 // A lista registrada é outra consulta; seus filtros não alteram o total da disponibilidade.
 await p.fill('#rentalSearch','Sem locacao QA');await p.select('#rentalStatus','Cancelada');
 assert.deepEqual(await rentalIds(p),[]);assert.equal(await availabilitySummary(p),'Disponíveis: 3 · Indisponíveis: 1 · Total: 4');
 await p.driver.executeScript('const f=document.getElementById("availabilityForm");f.elements.end.value="2099-01-10T12:00";f.elements.end.dispatchEvent(new Event("input",{bubbles:true}));');
 await p.waitText('#availabilityResults','Período alterado. Consulte novamente.');await noAvailabilitySummary(p);
 await p.click('[data-page="agenda"]');await noAvailabilitySummary(p);
 await p.click('#availabilityForm button[type="submit"]');await p.waitText('#availabilityResults [role="alert"]','posterior à retirada');await noAvailabilitySummary(p);
 await p.click('[data-page="agenda"]');await noAvailabilitySummary(p);
 await availability(p,'2099-01-10T08:00','2099-01-10T12:00');
 assert.equal(await availabilitySummary(p),'Disponíveis: 2 · Indisponíveis: 2 · Total: 4');
 assert.deepEqual(await availabilityState(p),before);
});

scenario('resumo recalcula reserva confirmada distingue frota vazia e recupera consulta sem gravacoes extras',async p=>{
 await open(p);await p.click('[data-page="agenda"]');
 const start='2099-01-10T08:15',end='2099-01-10T12:45';await availability(p,start,end);
 const before=await availabilityState(p);
 assert.equal(await availabilitySummary(p),'Disponíveis: 3 · Indisponíveis: 1 · Total: 4');
 await p.click(prepareButton(2));await p.fill('#rf [name="price"]','110.25');
 await p.click('#rf button.primary');await p.waitText('#toast','Reserva registrada.');
 assert.equal(await availabilitySummary(p),'Disponíveis: 2 · Indisponíveis: 2 · Total: 4');
 assert.deepEqual(await availabilityValues(p),{start,end});
 assert.deepEqual(await availabilityStatuses(p),['Indisponível','Indisponível','Disponível','Disponível']);
 const booked=await availabilityState(p);assert.equal(booked.saves.length,1);assert.deepEqual(booked.memory,booked.saved);
 assert.equal(booked.saved.rentals.length,before.saved.rentals.length+1);
 assert.deepEqual(booked.saved.rentals[0],before.saved.rentals[0]);assert.deepEqual(booked.saved.clients,before.saved.clients);assert.deepEqual(booked.saved.fleet,before.saved.fleet);
 const created=booked.saved.rentals.at(-1);assert.equal(created.fleet,2);assert.equal(created.start,start);assert.equal(created.end,end);
 // Estado vazio e restauração são preparação explícita pelo adaptador já existente, não cadastro/remoção reais.
 await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];state.fleet=[];window.rvCloud.save(state).then(()=>done(),e=>done(String(e)));');
 await p.click('[data-page="agenda"]');const empty=await availabilityState(p);assert.equal(empty.saves.length,2);
 assert.equal(await availabilitySummary(p),'Disponíveis: 0 · Indisponíveis: 0 · Total: 0');
 await p.waitText('#availabilityResults','Nenhum reboque cadastrado para consultar.');
 assert.deepEqual(await availabilityStatuses(p),[]);assert.equal((await p.driver.findElements({css:'#availabilityResults button,#availabilityResults table'})).length,0);
 await availability(p,start,end);assert.deepEqual(await availabilityState(p),empty);
 await p.driver.executeAsyncScript('const fleet=arguments[0],done=arguments[arguments.length-1];state.fleet=fleet;window.rvCloud.save(state).then(()=>done(),e=>done(String(e)));',before.saved.fleet);
 await p.click('[data-page="agenda"]');const restored=await availabilityState(p);assert.equal(restored.saves.length,3);
 assert.equal(await availabilitySummary(p),'Disponíveis: 2 · Indisponíveis: 2 · Total: 4');
 assert.deepEqual(await availabilityStatuses(p),['Indisponível','Indisponível','Disponível','Disponível']);
 await availability(p,start,end);assert.deepEqual(await availabilityState(p),restored);
 assert.deepEqual(restored.saved.rentals,booked.saved.rentals);assert.deepEqual(restored.saved.clients,booked.saved.clients);
});

async function visibleAvailabilityIds12(p){
 return p.driver.executeScript('return [...document.querySelectorAll("#availabilityResults [data-prepare-rental]")].map(b=>Number(b.dataset.prepareRental))');
}
scenario('somente disponiveis filtra linhas sem mudar totais e preserva modo editado invalido e filtros independentes',async p=>{
 await p.open('/?qaAvailability=states');await p.waitText('#cloud-status','Sandbox QA');await p.click('[data-page="agenda"]');
 const before=await availabilityState(p);
 assert.equal(await (await p.element('#availabilityOnlyAvailable')).isSelected(),false);
 assert.equal(await (await p.element('#availabilityOnlyAvailable')).getAttribute('aria-controls'),'availabilityResults');
 await (await p.element('#availabilityOnlyAvailable')).sendKeys(' ');
 assert.equal(await (await p.element('#availabilityOnlyAvailable')).isSelected(),true);
 await p.waitText('#availabilityResults','Informe o período e consulte a frota.');await noAvailabilitySummary(p);
 await availability(p,'2099-01-10T08:00','2099-01-10T12:00');
 assert.equal(await availabilitySummary(p),'Disponíveis: 2 · Indisponíveis: 2 · Total: 4');
 assert.deepEqual(await availabilityStatuses(p),['Disponível','Disponível']);assert.deepEqual(await visibleAvailabilityIds12(p),[3,4]);
 await p.click('#availabilityOnlyAvailable');
 assert.deepEqual(await availabilityStatuses(p),['Indisponível','Indisponível','Disponível','Disponível']);
 await p.waitText('#availabilityResults','já está reservado');await p.waitText('#availabilityResults','Confirme a devolução atrasada');
 await p.click('#availabilityOnlyAvailable');await p.fill('#rentalSearch','Sem locacao QA');
 assert.deepEqual(await rentalIds(p),[]);assert.deepEqual(await visibleAvailabilityIds12(p),[3,4]);
 await p.click('[data-page="agenda"]');
 assert.equal(await (await p.element('#availabilityOnlyAvailable')).isSelected(),true);
 assert.deepEqual(await visibleAvailabilityIds12(p),[3,4]);
 await p.driver.executeScript('const f=document.getElementById("availabilityForm");f.elements.end.value=f.elements.start.value;f.elements.end.dispatchEvent(new Event("input",{bubbles:true}));');
 await p.click('#availabilityOnlyAvailable');await p.click('#availabilityOnlyAvailable');
 await p.waitText('#availabilityResults','Período alterado. Consulte novamente.');await noAvailabilitySummary(p);
 assert.deepEqual(await visibleAvailabilityIds12(p),[]);
 await p.click('[data-page="agenda"]');
 assert.equal(await (await p.element('#availabilityOnlyAvailable')).isSelected(),true);
 await p.waitText('#availabilityResults','Período alterado. Consulte novamente.');
 await p.click('#availabilityForm button[type="submit"]');await p.waitText('#availabilityResults [role="alert"]','posterior à retirada');
 await p.click('#availabilityOnlyAvailable');await p.click('#availabilityOnlyAvailable');
 await p.waitText('#availabilityResults [role="alert"]','posterior à retirada');await noAvailabilitySummary(p);
 assert.deepEqual(await visibleAvailabilityIds12(p),[]);
 await availability(p,'2099-01-10T13:00','2099-01-10T14:00');
 assert.equal(await availabilitySummary(p),'Disponíveis: 3 · Indisponíveis: 1 · Total: 4');
 assert.deepEqual(await visibleAvailabilityIds12(p),[1,3,4]);
 assert.deepEqual(await availabilityState(p),before);
 await p.click('[data-page="frota"]');await p.click('[data-page="agenda"]');
 assert.equal(await (await p.element('#availabilityOnlyAvailable')).isSelected(),false);await noAvailabilitySummary(p);
 await p.waitText('#availabilityResults','Informe o período e consulte a frota.');
 assert.deepEqual(await availabilityState(p),before);
});

scenario('somente disponiveis acompanha reserva confirmada distingue nenhuma disponivel de frota vazia e recupera',async p=>{
 await open(p);await p.click('[data-page="agenda"]');
 const start='2099-01-10T08:15',end='2099-01-10T12:45';await availability(p,start,end);
 await p.click('#availabilityOnlyAvailable');const before=await availabilityState(p);
 assert.deepEqual(await visibleAvailabilityIds12(p),[2,3,4]);
 await p.click(prepareButton(2));await p.click('#rf button[type="button"][onclick="closeModal()"]');
 assert.deepEqual(await availabilityState(p),before);
 assert.equal(await (await p.element('#availabilityOnlyAvailable')).isSelected(),true);
 assert.deepEqual(await availabilityValues(p),{start,end});
 await p.click(prepareButton(2));await p.fill('#rf [name="price"]','110.25');
 await p.click('#rf button.primary');await p.waitText('#toast','Reserva registrada.');
 assert.equal(await (await p.element('#availabilityOnlyAvailable')).isSelected(),true);
 assert.deepEqual(await availabilityValues(p),{start,end});assert.deepEqual(await visibleAvailabilityIds12(p),[3,4]);
 assert.equal(await availabilitySummary(p),'Disponíveis: 2 · Indisponíveis: 2 · Total: 4');
 const booked=await availabilityState(p);assert.equal(booked.saves.length,before.saves.length+1);assert.deepEqual(booked.memory,booked.saved);
 assert.deepEqual(booked.saved.rentals.slice(0,-1),before.saved.rentals);
 assert.deepEqual(booked.saved.clients,before.saved.clients);assert.deepEqual(booked.saved.fleet,before.saved.fleet);
 assert.equal(booked.saved.rentals.at(-1).fleet,2);assert.equal(booked.saved.rentals.at(-1).start,start);assert.equal(booked.saved.rentals.at(-1).end,end);
 // Reservas adicionais/frota vazia são fixtures explícitas no adaptador, sem envio ou alteração real.
 const applied=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);
  for(const id of [3,4])next.rentals.push({...structuredClone(next.rentals[0]),id:200+id,fleet:id,
   trailerSnapshot:structuredClone(next.fleet.find(f=>f.id===id))});
  window.rvCloud.save(next).then(()=>{state=next;render();done('ok');},e=>done(String(e)));`);
 assert.equal(applied,'ok');const full=await availabilityState(p);assert.equal(full.saves.length,booked.saves.length+1);
 await p.waitText('#availabilityResults','Nenhum reboque disponível no período consultado.');
 assert.equal(await availabilitySummary(p),'Disponíveis: 0 · Indisponíveis: 4 · Total: 4');
 assert.deepEqual(await visibleAvailabilityIds12(p),[]);assert.equal((await p.driver.findElements({css:'#availabilityResults table'})).length,0);
 await p.click('#availabilityOnlyAvailable');assert.deepEqual(await availabilityStatuses(p),Array(4).fill('Indisponível'));
 await p.click('#availabilityOnlyAvailable');await p.waitText('#availabilityResults','Nenhum reboque disponível');
 assert.deepEqual(await availabilityState(p),full);
 await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);next.fleet=[];
  window.rvCloud.save(next).then(()=>{state=next;render();done();},e=>done(String(e)));`);
 const empty=await availabilityState(p);assert.equal(empty.saves.length,full.saves.length+1);
 await p.waitText('#availabilityResults','Nenhum reboque cadastrado para consultar.');
 assert.equal(await availabilitySummary(p),'Disponíveis: 0 · Indisponíveis: 0 · Total: 0');
 assert.equal(await (await p.element('#availabilityOnlyAvailable')).isSelected(),true);
 await availability(p,start,end);assert.deepEqual(await availabilityState(p),empty);
 await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=arguments[0];window.rvCloud.save(next).then(()=>{state=next;render();done();},e=>done(String(e)));`,booked.saved);
 const restored=await availabilityState(p);assert.equal(restored.saves.length,empty.saves.length+1);
 assert.equal(await (await p.element('#availabilityOnlyAvailable')).isSelected(),true);
 assert.deepEqual(await visibleAvailabilityIds12(p),[3,4]);assert.deepEqual(await availabilityValues(p),{start,end});
 assert.equal(await availabilitySummary(p),'Disponíveis: 2 · Indisponíveis: 2 · Total: 4');
 assert.deepEqual(restored.saved,booked.saved);assert.deepEqual(restored.memory,restored.saved);
 await p.click('#availabilityOnlyAvailable');assert.deepEqual(await availabilityState(p),restored);
});


scenario('unidade exata na disponibilidade combina motivos e somente disponiveis sem alterar total ou submeter edicao',async p=>{
 await p.open('/?qaAvailability=states');await p.waitText('#cloud-status','Sandbox QA');await p.click('[data-page="agenda"]');
 const literal='Unidade <b id="qa-availability-fleet">12 & "QA"</b>';
 const result=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);
  next.fleet.push({...structuredClone(next.fleet[0]),id:12,name:arguments[0],plate:'QAA1B23'});
  window.rvCloud.save(next).then(()=>{state=next;render();done('ok');},e=>done(String(e)));`,literal);assert.equal(result,'ok');
 const before=await availabilityState(p);
 await p.select('#availabilityFleet','12');await p.waitText('#availabilityResults','Informe o período e consulte a frota.');await noAvailabilitySummary(p);
 assert.equal(await (await p.element('#availabilityFleet')).getAttribute('aria-controls'),'availabilityResults');
 assert.equal(await p.driver.executeScript('return document.getElementById("qa-availability-fleet")'),null);
 assert.equal(await p.driver.executeScript('return [...document.getElementById("availabilityFleet").options].find(o=>o.value==="12").textContent'),literal+' · QAA1B23');
 await availability(p,'2099-01-10T08:00','2099-01-10T12:00');
 assert.deepEqual(await visibleAvailabilityIds12(p),[12]);assert.deepEqual(await availabilityStatuses(p),['Disponível']);
 assert.equal(await availabilitySummary(p),'Disponíveis: 3 · Indisponíveis: 2 · Total: 5');
 await p.select('#availabilityFleet','1');assert.deepEqual(await availabilityStatuses(p),['Indisponível']);await p.waitText('#availabilityResults','já está reservado');
 await p.click('#availabilityOnlyAvailable');await p.waitText('#availabilityResults','O reboque selecionado não está disponível');
 assert.deepEqual(await visibleAvailabilityIds12(p),[]);assert.equal(await availabilitySummary(p),'Disponíveis: 3 · Indisponíveis: 2 · Total: 5');
 await p.select('#availabilityFleet','2');await p.click('#availabilityOnlyAvailable');await p.waitText('#availabilityResults','Confirme a devolução atrasada');
 await p.select('#availabilityFleet','12');await p.fill('#rentalSearch','Sem locacao QA');
 assert.deepEqual(await rentalIds(p),[]);assert.deepEqual(await visibleAvailabilityIds12(p),[12]);
 await p.click('[data-page="agenda"]');assert.equal(await (await p.element('#availabilityFleet')).getAttribute('value'),'12');
 assert.deepEqual(await visibleAvailabilityIds12(p),[12]);
 await p.driver.executeScript('const f=document.getElementById("availabilityForm");f.elements.end.value=f.elements.start.value;f.elements.end.dispatchEvent(new Event("input",{bubbles:true}));');
 await p.select('#availabilityFleet','1');await p.waitText('#availabilityResults','Período alterado. Consulte novamente.');await noAvailabilitySummary(p);
 await p.click('[data-page="agenda"]');assert.equal(await (await p.element('#availabilityFleet')).getAttribute('value'),'1');await noAvailabilitySummary(p);
 await p.click('#availabilityForm button[type="submit"]');await p.waitText('#availabilityResults [role="alert"]','posterior à retirada');
 await p.select('#availabilityFleet','12');await p.waitText('#availabilityResults [role="alert"]','posterior à retirada');await noAvailabilitySummary(p);
 await availability(p,'2099-01-10T13:00','2099-01-10T14:00');await p.select('#availabilityFleet','1');
 assert.deepEqual(await visibleAvailabilityIds12(p),[1]);assert.equal(await availabilitySummary(p),'Disponíveis: 4 · Indisponíveis: 1 · Total: 5');
 assert.deepEqual(await availabilityState(p),before);
 await p.click('[data-page="frota"]');await p.click('[data-page="agenda"]');
 assert.equal(await (await p.element('#availabilityFleet')).getAttribute('value'),'');await noAvailabilitySummary(p);
 assert.equal(await (await p.element('#availabilityOnlyAvailable')).isSelected(),false);assert.deepEqual(await availabilityState(p),before);
});
scenario('unidade selecionada acompanha preparar cancelar confirmar e desaparecimento da opcao sem gravacoes de consulta',async p=>{
 await open(p);await p.click('[data-page="agenda"]');const start='2099-01-10T08:15',end='2099-01-10T12:45';
 await p.select('#availabilityFleet','2');await availability(p,start,end);await p.click('#availabilityOnlyAvailable');
 const before=await availabilityState(p);assert.deepEqual(await visibleAvailabilityIds12(p),[2]);
 await p.click(prepareButton(2));await p.click('#rf button[type="button"][onclick="closeModal()"]');assert.deepEqual(await availabilityState(p),before);
 assert.equal(await (await p.element('#availabilityFleet')).getAttribute('value'),'2');
 await p.click(prepareButton(2));await p.fill('#rf [name="price"]','110.25');await p.click('#rf button.primary');await p.waitText('#toast','Reserva registrada.');
 assert.equal(await (await p.element('#availabilityFleet')).getAttribute('value'),'2');
 assert.equal(await (await p.element('#availabilityOnlyAvailable')).isSelected(),true);assert.deepEqual(await availabilityValues(p),{start,end});
 await p.waitText('#availabilityResults','O reboque selecionado não está disponível');assert.deepEqual(await visibleAvailabilityIds12(p),[]);
 assert.equal(await availabilitySummary(p),'Disponíveis: 2 · Indisponíveis: 2 · Total: 4');
 const booked=await availabilityState(p);assert.equal(booked.saves.length,before.saves.length+1);assert.deepEqual(booked.memory,booked.saved);
 assert.deepEqual(booked.saved.rentals.slice(0,-1),before.saved.rentals);assert.deepEqual(booked.saved.clients,before.saved.clients);assert.deepEqual(booked.saved.fleet,before.saved.fleet);
 const created=booked.saved.rentals.at(-1);assert.equal(created.fleet,2);assert.equal(created.start,start);assert.equal(created.end,end);assert.equal(created.price,110.25);
 await p.click('#availabilityOnlyAvailable');assert.deepEqual(await availabilityStatuses(p),['Indisponível']);assert.deepEqual(await availabilityState(p),booked);
 // Remoção/restauração da unidade é fixture explícita do adaptador, sem alterar frota real.
 const removed=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);
  next.fleet=next.fleet.filter(f=>String(f.id)!=='2');
  window.rvCloud.save(next).then(()=>{state=next;render();done('ok');},e=>done(String(e)));`);assert.equal(removed,'ok');
 const received=await availabilityState(p);assert.equal(received.saves.length,booked.saves.length+1);
 assert.equal(await (await p.element('#availabilityFleet')).getAttribute('value'),'');
 assert.equal(await availabilitySummary(p),'Disponíveis: 2 · Indisponíveis: 1 · Total: 3');
 assert.deepEqual(await visibleAvailabilityIds12(p),[3,4]);assert.deepEqual(received.saved.rentals,booked.saved.rentals);
 await p.select('#availabilityFleet','3');assert.deepEqual(await visibleAvailabilityIds12(p),[3]);assert.deepEqual(await availabilityState(p),received);
 const restored=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=arguments[0];window.rvCloud.save(next).then(()=>{state=next;render();done('ok');},e=>done(String(e)));`,booked.saved);assert.equal(restored,'ok');
 const restoredState=await availabilityState(p);assert.equal(restoredState.saves.length,received.saves.length+1);assert.deepEqual(restoredState.saved,booked.saved);
 assert.equal(await (await p.element('#availabilityFleet')).getAttribute('value'),'3');
 await p.select('#availabilityFleet','2');await p.click('#availabilityOnlyAvailable');await p.waitText('#availabilityResults','O reboque selecionado não está disponível');
 assert.deepEqual(await availabilityState(p),restoredState);
});

import { Key } from 'selenium-webdriver';
scenario('limpar filtros da disponibilidade conserva periodo consulta explicita e outros filtros com foco pelo teclado',async p=>{
 await p.open('/?qaAvailability=states');await p.waitText('#cloud-status','Sandbox QA');await p.click('[data-page="agenda"]');
 const before=await availabilityState(p),initial=await availabilityValues(p);
 assert.equal(await (await p.element('#availabilityClearFilters')).isEnabled(),false);
 assert.equal(await (await p.element('#availabilityClearFilters')).getAttribute('aria-controls'),'availabilityResults');
 await p.fill('#rentalSearch','Cliente QA');await p.select('#rentalStatus','Reservada');const registered=await rentalFilterValues(p);
 await p.select('#availabilityFleet','2');await p.click('#availabilityOnlyAvailable');
 assert.equal(await (await p.element('#availabilityClearFilters')).isEnabled(),true);
 await (await p.element('#availabilityClearFilters')).sendKeys(Key.ENTER);
 assert.equal(await (await p.element('#availabilityFleet')).getAttribute('value'),'');
 assert.equal(await (await p.element('#availabilityOnlyAvailable')).isSelected(),false);
 assert.equal(await (await p.element('#availabilityClearFilters')).isEnabled(),false);
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'availabilityFleet');
 assert.deepEqual(await availabilityValues(p),initial);await noAvailabilitySummary(p);
 await p.waitText('#availabilityResults','Informe o período e consulte a frota.');
 const start='2099-01-10T08:00',end='2099-01-10T12:00';
 await p.select('#availabilityFleet','3');await p.click('#availabilityOnlyAvailable');await availability(p,start,end);
 assert.deepEqual(await visibleAvailabilityIds12(p),[3]);
 await p.click('[data-page="agenda"]');assert.equal(await (await p.element('#availabilityClearFilters')).isEnabled(),true);
 await p.click('#availabilityClearFilters');
 assert.deepEqual(await availabilityStatuses(p),['Indisponível','Indisponível','Disponível','Disponível']);
 assert.equal(await availabilitySummary(p),'Disponíveis: 2 · Indisponíveis: 2 · Total: 4');
 assert.deepEqual(await availabilityValues(p),{start,end});assert.deepEqual(await rentalFilterValues(p),registered);
 await p.select('#availabilityFleet','1');await p.click('#availabilityOnlyAvailable');
 await p.driver.executeScript('const f=document.getElementById("availabilityForm");f.elements.end.value=f.elements.start.value;f.elements.end.dispatchEvent(new Event("input",{bubbles:true}));');
 await p.click('#availabilityClearFilters');await p.waitText('#availabilityResults','Período alterado. Consulte novamente.');await noAvailabilitySummary(p);
 assert.deepEqual(await availabilityValues(p),{start,end:start});
 await p.click('#availabilityForm button[type="submit"]');await p.waitText('#availabilityResults [role="alert"]','posterior à retirada');
 await p.select('#availabilityFleet','1');await (await p.element('#availabilityClearFilters')).sendKeys(Key.ENTER);
 await p.waitText('#availabilityResults [role="alert"]','posterior à retirada');await noAvailabilitySummary(p);
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'availabilityFleet');
 await availability(p,start,end);assert.deepEqual(await availabilityValues(p),{start,end});
 assert.deepEqual(await availabilityState(p),before);assert.deepEqual(await rentalFilterValues(p),registered);
});
scenario('limpar disponibilidade acompanha reserva confirmada e frota vazia sem novas gravacoes da consulta',async p=>{
 await open(p);await p.click('[data-page="agenda"]');const start='2099-01-10T08:15',end='2099-01-10T12:45';
 await p.select('#availabilityFleet','2');await p.click('#availabilityOnlyAvailable');await availability(p,start,end);
 const before=await availabilityState(p);await p.click(prepareButton(2));await p.click('#rf button[type="button"][onclick="closeModal()"]');
 await p.click('#availabilityClearFilters');assert.deepEqual(await availabilityState(p),before);
 assert.deepEqual(await visibleAvailabilityIds12(p),[2,3,4]);
 await p.select('#availabilityFleet','2');await p.click('#availabilityOnlyAvailable');await p.click(prepareButton(2));
 await p.fill('#rf [name="price"]','110.25');await p.click('#rf button.primary');await p.waitText('#toast','Reserva registrada.');
 const booked=await availabilityState(p);assert.equal(booked.saves.length,before.saves.length+1);assert.deepEqual(booked.memory,booked.saved);
 assert.deepEqual(booked.saved.rentals.slice(0,-1),before.saved.rentals);assert.deepEqual(booked.saved.clients,before.saved.clients);assert.deepEqual(booked.saved.fleet,before.saved.fleet);
 const created=booked.saved.rentals.at(-1);assert.equal(created.fleet,2);assert.equal(created.start,start);assert.equal(created.end,end);assert.equal(created.price,110.25);
 assert.equal(await (await p.element('#availabilityClearFilters')).isEnabled(),true);await p.click('#availabilityClearFilters');
 assert.deepEqual(await availabilityStatuses(p),['Indisponível','Indisponível','Disponível','Disponível']);
 assert.equal(await availabilitySummary(p),'Disponíveis: 2 · Indisponíveis: 2 · Total: 4');assert.deepEqual(await availabilityValues(p),{start,end});
 assert.deepEqual(await availabilityState(p),booked);
 const result=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);next.fleet=[];
  window.rvCloud.save(next).then(()=>{state=next;render();done('ok');},e=>done(String(e)));`);assert.equal(result,'ok');
 const empty=await availabilityState(p);assert.equal(empty.saves.length,booked.saves.length+1);
 await p.click('#availabilityOnlyAvailable');assert.equal(await (await p.element('#availabilityClearFilters')).isEnabled(),true);
 await p.click('#availabilityClearFilters');assert.equal(await (await p.element('#availabilityClearFilters')).isEnabled(),false);
 assert.equal(await availabilitySummary(p),'Disponíveis: 0 · Indisponíveis: 0 · Total: 0');await p.waitText('#availabilityResults','Nenhum reboque cadastrado');
 assert.deepEqual(await availabilityValues(p),{start,end});assert.deepEqual(await availabilityState(p),empty);
 const restored=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=arguments[0];window.rvCloud.save(next).then(()=>{state=next;render();done('ok');},e=>done(String(e)));`,booked.saved);assert.equal(restored,'ok');
 const received=await availabilityState(p);assert.equal(received.saves.length,empty.saves.length+1);assert.deepEqual(received.saved,booked.saved);
 assert.equal(await (await p.element('#availabilityClearFilters')).isEnabled(),false);
 assert.deepEqual(await availabilityValues(p),{start,end});assert.deepEqual(await visibleAvailabilityIds12(p),[3,4]);
});


async function availabilityConflictIds(p){
 return p.driver.executeScript('return [...document.querySelectorAll("#availabilityResults [data-availability-rental]")].map(b=>Number(b.dataset.availabilityRental))');
}
scenario('impedimentos mostram reserva e devolucao atrasada com ano e detalhe sem gravar',async p=>{
 await p.open('/?qaAvailability=states');await p.waitText('#cloud-status','Sandbox QA');await p.click('[data-page="agenda"]');
 const before=await availabilityState(p),start='2099-01-10T08:00',end='2099-01-10T12:00';
 await p.fill('#rentalSearch','Cliente QA');const filters=await rentalFilterValues(p);
 await availability(p,start,end);
 assert.deepEqual(await availabilityConflictIds(p),[100,101]);
 assert.equal(await availabilitySummary(p),'Disponíveis: 2 · Indisponíveis: 2 · Total: 4');
 for(const [row,id,status,year] of [[1,100,'Reservada','2099'],[2,101,'Em locação','2020']]){
  const selector='#availabilityResults tbody tr:nth-child('+row+') details';
  await p.click(selector+' summary');const text=await p.text(selector);
  assert.ok(text.includes(status));assert.ok(text.includes(year));assert.ok(text.includes('07:00'));assert.ok(text.includes('13:00'));
  await p.click('[data-availability-rental="'+id+'"]');await p.waitText('#modal','Cliente QA');await p.waitText('#modal',status);
  assert.equal(await p.driver.executeScript('return document.getElementById("modal").open'),true);
  await p.click('#modal button[aria-label="Fechar"]');
  assert.equal(await p.driver.executeScript('return document.getElementById("modal").open'),false);
  assert.deepEqual(await availabilityValues(p),{start,end});assert.deepEqual(await rentalFilterValues(p),filters);
  assert.deepEqual(await availabilityState(p),before);
 }
 await p.select('#availabilityFleet','1');assert.deepEqual(await availabilityConflictIds(p),[100]);
 await p.click('#availabilityOnlyAvailable');assert.deepEqual(await availabilityConflictIds(p),[]);
 await p.click('#availabilityClearFilters');assert.deepEqual(await availabilityConflictIds(p),[100,101]);
 await p.driver.executeScript('const f=document.getElementById("availabilityForm");f.elements.end.value=f.elements.start.value;f.elements.end.dispatchEvent(new Event("input",{bubbles:true}));');
 assert.deepEqual(await availabilityConflictIds(p),[]);
 await p.click('#availabilityForm button[type="submit"]');await p.waitText('#availabilityResults [role="alert"]','posterior à retirada');
 assert.deepEqual(await availabilityConflictIds(p),[]);assert.deepEqual(await availabilityState(p),before);
});
scenario('impedimentos incluem todas sobreposicoes excluem bordas e recusam acao obsoleta',async p=>{
 await open(p);await p.click('[data-page="agenda"]');
 const applied=await p.driver.executeAsyncScript('const done=arguments[arguments.length-1],next=structuredClone(state);next.rentals.push({...structuredClone(next.rentals[0]),id:104,start:"2099-01-10T09:00",end:"2099-01-10T11:00"},{...structuredClone(next.rentals[0]),id:105,start:"2099-01-10T12:00",end:"2099-01-10T13:00"});window.rvCloud.save(next).then(()=>{state=next;render();done("ok")},e=>done(String(e)))');
 assert.equal(applied,'ok');const before=await availabilityState(p),start='2099-01-10T08:00',end='2099-01-10T12:00';
 await p.select('#availabilityFleet','1');await availability(p,start,end);
 assert.deepEqual(await availabilityConflictIds(p),[100,104]);
 await p.click('#availabilityResults details summary');await p.waitText('#availabilityResults details','Locações que impedem este período (2)');
 await p.click('[data-availability-rental="104"]');await p.waitText('#modal','09:00');await p.waitText('#modal','11:00');
 await p.click('#modal button[aria-label="Fechar"]');assert.deepEqual(await availabilityState(p),before);
 // Mudança recebida em memória simula ação antiga; não grava nem altera a fixture persistida.
 await p.driver.executeScript('state.rentals.find(r=>r.id===104).status="Cancelada"');
 const changed=await availabilityState(p);
 await p.click('[data-availability-rental="104"]');
 assert.equal(await p.driver.executeScript('return document.getElementById("modal").open'),false);
 assert.deepEqual(await availabilityConflictIds(p),[100]);assert.deepEqual(await availabilityState(p),changed);
 await availability(p,'2099-01-10T13:00','2099-01-10T14:00');
 assert.deepEqual(await availabilityConflictIds(p),[]);assert.deepEqual(await availabilityStatuses(p),['Disponível']);
 assert.deepEqual(await visibleAvailabilityIds12(p),[1]);assert.deepEqual(await availabilityState(p),changed);
 assert.equal(changed.saves.length,before.saves.length);assert.deepEqual(changed.saved,before.saved);
});

scenario('impedimentos identificam clientes atuais historicos e ausentes como texto sem gravar',async p=>{
 await open(p);await p.click('[data-page="agenda"]');
 const applied=await p.driver.executeAsyncScript('const done=arguments[arguments.length-1],next=structuredClone(state);next.clients[0].name="Atual <img src=x onerror=alert(1)> & QA";next.rentals[0].clientSnapshot={name:"Nome anterior"};next.rentals.push({...structuredClone(next.rentals[0]),id:104,client:99,clientSnapshot:{name:"Histórico <script>QA</script>"}},{...structuredClone(next.rentals[0]),id:105,client:98,clientSnapshot:null});window.rvCloud.save(next).then(()=>{state=next;render();done("ok")},e=>done(String(e)))');
 assert.equal(applied,'ok');const before=await availabilityState(p),start='2099-01-10T08:00',end='2099-01-10T12:00';
 await p.fill('#rentalSearch','Nome anterior');const filters=await rentalFilterValues(p);
 await p.select('#availabilityFleet','1');await availability(p,start,end);
 await p.click('#availabilityResults details summary');
 const labels=await p.driver.executeScript('return [...document.querySelectorAll("#availabilityResults details li")].map(li=>li.textContent)');
 assert.equal(labels.length,3);
 assert.ok(labels[0].includes('Cliente: Atual <img src=x onerror=alert(1)> & QA'));
 assert.ok(!labels[0].includes('Nome anterior'));
 assert.ok(labels[1].includes('Cliente: Histórico <script>QA</script>'));
 assert.ok(labels[2].includes('Cliente: Cliente não encontrado'));
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#availabilityResults img,#availabilityResults script").length'),0);
 assert.deepEqual(await availabilityConflictIds(p),[100,104,105]);
 await p.click('[data-availability-rental="100"]');await p.waitText('#modal','Nome anterior');
 assert.equal(await p.text('#modal .modalbody h2'),'Nome anterior');
 await p.click('#modal button[aria-label="Fechar"]');
 assert.deepEqual(await availabilityValues(p),{start,end});assert.deepEqual(await rentalFilterValues(p),filters);
 await p.click('#availabilityOnlyAvailable');assert.deepEqual(await availabilityConflictIds(p),[]);
 await p.click('#availabilityOnlyAvailable');assert.deepEqual(await availabilityConflictIds(p),[100,104,105]);
 await availability(p,'2099-01-10T13:00','2099-01-10T14:00');assert.deepEqual(await availabilityConflictIds(p),[]);
 assert.deepEqual(await availabilityStatuses(p),['Disponível']);assert.deepEqual(await availabilityState(p),before);
});


scenario('cada locacao impeditiva explica sobreposicao ou devolucao atrasada',async p=>{
 await open(p);await p.click('[data-page="agenda"]');
 const applied=await p.driver.executeAsyncScript('const done=arguments[arguments.length-1],next=structuredClone(state);next.rentals.push({...structuredClone(next.rentals[0]),id:106,status:"Em locação",start:"2025-01-10T07:00",end:"2025-01-10T13:00"});window.rvCloud.save(next).then(()=>{state=next;render();done("ok")},e=>done(String(e)))');
 assert.equal(applied,'ok');
 const before=await availabilityState(p);
 await p.select('#availabilityFleet','1');
 await availability(p,'2099-01-10T08:00','2099-01-10T12:00');
 await p.click('#availabilityResults details summary');
 const reasons=()=>p.driver.executeScript('return [...document.querySelectorAll("#availabilityResults details li")].map(li=>[li.querySelector("button").dataset.availabilityRental,li.querySelector(".availability-blocker-reason").textContent])');
 assert.deepEqual(await reasons(),[
  ['100','Este reboque já está reservado nesse intervalo.'],
  ['106','Confirme a devolução atrasada antes de reservar este reboque.']
 ]);
 await availability(p,'2099-01-10T13:00','2099-01-10T14:00');
 assert.deepEqual(await reasons(),[['106','Confirme a devolução atrasada antes de reservar este reboque.']]);
 assert.deepEqual(await availabilityState(p),before);
});


scenario('painel ordena devolucoes pela data combinada sem alterar as locacoes',async p=>{
 await open(p);
 const prepared=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);
  const base=next.rentals[0];
  next.rentals=[
   {...base,id:2101,start:'2099-02-02T08:00',end:'2099-02-02T11:00',status:'Em locação'},
   {...base,id:2102,start:'2099-01-27T08:00',end:'2099-01-28T11:00',status:'Em locação'},
   {...base,id:2103,start:'2099-01-27T08:00',end:'2099-01-28T09:00',status:'Em locação'},
   {...base,id:2104,start:'2099-01-27T08:00',end:'2099-01-28T08:00',status:'Concluída'}
  ];
  window.rvCloud.save(next).then(()=>{state=next;render();done('ok');},error=>done(String(error))); `);
 assert.equal(prepared,'ok');
 const before=await availabilityState(p);
 const ids=()=>p.driver.executeScript(`return [...document.querySelectorAll('#main .split .listrow button')].map(b=>b.getAttribute('onclick'))`);
 assert.deepEqual(await ids(),['detail(2103)','detail(2102)','detail(2101)']);
 await p.click('button[onclick="openSummary(\'alugados\')"]');
 const summary=await p.driver.executeScript(`return [...document.querySelectorAll('#modal .summaryrow button')].map(b=>b.getAttribute('onclick'))`);
 assert.deepEqual(summary,["summaryDetail(2103,'alugados')","summaryDetail(2102,'alugados')","summaryDetail(2101,'alugados')"]);
 await p.click('#modal button[aria-label="Fechar"]');
 assert.deepEqual(await ids(),['detail(2103)','detail(2102)','detail(2101)']);
 assert.deepEqual(await availabilityState(p),before);
});


scenario('ordena locacoes pela retirada sem regravar e preserva a ordem apos redesenho',async p=>{
 await open(p);
 const prepared=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state),base=next.rentals[0];
  next.rentals=[
   {...base,id:2201,start:'2099-01-20T08:00',end:'2099-01-20T11:00',status:'Reservada'},
   {...base,id:2202,start:'2099-01-10T08:00',end:'2099-01-10T11:00',status:'Em locação'},
   {...base,id:2203,start:'2099-01-20T08:00',end:'2099-01-20T11:00',status:'Reservada'},
   {...base,id:2204,start:'2099-02-01T08:00',end:'2099-02-01T11:00',status:'Cancelada'}
  ];
  window.rvCloud.save(next).then(()=>{state=next;render();done('ok');},error=>done(String(error))); `);
 assert.equal(prepared,'ok');
 await p.click('[data-page="agenda"]');
 const before=await availabilityState(p);
 assert.deepEqual(await rentalIds(p),[2204,2203,2202,2201]);
 await p.select('#rentalOrder','asc');
 assert.deepEqual(await rentalIds(p),[2202,2203,2201,2204]);
 await p.select('#rentalOrder','desc');
 assert.deepEqual(await rentalIds(p),[2204,2203,2201,2202]);
 await p.select('#rentalStatus','Reservada');
 assert.deepEqual(await rentalIds(p),[2203,2201]);
 await p.driver.executeScript('render()');
 assert.equal(await (await p.element('#rentalOrder')).getAttribute('value'),'desc');
 assert.deepEqual(await rentalIds(p),[2203,2201]);
 await p.click('#clearRentalFilters');
 assert.equal(await (await p.element('#rentalOrder')).getAttribute('value'),'');
 assert.deepEqual(await rentalIds(p),[2204,2203,2202,2201]);
 assert.deepEqual(await availabilityState(p),before);
});


scenario('preserva detalhes de impedimentos ainda visiveis ao filtrar e redesenhar disponibilidade',async p=>{
 await p.open('/?qaAvailability=states');await p.waitText('#cloud-status','Sandbox QA');await p.click('[data-page="agenda"]');
 const before=await availabilityState(p),start='2099-01-10T08:00',end='2099-01-10T12:00';
 const expanded=()=>p.driver.executeScript('return [...document.querySelectorAll("#availabilityResults details[open]")].map(d=>d.dataset.availabilityFleet)');
 await availability(p,start,end);
 assert.deepEqual(await availabilityConflictIds(p),[100,101]);
 assert.deepEqual(await expanded(),[]);
 await p.click('#availabilityResults details[data-availability-fleet="1"] summary');
 assert.deepEqual(await expanded(),['1']);
 await p.select('#availabilityFleet','1');
 assert.deepEqual(await availabilityConflictIds(p),[100]);
 assert.deepEqual(await expanded(),['1']);
 await p.driver.executeScript('render()');
 assert.deepEqual(await availabilityValues(p),{start,end});
 assert.deepEqual(await expanded(),['1']);
 await p.click('[data-availability-rental="100"]');
 await p.waitText('#modal','Cliente QA');
 await p.click('#modal button[aria-label="Fechar"]');
 assert.deepEqual(await expanded(),['1']);

 await availability(p,'2099-01-10T09:00','2099-01-10T12:00');
 assert.deepEqual(await availabilityConflictIds(p),[100]);
 assert.deepEqual(await expanded(),[]);
 assert.deepEqual(await availabilityState(p),before);
});


scenario('atalhos usam o dia da agenda para preencher manha e tarde sem reservar',async p=>{
 await open(p);await p.click('[data-page="agenda"]');const before=await availabilityState(p);
 await availability(p,'2099-01-10T08:00','2099-01-10T12:00');
 assert.deepEqual(await availabilityConflictIds(p),[100]);
 const setDay=day=>p.driver.executeScript(`const input=document.getElementById('agendaDate');input.value=arguments[0];input.dispatchEvent(new Event('change',{bubbles:true}));`,day);
 await setDay('');
 await p.click('#availabilityMorning');await p.waitText('#availabilityPresetStatus','Escolha um dia na agenda');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'agendaDate');
 assert.deepEqual(await availabilityValues(p),{start:'2099-01-10T08:00',end:'2099-01-10T12:00'});
 assert.deepEqual(await availabilityConflictIds(p),[100]);
 await setDay('2099-01-10');
 await p.click('#availabilityAfternoon');
 assert.deepEqual(await availabilityValues(p),{start:'2099-01-10T13:30',end:'2099-01-10T19:30'});
 await p.waitText('#availabilityResults','Período alterado. Consulte novamente.');
 assert.deepEqual(await availabilityStatuses(p),[]);
 await p.click('#availabilityForm button[type="submit"]');
 assert.deepEqual(await availabilityStatuses(p),Array(4).fill('Disponível'));
 await p.click('#availabilityMorning');
 assert.deepEqual(await availabilityValues(p),{start:'2099-01-10T07:00',end:'2099-01-10T13:00'});
 assert.deepEqual(await availabilityStatuses(p),[]);
 await p.click('#availabilityForm button[type="submit"]');
 assert.deepEqual(await availabilityConflictIds(p),[100]);
 assert.deepEqual(await availabilityState(p),before);
});


scenario('ordena locacoes por devolucao mantendo filtros e registros',async p=>{
 await open(p);
 const ok=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state),base=next.rentals[0];
 next.rentals=[
 {...base,id:2301,start:'2099-01-10T08:00',end:'2099-01-12T11:00',status:'Reservada'},
 {...base,id:2302,start:'2099-01-10T09:00',end:'2099-01-11T11:00',status:'Em locação'},
 {...base,id:2303,start:'2099-01-10T10:00',end:'2099-01-12T11:00',status:'Reservada'}
 ];
 window.rvCloud.save(next).then(()=>{state=next;render();done('ok')},e=>done(String(e)));`);
 assert.equal(ok,'ok');await p.click('[data-page="agenda"]');
 const before=await availabilityState(p);
 await p.select('#rentalOrder','end-asc');assert.deepEqual(await rentalIds(p),[2302,2303,2301]);
 await p.select('#rentalOrder','end-desc');assert.deepEqual(await rentalIds(p),[2303,2301,2302]);
 await p.select('#rentalStatus','Reservada');assert.deepEqual(await rentalIds(p),[2303,2301]);
 await p.driver.executeScript('render()');
 assert.equal(await (await p.element('#rentalOrder')).getAttribute('value'),'end-desc');
 assert.deepEqual(await rentalIds(p),[2303,2301]);
 await p.click('#clearRentalFilters');assert.deepEqual(await rentalIds(p),[2303,2302,2301]);
 assert.deepEqual(await availabilityState(p),before);
});

scenario('atalho consulta locacoes que atravessam o dia da agenda mantendo outros criterios',async p=>{
 await p.open('/?qaRentals=periods');await p.waitText('#cloud-status','Sandbox QA');await p.click('[data-page="agenda"]');
 const before=await availabilityState(p);
 await availability(p,'2099-01-20T08:00','2099-01-20T12:00');
 const availabilityBefore=await p.text('#availabilityResults');
 await p.fill('#rentalSearch','Cliente QA');await p.select('#rentalOrder','end-desc');
 await p.driver.executeScript("document.getElementById('agendaDate').value='2099-01-12';document.getElementById('agendaDate').dispatchEvent(new Event('change',{bubbles:true}));");
 await p.click('#rentalUseAgendaDay');
 assert.equal(await (await p.element('#rentalFrom')).getAttribute('value'),'2099-01-12');
 assert.equal(await (await p.element('#rentalUntil')).getAttribute('value'),'2099-01-12');
 assert.deepEqual(await rentalIds(p),[101,100]);
 assert.equal(await (await p.element('#rentalSearch')).getAttribute('value'),'Cliente QA');
 assert.equal(await (await p.element('#rentalOrder')).getAttribute('value'),'end-desc');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'rentalFrom');
 await p.waitText('#rentalCount','2 de 4 locações');
 await p.select('#rentalStatus','Reservada');await p.select('#rentalFleet','1');await p.select('#rentalBalance','pendente');
 await p.click('#rentalUseAgendaDay');assert.deepEqual(await rentalIds(p),[100]);
 await p.driver.executeScript('render()');assert.deepEqual(await rentalIds(p),[100]);
 assert.equal(await (await p.element('#rentalStatus')).getAttribute('value'),'Reservada');
 assert.equal(await (await p.element('#rentalFleet')).getAttribute('value'),'1');
 assert.equal(await (await p.element('#rentalBalance')).getAttribute('value'),'pendente');
 assert.equal(await (await p.element('#rentalOrder')).getAttribute('value'),'end-desc');
 assert.equal(await p.text('#availabilityResults'),availabilityBefore);
 assert.deepEqual(await availabilityValues(p),{start:'2099-01-20T08:00',end:'2099-01-20T12:00'});
 await p.click('#clearRentalFilters');assert.deepEqual(await rentalIds(p),[103,102,101,100]);
 assert.deepEqual(await availabilityState(p),before);
});

scenario('atalho sem dia preserva consulta anterior e pede correcao sem gravar',async p=>{
 await open(p);await p.click('[data-page="agenda"]');const before=await availabilityState(p);
 await p.driver.executeScript("document.getElementById('agendaDate').value='2099-01-10';");
 await p.click('#rentalUseAgendaDay');assert.deepEqual(await rentalIds(p),[100]);
 const filters=await rentalFilterValues(p);
 await p.driver.executeScript("document.getElementById('agendaDate').value='';document.getElementById('agendaDate').dispatchEvent(new Event('change',{bubbles:true}));");
 await p.click('#rentalUseAgendaDay');await p.waitText('#toast','Escolha um dia na agenda');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'agendaDate');
 assert.deepEqual(await rentalFilterValues(p),filters);assert.deepEqual(await rentalIds(p),[100]);
 await p.driver.executeScript("document.getElementById('agendaDate').value='2099-01-11';");
 await p.click('#rentalUseAgendaDay');assert.deepEqual(await rentalIds(p),[]);
 await p.waitText('#rentalCount','0 de 1 locações');
 assert.equal(await (await p.element('#rentalFrom')).getAttribute('value'),'2099-01-11');
 assert.equal(await (await p.element('#rentalUntil')).getAttribute('value'),'2099-01-11');
 assert.deepEqual(await availabilityState(p),before);
});

scenario('calendarios e resumos preservam consultas com cliente ausente e escapam nomes',async p=>{
 await open(p);
 const ok=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state),base=next.rentals[0],day=today();
 next.clients[0].name='Atual <b>QA</b>';
 next.fleet=[1,2,3].map(id=>({...next.fleet[0],id,name:'Unidade QA '+id}));
 next.rentals=[
 {...base,id:2401,client:'1',fleet:1,clientSnapshot:{name:'Anterior'},status:'Em locação'},
 {...base,id:2402,client:99,fleet:2,clientSnapshot:{name:'Histórico <img src=x>'},status:'Em locação'},
 {...base,id:2403,client:98,fleet:3,clientSnapshot:null,status:'Em locação'}
 ].map(r=>({...r,start:day+'T07:00',end:day+'T13:00'}));
 window.rvCloud.save(next).then(()=>{state=next;render();done('ok')},e=>done(String(e)));`);
 assert.equal(ok,'ok');const before=await availabilityState(p);
 const names=['Atual <b>QA</b>','Histórico <img src=x>','Cliente não encontrado'];
 assert.deepEqual(await p.driver.executeScript("return [...document.querySelectorAll('.weekgrid .booking strong')].map(e=>e.textContent)"),names);
 for(const name of names)await p.waitText('#main .split',name);
 assert.equal(await p.driver.executeScript("return document.querySelectorAll('#main img,#main .booking strong b').length"),0);
 for(const kind of ['devolucoes','alugados','saldo']){
  await p.click('button[onclick="openSummary(\''+kind+'\')"]');
  assert.deepEqual(await p.driver.executeScript("return [...document.querySelectorAll('#modal .summaryrow h3')].map(e=>e.textContent)"),names);
  assert.equal(await p.driver.executeScript("return document.querySelectorAll('#modal img,#modal .summaryrow h3 b').length"),0);
  await p.click('#modal button[aria-label="Fechar"]');
 }
 await p.click('[data-page="agenda"]');
 const day=await p.driver.executeScript('return today()');
 await p.driver.executeScript("document.getElementById('agendaDate').value=arguments[0];document.getElementById('agendaDate').dispatchEvent(new Event('change',{bubbles:true}));",day);
 for(const name of names)await p.waitText('#schedule',name);
 assert.equal(await p.driver.executeScript("return document.querySelectorAll('#schedule img,#schedule .slot b').length"),0);
 await p.click('[data-page="painel"]');await p.click('button[aria-label="Próxima semana"]');
 assert.equal(await p.driver.executeScript("return document.querySelectorAll('.weekgrid .booking').length"),0);
 await p.click('button[onclick="moveWeek(0)"]');
 assert.deepEqual(await p.driver.executeScript("return [...document.querySelectorAll('.weekgrid .booking strong')].map(e=>e.textContent)"),names);
 assert.deepEqual(await availabilityState(p),before);
 assert.equal(before.saves.length,1,'somente a preparacao explicita da fixture grava');
});

scenario('retirada sem cliente recusa sem excecao ou gravacao e recupera apos cadastro voltar',async p=>{
 await open(p);
 const original=await p.driver.executeScript('return structuredClone(state.clients)');
 const ok=await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);next.clients=[];
 window.rvCloud.save(next).then(()=>{state=next;render();done('ok')},e=>done(String(e)));`);
 assert.equal(ok,'ok');await detail(p);
 const before=await availabilityState(p),shown=await p.text('#modal .modalbody');
 await p.driver.executeScript('window.__qaPickupErrors=[];window.addEventListener("error",event=>window.__qaPickupErrors.push(event.message));');
 await p.click('#modal button[onclick="pickup(100)"]');
 await p.waitText('#toast','Cliente não encontrado. Revise o vínculo da reserva antes de registrar a retirada.');
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#modal form").length'),0);
 assert.equal(await p.text('#modal .modalbody'),shown);
 assert.deepEqual(await p.driver.executeScript('return window.__qaPickupErrors'),[]);
 assert.deepEqual(await availabilityState(p),before);
 assert.equal(await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);next.clients=arguments[0];
 window.rvCloud.save(next).then(()=>{state=next;render();done('ok')},e=>done(String(e)));`,original),'ok');
 const restored=await availabilityState(p);
 await p.click('#modal button[onclick="pickup(100)"]');await p.element('#pick');
 assert.equal(await (await p.element('#pick [name="amount"]')).getAttribute('value'),'70');
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#pick input[type=checkbox][required]").length'),3);
 await p.click('#modal button[aria-label="Fechar"]');
 assert.deepEqual(await availabilityState(p),restored);
 assert.equal(restored.saves.length,2,'somente duas preparacoes explicitas de fixture gravam');
 assert.deepEqual(restored.memory.clients,original);
 assert.deepEqual(restored.memory.rentals,before.memory.rentals);
 assert.deepEqual(await p.driver.executeScript('return window.__qaPickupErrors'),[]);
});

scenario('acao antiga de retirada tolera locacao removida sem recriar ou gravar dados',async p=>{
 await open(p);await detail(p);const shown=await p.text('#modal .modalbody');
 assert.equal(await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);next.rentals=[];
 window.rvCloud.save(next).then(()=>{state=next;render();done('ok')},e=>done(String(e)));`),'ok');
 const before=await availabilityState(p);
 await p.driver.executeScript('window.__qaPickupErrors=[];window.addEventListener("error",event=>window.__qaPickupErrors.push(event.message));');
 await p.click('#modal button[onclick="pickup(100)"]');
 await p.waitText('#toast','Locação não encontrada. Reabra a lista antes de registrar a retirada.');
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#modal form").length'),0);
 assert.equal(await p.text('#modal .modalbody'),shown);
 assert.deepEqual(await availabilityState(p),before);assert.equal(before.saves.length,1);
 assert.deepEqual(await p.driver.executeScript('return window.__qaPickupErrors'),[]);
 await p.click('#modal button[aria-label="Fechar"]');
 await p.click('button[onclick="openSummary(\'saldo\')"]');await p.waitText('#modal','Nenhuma locação nesta lista.');
 assert.deepEqual(await availabilityState(p),before);
});

scenario('detalhe de lista antiga tolera locacao ausente sem gravar e recupera apos atualizar',async p=>{
 await open(p);await p.click('[data-page="agenda"]');
 const rentals=await p.driver.executeScript('return structuredClone(state.rentals)');
 assert.equal(await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);next.rentals=[];
 window.rvCloud.save(next).then(()=>{state=next;done('ok')},e=>done(String(e)));`),'ok');
 const before=await availabilityState(p);
 await p.driver.executeScript('window.__qaDetailErrors=[];window.addEventListener("error",e=>window.__qaDetailErrors.push(e.message));');
 await p.click('#registeredRentals button[onclick="detail(100)"]');
 await p.waitText('#toast','Locação não encontrada. Atualize a lista antes de abrir os detalhes.');
 assert.equal(await p.driver.executeScript('return document.getElementById("modal").open'),false);
 assert.deepEqual(await p.driver.executeScript('return window.__qaDetailErrors'),[]);
 assert.deepEqual(await availabilityState(p),before);
 assert.equal(await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);next.rentals=arguments[0];
 window.rvCloud.save(next).then(()=>{state=next;render();done('ok')},e=>done(String(e)));`,rentals),'ok');
 const restored=await availabilityState(p);
 await p.click('#registeredRentals button[onclick="detail(100)"]');await p.waitText('#modal','Cliente QA');
 await p.element('#modal button[onclick="pickup(100)"]');
 await p.click('#modal button[aria-label="Fechar"]');
 assert.deepEqual(await availabilityState(p),restored);
 assert.deepEqual(await p.driver.executeScript('return window.__qaDetailErrors'),[]);
 assert.equal(restored.saves.length,2,'somente a preparacao explicita e restauracao da fixture gravam');
});

scenario('devolucao em detalhe antigo recusa locacao ausente sem gravar e recupera formulario',async p=>{
 await open(p);
 assert.equal(await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);next.rentals[0].status='Em locação';
 window.rvCloud.save(next).then(()=>{state=next;render();done('ok')},e=>done(String(e)));`),'ok');
 const rentals=await p.driver.executeScript('return structuredClone(state.rentals)');
 await detail(p);const shown=await p.text('#modal .modalbody');
 assert.equal(await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);next.rentals=[];
 window.rvCloud.save(next).then(()=>{state=next;render();done('ok')},e=>done(String(e)));`),'ok');
 const before=await availabilityState(p);
 await p.driver.executeScript('window.__qaReturnErrors=[];window.addEventListener("error",e=>window.__qaReturnErrors.push(e.message));');
 await p.click('#modal button[onclick="returnForm(100)"]');
 await p.waitText('#toast','Locação não encontrada. Reabra a lista antes de registrar a devolução.');
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#modal form").length'),0);
 assert.equal(await p.text('#modal .modalbody'),shown);
 assert.deepEqual(await availabilityState(p),before);
 assert.deepEqual(await p.driver.executeScript('return window.__qaReturnErrors'),[]);
 assert.equal(await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);next.rentals=arguments[0];
 window.rvCloud.save(next).then(()=>{state=next;render();done('ok')},e=>done(String(e)));`,rentals),'ok');
 const restored=await availabilityState(p);
 await p.click('#modal button[onclick="returnForm(100)"]');await p.element('#ret');
 assert.equal(await (await p.element('#ret [name="extra"]')).getAttribute('value'),'0');
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#ret input[type=checkbox][required]").length'),1);
 await p.click('#modal button[aria-label="Fechar"]');
 assert.deepEqual(await availabilityState(p),restored);
 assert.deepEqual(await p.driver.executeScript('return window.__qaReturnErrors'),[]);
 assert.equal(restored.saves.length,3,'somente preparacoes explicitas da fixture gravam');
});

scenario('cancelamento em detalhe antigo recusa locacao ausente e preserva exigencia de estorno ao recuperar',async p=>{
 await open(p);const rentals=await p.driver.executeScript('return structuredClone(state.rentals)');
 await detail(p);const shown=await p.text('#modal .modalbody');
 assert.equal(await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);next.rentals=[];
 window.rvCloud.save(next).then(()=>{state=next;render();done('ok')},e=>done(String(e)));`),'ok');
 const before=await availabilityState(p);
 await p.driver.executeScript('window.__qaCancelErrors=[];window.addEventListener("error",e=>window.__qaCancelErrors.push(e.message));');
 await p.click('#modal button[onclick="cancelRental(100)"]');
 await p.waitText('#toast','Locação não encontrada. Reabra a lista antes de cancelar a reserva.');
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#modal form").length'),0);
 assert.equal(await p.text('#modal .modalbody'),shown);
 assert.deepEqual(await availabilityState(p),before);
 assert.deepEqual(await p.driver.executeScript('return window.__qaCancelErrors'),[]);
 assert.equal(await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);next.rentals=arguments[0];
 window.rvCloud.save(next).then(()=>{state=next;render();done('ok')},e=>done(String(e)));`,rentals),'ok');
 const restored=await availabilityState(p);
 await p.click('#modal button[onclick="cancelRental(100)"]');
 await p.waitText('#modal','Reserva com pagamento');
 await p.waitText('#modal','Registre a devolução desse valor antes de cancelar');
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#cancelForm").length'),0);
 await p.element('#modal button[onclick="payment(100,true)"]');
 await p.click('#modal button[aria-label="Fechar"]');
 assert.deepEqual(await availabilityState(p),restored);
 assert.deepEqual(restored.memory.rentals,rentals);
 assert.equal(restored.saves.length,2,'somente remocao e restauracao explicitas da fixture gravam');
 assert.deepEqual(await p.driver.executeScript('return window.__qaCancelErrors'),[]);
});

async function rentalModeFixture29(p){
 await openRentalPeriods(p);
 assert.equal(await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);
 const modes=['manha','tarde','integral','Antigo QA'];next.rentals.forEach((r,index)=>r.mode=modes[index]);
 const absent={...next.rentals[0],id:104,start:'2099-02-01T07:00',end:'2099-02-01T13:00'};delete absent.mode;next.rentals.push(absent);
 window.rvCloud.save(next).then(()=>{state=next;render();done('ok')},e=>done(String(e)));`),'ok');
}
scenario('modalidade combina consulta resumo legado e limpeza sem inferir ou gravar',async p=>{
 await rentalModeFixture29(p);const before=await availabilityState(p);
 assert.deepEqual(await rentalIds(p),[104,103,102,101,100]);
 for(const [mode,ids,counts,balance]of [
  ['manha',[100],[1,0,0,0],'R$70,00'],['tarde',[101],[0,1,0,0],'R$70,00'],
  ['integral',[102],[0,0,1,0],'R$70,00'],['outros',[104,103],[1,0,0,1],'R$70,00']
 ]){
  await p.select('#rentalMode',mode);assert.deepEqual(await rentalIds(p),ids);
  assert.deepEqual(await rentalSummary(p),{hidden:false,counts,balance});
 }
 await p.select('#rentalOrder','asc');assert.deepEqual(await rentalIds(p),[103,104]);
 await p.fill('#rentalSearch','CLIENTE QA');await p.select('#rentalFleet','1');
 await p.select('#rentalStatus','Reservada');await p.select('#rentalBalance','pendente');
 await rentalPeriod(p,'2099-02-01','2099-02-01');assert.deepEqual(await rentalIds(p),[104]);
 await p.waitText('#rentalCount','1 de 5 locações');
 await rentalPeriod(p,'2099-02-02','2099-02-01');assert.deepEqual(await rentalIds(p),[]);
 assert.deepEqual(await rentalSummary(p),{hidden:true,counts:[],balance:null});
 await rentalPeriod(p,'2099-02-01','2099-02-01');assert.deepEqual(await rentalIds(p),[104]);
 await p.click('#clearRentalFilters');assert.deepEqual(await rentalIds(p),[104,103,102,101,100]);
 assert.equal(await (await p.element('#rentalMode')).getAttribute('value'),'');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'rentalSearch');
 assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[2,1,1,1],balance:'R$280,00'});
 await p.select('#rentalMode','integral');await p.driver.executeScript('render()');
 assert.equal(await (await p.element('#rentalMode')).getAttribute('value'),'integral');
 assert.deepEqual(await rentalIds(p),[102]);
 await p.click('[data-page="painel"]');await p.click('[data-page="agenda"]');
 assert.equal(await (await p.element('#rentalMode')).getAttribute('value'),'');
 assert.deepEqual(await availabilityState(p),before);
});
scenario('modalidade permanece apos pagamento rejeitado e confirmado com saldo recalculado',async p=>{
 await rentalModeFixture29(p);
 await p.select('#rentalMode','manha');await p.select('#rentalStatus','Reservada');
 await p.select('#rentalFleet','1');await p.select('#rentalBalance','pendente');await p.select('#rentalOrder','end-desc');
 await p.fill('#rentalSearch','FAZENDINHA 01');await rentalPeriod(p,'2099-01-12','2099-01-12');
 const filters=()=>p.driver.executeScript('return Object.fromEntries(["rentalSearch","rentalFleet","rentalStatus","rentalMode","rentalBalance","rentalFrom","rentalUntil","rentalOrder"].map(id=>[id,document.getElementById(id).value]))');
 const before=await availabilityState(p),selection=await filters();
 assert.deepEqual(await rentalIds(p),[100]);
 await p.click('#registeredRentals button');await p.click('button[onclick="payment(100)"]');await p.fill('#pay [name="amount"]','30.15');
 await p.driver.executeScript('window.__qaFailNext=true');await p.click('#pay button.primary');
 await p.waitText('#formError','Falha simulada de persistência');
 assert.deepEqual(await availabilityState(p),before);assert.deepEqual(await filters(),selection);
 await p.click('#pay button.primary');await p.waitText('#modal','Pagamento');await p.waitText('#toast','Pagamento registrado.');
 const after=await availabilityState(p);
 assert.deepEqual(await filters(),selection);assert.deepEqual(await rentalIds(p),[100]);
 assert.deepEqual(await rentalSummary(p),{hidden:false,counts:[1,0,0,0],balance:'R$39,85'});
 assert.equal(after.saves.length,before.saves.length+1);
 assert.equal(after.memory.rentals.find(r=>r.id===100).paid,50.15);
 assert.equal(after.memory.rentals.find(r=>r.id===100).mode,'manha');
 assert.deepEqual(after.memory.rentals.filter(r=>r.id!==100),before.memory.rentals.filter(r=>r.id!==100));
 assert.deepEqual(after.memory.clients,before.memory.clients);assert.deepEqual(after.memory.fleet,before.memory.fleet);
});

scenario('pagamento e estorno de detalhe antigo avisam locacao ausente e recuperam sem gravar',async p=>{
 await open(p);await detail(p);
 const rentals=await p.driver.executeScript('return structuredClone(state.rentals)'),shown=await p.text('#modal .modalbody');
 assert.equal(await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);next.rentals=[];
 window.rvCloud.save(next).then(()=>{state=next;render();done('ok')},e=>done(String(e)));`),'ok');
 const before=await availabilityState(p);
 for(const selector of ['payment(100)','payment(100,true)']){
  await p.click('#modal button[onclick="'+selector+'"]');
  await p.waitText('#toast','Locação não encontrada. Reabra a lista antes de registrar pagamento ou estorno.');
  assert.equal(await p.driver.executeScript('return document.querySelectorAll("#pay").length'),0);
  assert.equal(await p.text('#modal .modalbody'),shown);
  assert.deepEqual(await availabilityState(p),before);
 }
 assert.equal(await p.driver.executeAsyncScript(`const done=arguments[arguments.length-1],next=structuredClone(state);next.rentals=arguments[0];
 window.rvCloud.save(next).then(()=>{state=next;render();done('ok')},e=>done(String(e)));`,rentals),'ok');
 const restored=await availabilityState(p);
 await p.click('#modal button[onclick="payment(100)"]');await p.element('#pay');
 assert.equal(await (await p.element('#pay [name="amount"]')).getAttribute('value'),'70');
 await p.click('#modal button[aria-label="Fechar"]');
 await p.driver.executeScript('detail(100)');
 await p.click('#modal button[onclick="payment(100,true)"]');await p.element('#pay');
 assert.equal(await (await p.element('#pay [name="amount"]')).getAttribute('value'),'20');
 await p.click('#modal button[aria-label="Fechar"]');
 assert.deepEqual(await availabilityState(p),restored);
 assert.equal(restored.saves.length,before.saves.length+1);
});


scenario('arquivar veiculo de cadastro antigo recusa vinculos ausentes e recupera sem alterar historico',async p=>{
 await open(p);await p.click('[data-page="clientes"]');await p.click('button[onclick="clientDetail(1)"]');
 const shown=await p.text('#modal .modalbody'),clients=await p.driver.executeScript('return structuredClone(state.clients)');
 await p.driver.executeScript('window.__qaArchiveErrors31=[];window.addEventListener("error",e=>window.__qaArchiveErrors31.push(e.message));');
 const replaceClients=async value=>{
  assert.equal(await p.driver.executeAsyncScript(
   'const done=arguments[arguments.length-1],next=structuredClone(state);next.clients=arguments[0];window.rvCloud.save(next).then(()=>{state=next;render();done("ok")},e=>done(String(e)));',value),'ok');
 };
 for(const next of [clients.map(c=>c.id===1?{...c,vehicles:[]}:c),[]]){
  await replaceClients(next);const before=await availabilityState(p);
  await p.click('#modal button[onclick="archiveVehicle(1,10)"]');
  await p.waitText('#toast','Veículo não encontrado. Reabra o cadastro do cliente antes de arquivar ou reativar.');
  assert.equal(await p.driver.executeScript('return document.querySelectorAll("#archiveVehicle").length'),0);
  assert.equal(await p.text('#modal .modalbody'),shown);
  assert.deepEqual(await p.driver.executeScript('return window.__qaArchiveErrors31'),[]);
  assert.deepEqual(await availabilityState(p),before);
 }
 await replaceClients(clients);let before=await availabilityState(p);
 for(const [archived,title] of [[true,'Arquivar veículo'],[false,'Reativar veículo']]){
  await p.click('#modal button[onclick="archiveVehicle(1,10)"]');await p.waitText('#modal .modalhead h2',title);
  await p.click('#archiveVehicle button.primary');
  await p.driver.wait(()=>p.driver.executeScript('return !document.querySelector("#archiveVehicle")'),5000);
  const after=await availabilityState(p),target=after.memory.clients.find(c=>c.id===1);
  assert.equal(after.saves.length,before.saves.length+1);
  assert.deepEqual(after.saved,after.memory);
  assert.deepEqual(after.memory.rentals,before.memory.rentals);
  assert.deepEqual(after.memory.fleet,before.memory.fleet);
  assert.deepEqual(target,{...before.memory.clients.find(c=>c.id===1),
   vehicles:before.memory.clients.find(c=>c.id===1).vehicles.map(v=>v.id===10?{...v,archived}:v),
   updatedAt:target.updatedAt,updatedBy:{uid:'qa',email:'qa@example.test'}});
  assert.ok(Number.isFinite(Date.parse(target.updatedAt)));
  assert.deepEqual(after.memory.clients.filter(c=>c.id!==1),before.memory.clients.filter(c=>c.id!==1));
  assert.deepEqual(await p.driver.executeScript('return window.__qaArchiveErrors31'),[]);
  before=after;
 }
});

scenario('formulario de veiculo recusa cliente ou veiculo ausente e recupera sem recriar dados',async p=>{
 await open(p);await p.click('[data-page="clientes"]');await p.click('button[onclick="clientDetail(1)"]');
 const shown=await p.text('#modal .modalbody'),clients=await p.driver.executeScript('return structuredClone(state.clients)');
 const replace=async value=>assert.equal(await p.driver.executeAsyncScript('const done=arguments[arguments.length-1],next=structuredClone(state);next.clients=arguments[0];window.rvCloud.save(next).then(()=>{state=next;render();done("ok")},e=>done(String(e)));',value),'ok');
 await p.driver.executeScript('window.__qaVehicleErrors01=[];window.addEventListener("error",e=>window.__qaVehicleErrors01.push(e.message));');
 for(const [values,actions,message] of [
  [clients.map(c=>({...c,vehicles:[]})),['vehicleForm(1,10)'],'Veículo não encontrado. Reabra o cadastro do cliente antes de editar.'],
  [[],['vehicleForm(1,10)','vehicleForm(1)'],'Cliente não encontrado. Reabra a lista antes de cadastrar ou editar um veículo.']
 ]){
  await replace(values);const before=await availabilityState(p);
  for(const action of actions){
   await p.click('#modal button[onclick="'+action+'"]');await p.waitText('#toast',message);
   assert.equal(await p.driver.executeScript('return document.querySelectorAll("#vf").length'),0);
   assert.equal(await p.text('#modal .modalbody'),shown);
   assert.deepEqual(await availabilityState(p),before);
   assert.deepEqual(await p.driver.executeScript('return window.__qaVehicleErrors01'),[]);
  }
 }
 await replace(clients);const before=await availabilityState(p);
 await p.click('#modal button[onclick="vehicleForm(1,10)"]');await p.element('#vf');
 assert.equal(await (await p.element('#vf [name="plate"]')).getAttribute('value'),'DEF1G23');
 assert.equal(await (await p.element('#vf [name="model"]')).getAttribute('value'),'Carro QA');
 await p.click('#modal button[aria-label="Fechar"]');
 assert.deepEqual(await availabilityState(p),before);
 assert.deepEqual(await p.driver.executeScript('return window.__qaVehicleErrors01'),[]);
});

scenario('editar cliente de cadastro antigo avisa ausencia e recupera sem gravar',async p=>{
 await open(p);await p.click('[data-page="clientes"]');await p.click('button[onclick="clientDetail(1)"]');
 const shown=await p.text('#modal .modalbody'),clients=await p.driver.executeScript('return structuredClone(state.clients)');
 const replace=async value=>assert.equal(await p.driver.executeAsyncScript('const done=arguments[arguments.length-1],next=structuredClone(state);next.clients=arguments[0];window.rvCloud.save(next).then(()=>{state=next;render();done("ok")},e=>done(String(e)));',value),'ok');
 await p.driver.executeScript('window.__qaClientErrors02=[];window.addEventListener("error",e=>window.__qaClientErrors02.push(e.message));');
 await replace([]);const before=await availabilityState(p);
 await p.click('#modal button[onclick="clientForm(1)"]');
 await p.waitText('#toast','Cliente não encontrado. Reabra a lista antes de editar os dados.');
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#cf").length'),0);
 assert.equal(await p.text('#modal .modalbody'),shown);
 assert.deepEqual(await availabilityState(p),before);
 assert.deepEqual(await p.driver.executeScript('return window.__qaClientErrors02'),[]);
 await replace(clients);const restored=await availabilityState(p);
 await p.click('#modal button[onclick="clientForm(1)"]');await p.element('#cf');
 assert.equal(await (await p.element('#cf [name="name"]')).getAttribute('value'),'Cliente QA');
 assert.equal(await (await p.element('#cf [name="phone"]')).getAttribute('value'),'51911112222');
 await p.click('#modal button[aria-label="Fechar"]');
 assert.deepEqual(await availabilityState(p),restored);
 assert.deepEqual(await p.driver.executeScript('return window.__qaClientErrors02'),[]);
});
