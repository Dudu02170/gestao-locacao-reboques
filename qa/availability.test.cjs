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
