/* ===== Fluxo do dia: o que cada perfil precisa resolver agora =====
   Motorista: Início curto (rota em andamento, a receber, líquido no mês). Gestor: Pendências (pedidos, dias para conferir, quinzenas a pagar, sem registro). */

/* ---------- motorista: rota em andamento (só neste aparelho, uma por usuário) ---------- */
const ROTAK=()=>'entregas_rota_'+(eu&&eu.id);
const rotaId=r=>r?r.data+' '+r.ini:'';
const rotaValida=r=>!!(r&&/^\d{4}-\d\d-\d\d$/.test(r.data)&&/^\d\d:\d\d$/.test(r.ini)&&(!r.fim||/^\d\d:\d\d$/.test(r.fim)));
function rotaLer(){try{const r=JSON.parse(localStorage.getItem(ROTAK())||'null');return rotaValida(r)?r:null}catch(e){return null}}
function rotaGrava(r){try{localStorage.setItem(ROTAK(),JSON.stringify(r));return true}catch(e){avisoErro('Não foi possível guardar a rota neste aparelho. Anote o horário e lance pelo formulário.');return false}}
// apaga só a rota indicada (outra aba pode ter começado uma nova)
function rotaApaga(r){try{if(!r||rotaId(rotaLer())===rotaId(r))localStorage.removeItem(ROTAK())}catch(e){}}
// relógio de Brasília (corrigido pelo do servidor), em milissegundos "como se fosse UTC"
const agoraBR=()=>Date.now()+SKEW-3*3600e3;
const horaBR=()=>new Date(agoraBR()).toISOString().slice(11,16);
const rotaMin=r=>Math.max(0,Math.floor((agoraBR()-Date.parse(r.data+'T'+r.ini+':00Z'))/6e4));
const rotaTempo=r=>'Desde '+r.ini+' · '+fmtH(rotaMin(r)/60);
const ROTA_LONGA=16*60;
let rotaT=0;
// atualiza só o texto do tempo; para sozinho quando o cartão sai da tela
function rotaRelogio(liga){
  clearInterval(rotaT);rotaT=0;if(!liga)return;
  rotaT=setInterval(()=>{const t=$('#rota-t'),r=rotaLer();
    if(!t||view!=='res'||!r||r.fim){rotaRelogio(false);return}
    t.textContent=rotaTempo(r);const a=$('#rota-a');if(a)a.hidden=rotaMin(r)<ROTA_LONGA},15e3);
}
function cartaoRota(){
  const r=rotaLer(),bt=(a,t,cls='',i='')=>`<button type="button" class="${cls}" data-rota="${a}">${i?ic(i)+' ':''}${t}</button>`;
  const cd=(tit,sub,bts,cls='')=>`<div class="card rota ${cls}" role="group" aria-label="Rota do dia"><b class="rtt">${tit}</b>${sub}<div class="rbt">${bts}</div></div>`;
  if(r&&!r.fim)return cd('Rota em andamento',`<div class="rtm" id="rota-t">${rotaTempo(r)}</div><div class="rav" id="rota-a"${rotaMin(r)<ROTA_LONGA?' hidden':''}>${ic('alert','sm')} Aberta há mais de 16 h. Confira o término ao encerrar.</div>`,bt('fim','Encerrar rota','p','stop')+bt('cancela','Cancelar rota','g'),'on');
  if(r)return cd(`Rota encerrada: ${r.ini} às ${r.fim}`,`<div class="mut">Falta lançar os pacotes.${r.data!==hoje()?' Dia '+dbr(r.data)+'.':''}</div>`,bt('lanca','Lançar pacotes','p')+bt('descarta','Descartar','g'),'on');
  if(!(meta.empresas||[]).length)return `<div class="card hoje" role="status"><div><b>Nenhuma empresa liberada. Fale com o gestor.</b><div class="mut">Assim que ele liberar uma empresa para você, o registro do dia aparece aqui.</div></div></div>`;
  const k=hoje(),d=entries[k],lk=travado(k,eu.id),abrir='<button type="button" class="'+(d?'':'p')+'" data-hoje="1">Abrir</button>';
  if(d)return cd(`Hoje: ${plu(d.ent,'pacote','pacotes')} · ${brl((+d.gan||0)-(+d.dep||0))} líquidos`,'',abrir+(lk?'':bt('ini','Iniciar outra rota','p','play')));
  if(lk)return cd('Hoje ainda sem registro',`<div class="mut">${esc(pedAberto(k)?'Mês fechado. Pedido enviado: aguarde o gestor liberar.':msgTrava(k))}</div>`,pedAberto(k)?'':`<button type="button" class="p" data-pl="${k}">Pedir liberação</button>`);
  return cd('Pronto para sair?','<div class="mut">Toque ao começar a rota: o horário de início fica anotado.</div>',bt('ini','Iniciar rota','p','play')+'<button type="button" data-hoje="1">Lançar sem cronômetro</button>');
}
function lancarRota(){const r=rotaLer();if(r)openForm(undefined,eu.id,r)}
document.addEventListener('click',ev=>{
  const b=ev.target.closest&&ev.target.closest('[data-rota]');if(!b||isG())return;
  const a=b.dataset.rota,r=rotaLer(),foco=()=>{const x=document.querySelector('#v-res .rota button');if(x)x.focus({preventScroll:true})};
  if(a==='ini'){if(!r&&rotaGrava({data:hoje(),ini:horaBR()}))anunciar('Rota iniciada');render();foco()}
  else if(a==='fim'){if(!r)return render();if(!r.fim&&!rotaGrava({...r,fim:horaBR()}))return;render();lancarRota()}
  else if(a==='lanca')lancarRota();
  else if(a==='cancela'||a==='descarta'){
    if(r&&!confirm(a==='cancela'?'Cancelar a rota?\nO horário de início será apagado.':'Descartar a rota?\nOs horários de início e término serão apagados.'))return;
    rotaApaga(r);render();foco()}
});
// outra aba mexeu na rota, ou o celular voltou a mostrar a página depois de um tempo parado: confere de novo
window.addEventListener('storage',e=>{if(eu&&!isG()&&e.key===ROTAK()&&view==='res')render()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&eu&&!isG()&&view==='res'&&!$('#dlg').open)render()});

/* ---------- motorista: quanto vou receber ---------- */
// quando a quinzena de um motorista deve ser paga, pelas datas de cada empresa
const previstoDe=(mot,mes,q)=>CALC.previsaoPagamento(Object.keys(docs).filter(k=>k.slice(0,7)===mes&&docs[k][mot]).map(k=>({data:k,dia:docs[k][mot]})),{mes,q},[...(meta.empresas||[]),...((ultBoot&&ultBoot.config.empresas)||[]),...((ultBoot&&ultBoot.pgEmps)||[])],hoje(),!isG());
const previstoHtml=p=>p.txt?`<div class="mut pgp${p.atraso&&isG()?' at':''}">${esc(p.txt)}</div>`:'';
const nomeQz=x=>`${x.q}ª quinzena de ${mname(x.mes).split(' ')[0]}`;
function cartaoReceber(){
  const it=Object.keys(docs).filter(k=>docs[k][eu.id]).map(k=>({data:k,ger:+docs[k][eu.id].gan||0,ent:+docs[k][eu.id].ent||0}));
  const R=CALC.aReceber(it,PAGTOS.filter(p=>p.mot===eu.id),hoje());
  const selo=x=>x.pago?`<span class="sel ok">${ic('check','sm')} Pago${x.em?' em '+emBR(x.em):''}</span>`:'<span class="sel">A receber</span>';
  const qtd=x=>`${plu(x.dias,'dia','dias')} · ${plu(x.ent,'pacote','pacotes')}`;
  const ln=(x,at)=>`<div class="r"><div><div class="rq">${nomeQz(x)}${at&&!x.pago?' · em andamento':''}</div>${at?`<div class="mut">${qtd(x)}</div>`:''}${at&&!x.pago?'':selo(x)}${x.pago?'':previstoHtml(previstoDe(eu.id,x.mes,x.q))}</div><b>${brl(x.pago?x.valor:x.ger)}</b></div>`;
  return `<div class="card rcb"><div class="rch">${ic('wallet')}<b>A receber</b></div><div class="rcv">${brl(R.total)}</div>${ln(R.atual,true)}${R.anteriores.map(x=>ln(x)).join('')}<div class="mut">Ganho bruto: pacotes, valor fixo e bônus.</div></div>`;
}
function renderInicioMot(){
  const cur=resMes=hoje().slice(0,7),s=calc(inMonth(cur).map(r=>r[1]));carregaAnt(cur);
  $('#v-res').innerHTML=cartaoRota()+cartaoAlertas()+cartaoReceber()+heroLiquido(cur,s)
    +`<div class="card irc"><button type="button" class="mrow" data-ir="des">${ic('doc')}<div><b>Meu desempenho</b><div class="mut">Calendário, indicadores, quinzenas e comparações</div></div>${ic('right')}</button></div>`;
  const r=rotaLer();rotaRelogio(!!(r&&!r.fim));
}
const desTopo=()=>`<div class="destp"><button type="button" class="dvolta" data-ir="res" aria-label="Voltar ao Início">${ic('left')}</button><h2>Meu desempenho</h2></div>`;
document.addEventListener('click',ev=>{const b=ev.target.closest&&ev.target.closest('[data-ir]');if(b)setView(b.dataset.ir)});

/* ---------- gestor: pendências ---------- */
const confereV=(mot,k,v)=>((ultBoot&&ultBoot.conferidos)||[]).some(c=>c.mot===mot&&c.data===k&&c.v===v);
// dias fora do padrão ainda não conferidos: { 'mot|data': [motivos] }. A mediana usa todos os dias carregados;
// só entram na lista os dias que vieram na abertura (90 dias), de meses não fechados
function conferirMapa(){
  const it=[],out={};Object.keys(docs).forEach(k=>Object.keys(docs[k]).forEach(m=>it.push({mot:m,data:k,dia:docs[k][m]})));
  CALC.conferirDias(it).forEach(x=>{const ch=x.mot+'|'+x.data;
    if((desde&&x.data<desde)||x.data>hoje()||fech.fechados.includes(x.data.slice(0,7))||confereV(x.mot,x.data,VER[ch]))return;
    out[ch]=x.motivos});
  return out;
}
const seloConf=m=>m?` <span class="selc" title="${esc(m.join('. '))}">${ic('alert','sm')} Conferir<span class="sr">: ${esc(m.join('. '))}</span></span>`:'';
function pendencias(){
  if(!isG()||!eu)return {ped:[],conf:[],pag:[],aus:[],n:0};
  const h=hoje(),it=[];Object.keys(docs).forEach(k=>Object.keys(docs[k]).forEach(m=>it.push({mot:m,data:k,ger:+docs[k][m].gan||0,ent:+docs[k][m].ent||0})));
  const ped=(PEDIDOS||[]).filter(p=>p.status==='aberto').slice().sort((a,b)=>a.data<b.data?-1:1);
  const M=conferirMapa(),conf=Object.keys(M).map(ch=>{const i=ch.lastIndexOf('|');return {mot:ch.slice(0,i),data:ch.slice(i+1),motivos:M[ch]}}).sort((a,b)=>a.data<b.data?1:a.data>b.data?-1:0);
  const pag=CALC.aPagar(it,PAGTOS,h);
  const aus=USERS.filter(u=>u.motorista&&u.ativo).map(u=>{const a=CALC.ausencia(Object.keys(docs).filter(k=>docs[k][u.id]),h);return a&&a.alerta?{mot:u.id,dias:a.dias,ultimo:a.ultimo}:null}).filter(Boolean).sort((a,b)=>b.dias-a.dias);
  return {ped,conf,pag,aus,n:ped.length+conf.length+pag.length+aus.length};
}
// contador no menu lateral e em Mais
function pintaPend(){pintaAle();const n=isG()?pendencias().n:0;document.querySelectorAll('[data-pdn]').forEach(x=>{x.hidden=!n;x.innerHTML=n?`${n}<span class="sr"> ${n===1?'item':'itens'}</span>`:''})}
const nomeAl=m=>motNome(m,(((docs[Object.keys(docs).find(k=>docs[k][m])]||{})[m]||{}).rotas||[])[0]);
// celular: cartão no topo do Início com os três primeiros
function cartaoPend(){
  const P=pendencias();if(!P.n)return '';
  const T=[...P.ped.map(p=>`${nomeAl(p.mot)}: pedido de liberação de ${dbr(p.data)}`),...P.conf.map(p=>`${nomeAl(p.mot)}: conferir o dia ${dbr(p.data)}`),
    ...P.pag.map(p=>`${nomeAl(p.mot)}: ${nomeQz(p)} ${previstoDe(p.mot,p.mes,p.q).atraso?'em atraso':'a pagar'}`),...P.aus.map(p=>`${nomeAl(p.mot)}: sem registro há ${plu(p.dias,'dia','dias')}`)].slice(0,3);
  return `<div class="card pcd"><div class="row sp"><b>${ic('pend')} Pendências · ${P.n}</b><button type="button" class="lnk" data-ir="pend" aria-label="Ver todas as pendências">Ver todas</button></div><ul>${T.map(t=>`<li>${esc(t)}</li>`).join('')}</ul></div>`;
}
let pedSel=new Set(); // pedidos de liberação selecionados
function renderPend(){
  const P=pendencias(),box=$('#v-pend');
  const g=(t,L,ex='')=>L.length?`<section class="pn pdg"><header class="ph"><h3>${t}</h3><span class="bdg">${L.length}</span></header>${ex}${L.join('')}</section>`:'';
  const varios=P.ped.length>1;pedSel=new Set(P.ped.filter(p=>varios&&pedSel.has(p.id)).map(p=>p.id));
  // quinzenas com dois ou mais motoristas a pagar: pagar de uma vez
  const Q={};P.pag.forEach(p=>{(Q[p.mes+'|'+p.q]||(Q[p.mes+'|'+p.q]=[])).push(p)});
  const lotes=Object.keys(Q).filter(k=>Q[k].length>1).map(k=>`<div class="pdi pdl"><div class="pdt">${cap(nomeQz(Q[k][0]))}: ${Q[k].length} motoristas</div><div class="pdb"><button type="button" class="p" data-pd="varios" data-id="|${k}" aria-label="Pagar vários: ${nomeQz(Q[k][0])}">Pagar vários</button></div></div>`).join('');
  const selPed=varios?`<div class="pds"><label class="ck"><input type="checkbox" id="pd-all"><span>Marcar todos</span></label><div class="pdb" id="pd-ac" hidden><button type="button" class="p" data-pl2="liberar"></button><button type="button" class="g neg" data-pl2="recusar"></button></div></div>`:'';
  const cx=p=>varios?`<label class="pdc"><input type="checkbox" data-ped="${esc(p.id)}"${pedSel.has(p.id)?' checked':''}><span class="sr">Selecionar o pedido de ${dbr(p.data)} de ${esc(nomeAl(p.mot))}</span></label>`:'';
  const b=(a,x,t,cls,rot)=>`<button type="button" class="${cls}" data-pd="${a}" data-id="${esc(x)}" aria-label="${esc(rot)}">${t}</button>`;
  const it=(tit,sub,bts,c='')=>`<div class="pdi">${c}<div class="pdt"><b>${tit}</b><div class="mut">${sub}</div></div><div class="pdb">${bts}</div></div>`;
  box.innerHTML='<h2>Pendências</h2>'+(P.n?'':`<div class="card pdz" role="status">${ic('pend')}<b>Tudo em dia. Nenhuma pendência.</b></div>`)
    +g('Pedidos de liberação',P.ped.map(p=>{const n=nomeAl(p.mot),d=dbr(p.data);return it(`${esc(n)} · ${d}`,esc(p.motivo||'Sem motivo informado'),b('liberar',p.id,'Liberar','p',`Liberar ${d} para ${n}`)+b('recusar',p.id,'Recusar','g neg',`Recusar o pedido de ${d} de ${n}`),cx(p))}),selPed)
    +g('Dias para conferir',P.conf.map(p=>{const n=nomeAl(p.mot),d=dbr(p.data),i=p.mot+'|'+p.data;return it(`${esc(n)} · ${d}`,p.motivos.map(esc).join('<br>'),b('dia',i,'Abrir dia','',`Abrir o dia ${d} de ${n}`)+b('certo',i,'Está certo','',`Está certo: dia ${d} de ${n}`))}))
    +g('Quinzenas a pagar',P.pag.map(p=>{const n=nomeAl(p.mot),i=[p.mot,p.mes,p.q].join('|');return it(`${esc(n)} · ${nomeQz(p)}`,`<b class="pdv">${brl(p.ger)}</b> · ${plu(p.dias,'dia','dias')}${previstoHtml(previstoDe(p.mot,p.mes,p.q))}`,b('pago',i,'Marcar como pago','p',`Marcar como pago: ${n}, ${nomeQz(p)}`)+b('fech',i,'Ver fechamento','',`Ver o fechamento da ${nomeQz(p)}`))}),lotes)
    +g('Sem registro',P.aus.map(p=>{const n=nomeAl(p.mot);return it(esc(n),`Sem registro há ${plu(p.dias,'dia','dias')} · último em ${dbr(p.ultimo)}`,b('ficha',p.mot+'|'+p.ultimo,'Ver ficha','',`Ver a ficha de ${n}`))}));
  pintaPedSel();
}
function pintaPedSel(){
  const t=$('#pd-all');if(!t)return;const n=pedSel.size,L=document.querySelectorAll('#v-pend [data-ped]'),ac=$('#pd-ac');
  t.checked=n===L.length;t.indeterminate=n>0&&n<L.length;ac.hidden=!n;
  ac.querySelector('[data-pl2=liberar]').textContent='Liberar '+n;ac.querySelector('[data-pl2=recusar]').textContent='Recusar '+n;
}
$('#v-pend').addEventListener('change',ev=>{
  const t=ev.target;
  if(t.id==='pd-all')document.querySelectorAll('#v-pend [data-ped]').forEach(i=>{i.checked=t.checked;pedSel[t.checked?'add':'delete'](i.dataset.ped)});
  else if(t.dataset.ped)pedSel[t.checked?'add':'delete'](t.dataset.ped);else return;
  pintaPedSel();
});
$('#v-pend').addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-pl2]');if(!b)return;const acao=b.dataset.pl2,ids=[...pedSel];if(!ids.length)return;
  if(acao==='recusar'&&!confirm(`Recusar ${plu(ids.length,'pedido','pedidos')} de liberação?`))return;
  const bs=$('#pd-ac').querySelectorAll('button');bs.forEach(x=>{x.disabled=true});
  try{const r=await api('POST','/pedidos/lote',{ids,acao});pedSel.clear();await carregar(true);aviso(acao==='liberar'?plu(r.respondidos,'pedido liberado','pedidos liberados')+' por 7 dias.':plu(r.respondidos,'pedido recusado','pedidos recusados')+'.')}
  catch(e){bs.forEach(x=>{x.disabled=false});avisoErro(semRede(e));if(e.tipo==='http')await carregar(true)}
});
const semRede=e=>e.tipo==='rede'?'Sem conexão. Tente de novo quando a conexão voltar.':errMsg(e);
async function conferir(mot,data,v,ok){
  await api('PUT','/conferencias',{mot,data,v,ok});
  const f=b=>{if(b)b.conferidos=[...(b.conferidos||[]).filter(c=>!(c.mot===mot&&c.data===data)),...(ok?[{mot,data,v}]:[])]};
  f(ultBoot);try{const c=lerCache();if(c&&c!==ultBoot){f(c);gravarCache(c)}}catch(e){}
  render();
}
$('#v-pend').addEventListener('click',async ev=>{
  const bt=ev.target.closest('[data-pd]');if(!bt)return;const a=bt.dataset.pd,id=bt.dataset.id,x=id.split('|');
  if(a==='dia'){openForm(x[1],x[0]);return}
  if(a==='ficha'){abrirMot(x[0],x[1].slice(0,7));return}
  if(a==='pago'){fqMes=x[1];fqQz='q'+x[2];abrirPagto(x[0]);return}
  if(a==='fech'||a==='varios'){irFechamento(x[1],x[2]);if(a==='varios')ltAbre('pagar');return}
  const linha=bt.closest('.pdi'),bs=linha.querySelectorAll('button');bs.forEach(b=>b.disabled=true);
  try{
    if(a==='certo'){
      const [mot,data]=x,v=VER[id],nm=nomeAl(mot);await conferir(mot,data,v,true);
      avisoAcao(`Dia ${dbr(data)} de ${nm} conferido.`,'Desfazer',()=>conferir(mot,data,v,false).catch(e=>avisoErro(semRede(e))));
    }else{await api('POST','/pedidos/'+id,{acao:a});await carregar(true);aviso(a==='liberar'?'Edição liberada por 7 dias.':'Pedido recusado.')}
  }catch(e){bs.forEach(b=>b.disabled=false);avisoErro(semRede(e));if(e.tipo==='http')await carregar(true)}
});
