const $=s=>document.querySelector(s),money=n=>Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`},day=today();
const seed=()=>({fleet:[{id:1,name:'Fazendinha 01',type:'Fazendinha',half:50,full:90},{id:2,name:'Fazendinha 02',type:'Fazendinha',half:50,full:90},{id:3,name:'Carga Max',type:'Carga Max',half:70,full:120},{id:4,name:'Carga Super',type:'Carga Super',half:90,full:140}],clients:[],rentals:[]});
let state={fleet:seed().fleet,clients:[],rentals:[]};let page='painel';const save=async()=>{try{await window.rvCloud.save(state);return true}catch(e){state=window.rvCloud.snapshot();closeModal();render();toast(e.message||'Não foi possível salvar. Tente novamente.');return false}},client=id=>state.clients.find(c=>c.id==id),unit=id=>state.fleet.find(f=>f.id==id),active=r=>!['Concluída','Cancelada'].includes(r.status),fmt=s=>new Date(s).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}),hour=s=>s.slice(11,16),badge=(t,c='')=>`<span class="badge ${c}">${esc(t)}</span>`;
function toast(t){$('#toast').textContent=t;$('#toast').style.display='block';setTimeout(()=>$('#toast').style.display='none',3500)}
function trailer(){return `<svg viewBox="0 0 240 100" fill="none" aria-hidden="true"><path d="M25 35h144v33H25z" fill="#e4eaec" stroke="currentColor" stroke-width="2"/><path d="M25 35V22m36 13V22m36 13V22m36 13V22m36 13V22M25 24h144M25 45h144M169 62l44 12h12M32 69h139" stroke="currentColor" stroke-width="3"/><path d="M39 36v29m32-29v29m32-29v29m32-29v29" stroke="#a4b4b9" stroke-width="2"/><circle cx="77" cy="74" r="13" fill="#233c46"/><circle cx="77" cy="74" r="6" fill="#c6d2d7"/><path d="M59 70q18-28 36 0" stroke="currentColor" stroke-width="3"/><path d="M20 91h208" stroke="#e7ecef" stroke-width="2"/></svg>`}
function render(){const titles={painel:'Seu dia, sob controle.',agenda:'Agenda e locações',clientes:'Clientes',frota:'Reboques e valores',usuarios:'Usuários'};$('#title').textContent=titles[page];document.querySelectorAll('[data-page]').forEach(b=>b.classList.toggle('active',b.dataset.page===page));({painel:dashboard,agenda:agenda,clientes:clients,frota:fleet,usuarios:()=>window.usersPage?.()})[page]();}
function dashboard(){const out=state.rentals.filter(r=>r.status==='Em locação'),pending=state.rentals.filter(r=>r.status!=='Cancelada').reduce((n,r)=>n+Math.max(0,r.price-r.paid),0),tasks=state.rentals.filter(r=>active(r)&&r.start.startsWith(day)).sort((a,b)=>a.start.localeCompare(b.start));$('#main').innerHTML=`<p class="intro">${new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'})} · Veja o que precisa da sua atenção.</p><div class="stats"><div class="stat"><label>Reboques no pátio</label><strong>${state.fleet.filter(f=>!out.some(r=>String(r.fleet)===String(f.id))).length}<span style="font-size:14px;color:#9aa5ae"> / ${state.fleet.length}</span></strong><small>Confira as reservas antes de liberar</small></div><div class="stat"><label>Em locação</label><strong>${out.length}</strong><small>Aguardando devolução</small></div><div class="stat"><label>Reservas para hoje</label><strong>${tasks.filter(r=>r.status==='Reservada').length}</strong><small>Retiradas a confirmar</small></div><div class="stat"><label>Saldo a receber</label><strong>${money(pending)}</strong><small>Locações em aberto</small></div></div><div class="sectionhead"><div><h2>Sua frota</h2><p>${state.fleet.length} unidade(s) cadastrada(s). Tudo em um só lugar.</p></div><button onclick="go('agenda')">Ver agenda →</button></div><div class="fleet">${state.fleet.map(f=>{const r=out.find(r=>String(r.fleet)===String(f.id));return `<div class="card trailer">${badge(r?'Em locação':'No pátio',r?'amber':'')}${trailer()}<h3>${esc(f.name)}</h3><p>${r?'Devolução prevista: '+fmt(r.end):'Disponibilidade conforme agenda'}</p><div class="row"><span class="price">${money(f.half)} <small>/ período</small></span><button aria-label="Ver agenda de ${esc(f.name)}" onclick="go('agenda')">↗</button></div></div>`}).join('')}</div><div class="split"><section class="card"><div class="cardhead row"><h2>Movimento de hoje</h2>${badge('DEMONSTRAÇÃO','gray')}</div>${tasks.map(r=>`<div class="listrow"><span class="time">${hour(r.status==='Em locação'?r.end:r.start)}</span><div><b>${r.status==='Em locação'?'Devolução':'Retirada'} · ${esc(rentalFleetLabel(r))}</b><small>${esc(client(r.client).name)}</small></div><button class="right linkbtn" onclick="detail(${r.id})">Abrir →</button></div>`).join('')||'<div class="empty">Nenhum movimento previsto.</div>'}</section><section class="card"><div class="cardhead"><h2>Precisa de atenção</h2></div><div class="notice"><b>◷ Documentos para conferir</b><p>${state.clients.filter(c=>!c.checked).length} cadastro(s) aguardando conferência.</p><button class="linkbtn" onclick="go('clientes')">Consultar clientes →</button></div><div class="notice"><b>Valores pendentes</b><p>${money(pending)} a registrar nos atendimentos em aberto.</p><button class="linkbtn" onclick="go('agenda')">Ver locações →</button></div><div class="notice"><b>Regras em definição</b><p>Horário integral e cobrança de atrasos ainda precisam ser confirmados.</p></div></section></div>`;}
function agenda(){ const selectedDay=$('#agendaDate')?.value??today();const previousAvailability=$('#availabilityForm');const availabilityValues=previousAvailability?{start:previousAvailability.elements.start.value,end:previousAvailability.elements.end.value,consulted:previousAvailability.dataset.consulted==='yes',changed:previousAvailability.dataset.changed==='yes',onlyAvailable:$('#availabilityOnlyAvailable')?.checked===true,fleet:$('#availabilityFleet')?.value||'',openFleetIds:expandedAvailabilityFleetIds()}:null;const filters={};for(const id of ['rentalSearch','rentalFleet','rentalStatus','rentalMode','rentalBalance','rentalFrom','rentalUntil','rentalOrder']){const input=$('#'+id);if(input)filters[id]=input.value;}$('#main').innerHTML=`<p class="intro">Reserve por horário e acompanhe cada retirada e devolução.</p><div class="toolbar"><label for="agendaDate">Consultar dia</label><input id="agendaDate" type="date" value="${esc(selectedDay)}" style="max-width:180px"><span class="sub">Manhã 7h–13h · Tarde 13h30–19h30</span></div><div id="schedule"></div>${availabilityPanel()}${registeredRentalsPanel()}`;$('#agendaDate').onchange=drawSchedule;drawSchedule();bindAvailability(availabilityValues);bindRentalFilters(filters);}
function registeredRentalsPanel(){
 return `<section class="card" aria-labelledby="rentalListTitle"><div class="cardhead"><h2 id="rentalListTitle">Locações registradas</h2></div><div class="toolbar rental-filters"><label for="rentalSearch">Buscar locação</label><input id="rentalSearch" type="search" placeholder="Cliente, reboque ou placa"><label for="rentalFleet">Reboque</label><select id="rentalFleet"><option value="">Todos os reboques</option>${state.fleet.map(f=>`<option value="${esc(f.id)}">${esc(fleetLabel(f))}</option>`).join('')}</select><label for="rentalStatus">Situação</label><select id="rentalStatus"><option value="">Todas</option>${['Reservada','Em locação','Concluída','Cancelada'].map(s=>`<option value="${esc(s)}">${esc(s)}</option>`).join('')}</select><label for="rentalMode">Modalidade</label><select id="rentalMode" aria-describedby="rentalModeHelp"><option value="">Todas as modalidades</option><option value="manha">Meio período · manhã</option><option value="tarde">Meio período · tarde</option><option value="integral">Integral</option><option value="outros">Outra ou não informada</option></select><label for="rentalBalance">Saldo</label><select id="rentalBalance"><option value="">Todos os saldos</option><option value="pendente">Com saldo (não canceladas)</option><option value="quitado">Sem saldo (não canceladas)</option></select><label for="rentalFrom">De</label><input id="rentalFrom" type="date"><label for="rentalUntil">Até</label><input id="rentalUntil" type="date"><button id="rentalUseAgendaDay" type="button" aria-describedby="rentalAgendaDayHelp">Usar dia da agenda</button><label for="rentalOrder">Ordenar locações</label><select id="rentalOrder"><option value="">Ordem de registro</option><option value="asc">Retirada mais antiga</option><option value="desc">Retirada mais recente</option><option value="end-asc">Devolução mais próxima</option><option value="end-desc">Devolução mais distante</option></select><button id="clearRentalFilters" type="button">Limpar filtros</button></div><p class="hint">Período inclusivo pelas datas registradas de retirada e devolução, incluindo locações que atravessam o intervalo. Combine com a situação desejada.</p><p id="rentalAgendaDayHelp" class="hint">Usar dia da agenda preenche De e Até com o dia selecionado no calendário, mantendo os demais filtros.</p><p id="rentalModeHelp" class="hint">Modalidade registrada na locação, sem inferir pelos horários. Outra ou não informada inclui valores legados.</p><p id="rentalPeriodError" class="error" role="alert" hidden></p><p id="rentalCount" class="hint" role="status" aria-live="polite"></p><p id="rentalSummaryHelp" class="hint">Resumo dos resultados abaixo. O saldo considera o valor integral das locações não canceladas, sem rateio pelo período.</p><dl id="rentalSummary" class="rental-summary" aria-label="Resumo das locações exibidas" aria-describedby="rentalSummaryHelp" hidden></dl><div class="tablewrap"><table><thead><tr><th>Cliente / reboque</th><th>Retirada → devolução</th><th>Situação</th><th>Valor / saldo</th><th></th></tr></thead><tbody id="registeredRentals"></tbody></table></div></section>`;
}
function bindRentalFilters(values={}){
 // Restaura por propriedade, sem interpolar a busca como HTML ou gravar dados.
 for(const id of ['rentalSearch','rentalFleet','rentalStatus','rentalMode','rentalBalance','rentalFrom','rentalUntil','rentalOrder']){const input=$('#'+id);if(input)input.value=values[id]||'';}
 if($('#rentalUseAgendaDay'))$('#rentalUseAgendaDay').onclick=()=>{
  const dayInput=$('#agendaDate'),selectedDay=dayInput?.value;
  if(!selectedDay){toast('Escolha um dia na agenda para consultar as locações.');dayInput?.focus();return;}
  $('#rentalFrom').value=selectedDay;$('#rentalUntil').value=selectedDay;
  renderRegisteredRentals();$('#rentalFrom').focus();
 };
 $('#rentalSearch').oninput=renderRegisteredRentals;
 $('#rentalFleet').onchange=renderRegisteredRentals;
 $('#rentalStatus').onchange=renderRegisteredRentals;
 if($('#rentalMode'))$('#rentalMode').onchange=renderRegisteredRentals;
 if($('#rentalBalance'))$('#rentalBalance').onchange=renderRegisteredRentals;
 if($('#rentalOrder'))$('#rentalOrder').onchange=renderRegisteredRentals;
 for(const id of ['rentalFrom','rentalUntil']){$('#'+id).oninput=renderRegisteredRentals;$('#'+id).onchange=renderRegisteredRentals;}
 $('#clearRentalFilters').onclick=()=>{$('#rentalSearch').value='';$('#rentalFleet').value='';$('#rentalStatus').value='';if($('#rentalMode'))$('#rentalMode').value='';if($('#rentalBalance'))$('#rentalBalance').value='';$('#rentalFrom').value='';$('#rentalUntil').value='';if($('#rentalOrder'))$('#rentalOrder').value='';renderRegisteredRentals();$('#rentalSearch').focus();};
 renderRegisteredRentals();
}
function renderRegisteredRentals(){
 const query=Rules.text($('#rentalSearch').value).trim(),status=$('#rentalStatus').value,fleetId=$('#rentalFleet').value;
 const balance=$('#rentalBalance')?.value||'';
 const mode=$('#rentalMode')?.value||'';
 const from=$('#rentalFrom').value,until=$('#rentalUntil').value,error=$('#rentalPeriodError');
 error.hidden=!(from&&until&&from>until);error.textContent=error.hidden?'':'A data final deve ser igual ou posterior à inicial.';
 if(!error.hidden){$('#rentalSummary').hidden=true;$('#rentalSummary').replaceChildren();$('#rentalCount').textContent='Período inválido.';$('#registeredRentals').innerHTML='<tr><td colspan="5" class="empty">Corrija o período para consultar as locações.</td></tr>';return;}
 const rentals=state.rentals.filter(r=>{
  if(fleetId&&String(r.fleet)!==fleetId)return false;
  if(status&&r.status!==status)return false;
  if(mode==='outros'&&['manha','tarde','integral'].includes(r.mode))return false;
  if(mode&&mode!=='outros'&&r.mode!==mode)return false;
  if(balance){
   const pending=Math.max(0,Rules.cents(r.price)-Rules.cents(r.paid));
   if(r.status==='Cancelada'||!Number.isFinite(pending))return false;
   if(balance==='pendente'&&pending<=0)return false;
   if(balance==='quitado'&&pending!==0)return false;
  }
  if(!Rules.text([client(r.client)?.name,r.clientSnapshot?.name,rentalFleetLabel(r),r.vehicleSnapshot?.plate].join(' ')).includes(query))return false;
  if(from||until){
   if(![r.start,r.end].every(value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(value))||Rules.periodError(r.start,r.end))return false;
   if(from&&r.end.slice(0,10)<from)return false;
   if(until&&r.start.slice(0,10)>until)return false;
  }
  return true;
 }).reverse();
 const order=$('#rentalOrder')?.value||'';
 if(order){
  const field=order.startsWith('end-')?'end':'start';
  rentals.sort((a,b)=>{
   const startA=Date.parse(a[field]),startB=Date.parse(b[field]);
   if(!Number.isFinite(startA))return Number.isFinite(startB)?1:0;
   if(!Number.isFinite(startB))return -1;
   return (startA-startB)*(order.endsWith('desc')?-1:1);
  });
 }
 $('#rentalCount').textContent=`${rentals.length} de ${state.rentals.length} locações`;
 renderRentalSummary(rentals);
 $('#registeredRentals').innerHTML=rentals.map(r=>`<tr data-rental-id="${esc(r.id)}"><td><b>${esc(client(r.client)?.name||r.clientSnapshot?.name||'Cliente não encontrado')}</b><small>${esc(rentalFleetLabel(r))}</small></td><td>${fmt(r.start)}<small>até ${fmt(r.end)}</small></td><td>${badge(r.status,r.status==='Em locação'?'amber':r.status==='Reservada'?'blue':'gray')}</td><td>${money(r.price)}<small>Saldo: ${money(Math.max(0,r.price-r.paid))}</small></td><td><button onclick="detail(${r.id})">Detalhes</button></td></tr>`).join('')||'<tr><td colspan="5" class="empty">Nenhuma locação encontrada.</td></tr>';
}
function renderRentalSummary(rentals){
 const labels=[['Reservada','Reservadas'],['Em locação','Em locação'],['Concluída','Concluídas'],['Cancelada','Canceladas']];
 const pending=rentals.filter(r=>r.status!=='Cancelada').reduce((sum,r)=>sum+Math.max(0,Rules.cents(r.price)-Rules.cents(r.paid)),0)/100;
 const summary=$('#rentalSummary');summary.hidden=false;
 summary.innerHTML=labels.map(([status,label])=>`<div><dt>${label}</dt><dd data-summary-status="${status}">${rentals.filter(r=>r.status===status).length}</dd></div>`).join('')+
  `<div><dt>Saldo das não canceladas</dt><dd data-summary-balance>${money(pending)}</dd></div>`;
}
function availabilityPanel(){
 return `<section class="card" aria-labelledby="availabilityTitle"><div class="cardhead"><h2 id="availabilityTitle">Disponibilidade por período</h2></div><form id="availabilityForm" novalidate style="padding:16px"><div class="grid2">${field('Retirada desejada','start',today()+'T07:00','datetime-local')}${field('Devolução desejada','end',today()+'T13:00','datetime-local')}</div><div><button type="button" id="availabilityMorning">Usar manhã do dia da agenda</button> <button type="button" id="availabilityAfternoon">Usar tarde do dia da agenda</button></div><p id="availabilityPresetStatus" class="hint" role="status"></p><p class="hint">Consulte a frota para o intervalo combinado. A consulta não cria uma reserva. Preparar reserva copia unidade e horários para um rascunho; revise a modalidade e informe o valor combinado. A disponibilidade será conferida novamente.</p><button class="primary" type="submit">Consultar disponibilidade</button></form><div style="padding:0 16px 12px"><label for="availabilityFleet">Reboque na disponibilidade</label><select id="availabilityFleet" aria-controls="availabilityResults" aria-describedby="availabilityFilterHelp"><option value="">Todos os reboques</option>${state.fleet.map(f=>`<option value="${esc(f.id)}">${esc(fleetLabel(f))}</option>`).join('')}</select><label><input id="availabilityOnlyAvailable" type="checkbox" aria-controls="availabilityResults" aria-describedby="availabilityFilterHelp" style="width:auto"> Somente disponíveis</label><button id="availabilityClearFilters" type="button" disabled aria-controls="availabilityResults">Limpar filtros da disponibilidade</button><p id="availabilityFilterHelp" class="hint">O resumo considera toda a frota. O filtro muda apenas as linhas exibidas.</p></div><div id="availabilityResults" aria-live="polite"><p class="empty">Informe o período e consulte a frota.</p></div></section>`;
}
function bindAvailability(values=null){
 const form=$('#availabilityForm'),result=$('#availabilityResults');
 if(values){form.elements.start.value=values.start;form.elements.end.value=values.end;}
 const fleetFilter=$('#availabilityFleet'),filter=$('#availabilityOnlyAvailable'),clear=$('#availabilityClearFilters');
 const updateFilters=()=>{
  if(clear)clear.disabled=!(fleetFilter?.value||filter?.checked);
  if(form.dataset.consulted==='yes')renderAvailability();
 };
 if(fleetFilter){fleetFilter.value=values?.fleet&&state.fleet.some(f=>String(f.id)===values.fleet)?values.fleet:'';fleetFilter.onchange=updateFilters;}
 if(filter){filter.checked=values?.onlyAvailable===true;filter.onchange=updateFilters;}
 if(clear){
  clear.disabled=!(fleetFilter?.value||filter?.checked);
  clear.onclick=()=>{
   if(fleetFilter)fleetFilter.value='';
   if(filter)filter.checked=false;
   updateFilters();
   fleetFilter?.focus();
  };
 }
 result.onclick=event=>{
  const button=event.target.closest('button[data-prepare-rental]');
  if(button&&result.contains(button)){prepareAvailableRental(button.dataset.prepareRental);return;}
  const conflict=event.target.closest('button[data-availability-rental]');
  if(conflict&&result.contains(conflict))showAvailabilityRental(conflict.dataset.availabilityRental);
 };
 const presetStatus=$('#availabilityPresetStatus');
 const clearPresetStatus=()=>{if(presetStatus)presetStatus.textContent='';};
 form.oninput=()=>{clearPresetStatus();delete form.dataset.consulted;form.dataset.changed='yes';result.innerHTML='<p class="empty">Período alterado. Consulte novamente.</p>';};
 form.onsubmit=e=>{e.preventDefault();clearPresetStatus();renderAvailability(new Set());};
 for(const [id,start,end] of [['availabilityMorning','07:00','13:00'],['availabilityAfternoon','13:30','19:30']]){
  const button=$('#'+id);
  if(!button)continue;
  button.onclick=()=>{
   const day=$('#agendaDate');
   if(!day.value){
    presetStatus.textContent='Escolha um dia na agenda antes de preencher os horários.';
    day.focus();
    return;
   }
   form.elements.start.value=day.value+'T'+start;
   form.elements.end.value=day.value+'T'+end;
   form.oninput();
   presetStatus.textContent='Horários preenchidos. Consulte a disponibilidade para conferir a frota.';
  };
 }
 // Recalcula o que foi consultado, sem copiar resultados ou ações antigos.
 if(values?.consulted)renderAvailability(values.openFleetIds);
 else if(values?.changed)form.oninput();
}
function availabilityBlockers(period,fleet,now=new Date()){
 return state.rentals.filter(r=>Rules.availabilityError({...period,fleet},[r],now));
}
function availabilityClientLabel(r){
 return state.clients?.find(c=>c.id==r.client)?.name||r.clientSnapshot?.name||'Cliente não encontrado';
}
function availabilityDate(value){
 return new Date(value).toLocaleString('pt-BR',{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
}
function showAvailabilityRental(id){
 const form=$('#availabilityForm');
 if(!form||form.dataset.consulted!=='yes')return;
 const period={start:form.elements.start.value,end:form.elements.end.value};
 if(Rules.periodError(period.start,period.end))return;
 const rental=state.rentals.find(r=>String(r.id)===String(id));
 if(!rental||!state.fleet.some(f=>String(f.id)===String(rental.fleet))||
    !availabilityBlockers(period,rental.fleet).includes(rental)){renderAvailability();return;}
 detail(rental.id);
}
function expandedAvailabilityFleetIds(){
 const details=$('#availabilityResults')?.querySelectorAll?.('details[data-availability-fleet][open]')??[];
 return new Set(Array.from(details,item=>item.dataset.availabilityFleet));
}
function renderAvailability(openFleetIds=expandedAvailabilityFleetIds()){
 const form=$('#availabilityForm'),result=$('#availabilityResults');
 form.dataset.consulted='yes';delete form.dataset.changed;
 const period={start:form.elements.start.value,end:form.elements.end.value};
 const error=Rules.periodError(period.start,period.end);
 if(error){result.innerHTML=`<p class="error" role="alert">${esc(error)}</p>`;return;}
 const now=new Date();
 const availability=state.fleet.map(f=>({f,reason:Rules.availabilityError({...period,fleet:f.id},state.rentals,now)}));
 const available=availability.filter(item=>!item.reason).length;
 const summary=`<p id="availabilitySummary" class="hint" role="status">Disponíveis: ${available} · Indisponíveis: ${availability.length-available} · Total: ${availability.length}</p>`;
 if(!availability.length){result.innerHTML=summary+'<p class="empty">Nenhum reboque cadastrado para consultar.</p>';return;}
 const fleetId=$('#availabilityFleet')?.value||'',onlyAvailable=$('#availabilityOnlyAvailable')?.checked===true;
 const visible=availability.filter(item=>(!fleetId||String(item.f.id)===fleetId)&&(!onlyAvailable||!item.reason));
 if(!visible.length){result.innerHTML=summary+'<p class="empty">'+(fleetId?'O reboque selecionado não está disponível neste período. Desmarque Somente disponíveis para ver o motivo.':'Nenhum reboque disponível no período consultado. Desmarque Somente disponíveis para ver os motivos.')+'</p>';return;}
 result.innerHTML=summary+`<div class="tablewrap"><table><thead><tr><th>Reboque</th><th>Disponibilidade</th><th>Detalhe</th><th>Ação</th></tr></thead><tbody>${visible.map(({f,reason})=>{
  const blockers=reason?availabilityBlockers(period,f.id,now):[];
  const related=blockers.length?`<details class="availability-conflicts" data-availability-fleet="${esc(f.id)}"${openFleetIds.has(String(f.id))?' open':''}><summary>Locações que impedem este período (${blockers.length})</summary><ul>${blockers.map(r=>`<li>Cliente: ${esc(availabilityClientLabel(r))} · ${esc(r.status)} · ${esc(availabilityDate(r.start))} → ${esc(availabilityDate(r.end))} · <span class="availability-blocker-reason">${esc(Rules.availabilityError({...period,fleet:f.id},[r],now))}</span> <button type="button" data-availability-rental="${esc(r.id)}">Abrir locação #${esc(r.id)}</button></li>`).join('')}</ul></details>`:'';
  return `<tr><td>${esc(fleetLabel(f))}</td><td>${badge(reason?'Indisponível':'Disponível',reason?'amber':'')}</td><td>${esc(reason||'Sem conflito no período consultado.')}${related}</td><td>${reason?'':`<button type="button" data-prepare-rental="${esc(f.id)}">Preparar reserva</button>`}</td></tr>`;
 }).join('')}</tbody></table></div>`;
}
function prepareAvailableRental(fleetId){
 const form=$('#availabilityForm'),result=$('#availabilityResults');
 const selected=state.fleet.find(f=>String(f.id)===String(fleetId));
 if(!form||!result||!selected)return;
 const period={start:form.elements.start.value,end:form.elements.end.value};
 const error=Rules.availabilityError({...period,fleet:selected.id},state.rentals);
 if(error){result.innerHTML=`<p class="error" role="alert">${esc(error)}</p>`;return;}
 // Abre somente um rascunho. Preço não é inferido do intervalo consultado.
 rentalForm(selected.id,period.start.slice(0,10),'manha',null,{...period,price:''});
 const quote=$('#quote');if(quote)quote.textContent='Informe o valor combinado';
}
function drawSchedule(){const d=$('#agendaDate').value;if(!d){$('#schedule').innerHTML='<p class="error" role="alert">Escolha um dia válido para consultar os horários.</p>';return;}const now=new Date();$('#schedule').innerHTML=`<div class="daygrid"><div class="colhead">Reboque</div><div class="colhead">Manhã · 7h–13h</div><div class="colhead">Tarde · 13h30–19h30</div>${state.fleet.map(f=>`<div><b>${esc(fleetLabel(f))}</b></div>${[['07:00','13:00','manha'],['13:30','19:30','tarde']].map(([s,e,m])=>{const r=state.rentals.find(r=>String(r.fleet)===String(f.id)&&active(r)&&r.start<d+'T'+e&&r.end>d+'T'+s);const held=state.rentals.find(r=>String(r.fleet)===String(f.id)&&r.status==='Em locação'&&new Date(r.end)<now&&r.end<=d+'T'+s);return `<div><button class="slot ${r||held?'busy':''}" onclick="${r||held?`detail(${(r||held).id})`:`rentalForm(${f.id},'${d}','${m}')`}">${r?esc(availabilityClientLabel(r)):held?'Confirmar devolução':'＋ Disponível'}<small>${r?hour(r.start)+'–'+hour(r.end):held?'Retorno ainda não registrado':'Reservar período'}</small></button></div>`}).join('')}`).join('')}</div>`;}
function clients(){ $('#main').innerHTML=`<p class="intro">Dados e documentos organizados, sem procurar nas conversas.</p><div class="toolbar"><input id="search" placeholder="Buscar por nome ou telefone" aria-label="Buscar cliente"><button class="primary" onclick="clientForm()">＋ Novo cliente</button></div><div id="clientList"></div>`;$('#search').oninput=clientList;clientList();}
function clientList(){const q=$('#search').value.toLowerCase();$('#clientList').innerHTML=`<div class="card tablewrap"><table><thead><tr><th>Cliente</th><th>Telefone</th><th>Documentação</th><th>Locações</th><th></th></tr></thead><tbody>${state.clients.filter(c=>(c.name+' '+c.phone).toLowerCase().includes(q)).map(c=>`<tr><td><b>${esc(c.name)}</b><small>Cadastro de cliente</small></td><td>${esc(c.phone)}</td><td>${badge(c.checked?'Conferido':'A conferir',c.checked?'':'amber')}</td><td>${state.rentals.filter(r=>r.client===c.id).length}</td><td><button onclick="clientDetail(${c.id})">Abrir cadastro</button></td></tr>`).join('')}</tbody></table></div>`;}
function fleet(){$('#main').innerHTML=`<p class="intro">Cada unidade tem sua própria agenda. Os preços abaixo são os informados pela família.</p><div class="fleet">${state.fleet.map(f=>`<div class="card trailer">${badge(f.type,'gray')}${trailer()}<h3>${esc(f.name)}</h3><p>Identificação individual · unidade 0${f.id}</p><div class="row"><span>Um período</span><b>${money(f.half)}</b></div><hr style="border:0;border-top:1px solid var(--line);margin:15px 0"><div class="row"><span>Integral</span><b>${money(f.full)}</b></div></div>`).join('')}</div><div class="note"><b>Horários de referência</b><br>Manhã: 7h às 13h · Tarde: 13h30 às 19h30.<br>Integral: 7h às 19h30 apenas como sugestão para testar. Horário integral, tolerância, intervalos e cobrança por atraso aguardam confirmação.</div>`;}
function modal(title,body){$('#modal').innerHTML=`<div class="modalhead"><h2>${title}</h2><button aria-label="Fechar" onclick="closeModal()">×</button></div><div class="modalbody">${body}</div>`;if(!$('#modal').open)$('#modal').showModal();}function closeModal(){$('#modal').close()}function go(p){page=p;location.hash=p;render()}function field(label,name,value='',type='text',required=true){return `<label class="field">${label}<input name="${name}" type="${type}" value="${esc(value)}" ${required?'required':''}></label>`}
function clientForm(){modal('Novo cliente',`<p class="hint">Preencha os dados para identificar o cliente nas próximas locações.</p><form id="cf"><div class="grid2">${field('Nome completo','name')}${field('Telefone principal','phone','', 'tel')}${field('Telefone extra','extra','','tel')}${field('Nome do contato extra','contact')}${field('Endereço','address','','text',false)}</div><div class="modalfoot"><button type="button" onclick="closeModal()">Cancelar</button><button class="primary">Salvar cliente</button></div></form>`);$('#cf').onsubmit=async e=>{e.preventDefault();const c={...Object.fromEntries(new FormData(e.target)),id:Math.floor(Date.now()*1000+Math.random()*1000),docs:[false,false,false],checked:false};state.clients.push(c);if(!await save())return;closeModal();go('clientes');toast('Cliente cadastrado');}}
function rentalForm(fid=1,d=day,m='manha'){if(!state.clients.length){toast('Cadastre o primeiro cliente antes de reservar.');return clientForm();}modal('Nova locação',`<p class="hint">Escolha a unidade e confirme os horários combinados com o cliente.</p><form id="rf"><div class="grid2"><label class="field">Cliente<select name="client">${state.clients.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label><label class="field">Reboque<select name="fleet">${state.fleet.map(f=>`<option value="${f.id}" ${f.id===fid?'selected':''}>${esc(f.name)}</option>`).join('')}</select></label><label class="field">Modalidade<select name="mode"><option value="manha">Meio período · manhã</option><option value="tarde">Meio período · tarde</option><option value="integral">Turno integral</option></select></label>${field('Valor combinado (R$)','price','','number')}${field('Retirada combinada','start',d+'T07:00','datetime-local')}${field('Devolução combinada','end',d+'T13:00','datetime-local')}<div class="full">${field('Veículo que irá tracionar · modelo / identificação','vehicle')}</div><label class="field full"><span><input name="vehicleDoc" type="checkbox" style="width:auto"> Documento do veículo conferido</span></label></div><div class="note" id="integralNote" hidden>7h–19h30 é uma sugestão provisória para o integral. Confirme o horário antes da reserva.</div><div class="total"><span>Total da locação</span><b id="quote"></b></div><p class="hint" style="margin-top:12px">O pagamento será registrado na retirada. Reservar não confirma recebimento.</p><div class="error" id="rerror" role="alert"></div><div class="modalfoot"><button type="button" onclick="closeModal()">Cancelar</button><button class="primary">Confirmar reserva</button></div></form>`);const f=$('#rf');f.elements.mode.value=m;function calc(){const mode=f.elements.mode.value,u=unit(f.elements.fleet.value),date=f.elements.start.value.slice(0,10)||d;f.elements.start.value=date+'T'+(mode==='tarde'?'13:30':'07:00');f.elements.end.value=date+'T'+(mode==='manha'?'13:00':'19:30');f.elements.price.value=mode==='integral'?u.full:u.half;$('#integralNote').hidden=mode!=='integral';quote()}function quote(){$('#quote').textContent=money(f.elements.price.value)}f.elements.mode.onchange=calc;f.elements.fleet.onchange=calc;f.elements.price.min=0;f.elements.price.step='.01';f.elements.price.oninput=quote;calc();f.onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(f));const error=validateRental(v,state.rentals);if(error){$('#rerror').textContent=error;return}state.rentals.push({...v,id:Math.floor(Date.now()*1000+Math.random()*1000),client:+v.client,fleet:+v.fleet,price:+v.price,paid:0,status:'Reservada',vehicleDoc:!!v.vehicleDoc});if(!await save())return;closeModal();go('agenda');toast('Reserva registrada. Pagamento pendente para a retirada.')}}
function validateRental(v,rs){if(v.end<=v.start)return 'A devolução deve ser posterior à retirada.';if(!Number.isFinite(+v.price)||+v.price<0)return 'Informe um valor válido.';if(rs.some(r=>r.fleet==v.fleet&&active(r)&&v.start<r.end&&v.end>r.start))return 'Este reboque já tem uma locação nesse intervalo. Ajuste os horários ou escolha outra unidade.';if(rs.some(r=>r.fleet==v.fleet&&r.status==='Em locação'&&new Date(r.end)<new Date()&&v.start>=r.end))return 'Há uma devolução pendente desse reboque. Confirme o retorno antes de reservar outro horário.';return '';}
function detail(id){const r=state.rentals.find(r=>r.id===id),c=client(r.client);modal('Locação · '+unit(r.fleet).name,`${badge(r.status,r.status==='Em locação'?'amber':'blue')}<h2 style="margin:18px 0">${esc(c.name)}</h2><div class="grid2"><div><small>RETIRADA COMBINADA</small><p>${fmt(r.start)}</p></div><div><small>DEVOLUÇÃO COMBINADA</small><p>${fmt(r.end)}</p></div></div><p class="sub">${esc(r.vehicle)}<br>Documentos do cliente: ${c.checked?'conferidos':'aguardando conferência'}<br>Documento do veículo: ${r.vehicleDoc?'conferido':'conferência pendente'}</p><div class="total"><span>Valor ${money(r.price)} · Pago ${money(r.paid)}</span><b>Saldo ${money(Math.max(0,r.price-r.paid))}</b></div>${r.actualEnd?`<p class="sub">Devolvido em ${fmt(r.actualEnd)}<br>Observação: ${esc(r.note||'Sem observações')}</p>`:''}<div class="modalfoot">${r.status==='Reservada'?`<button onclick="cancelRental(${id})">Cancelar reserva</button><button class="primary" onclick="pickup(${id})">Registrar retirada</button>`:r.status==='Em locação'?`<button class="primary" onclick="returnForm(${id})">Registrar devolução</button>`:''}${r.price>r.paid&&r.status!=='Cancelada'?`<button onclick="payment(${id})">Registrar pagamento</button>`:''}</div>`)}
function cancelRental(id){const r=state.rentals.find(r=>r.id===id);modal('Cancelar reserva?',`<p>A reserva de ${esc(client(r.client).name)} será cancelada e o horário ficará livre.</p><div class="modalfoot"><button onclick="detail(${id})">Voltar</button><button class="primary" onclick="finishCancel(${id})">Confirmar cancelamento</button></div>`)}async function finishCancel(id){state.rentals.find(r=>r.id===id).status='Cancelada';if(!await save())return;closeModal();render();toast('Reserva cancelada')}
function pickup(id){const r=state.rentals.find(r=>r.id===id);const c=client(r.client);if(!c.checked||!c.cnhExpires||c.cnhExpires<today())return toast('Confira o cadastro e a validade da CNH antes da retirada.');if(state.rentals.some(x=>x.id!==id&&x.fleet===r.fleet&&x.status==='Em locação'))return toast('Registre a devolução anterior antes de retirar este reboque.');modal('Retirada e pagamento',`<p class="hint">Confirme as condições de entrega. Registre apenas o que foi conferido e recebido.</p><form id="pick"><div class="grid2">${field('Valor recebido agora (R$)','amount',r.price-r.paid,'number')}<label class="field">Forma de pagamento<select name="method"><option>Pix</option><option>Dinheiro</option><option>Cartão</option></select></label></div>${['Identidade, CNH e comprovante conferidos','Veículo e seu documento conferidos','Engate, iluminação, pneus e acessórios conferidos'].map(t=>`<p><label><input type="checkbox" required style="width:auto"> ${t}</label></p>`).join('')}<p class="hint">Um pagamento parcial deixa o saldo pendente no atendimento.</p><div class="modalfoot"><button class="primary">Confirmar retirada</button></div></form>`);$('#pick').elements.amount.min=0;$('#pick').elements.amount.max=r.price-r.paid;$('#pick').elements.amount.step='.01';$('#pick').onsubmit=async e=>{e.preventDefault();r.paid+=Number(e.target.elements.amount.value);r.method=e.target.elements.method.value;r.vehicleDoc=true;r.status='Em locação';r.actualStart=new Date().toISOString();if(!await save())return;closeModal();render();toast('Retirada e recebimento registrados')}}
function payment(id){const r=state.rentals.find(r=>r.id===id);modal('Registrar pagamento',`<form id="pay">${field('Valor recebido (R$)','amount',r.price-r.paid,'number')}<div class="modalfoot"><button class="primary">Confirmar recebimento</button></div></form>`);const f=$('#pay');f.elements.amount.min='.01';f.elements.amount.max=r.price-r.paid;f.elements.amount.step='.01';f.onsubmit=async e=>{e.preventDefault();r.paid+=+f.elements.amount.value;if(!await save())return;detail(id);render();toast('Pagamento registrado')}}
function returnForm(id){const r=state.rentals.find(r=>r.id===id);const now=new Date(),local=new Date(now-now.getTimezoneOffset()*60000).toISOString().slice(0,16);modal('Devolução e conferência',`<form id="ret"><div class="grid2">${field('Devolução realizada','actualEnd',local,'datetime-local')}${field('Adicional combinado (R$)','extra',0,'number')}<div class="full">${field('Observação / motivo do adicional','note','','text',false)}</div></div><p><label><input type="checkbox" required style="width:auto"> Conferi as condições e acessórios do reboque.</label></p><div class="note">Atrasos não geram cobrança automática. Registre somente o adicional combinado.</div><div class="error" id="returnError"></div><div class="modalfoot"><button class="primary">Concluir devolução</button></div></form>`);const f=$('#ret');f.elements.extra.min=0;f.elements.extra.step='.01';f.onsubmit=async e=>{e.preventDefault();if(new Date(f.elements.actualEnd.value)<new Date(r.actualStart||r.start)){$('#returnError').textContent='A devolução não pode ocorrer antes da retirada.';return}if(+f.elements.extra.value>0&&!f.elements.note.value.trim()){$('#returnError').textContent='Informe o motivo do adicional.';return}r.price+=+f.elements.extra.value;r.actualEnd=f.elements.actualEnd.value;r.note=f.elements.note.value;r.status='Concluída';if(!await save())return;closeModal();render();toast('Devolução registrada. Reboque liberado.')}}
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>go(b.dataset.page));$('#newRental').onclick=()=>rentalForm();window.onhashchange=()=>{const p=location.hash.slice(1);if(['painel','agenda','clientes','frota','usuarios'].includes(p)&&p!==page){page=p;render()}};if(['painel','agenda','clientes','frota','usuarios'].includes(location.hash.slice(1)))page=location.hash.slice(1);render();
