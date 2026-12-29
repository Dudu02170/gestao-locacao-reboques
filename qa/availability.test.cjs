const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const Rules=vm.runInNewContext(readFileSync(join(__dirname,'../domain.js'),'utf8')+';Rules',{structuredClone});
const appSource=readFileSync(join(__dirname,'../app.js'),'utf8');
const clientLabelStart=appSource.indexOf('function availabilityClientLabel(');
const clientLabelSource=appSource.slice(clientLabelStart,appSource.indexOf('\n}',clientLabelStart)+2);
const now=new Date('2026-11-29T12:00:00Z');
const reservation={id:100,fleet:1,status:'Reservada',start:'2099-01-10T07:00',end:'2099-01-10T13:00',price:90,paid:20};
const period=(start,end,fleet=1)=>({fleet,start:'2099-01-10T'+start,end:'2099-01-10T'+end});

test('consulta usa limites abertos e detecta sobreposicoes de um minuto e intervalo envolvente',()=>{
 for(const [start,end,busy] of [['06:00','07:00',false],['13:00','14:00',false],['06:00','07:01',true],
 ['12:59','14:00',true],['07:00','13:00',true],['08:00','12:00',true],['06:00','14:00',true]]){
  assert.equal(!!Rules.availabilityError(period(start,end),[reservation],now),busy,start+' - '+end);
 }
});
test('canceladas concluidas e reservas de outro reboque nao bloqueiam',()=>{
 for(const status of ['Cancelada','Concluída'])assert.equal(Rules.availabilityError(period('08:00','12:00'),[{...reservation,status}],now),'');
 assert.equal(Rules.availabilityError(period('08:00','12:00',2),[reservation],now),'');
});
test('devolucao realmente atrasada bloqueia periodo futuro ate confirmar retorno',()=>{
 const late={...reservation,status:'Em locação',start:'2026-11-28T07:00',end:'2026-11-28T13:00'};
 assert.match(Rules.availabilityError(period('08:00','12:00'),[late],now),/devolução atrasada/);
 const future={...reservation,status:'Em locação'};
 assert.equal(Rules.availabilityError(period('13:00','14:00'),[future],now),'','devolucao futura nao e atraso');
});
test('periodos vazios invalidos iguais ou invertidos sao recusados',()=>{
 for(const [start,end] of [['','2099-01-10T13:00'],['2099-01-10T07:00',''],['invalido','2099-01-10T13:00'],
 ['2099-01-10T07:00','invalido'],['2099-01-10T07:00','2099-01-10T07:00'],['2099-01-10T13:00','2099-01-10T07:00']]){
  assert.match(Rules.periodError(start,end),/posterior/);
  assert.match(Rules.availabilityError({fleet:1,start,end},[],now),/posterior/);
 }
});
test('edicao exclui somente a propria reserva e preserva validacao de preco',()=>{
 const v={...period('08:00','12:00'),id:100,price:90};
 assert.equal(Rules.rentalError(v,[reservation],now),'');
 assert.match(Rules.rentalError(v,[reservation,{...reservation,id:101}],now),/reservado/);
 assert.match(Rules.rentalError({...v,price:-1},[reservation],now),/valor válido/);
});
test('consulta e reserva concordam sem modificar periodos ou registros',()=>{
 for(const v of [period('08:00','12:00'),period('13:00','14:00'),period('08:00','12:00',2)]){
  const rs=[structuredClone(reservation)],before=structuredClone({v,rs});
  assert.equal(Rules.availabilityError(v,rs,now),Rules.rentalError({...v,price:90},rs,now));
  assert.deepEqual({v,rs},before);
 }
});

test('grade do calendario distingue atraso real devolucao futura e borda adjacente sem alterar dados',()=>{
 const source=readFileSync(join(__dirname,'../app.js'),'utf8');
 const start=source.indexOf('function drawSchedule(){'),end=source.indexOf('function clients(){',start);
 assert.ok(start>=0&&end>start,'Render real do calendario localizado');
 const draw=clientLabelSource+source.slice(start,end);
 class FixedDate extends Date {constructor(...args){super(...(args.length?args:['2026-12-04T12:00:00']));}}
 for(const [finish,status,date,held,busy]of [
  ['2026-12-05T07:00','Em locação','2026-12-06',0,0],
  ['2026-12-05T13:00','Em locação','2026-12-05',0,1],
  ['2026-12-03T07:00','Em locação','2026-12-03',2,2],
  ['2026-12-03T13:30','Em locação','2026-12-03',1,2],
  ['2026-12-03T07:00','Concluída','2026-12-03',0,0],
  ['2026-12-03T07:00','Cancelada','2026-12-03',0,0]
 ]){
  const nodes={agendaDate:{value:date},schedule:{innerHTML:''}};
  const state={fleet:[{id:1}],rentals:[{id:101,fleet:1,status,start:'2026-12-01T07:00',end:finish,client:1}]},before=structuredClone(state);
  // DOM mínimo para executar o render exportado; não é navegador ou Firebase.
  vm.runInNewContext(draw+';drawSchedule();',{
   $:selector=>nodes[selector.slice(1)],state,Date:FixedDate,
   active:r=>!['Concluída','Cancelada'].includes(r.status),
   fleetLabel:()=> 'Reboque QA',client:()=>({name:'Cliente QA'}),esc:String,hour:s=>s.slice(11,16)
  });
  const html=nodes.schedule.innerHTML,context=finish+' / '+status+' / '+date;
  assert.equal((html.match(/Confirmar devolução/g)||[]).length,held,context);
  assert.equal((html.match(/slot busy/g)||[]).length,busy,context);
  assert.equal((html.match(/＋ Disponível/g)||[]).length,2-busy,context);
  assert.deepEqual(state,before,context+' deve ser consulta sem mutação');
 }
});

test('preparar reserva usa periodo exato sem preco inferido e revalida estado atual sem mutacao',()=>{
 const source=readFileSync(join(__dirname,'../app.js'),'utf8');
 const start=source.indexOf('function prepareAvailableRental('),end=source.indexOf('function drawSchedule(){',start);
 assert.ok(start>=0&&end>start,'Ação real de preparar reserva localizada');
 const state={fleet:[{id:1},{id:2}],rentals:[structuredClone(reservation)]},before=structuredClone(state),calls=[];
 const nodes={availabilityForm:{elements:{start:{value:'2099-01-10T08:15'},end:{value:'2099-01-11T18:45'}}},availabilityResults:{innerHTML:''},quote:{textContent:''}};
 const context={$:selector=>nodes[selector.slice(1)],state,Rules,esc:String,rentalForm:(...args)=>calls.push(JSON.parse(JSON.stringify(args)))};
 vm.runInNewContext(source.slice(start,end)+';prepareAvailableRental("2");',context);
 assert.deepEqual(calls,[[2,'2099-01-10','manha',null,{start:'2099-01-10T08:15',end:'2099-01-11T18:45',price:''}]]);
 assert.equal(nodes.quote.textContent,'Informe o valor combinado');assert.deepEqual(state,before);
 calls.length=0;
 vm.runInNewContext('prepareAvailableRental("1");',context);
 assert.equal(calls.length,0);assert.match(nodes.availabilityResults.innerHTML,/já está reservado/);assert.deepEqual(state,before);
 nodes.availabilityResults.innerHTML='';
 vm.runInNewContext('prepareAvailableRental("999");',context);assert.equal(calls.length,0);assert.equal(nodes.availabilityResults.innerHTML,'');
 nodes.availabilityForm.elements.end.value='2099-01-10T08:15';
 vm.runInNewContext('prepareAvailableRental("2");',context);assert.equal(calls.length,0);assert.match(nodes.availabilityResults.innerHTML,/posterior/);
 assert.deepEqual(state,before);
});

test('calendario sem data nao anuncia disponibilidade nem cria acoes sem dia',()=>{
 const source=readFileSync(join(__dirname,'../app.js'),'utf8');
 const start=source.indexOf('function drawSchedule(){'),end=source.indexOf('function clients(){',start);
 assert.ok(start>=0&&end>start);
 const nodes={agendaDate:{value:''},schedule:{innerHTML:'grade antiga'}};
 const state={fleet:[{id:1}],rentals:[]},before=structuredClone(state);
 vm.runInNewContext(source.slice(start,end)+';drawSchedule();',{
  $:selector=>nodes[selector.slice(1)],state,
  active:()=>true,fleetLabel:()=> 'Reboque QA',client:()=>({name:'Cliente QA'}),esc:String,hour:String
 });
 assert.match(nodes.schedule.innerHTML,/role="alert"/);assert.match(nodes.schedule.innerHTML,/Escolha um dia válido/);
 assert.doesNotMatch(nodes.schedule.innerHTML,/<button|rentalForm|Disponível|grade antiga/);
 assert.deepEqual(state,before);
});

test('agenda conserva periodo e modo da consulta e recalcula disponibilidade no redesenho sem mutacao',()=>{
 const source=readFileSync(join(__dirname,'../app.js'),'utf8');
 const agendaStart=source.indexOf('function agenda(){'),agendaEnd=source.indexOf('function registeredRentalsPanel(){',agendaStart);
 const bindStart=source.indexOf('function bindAvailability('),bindEnd=source.indexOf('function prepareAvailableRental(',bindStart);
 assert.ok(agendaStart>=0&&agendaEnd>agendaStart&&bindStart>=0&&bindEnd>bindStart);
 const initialPeriod={start:'2099-01-10T08:15',end:'2099-01-10T12:45'};
 const state={fleet:[{id:1,name:'Reboque 1 QA'},{id:2,name:'Reboque 2 QA'}],rentals:[structuredClone(reservation)]};
 const nodes={
  agendaDate:{value:'2099-01-12'},availabilityForm:{elements:{start:{value:initialPeriod.start},end:{value:initialPeriod.end}},dataset:{consulted:'yes'}},
  availabilityResults:{innerHTML:'resultado anterior'}
 };
 // Reconstrói apenas os controles que o render substitui, sem simular navegador/Firebase.
 nodes.main={set innerHTML(value){
  nodes.agendaDate={value:'2099-01-12'};
  nodes.availabilityForm={elements:{start:{value:'2026-12-07T07:00'},end:{value:'2026-12-07T13:00'}},dataset:{}};
  nodes.availabilityResults={innerHTML:'Informe o período e consulte a frota.'};
 }};
 const context={$:selector=>nodes[selector.slice(1)],state,Rules,esc:String,badge:String,fleetLabel:f=>f.name,
  today:()=> '2026-12-07',availabilityPanel:()=>'',registeredRentalsPanel:()=>'',drawSchedule(){},bindRentalFilters(){}};
 vm.runInNewContext(source.slice(agendaStart,agendaEnd)+source.slice(bindStart,bindEnd),context);
 const before=structuredClone(state);
 const values=()=>({start:nodes.availabilityForm.elements.start.value,end:nodes.availabilityForm.elements.end.value});
 vm.runInNewContext('agenda();',context);
 assert.deepEqual(values(),initialPeriod);assert.equal(nodes.availabilityForm.dataset.consulted,'yes');
 assert.match(nodes.availabilityResults.innerHTML,/data-prepare-rental="2"/);assert.doesNotMatch(nodes.availabilityResults.innerHTML,/data-prepare-rental="1"/);
 assert.deepEqual(state,before);
 state.rentals.push({...structuredClone(reservation),id:101,fleet:2});const changed=structuredClone(state);
 vm.runInNewContext('agenda();',context);
 assert.deepEqual(values(),initialPeriod);assert.doesNotMatch(nodes.availabilityResults.innerHTML,/data-prepare-rental=/);
 assert.equal((nodes.availabilityResults.innerHTML.match(/Indisponível/g)||[]).length,2);assert.deepEqual(state,changed);
 nodes.availabilityForm.elements.start.value='2099-01-11T14:00';nodes.availabilityForm.elements.end.value='2099-01-11T13:00';nodes.availabilityForm.oninput();
 vm.runInNewContext('agenda();',context);
 assert.deepEqual(values(),{start:'2099-01-11T14:00',end:'2099-01-11T13:00'});
 assert.equal(nodes.availabilityForm.dataset.changed,'yes');assert.match(nodes.availabilityResults.innerHTML,/Período alterado/);assert.doesNotMatch(nodes.availabilityResults.innerHTML,/<button|data-prepare-rental/);
 nodes.availabilityForm.onsubmit({preventDefault(){}});
 vm.runInNewContext('agenda();',context);
 assert.match(nodes.availabilityResults.innerHTML,/role="alert"/);assert.match(nodes.availabilityResults.innerHTML,/posterior/);assert.doesNotMatch(nodes.availabilityResults.innerHTML,/data-prepare-rental/);
 delete nodes.availabilityForm;
 vm.runInNewContext('agenda();',context);
 assert.deepEqual(values(),{start:'2026-12-07T07:00',end:'2026-12-07T13:00'});
 assert.equal(nodes.availabilityForm.dataset.consulted,undefined);assert.match(nodes.availabilityResults.innerHTML,/Informe o período/);assert.deepEqual(state,changed);
});

test('lista filtra unidade pelo identificador exato combina criterios e resumo sem mutar estado',()=>{
 const source=readFileSync(join(__dirname,'../app.js'),'utf8');
 const start=source.indexOf('function renderRegisteredRentals(){'),end=source.indexOf('function renderRentalSummary(',start);
 assert.ok(start>=0&&end>start);
 const state={rentals:[
  {...structuredClone(reservation),id:100,fleet:1,client:1},
  {...structuredClone(reservation),id:101,fleet:2,client:1},
  {...structuredClone(reservation),id:102,fleet:12,client:1},
  {...structuredClone(reservation),id:103,fleet:'2',client:1,status:'Concluída'}
 ]},before=structuredClone(state);
 const nodes={rentalSearch:{value:''},rentalFleet:{value:'2'},rentalStatus:{value:''},rentalFrom:{value:''},rentalUntil:{value:''},
  rentalPeriodError:{hidden:true,textContent:''},rentalSummary:{hidden:false,replaceChildren(){}},rentalCount:{textContent:''},registeredRentals:{innerHTML:''}};
 let summarized=[];
 const context={$:selector=>nodes[selector.slice(1)],state,Rules,esc:String,fmt:String,money:String,badge:String,
  client:()=>({name:'Cliente QA'}),rentalFleetLabel:r=>'Reboque '+r.fleet,renderRentalSummary:rentals=>{summarized=rentals.map(r=>r.id);}};
 vm.runInNewContext(source.slice(start,end),context);
 const render=()=>vm.runInNewContext('renderRegisteredRentals();',context);
 render();assert.deepEqual(summarized,[103,101]);assert.equal(nodes.rentalCount.textContent,'2 de 4 locações');
 assert.doesNotMatch(nodes.registeredRentals.innerHTML,/data-rental-id="100"|data-rental-id="102"/);
 nodes.rentalStatus.value='Reservada';nodes.rentalSearch.value='cliente';nodes.rentalFrom.value='2099-01-10';nodes.rentalUntil.value='2099-01-10';
 render();assert.deepEqual(summarized,[101]);assert.equal(nodes.rentalCount.textContent,'1 de 4 locações');
 nodes.rentalSearch.value='inexistente';render();assert.deepEqual(summarized,[]);assert.match(nodes.registeredRentals.innerHTML,/Nenhuma locação/);
 nodes.rentalSearch.value='';nodes.rentalFleet.value='';render();assert.deepEqual(summarized,[102,101,100]);
 assert.deepEqual(state,before);
});

test('painel semanal usa total real da frota e liga reservas a IDs numericos textuais exatos sem mutacao',()=>{
 const source=clientLabelSource+readFileSync(join(__dirname,'../weekly.js'),'utf8');
 const nodes={title:{textContent:''},main:{innerHTML:''}};
 const state={fleet:[{id:1,name:'Unidade 1 QA',half:50},{id:2,name:'Unidade 2 QA',half:60},{id:12,name:'Unidade 12 QA',half:70}],clients:[],rentals:[]};
 let key='';
 const context={$:selector=>nodes[selector.slice(1)],state,render(){},today:()=>key,esc:String,money:String,
  active:r=>Rules.active(r),client:()=>({name:'Cliente QA'}),rentalFleetLabel:r=>'Unidade '+r.fleet,
  clientReady:()=>true,fmt:String,hour:value=>value.slice(11,16),badge:String};
 key=vm.runInNewContext(source+';dateKey(weekDates()[0]);',context);
 for(const fleet of ['2',2,'12',12]){
  state.rentals=[{...structuredClone(reservation),id:200,fleet,client:1,start:key+'T07:00',end:key+'T13:00'}];
  const before=structuredClone(state);vm.runInNewContext('dashboard();',context);
  assert.match(nodes.main.innerHTML,/<span class="statdenom"> \/ 3<\/span>/);
  const cells=vm.runInNewContext('state.fleet.map(f=>weekCell(f,weekDates()[0]));',context);
  for(let i=0;i<state.fleet.length;i++)assert.equal(cells[i].includes('onclick="detail(200)"'),String(state.fleet[i].id)===String(fleet));
  assert.equal((nodes.main.innerHTML.match(/onclick="detail\(200\)"/g)||[]).length,1);
  assert.deepEqual(state,before);
 }
 state.fleet=[];state.rentals=[];const empty=structuredClone(state);vm.runInNewContext('dashboard();',context);
 assert.match(nodes.main.innerHTML,/<span class="statdenom"> \/ 0<\/span>/);assert.doesNotMatch(nodes.main.innerHTML,/NaN|Infinity/);
 assert.deepEqual(state,empty);
});

test('filtro de saldo usa centavos exclui canceladas e combina unidade situacao periodo sem mutar estado',()=>{
 const source=readFileSync(join(__dirname,'../app.js'),'utf8');
 const start=source.indexOf('function renderRegisteredRentals(){'),end=source.indexOf('function renderRentalSummary(',start);
 const state={rentals:[
  {...structuredClone(reservation),id:100,fleet:1,client:1,paid:20},
  {...structuredClone(reservation),id:101,fleet:2,client:1,status:'Em locação',paid:90},
  {...structuredClone(reservation),id:102,fleet:3,client:1,status:'Concluída',paid:89.99},
  {...structuredClone(reservation),id:103,fleet:4,client:1,status:'Cancelada',paid:0}
 ]},before=structuredClone(state);
 const nodes={rentalSearch:{value:''},rentalFleet:{value:''},rentalStatus:{value:''},rentalBalance:{value:'pendente'},
  rentalFrom:{value:''},rentalUntil:{value:''},rentalPeriodError:{hidden:true,textContent:''},
  rentalSummary:{hidden:false,replaceChildren(){}},rentalCount:{textContent:''},registeredRentals:{innerHTML:''}};
 let summarized=[];
 const context={$:selector=>nodes[selector.slice(1)],state,Rules,esc:String,fmt:String,money:String,badge:String,
  client:()=>({name:'Cliente QA'}),rentalFleetLabel:r=>'Reboque '+r.fleet,renderRentalSummary:rentals=>{summarized=rentals.map(r=>r.id);}};
 vm.runInNewContext(source.slice(start,end),context);const render=()=>vm.runInNewContext('renderRegisteredRentals();',context);
 render();assert.deepEqual(summarized,[102,100]);assert.equal(nodes.rentalCount.textContent,'2 de 4 locações');
 nodes.rentalBalance.value='quitado';render();assert.deepEqual(summarized,[101]);
 nodes.rentalStatus.value='Cancelada';render();assert.deepEqual(summarized,[]);
 nodes.rentalStatus.value='Concluída';nodes.rentalBalance.value='pendente';nodes.rentalFleet.value='3';
 nodes.rentalSearch.value='cliente';nodes.rentalFrom.value='2099-01-10';nodes.rentalUntil.value='2099-01-10';
 render();assert.deepEqual(summarized,[102]);
 nodes.rentalSearch.value='inexistente';render();assert.deepEqual(summarized,[]);
 assert.deepEqual(state,before);
});

test('navegacao renderiza uma vez e hash externo ou retorno continuam atualizando pagina',()=>{
 const source=readFileSync(join(__dirname,'../app.js'),'utf8');
 const go=source.match(/function go\(p\)\{[^}]+\}/)[0];
 const start=source.indexOf('window.onhashchange=()=>'),end=source.indexOf("};if(['painel'",start)+1;
 assert.ok(start>=0&&end>start);
 const renders=[],location={};let hash='';
 Object.defineProperty(location,'hash',{get:()=>hash,set:value=>{hash=String(value).startsWith('#')?String(value):'#'+value;}});
 const context={page:'painel',location,window:{},render(){renders.push(context.page);}};
 vm.runInNewContext(go+';'+source.slice(start,end),context);
 vm.runInNewContext('go("agenda");window.onhashchange();',context);assert.deepEqual(renders,['agenda']);
 vm.runInNewContext('go("agenda");',context);assert.deepEqual(renders,['agenda','agenda'],'reabrir pagina explicitamente continua redesenhando uma vez');
 context.location.hash='#frota';context.window.onhashchange();assert.equal(context.page,'frota');
 context.location.hash='#agenda';context.window.onhashchange();assert.equal(context.page,'agenda');
 context.location.hash='#invalida';context.window.onhashchange();assert.equal(context.page,'agenda');
 assert.deepEqual(renders,['agenda','agenda','frota','agenda']);
});


test('resumo real de disponibilidade usa mesmas decisoes das linhas trata frota vazia e recusa intervalo invalido sem mutacao',()=>{
 const source=readFileSync(join(__dirname,'../app.js'),'utf8');
 const start=source.indexOf('function availabilityBlockers('),end=source.indexOf('function prepareAvailableRental(',start);
 assert.ok(start>=0&&end>start);
 const state={fleet:[{id:1},{id:2},{id:3},{id:4}],rentals:[
  structuredClone(reservation),
  {...structuredClone(reservation),id:101,fleet:2,status:'Em locação',start:'2020-01-01T07:00',end:'2020-01-01T13:00'},
  {...structuredClone(reservation),id:102,fleet:3,status:'Concluída'},
  {...structuredClone(reservation),id:103,fleet:4,status:'Cancelada'}
 ]};
 const form={elements:{start:{value:'2099-01-10T08:00'},end:{value:'2099-01-10T12:00'}},dataset:{}},result={innerHTML:''};
 const context={$:s=>s==='#availabilityForm'?form:result,state,Rules,esc:String,badge:String,fleetLabel:f=>'Unidade QA '+f.id};
 vm.runInNewContext(source.slice(start,end),context);
 const render=()=>vm.runInNewContext('renderAvailability();',context);
 const summary=()=>result.innerHTML.match(/id="availabilitySummary"[^>]*>([^<]+)/)?.[1];
 const before=structuredClone(state);
 render();assert.equal(summary(),'Disponíveis: 2 · Indisponíveis: 2 · Total: 4');
 assert.equal((result.innerHTML.match(/data-prepare-rental=/g)||[]).length,2);
 form.elements.start.value='2099-01-10T13:00';form.elements.end.value='2099-01-10T14:00';render();
 assert.equal(summary(),'Disponíveis: 3 · Indisponíveis: 1 · Total: 4');
 assert.equal((result.innerHTML.match(/data-prepare-rental=/g)||[]).length,3);assert.deepEqual(state,before);
 form.elements.end.value=form.elements.start.value;render();assert.equal(summary(),undefined);assert.match(result.innerHTML,/role="alert"/);assert.doesNotMatch(result.innerHTML,/data-prepare-rental=/);
 state.fleet=[];const empty=structuredClone(state);form.elements.end.value='2099-01-10T14:00';render();
 assert.equal(summary(),'Disponíveis: 0 · Indisponíveis: 0 · Total: 0');
 assert.match(result.innerHTML,/Nenhum reboque cadastrado/);assert.doesNotMatch(result.innerHTML,/<table|<button/);assert.deepEqual(state,empty);
 state.fleet=structuredClone(before.fleet);render();assert.equal(summary(),'Disponíveis: 3 · Indisponíveis: 1 · Total: 4');assert.deepEqual(state,before);
});

test('somente disponiveis projeta linhas preserva totais e nao consulta periodo editado nem altera estado',()=>{
 const source=readFileSync(join(__dirname,'../app.js'),'utf8');
 const start=source.indexOf('function bindAvailability('),end=source.indexOf('function prepareAvailableRental(',start);
 const state={fleet:[{id:1},{id:2},{id:3},{id:4}],rentals:[
  structuredClone(reservation),
  {...structuredClone(reservation),id:101,fleet:3,status:'Em locação',start:'2020-01-01T07:00',end:'2020-01-01T13:00'},
  {...structuredClone(reservation),id:102,fleet:4,status:'Cancelada'}
 ]};
 const form={elements:{start:{value:'2099-01-10T08:00'},end:{value:'2099-01-10T12:00'}},dataset:{}};
 const result={innerHTML:'Informe o período e consulte a frota.'},filter={checked:false};
 const context={$:s=>({'#availabilityForm':form,'#availabilityResults':result,'#availabilityOnlyAvailable':filter}[s]),
  state,Rules,esc:String,badge:String,fleetLabel:f=>'Unidade QA '+f.id};
 vm.runInNewContext(source.slice(start,end),context);const before=structuredClone(state);
 vm.runInNewContext('bindAvailability();',context);
 filter.checked=true;filter.onchange();assert.match(result.innerHTML,/Informe o período/);assert.equal(form.dataset.consulted,undefined);
 form.onsubmit({preventDefault(){}});
 const summary=()=>result.innerHTML.match(/id="availabilitySummary"[^>]*>([^<]+)/)?.[1];
 assert.equal(summary(),'Disponíveis: 2 · Indisponíveis: 2 · Total: 4');
 assert.doesNotMatch(result.innerHTML,/Unidade QA [13]/);assert.match(result.innerHTML,/Unidade QA 2/);assert.match(result.innerHTML,/Unidade QA 4/);
 assert.equal((result.innerHTML.match(/data-prepare-rental=/g)||[]).length,2);
 filter.checked=false;filter.onchange();assert.match(result.innerHTML,/Unidade QA 1/);assert.match(result.innerHTML,/Unidade QA 3/);
 assert.equal(summary(),'Disponíveis: 2 · Indisponíveis: 2 · Total: 4');
 form.oninput();filter.checked=true;filter.onchange();assert.match(result.innerHTML,/Período alterado/);
 assert.equal(summary(),undefined);assert.doesNotMatch(result.innerHTML,/data-prepare-rental/);
 vm.runInNewContext('bindAvailability({start:"2099-01-10T08:00",end:"2099-01-10T12:00",consulted:true,onlyAvailable:true});',context);
 assert.equal(filter.checked,true);assert.equal(summary(),'Disponíveis: 2 · Indisponíveis: 2 · Total: 4');
 assert.doesNotMatch(result.innerHTML,/Unidade QA [13]/);assert.deepEqual(state,before);
 form.elements.end.value=form.elements.start.value;form.onsubmit({preventDefault(){}});
 assert.equal(summary(),undefined);assert.match(result.innerHTML,/role="alert"/);assert.doesNotMatch(result.innerHTML,/data-prepare-rental/);
 filter.checked=false;filter.onchange();assert.match(result.innerHTML,/role="alert"/);
 form.elements.end.value='2099-01-10T12:00';form.onsubmit({preventDefault(){}});
 assert.equal(summary(),'Disponíveis: 2 · Indisponíveis: 2 · Total: 4');assert.deepEqual(state,before);
 filter.checked=true;
 state.rentals.push({...structuredClone(reservation),id:103,fleet:2},{...structuredClone(reservation),id:104,fleet:4});
 const booked=structuredClone(state);filter.onchange();
 assert.equal(summary(),'Disponíveis: 0 · Indisponíveis: 4 · Total: 4');
 assert.match(result.innerHTML,/Nenhum reboque disponível/);assert.doesNotMatch(result.innerHTML,/<table|data-prepare-rental/);
 filter.checked=false;filter.onchange();assert.match(result.innerHTML,/Unidade QA 2/);assert.deepEqual(state,booked);
 state.fleet=[];filter.checked=true;filter.onchange();
 assert.equal(summary(),'Disponíveis: 0 · Indisponíveis: 0 · Total: 0');assert.match(result.innerHTML,/Nenhum reboque cadastrado/);
 assert.doesNotMatch(result.innerHTML,/<table|data-prepare-rental/);
});


test('unidade exata na disponibilidade combina filtro de disponiveis sem mudar totais ou consultar edicao',()=>{
 const source=readFileSync(join(__dirname,'../app.js'),'utf8');
 const start=source.indexOf('function bindAvailability('),end=source.indexOf('function prepareAvailableRental(',start);
 const state={fleet:[{id:1},{id:2},{id:12}],rentals:[structuredClone(reservation)]},before=structuredClone(state);
 const form={elements:{start:{value:'2099-01-10T08:00'},end:{value:'2099-01-10T12:00'}},dataset:{}};
 const result={innerHTML:'Informe o período e consulte a frota.'},filter={checked:false},fleet={value:''};
 const context={$:s=>({'#availabilityForm':form,'#availabilityResults':result,'#availabilityOnlyAvailable':filter,'#availabilityFleet':fleet}[s]),
  state,Rules,esc:String,badge:String,fleetLabel:f=>'Unidade QA '+f.id};
 vm.runInNewContext(source.slice(start,end),context);vm.runInNewContext('bindAvailability();',context);
 fleet.value='12';fleet.onchange();assert.match(result.innerHTML,/Informe o período/);assert.equal(form.dataset.consulted,undefined);
 form.onsubmit({preventDefault(){}});
 const summary=()=>result.innerHTML.match(/id="availabilitySummary"[^>]*>([^<]+)/)?.[1];
 assert.equal(summary(),'Disponíveis: 2 · Indisponíveis: 1 · Total: 3');
 assert.match(result.innerHTML,/data-prepare-rental="12"/);assert.doesNotMatch(result.innerHTML,/data-prepare-rental="[12]"/);
 fleet.value='1';fleet.onchange();assert.match(result.innerHTML,/já está reservado/);
 filter.checked=true;filter.onchange();assert.match(result.innerHTML,/O reboque selecionado não está disponível/);assert.doesNotMatch(result.innerHTML,/<table|data-prepare-rental/);
 assert.equal(summary(),'Disponíveis: 2 · Indisponíveis: 1 · Total: 3');
 fleet.value='12';fleet.onchange();assert.match(result.innerHTML,/data-prepare-rental="12"/);
 form.oninput();fleet.value='2';fleet.onchange();assert.match(result.innerHTML,/Período alterado/);assert.equal(summary(),undefined);
 vm.runInNewContext('bindAvailability({start:"2099-01-10T08:00",end:"2099-01-10T12:00",consulted:true,onlyAvailable:true,fleet:"12"});',context);
 assert.equal(fleet.value,'12');assert.equal(filter.checked,true);assert.match(result.innerHTML,/data-prepare-rental="12"/);
 vm.runInNewContext('bindAvailability({start:"2099-01-10T08:00",end:"2099-01-10T12:00",consulted:true,onlyAvailable:true,fleet:"99"});',context);
 assert.equal(fleet.value,'');assert.match(result.innerHTML,/data-prepare-rental="2"/);assert.match(result.innerHTML,/data-prepare-rental="12"/);
 form.elements.end.value=form.elements.start.value;form.onsubmit({preventDefault(){}});
 fleet.value='1';fleet.onchange();assert.match(result.innerHTML,/role="alert"/);assert.equal(summary(),undefined);assert.doesNotMatch(result.innerHTML,/data-prepare-rental/);
 assert.deepEqual(state,before);
});

test('limpar disponibilidade remove apenas filtros preserva periodo estado editado erro e foco sem mutacao',()=>{
 const source=readFileSync(join(__dirname,'../app.js'),'utf8');
 const start=source.indexOf('function bindAvailability('),end=source.indexOf('function prepareAvailableRental(',start);
 const state={fleet:[{id:1},{id:2},{id:3}],rentals:[structuredClone(reservation)]},before=structuredClone(state);
 const form={elements:{start:{value:'2099-01-10T08:00'},end:{value:'2099-01-10T12:00'}},dataset:{}};
 let focused=0;const fleet={value:'',focus(){focused++;}},filter={checked:false},clear={disabled:false},result={innerHTML:'Informe o período e consulte a frota.'};
 const context={$:s=>({'#availabilityForm':form,'#availabilityResults':result,'#availabilityFleet':fleet,'#availabilityOnlyAvailable':filter,'#availabilityClearFilters':clear}[s]),
  state,Rules,esc:String,badge:String,fleetLabel:f=>'Unidade QA '+f.id};
 vm.runInNewContext(source.slice(start,end),context);vm.runInNewContext('bindAvailability();',context);
 assert.equal(clear.disabled,true);fleet.value='1';fleet.onchange();filter.checked=true;filter.onchange();assert.equal(clear.disabled,false);
 clear.onclick();assert.equal(fleet.value,'');assert.equal(filter.checked,false);assert.equal(clear.disabled,true);assert.equal(focused,1);
 assert.match(result.innerHTML,/Informe o período/);assert.equal(form.dataset.consulted,undefined);
 const dates=()=>[form.elements.start.value,form.elements.end.value];
 assert.deepEqual(dates(),['2099-01-10T08:00','2099-01-10T12:00']);
 form.onsubmit({preventDefault(){}});fleet.value='1';fleet.onchange();filter.checked=true;filter.onchange();
 assert.match(result.innerHTML,/O reboque selecionado não está disponível/);
 clear.onclick();assert.equal((result.innerHTML.match(/data-prepare-rental=/g)||[]).length,2);
 assert.match(result.innerHTML,/Disponíveis: 2 · Indisponíveis: 1 · Total: 3/);assert.equal(clear.disabled,true);
 form.elements.end.value=form.elements.start.value;form.oninput();fleet.value='2';fleet.onchange();clear.onclick();
 assert.match(result.innerHTML,/Período alterado/);assert.doesNotMatch(result.innerHTML,/availabilitySummary|data-prepare-rental/);
 form.onsubmit({preventDefault(){}});fleet.value='1';fleet.onchange();clear.onclick();
 assert.match(result.innerHTML,/role="alert"/);assert.doesNotMatch(result.innerHTML,/availabilitySummary|data-prepare-rental/);
 assert.deepEqual(dates(),['2099-01-10T08:00','2099-01-10T08:00']);assert.deepEqual(state,before);
 vm.runInNewContext('bindAvailability({start:"2099-01-10T08:00",end:"2099-01-10T12:00",consulted:true,onlyAvailable:true,fleet:"2"});',context);
 assert.equal(clear.disabled,false);clear.onclick();assert.equal(fleet.value,'');assert.equal(filter.checked,false);assert.equal(clear.disabled,true);
 assert.deepEqual(dates(),['2099-01-10T08:00','2099-01-10T12:00']);assert.deepEqual(state,before);
 state.fleet=[];const empty=structuredClone(state);filter.checked=true;filter.onchange();clear.onclick();
 assert.match(result.innerHTML,/Disponíveis: 0 · Indisponíveis: 0 · Total: 0/);assert.match(result.innerHTML,/Nenhum reboque cadastrado/);
 assert.equal(clear.disabled,true);assert.deepEqual(state,empty);
});

test('impedimentos da disponibilidade seguem Rules para sobreposicoes atraso bordas e estados sem mutacao',()=>{
 const source=readFileSync(join(__dirname,'../app.js'),'utf8');
 const start=source.indexOf('function availabilityBlockers('),end=source.indexOf('function showAvailabilityRental(',start);
 const rows=[structuredClone(reservation),
  {...reservation,id:101,start:'2099-01-10T09:00',end:'2099-01-10T10:00'},
  {...reservation,id:102,status:'Cancelada'},{...reservation,id:103,status:'Concluída'},
  {...reservation,id:104,fleet:2},{...reservation,id:105,start:'2099-01-10T12:00',end:'2099-01-10T13:00'},
  {...reservation,id:106,fleet:3,status:'Em locação',start:'2026-11-28T07:00',end:'2026-11-28T13:00'}
 ];
 const state={rentals:rows},before=structuredClone(state);
 const context={state,Rules};vm.createContext(context);vm.runInContext(source.slice(start,end),context);
 context.period=period('08:00','12:00');context.now=now;
 assert.deepEqual(Array.from(vm.runInContext('availabilityBlockers(period,1,now).map(r=>r.id)',context)),[100,101]);
 assert.deepEqual(Array.from(vm.runInContext('availabilityBlockers(period,2,now).map(r=>r.id)',context)),[104]);
 assert.deepEqual(Array.from(vm.runInContext('availabilityBlockers(period,3,now).map(r=>r.id)',context)),[106]);
 context.period=period('13:00','14:00');
 assert.deepEqual(Array.from(vm.runInContext('availabilityBlockers(period,1,now).map(r=>r.id)',context)),[]);
 assert.deepEqual(state,before);
});
test('abrir impedimento revalida estado periodo e unidade sem gravar ou aceitar acao obsoleta',()=>{
 const source=readFileSync(join(__dirname,'../app.js'),'utf8');
 const start=source.indexOf('function bindAvailability('),end=source.indexOf('function prepareAvailableRental(',start);
 const state={fleet:[{id:1},{id:2}],rentals:[structuredClone(reservation)]},before=structuredClone(state);
 const form={elements:{start:{value:'2099-01-10T08:00'},end:{value:'2099-01-10T12:00'}},dataset:{}};
 const result={innerHTML:'',contains:()=>true},opened=[];
 const context={$:s=>({'#availabilityForm':form,'#availabilityResults':result}[s]),state,Rules,esc:String,badge:String,fleetLabel:f=>'Unidade QA '+f.id,detail:id=>opened.push(id)};
 vm.createContext(context);vm.runInContext(source.slice(start,end)+';bindAvailability();',context);
 const button={dataset:{availabilityRental:'100'}},event={target:{closest:selector=>selector.includes('data-availability-rental')?button:null}};
 result.onclick(event);assert.deepEqual(opened,[]);
 form.onsubmit({preventDefault(){}});
 assert.match(result.innerHTML,/data-availability-rental="100"/);assert.match(result.innerHTML,/Locações que impedem este período \(1\)/);
 result.onclick(event);assert.deepEqual(opened,[100]);assert.deepEqual(state,before);
 form.oninput();result.onclick(event);assert.deepEqual(opened,[100]);
 form.elements.end.value=form.elements.start.value;form.onsubmit({preventDefault(){}});result.onclick(event);assert.deepEqual(opened,[100]);
 form.elements.end.value='2099-01-10T12:00';form.onsubmit({preventDefault(){}});
 state.rentals[0].status='Cancelada';const cancelled=structuredClone(state);result.onclick(event);assert.deepEqual(opened,[100]);
 assert.doesNotMatch(result.innerHTML,/data-availability-rental=/);assert.deepEqual(state,cancelled);
 state.rentals[0].status='Reservada';state.fleet=[];const removed=structuredClone(state);result.onclick(event);
 assert.deepEqual(opened,[100]);assert.deepEqual(state,removed);
});

test('impedimentos identificam cliente atual snapshot e cadastro ausente como texto sem alterar registros',()=>{
 const source=readFileSync(join(__dirname,'../app.js'),'utf8');
 const start=source.indexOf('function availabilityBlockers('),end=source.indexOf('function prepareAvailableRental(',start);
 const state={fleet:[{id:1}],clients:[{id:1,name:'Atual <img src=x onerror="alert(1)"> & QA'}],
  rentals:[{...reservation,client:'1',clientSnapshot:{name:'Nome anterior'}},
   {...reservation,id:101,client:99,clientSnapshot:{name:'Histórico <script>QA</script>'}},
   {...reservation,id:102,client:98}]};
 const before=structuredClone(state),form={dataset:{},elements:{start:{value:'2099-01-10T08:00'},end:{value:'2099-01-10T12:00'}}},result={innerHTML:''};
 const esc=vm.runInNewContext(source.slice(0,source.indexOf('\n'))+';esc');
 const context={state,Rules,esc,badge:String,fleetLabel:()=> 'Unidade QA',$:s=>s==='#availabilityForm'?form:s==='#availabilityResults'?result:null};
 vm.runInNewContext(source.slice(start,end)+';renderAvailability();',context);
 assert.match(result.innerHTML,/Cliente: Atual &lt;img src=x onerror=&quot;alert\(1\)&quot;&gt; &amp; QA/);
 assert.match(result.innerHTML,/Cliente: Histórico &lt;script&gt;QA&lt;\/script&gt;/);
 assert.match(result.innerHTML,/Cliente: Cliente não encontrado/);
 assert.doesNotMatch(result.innerHTML,/Nome anterior|<img|<script>/);
 assert.equal((result.innerHTML.match(/data-availability-rental=/g)||[]).length,3);
 assert.deepEqual(state,before);
});

test('calendarios painel e resumos toleram cadastro ausente sem alterar locacoes',()=>{
 const app=readFileSync(join(__dirname,'../app.js'),'utf8');
 const weekly=readFileSync(join(__dirname,'../weekly.js'),'utf8');
 const esc=vm.runInNewContext(app.slice(0,app.indexOf('\n'))+';esc');
 const day=new Date().toLocaleDateString('en-CA');
 const base={fleet:1,status:'Em locação',start:day+'T07:00',end:day+'T13:00',price:90,paid:20};
 const state={fleet:[1,2,3].map(id=>({id,name:'Reboque QA '+id,half:90})),clients:[{id:1,name:'Atual <b>QA</b>'}],rentals:[
  {...base,id:1,client:'1',clientSnapshot:{name:'Anterior'}},
  {...base,id:2,fleet:2,client:99,clientSnapshot:{name:'Histórico <img src=x>'}},
  {...base,id:3,fleet:3,client:98}
 ]};
 const before=structuredClone(state),nodes={'#title':{},'#main':{},'#schedule':{},'#agendaDate':{value:day}};
 const context={state,esc,$:s=>nodes[s],today:()=>day,client:id=>state.clients.find(c=>c.id==id),
  active:r=>r.status==='Reservada'||r.status==='Em locação',clientReady:()=>true,
  rentalFleetLabel:()=> 'Reboque QA',fleetLabel:()=> 'Reboque QA',badge:String,fmt:String,hour:String,money:String,
  modal:(title,html)=>{nodes['#modal']={html,setAttribute(){}}}};
 vm.createContext(context);
 const start=app.indexOf('function availabilityClientLabel('),end=app.indexOf('\n}',start)+2;
 vm.runInContext(app.slice(start,end),context);
 vm.runInContext(weekly.slice(0,weekly.lastIndexOf('render();')),context);
 const assertNames=html=>{
  assert.match(html,/Atual &lt;b&gt;QA&lt;\/b&gt;/);
  assert.match(html,/Histórico &lt;img src=x&gt;/);
  assert.match(html,/Cliente não encontrado/);
  assert.doesNotMatch(html,/Anterior|<img|<b>QA/);
 };
 context.dashboard();assertNames(nodes['#main'].innerHTML);
 for(const kind of ['devolucoes','alugados','saldo']){
  context.openSummary(kind);assertNames(nodes['#modal'].html);
 }
 const scheduleStart=app.indexOf('function drawSchedule('),scheduleEnd=app.indexOf('\n',scheduleStart);
 vm.runInContext(app.slice(scheduleStart,scheduleEnd),context);
 context.drawSchedule();assertNames(nodes['#schedule'].innerHTML);
 assert.deepEqual(state,before);
});

test('retirada recusa locacao ou cliente ausentes sem mutar e conserva conferencia existente',()=>{
 const source=readFileSync(join(__dirname,'../management.js'),'utf8');
 const start=source.indexOf('function pickup('),end=source.indexOf('\nfunction returnForm(',start);
 assert.ok(start>=0&&end>start);
 const run=(r,c,ready=false)=>{
  const state={rentals:r?[r]:[],clients:c?[c]:[]},before=structuredClone(state),calls=[];
  const context={rentalById:id=>state.rentals.find(x=>x.id===id),client:id=>state.clients.find(x=>x.id===id),
   state,clientReady:()=>ready,toast:message=>calls.push(['toast',message]),checkClient:id=>calls.push(['check',id]),
   rentalForm:(...args)=>calls.push(['reservation',...args])};
  vm.runInNewContext(source.slice(start,end)+';pickup(100);',context);
  assert.deepEqual(state,before);return calls;
 };
 assert.deepEqual(run(null,null),[['toast','Locação não encontrada. Reabra a lista antes de registrar a retirada.']]);
 const rental={id:100,client:7,fleet:1,status:'Reservada',start:'2099-01-10T07:00',mode:'manha'};
 assert.deepEqual(run(rental,null),[['toast','Cliente não encontrado. Revise o vínculo da reserva antes de registrar a retirada.']]);
 assert.deepEqual(run({...rental,status:'Concluída'},null),[]);
 assert.deepEqual(run(rental,{id:7}),[['toast','Confira o cadastro e a validade da CNH antes da retirada.'],['check',7]]);
 assert.deepEqual(run(rental,{id:7},true),[['toast','Identifique o veículo do cliente antes da retirada.'],['reservation',1,'2099-01-10','manha',100]]);
});

test('modalidade registrada filtra conhecidos legados e ausentes sem inferir horario ou mutar',()=>{
 const source=readFileSync(join(__dirname,'../app.js'),'utf8');
 const start=source.indexOf('function renderRegisteredRentals('),end=source.indexOf('function availabilityPanel(',start);
 const esc=vm.runInNewContext(source.slice(0,source.indexOf('\n'))+';esc');
 const modes=['manha','tarde','integral','Antigo QA',null,{legado:'QA'}];
 const state={clients:[{id:1,name:'Cliente QA'}],rentals:modes.map((mode,i)=>({...reservation,id:100+i,client:1,mode}))};
 state.rentals.push({...reservation,id:106,client:1});
 const before=structuredClone(state),nodes={};
 for(const id of ['rentalSearch','rentalStatus','rentalFleet','rentalMode','rentalBalance','rentalFrom','rentalUntil','rentalOrder'])nodes['#'+id]={value:''};
 nodes['#rentalPeriodError']={};nodes['#rentalCount']={};nodes['#registeredRentals']={innerHTML:''};
 nodes['#rentalSummary']={hidden:false,innerHTML:'',replaceChildren(){this.innerHTML='';}};
 const context={state,Rules,esc,$:selector=>nodes[selector],client:id=>state.clients.find(c=>c.id===id),
  rentalFleetLabel:()=> 'Unidade QA',fmt:String,badge:String,money:String};
 vm.createContext(context);vm.runInContext(source.slice(start,end),context);
 const check=ids=>{
  context.renderRegisteredRentals();
  assert.deepEqual(Array.from(nodes['#registeredRentals'].innerHTML.matchAll(/data-rental-id="(\d+)"/g),m=>Number(m[1])),ids);
  assert.deepEqual(state,before);
 };
 check([106,105,104,103,102,101,100]);
 for(const [mode,id]of [['manha',100],['tarde',101],['integral',102]]){nodes['#rentalMode'].value=mode;check([id]);}
 nodes['#rentalMode'].value='outros';check([106,105,104,103]);
 nodes['#rentalFleet'].value='2';check([]);
 nodes['#rentalFleet'].value='1';nodes['#rentalSearch'].value='CLIENTE QA';check([106,105,104,103]);
 nodes['#rentalFrom'].value='2099-01-10';nodes['#rentalUntil'].value='2099-01-10';check([106,105,104,103]);
 nodes['#rentalFrom'].value='2099-01-12';check([]);assert.equal(nodes['#rentalSummary'].hidden,true);
});
