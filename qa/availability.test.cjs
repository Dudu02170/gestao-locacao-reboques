const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const Rules=vm.runInNewContext(readFileSync(join(__dirname,'../domain.js'),'utf8')+';Rules',{structuredClone});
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
 const draw=source.slice(start,end);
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
