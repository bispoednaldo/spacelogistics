/* ---------- p88: passos do fechamento, pagamentos em lote, envio dos PDFs e notificações neste aparelho ---------- */
const fqFim=(m,q)=>q==='q2'?m+'-'+String(new Date(+m.slice(0,4),+m.slice(5),0).getDate()).padStart(2,'0'):m+'-15';
const fqAberta=(m,q)=>hoje()<=fqFim(m,q);
const fqAvisoAberta=(m,q)=>fqAberta(m,q)?`<div class="mut pss">Esta quinzena termina em ${dbr(fqFim(m,q))}. Os valores ainda podem mudar.</div>`:'';
// PDFs já enviados: a marca é só deste aparelho
const envK=(m,q)=>'entregas_pdfs_'+(eu&&eu.id)+'_'+m+q;
const envLer=(m,q)=>{try{const a=JSON.parse(localStorage.getItem(envK(m,q))||'[]');return Array.isArray(a)?a:[]}catch(e){return []}};
function envMarca(m,q,id){try{const a=envLer(m,q);if(!a.includes(id))localStorage.setItem(envK(m,q),JSON.stringify([...a,id]))}catch(e){}}
// motoristas com registros na quinzena escolhida; os que faltam pagar
const fqCom=()=>fqLinhas().L.filter(x=>x.R.dias.length);
const fqFalta=L=>L.filter(x=>!pagDe(x.id,fqMes,qNum(fqQz)));
const pagMes=m=>pendencias().pag.filter(p=>p.mes===m).length;
function passosHtml(L){
  const F=fqFalta(L),na=d=>d.slice(0,7)===fqMes&&(+d.slice(8)>15)===(fqQz==='q2'),P=pendencias(),np=P.ped.filter(p=>na(p.data)).length+P.conf.filter(p=>na(p.data)).length;
  const ids=envLer(fqMes,fqQz),ne=L.filter(x=>ids.includes(x.id)).length,S=[];
  S.push(['conf','Conferir os dias',!np,np?plu(np,'pendência','pendências')+' nesta quinzena':'Nada para conferir.',np?'Ver pendências':'']);
  S.push(['pagar','Marcar os pagamentos',!F.length,F.length?`${L.length-F.length} de ${L.length} pagos · ${brl(F.reduce((a,x)=>a+x.R.s.ger,0))} a pagar`:'Todos pagos.',F.length?'Pagar vários':'']);
  S.push(['pdf','Enviar os PDFs',ne===L.length,`${ne} de ${L.length} enviados`,'Enviar PDFs']);
  if(fqQz==='q2'&&!fqAberta(fqMes,fqQz)){const f=fech.fechados.includes(fqMes);S.push(['mes','Fechar o mês',f,f?'Mês fechado.':'Os motoristas deixam de editar os dias do mês.',f?'':'Fechar o mês'])}
  return `<div class="pso"><h4 id="ps-t" tabindex="-1">Passos do fechamento</h4>${fqAvisoAberta(fqMes,fqQz)}<ol aria-labelledby="ps-t">${S.map(([a,t,ok,s,b],i)=>`<li class="${ok?'ok':''}"><span class="psn">${ok?ic('feito')+'<span class="sr">Feito: </span>':`<span aria-hidden="true">${i+1}</span>`}</span><div class="pst"><b>${t}</b><div class="mut">${s}</div></div>${b?`<button type="button" data-ps="${a}"${ok?' class="ghost"':''}>${b}</button>`:''}</li>`).join('')}</ol></div>`;
}
const psFoco=()=>{const t=$('#ps-t');if(t)t.focus({preventScroll:true})};
/* janela de seleção (pagar vários) e de envio dos PDFs */
let ltCtx=null;
function ltAbre(tipo){
  const L=tipo==='pagar'?fqFalta(fqCom()):fqCom();if(!L.length)return;
  ltCtx={tipo,mes:fqMes,qz:fqQz,L,sel:new Set(L.map(x=>x.id))};
  $('#lt-t').textContent=tipo==='pagar'?'Pagar vários':'Enviar os PDFs';
  $('#lt-txt').innerHTML=`<div>${qNum(fqQz)}ª quinzena de ${mname(fqMes)}</div>`+(tipo==='pagar'?fqAvisoAberta(fqMes,fqQz)+'<div>Vale o ganho bruto de cada um. Para informar outro valor, marque o motorista separadamente.</div>':'<div>A marca de enviado fica só neste aparelho.</div>');
  $('#lt-msg').textContent='';$('#lt-foot').hidden=$('#lt-tot').hidden=tipo!=='pagar';
  ltLista();if(!$('#dlg-lt').open)$('#dlg-lt').showModal();
}
function ltLista(){
  const c=ltCtx,ids=envLer(c.mes,c.qz);
  $('#lt-l').innerHTML=c.tipo==='pagar'
    ?`<button type="button" class="lnk ltt" id="lt-all"></button>`+c.L.map(x=>`<label class="ck"><input type="checkbox" data-lt="${esc(x.id)}"${c.sel.has(x.id)?' checked':''}><span class="ltn">${esc(x.nome)}</span><b>${brl(x.R.s.ger)}</b></label>`).join('')
    :c.L.map(x=>{const e=ids.includes(x.id);return `<div class="ltp"><span class="ltn">${esc(x.nome)}${e?`<span class="lte">${ic('feito')} Enviado</span>`:''}</span><button type="button" data-lt-pdf="${esc(x.id)}" aria-label="${e?'Enviar de novo':'Enviar PDF'}: ${esc(x.nome)}">${e?'Enviar de novo':'Enviar PDF'}</button></div>`}).join('');
  if(c.tipo==='pagar')ltSoma();
}
function ltSoma(){
  const c=ltCtx,S=c.L.filter(x=>c.sel.has(x.id)),n=S.length;
  $('#lt-tot').textContent=`${plu(n,'selecionado','selecionados')} · ${brl(S.reduce((a,x)=>a+x.R.s.ger,0))}`;
  $('#lt-all').textContent=n===c.L.length?'Desmarcar todos':'Marcar todos';
  const b=$('#lt-ok');b.textContent=n===1?'Marcar 1 como pago':`Marcar ${n} como pagos`;b.disabled=!n;
}
$('#lt-l').addEventListener('change',ev=>{const i=ev.target.dataset.lt;if(!i)return;ltCtx.sel[ev.target.checked?'add':'delete'](i);ltSoma()});
$('#lt-l').addEventListener('click',async ev=>{
  const c=ltCtx;
  if(ev.target.closest('#lt-all')){const t=c.sel.size!==c.L.length;c.sel=new Set(t?c.L.map(x=>x.id):[]);document.querySelectorAll('#lt-l [data-lt]').forEach(i=>{i.checked=t});ltSoma();return}
  const b=ev.target.closest('[data-lt-pdf]');if(!b)return;const id=b.dataset.ltPdf;b.disabled=true;
  if(await fqPdf(id,c.mes,c.qz,true))envMarca(c.mes,c.qz,id);
  if(ltCtx!==c)return;ltLista();const n=[...document.querySelectorAll('#lt-l [data-lt-pdf]')].find(x=>x.dataset.ltPdf===id);if(n)n.focus();
});
const ltFecha=()=>$('#dlg-lt').close();
$('#lt-x').onclick=$('#lt-cancel').onclick=ltFecha;
$('#dlg-lt').addEventListener('close',()=>{ltCtx=null;if(view==='rel'){fqRender();psFoco()}});
$('#lt-ok').onclick=async()=>{
  const c=ltCtx,b=$('#lt-ok'),I=c.L.filter(x=>c.sel.has(x.id)),trava=t=>document.querySelectorAll('#dlg-lt button,#dlg-lt input').forEach(x=>{x.disabled=t});
  if(!I.length)return;trava(true);$('#lt-msg').textContent='';
  try{
    const r=await api('PUT','/pagamentos/lote',{mes:c.mes,q:qNum(c.qz),itens:I.map(x=>({mot:x.id}))});
    PAGTOS=PAGTOS.filter(p=>p.mes!==c.mes).concat(r.pagamentos||[]);
    try{const k=lerCache();if(k){k.pagamentos=PAGTOS;gravarCache(k)}}catch(e){}
    if(ultBoot)ultBoot.pagamentos=PAGTOS;
    pintaPend();trava(false);ltFecha();
    aviso(r.marcados<I.length?`${plu(r.marcados,'marcado','marcados')}. Os outros já estavam pagos.`:plu(r.marcados,'pagamento marcado','pagamentos marcados')+'.');
  }catch(e){trava(false);b.disabled=false;$('#lt-msg').textContent=e.tipo==='rede'?'Sem conexão. Nenhum pagamento foi gravado: tente de novo quando a conexão voltar.':errMsg(e)}
};
// leva ao Fechamento da quinzena pedida (setView volta à quinzena corrente, por isso a escolha vem depois)
function irFechamento(mes,q){setView('rel');fqMes=mes;fqQz='q'+q;fqRender();const f=$('#fq');if(f&&f.scrollIntoView)f.scrollIntoView({block:'start'})}
document.addEventListener('click',async ev=>{
  const b=ev.target.closest&&ev.target.closest('[data-ps]');if(!b)return;const a=b.dataset.ps;
  if(a==='conf'){setView('pend');return}
  if(a==='pagar'||a==='pdf'){ltAbre(a);return}
  const m=fqMes,n=pagMes(m);
  if(!confirm((n?`Ainda há ${n} a pagar. `:'')+`Fechar ${mname(m)}? Os motoristas só poderão editar os dias deste mês com a sua liberação.`))return;
  b.disabled=true;
  try{await api('PUT','/fechamento/'+m,{fechado:true});await carregar(true);fqRender();psFoco();aviso('Mês fechado.')}catch(e){b.disabled=false;avisoErro(semRede(e))}
});
/* ---------- notificações neste aparelho (Web Push) ---------- */
const AVK='entregas_avisos_push',avSuporta=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;
const avMarca=()=>{try{return JSON.parse(localStorage.getItem(AVK)||'null')}catch(e){return null}};
const avGrava=v=>{try{if(v)localStorage.setItem(AVK,JSON.stringify(v));else localStorage.removeItem(AVK)}catch(e){}};
const prazo=(p,ms)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(new Error('prazo')),ms))]);
const avReg=()=>prazo(navigator.serviceWorker.ready,8000);
const avAss=async()=>{const r=await navigator.serviceWorker.getRegistration();return r&&r.pushManager?r.pushManager.getSubscription():null};
const avB64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const avBytes=s=>{s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';return Uint8Array.from(atob(s),c=>c.charCodeAt(0))};
async function avRegistra(){
  const {chave}=await api('GET','/avisos'),r=await avReg();let s=await r.pushManager.getSubscription();
  const k=s&&s.options&&s.options.applicationServerKey;
  if(s&&k&&avB64(k)!==chave){await s.unsubscribe();s=null} // a chave do servidor mudou: a assinatura antiga não recebe mais
  if(!s)s=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:avBytes(chave)});
  await api('POST','/avisos',{tipo:'web',destino:s.endpoint,p256dh:avB64(s.getKey('p256dh')),auth:avB64(s.getKey('auth'))});
  avGrava({u:eu.id,t:Date.now()});
}
async function avDesativa(){
  avGrava(null);if(!avSuporta())return;const s=await avAss();if(!s)return;
  await Promise.allSettled([eu?api('DELETE','/avisos',{destino:s.endpoint}):null,s.unsubscribe()]);
}
// ao abrir com as notificações ativas: regrava o aparelho no máximo uma vez por semana
async function avRenova(){
  try{const m=avMarca();if(!eu||!m||m.u!==eu.id||!avSuporta()||Notification.permission!=='granted'||Date.now()-m.t<7*864e5)return;await avRegistra()}catch(e){}
}
function cardAvisos(){
  const c=mk$('div',null,'card avc'),t=mk$('b');t.innerHTML=ic('sino')+' Notificações';
  const p=[eu.gestor?'quando chegar um pedido de liberação':'',eu.motorista?'quando o gestor mandar uma mensagem, responder um pedido seu ou marcar a sua quinzena como paga':''].filter(Boolean).join(' e ');
  const msg=mk$('div',null,'mut'),bts=mk$('div',null,'avb');msg.setAttribute('role','status');
  c.append(t,mk$('div','Receba um aviso '+p+'.','mut'),bts,msg);
  if(!isG()&&eu.motorista)c.append(mk$('div','O lembrete para lançar o dia funciona no app para Android.','mut'));
  if(!avSuporta()){msg.textContent='Este navegador não recebe notificações.';return c}
  const bt=(tx,f,cls)=>{const b=mk$('button',tx,cls);b.type='button';b.onclick=async()=>{bts.querySelectorAll('button').forEach(x=>{x.disabled=true});msg.textContent='';let r;try{r=await f()}catch(e){r=e instanceof ApiErr?semRede(e):'Não foi possível concluir. Tente de novo.'}await pinta();if(r)msg.textContent=r};return b};
  const pinta=async()=>{
    let on=false;const m=avMarca();
    if(Notification.permission==='denied'){bts.replaceChildren();msg.textContent='As notificações estão bloqueadas neste aparelho. Libere nas configurações.';return}
    if(Notification.permission==='granted'&&m&&m.u===eu.id)try{on=!!await avAss()}catch(e){}
    bts.replaceChildren(...(on?[bt('Enviar um teste',async()=>{const r=await api('POST','/avisos/teste');return r.ok?'Teste enviado.':'O teste não foi entregue. Desative e ative de novo.'}),bt('Desativar neste aparelho',avDesativa,'g')]
      :[bt('Ativar neste aparelho',async()=>{if(await Notification.requestPermission()==='granted'){await avRegistra();return 'Notificações ativadas.'}},'p')]));
  };
  pinta();return c;
}
// toque na notificação com o app já aberto: vai para a tela, sem fechar o que a pessoa está preenchendo
async function avAbre(ir){
  if(!eu||document.querySelector('dialog[open]'))return;
  if(ir==='pendencias'&&eu.gestor&&modoP)setModo('gestor');
  if(ir==='recado'&&eu.gestor&&eu.motorista&&!modoP)setModo('motorista');
  setView(ir==='alertas'||ir==='recado'?'ale':ir==='pendencias'&&isG()?'pend':ir==='dias'?'dias':'res');await carregar(true);
}
try{navigator.serviceWorker.addEventListener('message',e=>{if(e.data&&e.data.tipo==='aviso')avAbre(e.data.ir)})}catch(e){}
