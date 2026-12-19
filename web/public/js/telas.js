/* ---------- acessibilidade: liga <label> ao campo e marca abas selecionadas ---------- */
let a11yN=0,a11yAg=false;
function a11y(){
  a11yAg=false;
  document.querySelectorAll('label:not([for])').forEach(l=>{
    if(l.querySelector('input,select,textarea'))return;
    const n=l.nextElementSibling;if(!n)return;
    const c=/^(INPUT|SELECT|TEXTAREA)$/.test(n.tagName)?n:n.querySelector('input,select,textarea');
    if(!c)return;if(!c.id)c.id='a11y'+(++a11yN);l.htmlFor=c.id});
  document.querySelectorAll('.tabs button').forEach(b=>b.setAttribute('aria-pressed',b.classList.contains('on')?'true':'false'));
}
new MutationObserver(()=>{if(!a11yAg){a11yAg=true;Promise.resolve().then(a11y)}}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
a11y();
/* estado na URL (#v=mot&id=u2&m=2026-12): F5 e links voltam à mesma tela */
function urlGrava(){
  try{const p=new URLSearchParams();p.set('v',view);
    if((view==='mot'||view==='emp')&&PF[view].id)p.set('id',PF[view].id);
    const m=(typeof isDesk==='function'&&isDesk())?dkMes:(view==='mot'||view==='emp')?PF[view].mes:resMes;if(m)p.set('m',m);
    const h='#'+p.toString();if(location.hash!==h)history.replaceState(null,'',h)}catch(e){}
}
const URL0=location.hash;
function urlRestaura(){
  try{const p=new URLSearchParams(URL0.slice(1)),v=p.get('v'),id=p.get('id'),m=p.get('m');if(!v)return false;
    if(!/^[a-z]+$/.test(v)||!document.querySelector('[data-v="'+v+'"]'))return false;
    if((v==='cfg'||v==='mot'||v==='emp')&&!isG())return false;
    setView(v);
    if(m&&/^\d{4}-\d{2}$/.test(m)){dkMes=resMes=m;PF.mot.mes=PF.emp.mes=m;month=m;garantirMes(m).then(c=>{if(c)render()})}
    if(id&&(v==='mot'||v==='emp')&&/^[\w-]{1,40}$/.test(id))PF[v].id=id;
    render();return true}catch(e){return false}
}
function render(){
  if(!eu)return;
  if((view==='cfg'||view==='mais'||view==='mot'||view==='emp')&&!isG())view='res';
  document.querySelectorAll('section[id^="v-"]').forEach(x=>x.hidden=x.id!=='v-'+view);
  if(view==='meta'&&(isG()||!eu.motorista))view='res';
  { const pf0=isG()?'g':(eu.motorista?'m':'x');document.documentElement.setAttribute('data-perfil',pf0);try{localStorage.setItem('entregas_perfil',pf0)}catch(e){} if(window.__layout)window.__layout() }
  { const T={res:'Início',mot:'Motorista',emp:'Empresas',dias:'Dias',rel:'Relatórios',cfg:'Configurações',conta:'Conta',meta:'Meta',mais:'Mais'},pt=$('#ptit');if(pt)pt.textContent=T[view]||'' }
  document.querySelectorAll('#nav [data-v]').forEach(b=>{const v=b.dataset.v;b.hidden=isG()?(v==='dias'||v==='rel'||v==='meta'):(v==='mot'||v==='emp'||v==='mais')});
  const dk=typeof isDesk==='function'&&isDesk()&&DKV.includes(view);
  $('#cbtn').hidden=isG()&&dk;$('#mpill').hidden=dk||!(isG()&&(view==='res'||view==='mot'||view==='emp'||view==='dias'));{const dm=$('#dmes');if(dm)dm.hidden=!dk}{const dp=$('#dpills');if(dp&&!dk){dp.hidden=true;dp.innerHTML=''}}
  const metb=document.querySelector('#nav [data-v="meta"]');if(metb&&!isG())metb.hidden=!eu.motorista;
  const rm=document.querySelector('[data-rs="m"]');if(rm)rm.hidden=!isG();
  document.querySelectorAll('#nav [data-v],#cbtn,#side [data-v]').forEach(b=>{const on=b.dataset.v===view||(b.dataset.v==='mais'&&isG()&&['cfg','conta','dias','rel'].includes(view));b.classList.toggle('on',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
  if(dk){dkRender();urlGrava();return}
  if(view==='res')renderRes();else if(view==='dias')renderDias();else if(view==='rel')fillRelMonths();else if(view==='conta')drawConta();else if(view==='meta')drawMeta();else if(view==='mot'||view==='emp')renderPf(view);;urlGrava()
}
function setView(v){
  view=v;if(v==='res')resMes=hoje().slice(0,7);if(v==='mot'||v==='emp')PF[v].mes=hoje().slice(0,7);if(v==='meta')metaD=null;
  if(v==='cfg'){cfgS.eid=null;cfgS.ct='fech';openCfg()}
  if(v==='rel')syncRel();
  window.scrollTo(0,0);render();
  { const b=document.querySelector('#nav [data-v="'+v+'"]'),t=b?b.textContent.trim():{cfg:'Configurações',conta:'Conta',dias:'Dias',rel:'Relatórios'}[v];if(t)anunciar('Tela: '+t) }
}
document.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>setView(b.dataset.v));
$('#mp-sel').onchange=()=>{const n=$('#mp-sel').value;
  if(view==='dias'){month=n;dkMes=n;const pc=garantirMes(n);renderDias();pc.then(ch=>{if(ch&&view==='dias'&&month===n)renderDias(true)});return}
  if(view==='mot'||view==='emp'){const k=view;PF[k].mes=n;const pc=garantirMes(n);render();pc.then(ch=>{if(ch&&view===k&&PF[k].mes===n)render()});return}
  resMes=n;const pc=garantirMes(n);renderRes();pc.then(ch=>{if(ch&&view==='res'&&resMes===n)renderRes()})};

// meta de sucesso = a das empresas, média ponderada pelos pacotes (sem pacotes, média simples)
function metaSucPond(L){
  const c=L.filter(x=>x.m>0),w=c.reduce((t,x)=>t+x.w,0);
  return !c.length?0:w?c.reduce((t,x)=>t+x.m*x.w,0)/w:c.reduce((t,x)=>t+x.m,0)/c.length;
}
const dMes=(m,n)=>{const[y,mm]=m.split('-').map(Number),d=new Date(y,mm-1+n,1);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')};
const dtxt=(a,b)=>{if(!(b>0))return '';const d=(a-b)/b*100;return `<span class="${d>=0?'pos':'neg'}">${ic(d>=0?'up':'down','sm')} ${pf(Math.abs(d))}%</span>`};
// comparativo com o MESMO período do mês anterior (mês atual: do dia 1 até hoje; mês passado: o mês inteiro)
function periodoAnt(cur){
  const pm=dMes(cur,-1),ult=new Date(+pm.slice(0,4),+pm.slice(5),0).getDate();
  const dia=cur===hoje().slice(0,7)?+hoje().slice(8):new Date(+cur.slice(0,4),+cur.slice(5),0).getDate(),d=Math.min(dia,ult);
  return {pm,d,lim:pm+'-'+String(d).padStart(2,'0')};
}
const compPend=new Set(),compCarga=new Set();
// o mês anterior precisa estar carregado para comparar (o gestor só carrega o mês aberto)
function carregaAnt(cur){
  const pm=dMes(cur,-1);
  if(!precisaCarga(pm)||compCarga.has(pm))return;
  compCarga.add(pm);compPend.add(pm);
  garantirMes(pm).then(ch=>{compPend.delete(pm);if(ch&&(view==='res'||view==='mot'||view==='emp'))render()},()=>compPend.delete(pm));
}
// campo: 'ger' (ganho bruto, gestor) ou 'liq' (líquido, motorista)
function compHero(cur,s,comp,campo){
  campo=campo||'ger';const f=comp&&typeof comp==='object'?comp:(comp?{emp:comp}:null);
  const {pm,d,lim}=periodoAnt(cur),nm=mname(pm).split(' ')[0],cnt=campo==='ger'?`<div class="hl2" style="margin-top:2px">${plu(s.dias,'dia','dias')} · ${plu(s.rotas,'rota','rotas')}</div>`:'';
  if(compPend.has(pm))return `<div class="hl2" style="margin-top:8px">Carregando comparativo com ${nm}…</div>`+cnt;
  const pl=inMonth(pm).filter(([k])=>k<=lim).map(r=>f?visao(r[1],f):r[1]).filter(Boolean);
  const p=pl.length?calc(pl):null,base=p?p[campo]:0;
  if(!(base>0))return `<div class="hl2" style="margin-top:8px">Sem registros de 1 a ${d} de ${nm} para comparar.</div>`+cnt;
  const dp=(s[campo]-base)/base*100;
  return `<div class="cp ${dp>=0?'up':'dn'}">${ic(dp>=0?'up':'down','sm')} ${dp>=0?'+':'−'}${pf(Math.abs(dp))}% vs mesmo período de ${nm}</div>`
    +`<div class="hl2" style="margin-top:2px">1 a ${d} de ${nm}: ${brl(base)}${campo==='ger'?` · ${plu(s.dias,'dia','dias')} · ${plu(s.rotas,'rota','rotas')}`:''}</div>`;
}
// avisos para o gestor: taxa abaixo da meta e motorista parado
function metasMot(list){
  const E=empresas(),w={},o={};
  list.forEach(e=>rotasDe(e).forEach(r=>{const m=r.mot||motoristas()[0].id,em=E.find(x=>x.id===(r.emp||E[0].id))||{};(w[m]||(w[m]=[])).push({m:+em.metaSuc||0,w:(+r.ent||0)+(+r.fal||0)})}));
  Object.keys(w).forEach(m=>o[m]=metaSucPond(w[m]));return o;
}
// dias visíveis no formato que o cálculo de ritmo usa; pred filtra por motorista ou empresa
function itensRitmo(pred){
  const out=[];
  Object.keys(docs).forEach(k=>Object.keys(docs[k]).forEach(m=>{
    if(pred&&pred.mot&&pred.mot!==m)return;
    const v=pred&&pred.emp?visao(docs[k][m],{emp:pred.emp}):docs[k][m];
    if(v)out.push({mot:m,data:k,ganho:+v.gan||0});
  }));
  return out;
}
// Previsão do mês corrente: soma o que já entrou aos dias que o motorista costuma trabalhar até o fim do mês
function projHtml(pred,mes,mg){
  const h=hoje();if(mes!==h.slice(0,7))return '';
  const pr=CALC.projetarMes(itensRitmo(pred),h);if(pr==null)return '';
  return `<div class="hl2">Projeção do mês ${brl(pr)}${mg>0?' · '+pct(pr/mg)+' da meta':''}</div>`;
}
// insucessos do mês: o pior dia e quantos dias atingiram a meta de sucesso
function insucessosHtml(rows,meta){
  const D=rows.map(([k,e])=>({k,fal:+e.fal||0,tot:(+e.ent||0)+(+e.fal||0),ent:+e.ent||0})).filter(d=>d.tot);
  const fal=D.reduce((a,d)=>a+d.fal,0);if(!fal)return '';
  const pior=D.reduce((a,d)=>d.fal/d.tot>a.fal/a.tot?d:a),na=meta>0?D.filter(d=>d.ent/d.tot*100>=meta).length:0;
  return `<div class="card"><b style="display:block;margin-bottom:8px">Onde estão os insucessos</b><div>Pior dia: <b>${semanaCurta(pior.k)} ${dbr(pior.k)}</b>, ${plu(pior.fal,'insucesso','insucessos')} em ${num(pior.tot,0)} pacotes (${pct(pior.ent/pior.tot)} de sucesso).</div>${meta>0?`<div class="mut" style="margin-top:4px">${na} de ${plu(D.length,'dia','dias')} na meta de ${pf(meta)}%</div>`:''}</div>`;
}
const semanaCurta=k=>['dom','seg','ter','qua','qui','sex','sáb'][new Date(k+'T12:00:00').getDay()];
// itens de aviso (estruturados): m = texto do celular; t/d/a/ak = título, detalhe, ação e atributo do botão (painel desktop)
function avisosItens(list){
  const out=[],mets=metasMot(list);
  porMotorista(list,false).forEach(o=>{const t=o.ent+o.fal,mt=mets[o.id]||0;if(t>=30&&mt>0&&o.ent/t*100<mt)out.push({tone:'bad',m:`${esc(o.nome)}: taxa ${pct(o.ent/t)} (meta ${pf(mt)}%)`,t:`${esc(o.nome)} com taxa de ${pct(o.ent/t)}`,d:`Meta de ${pf(mt)}% · ${num(o.ent,0)} pacotes no mês`,a:'Ver ficha',ak:`data-dx-mot="${esc(o.id)}"`})});
  const hj=new Date(hoje()+'T12:00:00'),ult={};
  Object.keys(docs).forEach(k=>Object.keys(docs[k]).forEach(m=>{if(!ult[m]||k>ult[m])ult[m]=k}));
  USERS.filter(u=>u.motorista&&u.ativo&&ult[u.id]).forEach(u=>{const au=CALC.ausencia(Object.keys(docs).filter(k=>docs[k][u.id]),hoje()),d=au.dias;if(au.alerta)out.push({tone:'warn',m:`${esc(u.nome)}: sem registro há ${d} dias`,t:`${esc(u.nome)} sem registro há ${d} dias`,d:`Último dia lançado: ${dbr(ult[u.id])}`,a:'Ver ficha',ak:`data-dx-mot="${esc(u.id)}"`})});
  // queda de taxa: três últimos dias com registro, todos abaixo da meta do motorista
  const dK=Object.keys(docs).sort().reverse();
  Object.keys(mets).forEach(id=>{const mt=mets[id]||0;if(!(mt>0))return;
    const ult3=dK.filter(k=>docs[k][id]&&(+docs[k][id].ent||0)+(+docs[k][id].fal||0)>0).slice(0,3);
    if(ult3.length<3||Math.floor((hj-new Date(ult3[2]+'T12:00:00'))/864e5)>14)return;
    if(ult3.every(k=>{const e=docs[k][id],tt=(+e.ent||0)+(+e.fal||0);return e.ent/tt*100<mt})){
      const nm=motNome(id);out.push({tone:'bad',m:`${esc(nm)}: taxa abaixo da meta há 3 dias seguidos`,t:`${esc(nm)} abaixo da meta há 3 dias seguidos`,d:`Meta de ${pf(mt)}% · últimos registros: ${ult3.map(dbr).join(', ')}`,a:'Ver ficha',ak:`data-dx-mot="${esc(id)}"`})}});
  // meta de ganhos do mês em risco (só no mês corrente, a partir do dia 8, projeção abaixo de 90% da meta)
  { const h=hoje(),mAtual=(typeof isDesk==='function'&&isDesk()?dkMes:resMes)===h.slice(0,7);
    if(mAtual&&+h.slice(8)>=8){
      porEmpresa(list,true).forEach(o=>{const mg=+o.metaGanho||0;if(!(mg>0)||!(o.ganho>0))return;const pr=CALC.projetarMes(itensRitmo({emp:o.id}),h);
        if(pr!=null&&pr<mg*.9)out.push({tone:'warn',m:`${esc(o.nome)}: projeção de ${brl(pr)} para a meta de ${brl(mg)}`,t:`Meta de ${esc(o.nome)} em risco`,d:`Projeção do mês ${brl(pr)} (${pct(pr/mg)} da meta de ${brl(mg)})`,a:'Ver empresa',ak:`data-dx-emp="${esc(o.id)}"`})})}}
  const pa=(PEDIDOS||[]).filter(p=>p.status==='aberto');
  if(pa.length)out.unshift({tone:'warn',m:`${plu(pa.length,'pedido','pedidos')} de liberação aguardando <button type="button" class="wl" data-ped="1">Ver pedidos</button>`,t:`${plu(pa.length,'pedido','pedidos')} de liberação aguardando`,d:'Motoristas pedindo para editar dias fechados',a:'Ver pedidos',ak:'data-ped="1"'});
  const vence=(fech.liberacoes||[]).filter(l=>{const t=new Date(l.expira.replace(' ','T')+'Z')-Date.now();return t>0&&t<864e5});
  if(vence.length)out.push({tone:'warn',m:`${vence.length===1?'1 liberação de edição vence':vence.length+' liberações de edição vencem'} em menos de 24 h`,t:`${vence.length===1?'1 liberação de edição vence':vence.length+' liberações de edição vencem'} em menos de 24 h`,d:'Confira antes que expirem'});
  return out;
}
function avisosGestor(list){
  const out=avisosItens(list).map(x=>x.m);
  return out.length?`<div class="warn" role="status"><div class="wh"><b>${ic('alert')} Precisa de atenção · ${out.length}</b>${out.length>2?'<button type="button" class="wl" data-wall="1" aria-expanded="false">Ver todos</button>':''}</div>${out.map((t,i)=>`<div class="wi"${i>1?' data-wx hidden':''}>${t}</div>`).join('')}</div>`:'';
}
/* ---------- Resumo: atalhos de empresas e ranking de motoristas (gestor) ---------- */
const RANKK='entregas_rank',ATK='entregas_atalhos_';
let rankV=(()=>{try{const v=localStorage.getItem(RANKK);return v==='pac'||v==='ins'?v:'taxa'}catch(e){return 'taxa'}})();
let resEmp='',resMes=hoje().slice(0,7);
const RANKE='entregas_rank_emp';
let rankVE=(()=>{try{const v=localStorage.getItem(RANKE);return v==='pac'||v==='ins'?v:'taxa'}catch(e){return 'taxa'}})();
// empresas do acesso rápido: as que o gestor escolheu neste aparelho (sem escolha, as 5 primeiras)
function atalhosIds(){
  const E=meta.empresas||[];let ids=null;
  try{ids=JSON.parse(localStorage.getItem(ATK+(eu&&eu.id))||'null')}catch(e){}
  if(!Array.isArray(ids))return E.slice(0,5).map(x=>x.id);
  return E.filter(x=>ids.includes(x.id)).slice(0,5).map(x=>x.id);
}
function chipsHtml(comp){
  const E=meta.empresas||[];if(!isG()||E.length<2)return '';
  const ids=atalhosIds(),b=(id,t,on)=>`<button type="button" class="chip${on?' on':''}" data-emp="${esc(id)}" aria-pressed="${on}">${esc(t)}</button>`;
  return `<div class="chips" role="group" aria-label="Empresa exibida no resumo">${b('','Geral',!comp)}${E.filter(x=>ids.includes(x.id)).map(x=>b(x.id,x.nome||'Empresa',x.id===comp)).join('')}<button type="button" class="chip ed" id="at-edit" aria-label="Escolher as empresas do acesso rápido">${ic('sliders')}</button></div>`;
}
// ranking: 1º lugar = melhor desempenho (em Insucessos, quem tem menos). kind: 'mot' (padrão) ou 'emp'
function rankingHtml(list,comp,kind){
  const emp=kind==='emp',mets=emp?null:metasMot(list),em=comp?empresas().find(x=>x.id===comp):null;
  const st=emp?rankVE:rankV,att=emp?'data-rke':'data-rk',tit=emp?'Ranking de empresas':'Ranking de motoristas';
  const L=(emp?porEmpresa(list,true):porMotorista(list,true)).filter(o=>o.rotas>0).map(o=>({...o,tot:o.ent+o.fal,tx:(o.ent+o.fal)?o.ent/(o.ent+o.fal):NaN,mt:emp?(+o.metaSuc||0):em?(+em.metaSuc||0):(mets[o.id]||0)}));
  const V={taxa:'Taxa',pac:'Pacotes',ins:'Insucessos'};
  let h=`<div class="card"><b>${tit}</b>
    <div class="tabs s3" role="group" aria-label="Critério do ${tit.toLowerCase()}" style="margin:12px 0 0">${Object.entries(V).map(([k,t])=>`<button type="button" ${att}="${k}" class="${k===st?'on':''}" aria-pressed="${k===st}">${t}</button>`).join('')}</div>`;
  let rows;
  if(st==='taxa')rows=L.filter(o=>o.tot>0).sort((a,b)=>b.tx-a.tx||b.ent-a.ent);
  else if(st==='pac')rows=L.slice().sort((a,b)=>b.ent-a.ent||b.tx-a.tx);
  else rows=L.slice().sort((a,b)=>a.fal-b.fal||b.ent-a.ent);
  if(!rows.length)return h+'<div class="mut" style="margin-top:10px">Sem registros neste mês.</div></div>';
  rows=rows.slice(0,5);
  const mx=Math.max(1,...rows.map(o=>st==='pac'?o.ent:o.fal));
  const COR=['var(--rk0)','var(--rk1)','var(--rk2)','var(--rk3)','var(--rk4)'];
  h+=`<ol class="rk rk2" aria-label="${tit} por ${V[st].toLowerCase()}">${rows.map((o,i)=>{
    const val=st==='taxa'?pct(o.tx):num(st==='pac'?o.ent:o.fal,0);
    const w=st==='taxa'?o.tx*100:(st==='pac'?o.ent:o.fal)/mx*100;
    const nm=emp?`<span class="nm">${esc(o.nome)}</span>`:`<button type="button" class="lk nm" data-rkm="${esc(o.id)}" aria-label="Abrir desempenho de ${esc(o.nome)}">${esc(o.nome)}</button>`;
    return `<li><div class="rr"><span><span class="n">${i+1}. </span>${nm}</span><span class="vl">${val}</span></div>
      <div class="tr" aria-hidden="true"><i style="width:${Math.max(0,Math.min(100,w))}%;background:${COR[i%COR.length]}"></i></div></li>`}).join('')}</ol><div class="mut" style="margin-top:10px">Top 5${emp?'':' · toque no nome para ver o desempenho'}</div></div>`;
  return h;
}
// contribuição de cada empresa para a receita (líquido: as despesas são do motorista, então a parte de cada empresa é proporcional ao ganho)
function empContrib(pe,liq,liqTxt){
  pe=[...pe].sort((a,b)=>(+b.ganho||0)-(+a.ganho||0)); // maior ganho primeiro, como no app
  const tot=pe.reduce((t,o)=>t+(+o.ganho||0),0),uni=pe.length===1;
  return pe.map(o=>{
    const sh=tot>0?(+o.ganho||0)/tot:0,tx=(o.ent+o.fal)?o.ent/(o.ent+o.fal):NaN,ok=o.metaSuc&&!isNaN(tx)?tx*100>=o.metaSuc:null,mg=+o.metaGanho||0;
    // com uma só empresa, participação (100%), pacotes, rotas e taxa já estão nos indicadores acima: fica só o que é exclusivo (bônus e meta)
    const det=uni?[o.bon+o.bex?`bônus ${brl(o.bon+o.bex)}`:'',mg?`${pf((+o.ganho||0)/mg*100)}% da meta de ${brl(mg)}`:''].filter(Boolean).join(' · ')
      :`${num(o.ent,0)} entregues · ${plu(o.rotas,'rota','rotas')} · taxa <span class="${ok===null?'':ok?'pos':'neg'}">${pct(tx)}</span>${o.bon+o.bex?` · bônus ${brl(o.bon+o.bex)}`:''}${mg?` · ${pf((+o.ganho||0)/mg*100)}% da meta de ${brl(mg)}`:''}`;
    return `<div style="margin-top:12px"><div class="row sp"><b>${esc(o.nome)}</b><span>${brl(o.ganho)}</span></div>${uni?'':`
      <div class="ebar" role="img" aria-label="${esc(o.nome)}: ${pf(sh*100)}% ${liqTxt}"><i style="width:${Math.min(100,Math.max(0,sh*100))}%"></i></div>
      <div class="mut"><b style="color:var(--tx)">${pf(sh*100)}%</b> ${liqTxt}${liq!=null?' · '+brl(liq*sh):''}</div>`}${det?`
      <div class="mut">${det}</div>`:''}</div>`}).join('');
}
const PALD=['var(--cat0)','var(--cat1)','var(--cat2)','var(--cat3)','var(--cat4)','var(--cat5)','var(--cat6)'];
const metaK=()=>'entregas_meta_'+(eu&&eu.id);
function lerMeta(){try{const o=JSON.parse(localStorage.getItem(metaK())||'null');return o&&typeof o==='object'?{mes:Math.max(0,+o.mes||0),pt:o.pt==='mes'?'mes':'sem',pv:Math.max(0,+o.pv||0)}:{mes:0,pt:'sem',pv:0}}catch(e){return {mes:0,pt:'sem',pv:0}}}
function gravMeta(o){try{localStorage.setItem(metaK(),JSON.stringify(o));return true}catch(e){aviso('Não foi possível salvar neste aparelho.');return false}}
function mselHtml(mes,at){
  mes=mes||resMes;at=at||'data-rm';
  const cur=hoje().slice(0,7),ms=months(),min=ms[ms.length-1]||cur;
  return `<div class="msel" role="group" aria-label="Mês exibido"><button type="button" ${at}="-1" aria-label="Mês anterior"${mes<=min?' disabled':''}>${ic('left')}</button><b>${cap(mname(mes))}</b><button type="button" ${at}="1" aria-label="Próximo mês"${mes>=cur?' disabled':''}>${ic('right')}</button></div>`;
}
const kc=(l,v,s,cls='')=>`<div class="kpi kc"><div class="l">${l}</div><div class="v ${cls}">${v}</div><div class="s">${s||''}</div></div>`;
function despDonut(ce,s){
  if(!ce.length)return `<div class="card"><b>Despesas do mês</b><div class="mut" style="margin-top:6px">${ic('lock','sm')} Sem despesas neste mês. Elas ficam só neste aparelho.</div></div>`;
  const tot=ce.reduce((t,x)=>t+x[1],0)||1,C=2*Math.PI*38;let off=0;
  const cor=c=>PALD[Math.max(0,CATS.indexOf(c))%PALD.length];
  const segs=ce.map(([c,v])=>{const len=v/tot*C,el=`<circle cx="50" cy="50" r="38" fill="none" stroke="${cor(c)}" stroke-width="16" stroke-dasharray="${len.toFixed(1)} ${(C-len).toFixed(1)}" stroke-dashoffset="${(-off).toFixed(1)}" transform="rotate(-90 50 50)"/>`;off+=len;return el}).join('');
  return `<div class="card"><div class="row sp"><b>Despesas do mês</b><span class="mut">${ic('lock','sm')} só neste aparelho</span></div>
    <div class="dn" style="margin-top:12px"><svg role="img" aria-label="Despesas por categoria: ${ce.map(([c,v])=>c+' '+pf(v/tot*100)+'%').join(', ')}" width="124" height="124" viewBox="0 0 100 100">${segs}</svg>
    <div class="lg">${ce.map(([c,v])=>`<div><i style="background:${cor(c)}"></i><span>${esc(c)}</span><b>${brl(v)}</b><span class="mut" style="width:38px;text-align:right">${pf(v/tot*100)}%</span></div>`).join('')}</div></div>
    <div class="row sp" style="border-top:1px solid var(--bd);margin-top:12px;padding-top:10px"><span></span><b>${brl(s.dep)}</b></div></div>`;
}
const EVOK='entregas_evo';
let evoV=(()=>{try{return localStorage.getItem(EVOK)==='sem'?'sem':'dia'}catch(e){return 'dia'}})();
// líquido por dia ou por semana (domingo a sábado) do mês exibido
function evoHtml(cur,o){
  o=o||{};const campo=o.campo||'liq',rot=campo==='liq'?'líquido':'ganho';
  const ult=new Date(+cur.slice(0,4),+cur.slice(5),0).getDate(),pd=n=>cur+'-'+String(n).padStart(2,'0');
  const rows=o.rows||inMonth(cur),liqDe=(a,b)=>calc(rows.filter(([k])=>k>=pd(a)&&k<=pd(b)).map(r=>r[1]))[campo];
  let V=[];
  if(evoV==='dia'){for(let n=1;n<=ult;n++)V.push({a:n,b:n,t:String(n),v:liqDe(n,n)})}
  else{let a=1;for(let n=1;n<=ult;n++){const dow=new Date(+cur.slice(0,4),+cur.slice(5)-1,n).getDay();if(dow===6||n===ult){V.push({a,b:n,t:a===n?String(a):a+'–'+n,v:liqDe(a,n)});a=n+1}}}
  const mx=Math.max(1,...V.map(x=>x.v)),W=320,H=150,top=22,bot=22,ph=H-top-bot,st=(W-20)/V.length,dia=evoV==='dia',bw=dia?Math.max(3,st-3):Math.min(36,st-12);
  const k=n=>n>=1000?pf(n/1000)+' mil':pf(n),maxI=V.findIndex(x=>x.v===mx&&x.v>0);
  const hojeK=hoje(),bars=V.map((x,i)=>{const h=Math.max(2,x.v/mx*ph),cx=10+st*i+st/2,y=top+ph-h,on=hojeK>=pd(x.a)&&hojeK<=pd(x.b),fut=pd(x.a)>hojeK&&cur===hojeK.slice(0,7);
    const lab=dia?(i===maxI):x.v>0,tl=dia?(x.a===1||(x.a%5===0&&ult-x.a>=3)||x.a===ult):true;
    return (fut||!(x.v>0)?'':`<rect x="${(cx-bw/2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="${dia?2:5}" fill="${on?'var(--acb)':'var(--acl)'}"/>`)
      +(!fut&&x.v>0?`<rect class="evh" data-evb="${i}" data-evt="${esc(dia?dbr(pd(x.a)):(x.a===x.b?dbr(pd(x.a)):dbr(pd(x.a))+' a '+dbr(pd(x.b))))}" data-evv="${esc(brl(x.v))}" x="${(10+st*i).toFixed(1)}" y="${top-4}" width="${st.toFixed(1)}" height="${ph+4}" fill="transparent" tabindex="0" role="button" aria-label="${esc((dia?dbr(pd(x.a)):x.t)+': '+brl(x.v))}"/>`:'')
      +(tl?`<text x="${cx.toFixed(1)}" y="${H-6}" text-anchor="middle" font-size="${dia?10:11}" font-weight="${on?700:500}" fill="${on?'var(--tx)':'var(--mut)'}">${x.t}</text>`:'')}).join('');
  const bt=[['dia','Diário'],['sem','Semanal']].map(([v,t])=>`<button type="button" data-ev="${v}" class="${v===evoV?'on':''}" aria-pressed="${v===evoV}">${t}</button>`).join('');
  return `<div class="card"><div class="row sp"><b>Evolução</b><span class="mut">${rot} · ${mname(cur).split(' ')[0]}</span></div>
    <div class="tabs s2" role="group" aria-label="Visualização da evolução" style="margin:10px 0 0">${bt}</div>
    <div class="evw"><svg class="evo" role="group" aria-label="Gráfico de ${rot} ${dia?'por dia':'por semana'}; toque numa barra para ver o valor" viewBox="0 0 ${W} ${H}">${bars}</svg><div class="evtip" role="status" hidden></div></div>
${(()=>{const P=V.filter(x=>x.v>0);if(!P.length)return '';const b=P.reduce((a,x)=>x.v>a.v?x:a),md=P.reduce((s,x)=>s+x.v,0)/P.length;return `<div class="evsum"><span><span class="mut">${dia?'Melhor dia':'Melhor semana'}</span> <b>${b.a===b.b?dbr(pd(b.a)):dbr(pd(b.a))+' a '+dbr(pd(b.b))}</b> · ${brl(b.v)}</span><span><span class="mut">Média ${dia?'por dia com registro':'por semana'}</span> <b>${brl(md)}</b></span></div>`})()}
    <table class="sr"><caption>${cap(rot)} ${dia?'por dia':'por semana'} em ${esc(mname(cur))}</caption><thead><tr><th scope="col">${dia?'Dia':'Semana'}</th><th scope="col">${cap(rot)}</th></tr></thead><tbody>${V.filter(x=>x.v>0).map(x=>`<tr><th scope="row">${x.t}</th><td>${brl(x.v)}</td></tr>`).join('')||'<tr><td colspan="2">Sem registros</td></tr>'}</tbody></table></div>`;
}
// tooltip das barras do gráfico de evolução: toque/clique na barra mostra data e valor; toque fora fecha
function evoTip(el){
  const w=el.closest('.evw');if(!w)return;const tip=w.querySelector('.evtip'),on=w.querySelector('.evh.on');
  w.querySelectorAll('.evh.on').forEach(x=>x.classList.remove('on'));
  if(on===el){tip.hidden=true;return}
  el.classList.add('on');tip.innerHTML=`<span>${el.dataset.evt}</span><b>${el.dataset.evv}</b>`;tip.hidden=false;
  const a=el.getBoundingClientRect(),b=w.getBoundingClientRect(),tw=tip.offsetWidth;
  const cx=a.left-b.left+a.width/2;tip.style.left=Math.max(0,Math.min(b.width-tw,cx-tw/2)).toFixed(0)+'px';
  tip.style.top=Math.max(0,a.top-b.top-tip.offsetHeight-6).toFixed(0)+'px';
  const ar=tip.querySelector('b');if(ar)anunciar(el.dataset.evt+': '+el.dataset.evv);
}
document.addEventListener('click',ev=>{const h=ev.target.closest('.evh');
  document.querySelectorAll('.evw').forEach(w=>{if(!h||!w.contains(h)){const t=w.querySelector('.evtip');if(t)t.hidden=true;w.querySelectorAll('.evh.on').forEach(x=>x.classList.remove('on'))}});
  if(h)evoTip(h)});
document.addEventListener('keydown',ev=>{if((ev.key==='Enter'||ev.key===' ')&&ev.target.classList&&ev.target.classList.contains('evh')){ev.preventDefault();evoTip(ev.target)}});
function pillMes(cur){
  const sel=$('#mp-sel'),ms=months();if(!ms.includes(cur))ms.push(cur);
  const hoje0=hoje().slice(0,7);if(!ms.includes(hoje0))ms.push(hoje0);
  ms.sort().reverse();
  sel.innerHTML=ms.map(m=>`<option value="${m}"${m===cur?' selected':''}>${cap(mname(m))}</option>`).join('');
  const d=new Date(+cur.slice(0,4),+cur.slice(5)-1,1);
  $('#mp-t').textContent=cap(d.toLocaleDateString('pt-BR',{month:'short'}).replace('.',''))+' '+cur.slice(0,4);
}
function renderRes(){
  const cur=resMes,isCur=cur===hoje().slice(0,7),G=isG();
  let comp=G?resEmp:'';
  if(comp&&!((meta.empresas||[]).some(x=>x.id===comp)&&atalhosIds().includes(comp)))comp=resEmp='';
  const em=comp?empresas().find(x=>x.id===comp):null;
  let rows=inMonth(cur);
  if(comp)rows=rows.map(([k,e])=>[k,visao(e,{emp:comp})]).filter(r=>r[1]);
  const list=rows.map(r=>r[1]), s=calc(list);
  const pe0=porEmpresa(list,true);
  carregaAnt(cur);
  let h=chipsHtml(comp)+(G?'':mselHtml());
  if(G)pillMes(cur);
  { const est=estadoMes(cur);if(est){$('#v-res').innerHTML=h+est;return} }
  if(G){$('#v-res').innerHTML=h+dkResHtml(cur,comp).h;return}
  {
    const M=lerMeta(),pm=M.mes>0?Math.min(100,Math.max(0,s.liq/M.mes*100)):0,C=2*Math.PI*40;
    h+=`<div class="hero rg">${M.mes>0?`<svg aria-hidden="true" width="92" height="92" viewBox="0 0 100 100" style="flex:none"><circle cx="50" cy="50" r="40" fill="none" stroke="var(--hero-trk)" stroke-width="12"/><circle cx="50" cy="50" r="40" fill="none" stroke="var(--ring)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(pm/100*C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 50 50)"/><text x="50" y="55" text-anchor="middle" font-weight="800" font-size="15" fill="#fff">${pf(pm)}%</text></svg>`:''}
      <div style="min-width:0"><div class="hl2">Líquido no mês</div><div class="hv m">${brl(s.liq)}</div>${compHero(cur,s,'','liq')}</div></div>`;
    if(isCur){
      const hk=hoje(),mj=entries[hk];
      h+=`<div class="card hoje"><div><b>${mj?'Hoje: '+plu(mj.ent,'pacote','pacotes')+' · '+brl((+mj.gan||0)-(+mj.dep||0))+' líquidos':'Hoje ainda sem registro'}</b><div class="mut">${mj?'Toque para conferir ou ajustar.':'Lance os pacotes ao fim da rota.'}</div></div><button type="button" class="p" data-hoje="1">${mj?'Abrir':'Registrar'}</button></div>`;
    }
  }
  const metaSuc=comp?(+em.metaSuc||0):metaSucPond(pe0.map(o=>({m:+o.metaSuc||0,w:o.ent+o.fal})));
  const sucOk=!isNaN(s.suc)&&metaSuc>0&&s.suc*100>=metaSuc;
  const sucCls=isNaN(s.suc)||!(metaSuc>0)?'':sucOk?'pos':'neg';
  const kSuc='';
  {
    const R=(l,sub,v,cls='')=>`<div class="r"><div><div style="font-weight:600">${l}</div><div class="mut">${sub}</div></div><b class="${cls}">${v}</b></div>`;
    h+=`<div class="card kl">${R('Pacotes entregues',`${plu(s.fal,'insucesso','insucessos')}`,num(s.ent,0))}${R('Taxa de sucesso',kSuc,pct(s.suc),sucCls)}${R('Líquido por hora',`${isNaN(s.pph)?'—':num(s.pph,0)} pacotes/h`,isNaN(s.rh)?'—':brl(s.rh))}${R('Líquido por parada',porParada(s),isNaN(s.rpar)?'—':brl(s.rpar))}${R('Horas trabalhadas',`${s.dias?fmtH(s.hr/s.dias):'—'} por dia`,fmtH(s.hr))}</div>`;
  }
  h+=insucessosHtml(rows,metaSuc);
  if(!G&&rows.length)h+=`<div class="card"><b style="display:block;margin-bottom:8px">${(x=>x[0].toUpperCase()+x.slice(1))(mname(cur))} dia a dia</b><div class="mut" style="margin-bottom:8px;font-size:12px">Pacotes entregues${metaSuc>0?' · verde = na meta':''} · toque num dia para ver o ganho</div>${dkCal(rows,cur,metaSuc,eu.id)}</div>`;
  if(!comp){
    const E=empresas(), pe=pe0;
    if(!G&&pe.some(o=>o.rotas>0)&&(E.length>1||E.some(x=>+x.metaGanho||+x.metaSuc))){
      h+=`<div class="card"><b>Por empresa</b>${empContrib(pe.filter(o=>o.rotas>0),s.liq,'da receita líquida')}</div>`;
    }
  }
  if(!G){const cats={};list.forEach(e=>despDe(e).forEach(d=>cats[d.cat]=(cats[d.cat]||0)+(+d.val||0)));h+=despDonut(Object.entries(cats).sort((a,b)=>b[1]-a[1]),s)}
  $('#v-res').innerHTML=h;
}
/* ---------- gestor: seções Motorista e Empresas (KPIs, indicadores e desempenho da pessoa/empresa escolhida) ---------- */
const PF={mot:{id:'',mes:hoje().slice(0,7)},emp:{id:'',mes:hoje().slice(0,7)}};
// por motorista no mês: pacotes, horas, dias e ganho (base da comparação com a equipe)
function equipeMot(mes){
  const rows=inMonth(mes),out={},M0=motoristas()[0].id;
  rows.forEach(([k,e])=>{const vistos=new Set();rotasDe(e).forEach(r=>{const id=r.mot||M0,o=out[id]||(out[id]={ent:0,fal:0,hr:0,dias:0,ganho:0});o.ent+=+r.ent||0;o.fal+=+r.fal||0;o.hr+=rotaHoras(r);if(!vistos.has(id)){vistos.add(id);o.dias++}})});
  porMotorista(rows.map(r=>r[1]),false).forEach(o=>{if(out[o.id])out[o.id].ganho=o.ganho});
  return out;
}
// dias do mês sem registro: no mês corrente contam só os dias já passados (hoje entra se já foi lançado)
// tempo médio por parada (horas trabalhadas ÷ paradas)
const minParada=s=>s.par&&s.hrPar?' · '+num(s.hrPar*60/s.par,1)+' min cada':'';
const porParada=s=>num(s.par,0)+' paradas no mês'+minParada(s);
function diasParados(datas,mes,h=hoje()){
  if(mes>h.slice(0,7))return null;
  const feitos=new Set(datas);
  const total=mes<h.slice(0,7)?new Date(+mes.slice(0,4),+mes.slice(5,7),0).getDate():+h.slice(8,10)-(feitos.has(h)?0:1);
  if(total<1)return null;
  const trab=[...feitos].filter(k=>k.slice(0,7)===mes&&k<=h).length;
  return {total,parados:total-trab,pct:(total-trab)/total};
}
// abre a seção Motorista (desempenho) já com o motorista e o mês escolhidos
function abrirMot(id,mes){setView('mot');PF.mot.id=id;PF.mot.mes=mes||PF.mot.mes;render()}
function renderPf(kind){
  const box=$('#v-'+kind),S=PF[kind],isM=kind==='mot',L=isM?motoristas():(meta.empresas||[]);
  const titulo=`<h2>${isM?'Motorista':'Empresas'}</h2>`;
  if(!L.length){box.innerHTML=titulo+`<div class="card mut">${isM?'Nenhum motorista cadastrado. Cadastre em Mais › Configurações › Cadastro de usuários.':'Nenhuma empresa cadastrada. Cadastre em Mais › Configurações › Cadastro de empresas.'}</div>`;return}
  if(!L.some(x=>x.id===S.id))S.id=L[0].id;
  const mes=S.mes;carregaAnt(mes);pillMes(mes);
  let h=titulo+`<div class="card" style="padding:10px 14px"><label for="pf-sel" style="margin:0 0 4px">${isM?'Motorista':'Empresa'}</label><select id="pf-sel">${L.map(x=>`<option value="${esc(x.id)}"${x.id===S.id?' selected':''}>${esc(isM?motNome(x.id):(x.nome||'Empresa'))}</option>`).join('')}</select></div>`;
  { const est=estadoMes(mes);if(est){box.innerHTML=h+est;return} }
  box.innerHTML=h+(isM?dkMotHtml(mes):dkEmpHtml(mes)).h;
}
['mot','emp'].forEach(kind=>{
  const box=$('#v-'+kind);
  box.addEventListener('click',ev=>{
    const S=PF[kind],km=ev.target.closest('[data-rkm]'),ve=ev.target.closest('[data-ev]'),r=ev.target.closest('[data-rk]'),re=ev.target.closest('[data-rke]');
    if(km&&kind==='emp'){const id=km.dataset.rkm,igual=S.dm&&S.dm.emp===S.id&&S.dm.mes===S.mes&&S.dm.mot===id;S.dm=igual?null:{emp:S.id,mes:S.mes,mot:id};render();
      const bl=$('#pf-dm');if(bl){if(bl.scrollIntoView)bl.scrollIntoView({block:'nearest',behavior:(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches)?'auto':'smooth'});anunciar('Desempenho de '+((km.textContent||'').replace(/^\d+\.\s*/,'').trim()))}}
    else if(ev.target.closest('[data-dmx]')){S.dm=null;render()}
    else if(km)abrirMot(km.dataset.rkm,S.mes);
    else if(ve){evoV=ve.dataset.ev==='sem'?'sem':'dia';try{localStorage.setItem(EVOK,evoV)}catch(e){}render();reFoco('data-ev',evoV)}
    else if(re){rankVE=re.dataset.rke;try{localStorage.setItem(RANKE,rankVE)}catch(e){}render();reFoco('data-rke',rankVE)}
    else if(r){rankV=r.dataset.rk;try{localStorage.setItem(RANKK,rankV)}catch(e){}render();reFoco('data-rk',rankV)}
  });
  box.addEventListener('change',ev=>{if(ev.target.id==='pf-sel'){PF[kind].id=ev.target.value;render()}});
});
// semana atual (domingo a sábado, como no calendário) e tela Meta do motorista (valores só neste aparelho)
function semAtual(){const d=new Date(hoje()+'T12:00:00'),w=d.getDay(),a=new Date(d);a.setDate(d.getDate()-w);const b=new Date(a);b.setDate(a.getDate()+6);
  const f=x=>x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');return [f(a),f(b)]}
let metaD=null;
function drawMeta(){
  const box=$('#v-meta');if(!metaD)metaD=lerMeta();const M=metaD;box.innerHTML='';
  const cur=hoje().slice(0,7),sm=calc(inMonth(cur).map(r=>r[1])),[a,b]=semAtual();
  const pacSem=Object.keys(entries).filter(k=>k>=a&&k<=b).reduce((t,k)=>t+calc([entries[k]]).ent,0),pacMes=sm.ent;
  const h2=mk$('h2','Minhas metas');h2.style.cssText='font-size:24px;font-weight:800;letter-spacing:-.01em;margin:0';box.append(h2,mk$('div','Só você vê e edita. Ficam salvas neste aparelho.','mut'));
  const bar=(v,m)=>{const d=mk$('div',null,'prog'),i=document.createElement('i');i.style.width=Math.min(100,Math.max(0,m>0?v/m*100:0))+'%';d.append(i);return d};
  const fld=(inp,pre,suf)=>{const d=mk$('div',null,'fld');if(pre)d.append(mk$('span',pre));d.append(inp);if(suf)d.append(mk$('span',suf));return d};
  const c1=mk$('div',null,'card');c1.style.cssText='margin-top:14px;display:flex;flex-direction:column;gap:10px';
  const l1=mk$('label','Meta mensal (R$)'),i1=document.createElement('input');l1.style.cssText='font-size:14px;font-weight:700;color:var(--tx);margin:0';l1.htmlFor=i1.id='mm';i1.placeholder='0,00';moeda(i1,M.mes,v=>{M.mes=Math.max(0,v);up1()});
  const f1=fld(i1,'R$');f1.classList.add('on');
  const t1=mk$('div',null,'mut');
  const p1=bar(sm.liq,M.mes);
  const up1=()=>{const v=parseBR(i1.value);t1.textContent=v>0?`Já fez ${brl(sm.liq)} (${pf(Math.min(100,sm.liq/v*100))}%). Faltam ${brl(Math.max(0,v-sm.liq))}.`:'Defina um valor para acompanhar o progresso no Início.';p1.firstChild.style.width=Math.min(100,v>0?sm.liq/v*100:0)+'%'};
  c1.append(l1,f1,p1,t1);
  const c2=mk$('div',null,'card');c2.style.cssText='display:flex;flex-direction:column;gap:10px';c2.append(mk$('b','Meta de pacotes entregues'));
  const tg=mk$('div',null,'tabs');tg.style.margin='0';tg.setAttribute('role','group');tg.setAttribute('aria-label','Período da meta');
  [['sem','Semanal'],['mes','Mensal']].forEach(([v,t])=>{const x=mk$('button',t);x.type='button';x.dataset.mp=v;x.setAttribute('aria-pressed',M.pt===v);if(M.pt===v)x.className='on';x.onclick=()=>{M.pt=v;drawMeta()};tg.append(x)});
  const i2=document.createElement('input');i2.type='number';i2.step='1';i2.inputMode='numeric';i2.value=M.pv||'';i2.placeholder='0';
  const l2=mk$('label',M.pt==='sem'?'Pacotes por semana':'Pacotes por mês');l2.htmlFor=i2.id='mp';l2.style.cssText='font-size:13px;margin:0';
  const feito=M.pt==='sem'?pacSem:pacMes,t2=mk$('div',null,'mut');
  const p2=bar(feito,M.pv);
  const up2=()=>{const v=+i2.value||0;t2.textContent=v>0?`${M.pt==='sem'?'Esta semana':'Este mês'}: ${num(feito,0)} de ${num(v,0)} pacotes (${pf(Math.min(100,feito/v*100))}%).`:'Defina uma quantidade para acompanhar.';p2.firstChild.style.width=Math.min(100,v>0?feito/v*100:0)+'%'};
  i2.oninput=()=>{M.pv=Math.max(0,Math.round(+i2.value||0));up2()};
  c2.append(tg,l2,fld(i2,'','pacotes'),p2,t2);
  const sv=mk$('button','Salvar metas');sv.type='button';sv.className='p pl';sv.onclick=()=>{if(gravMeta(M)){metaD=null;aviso('Metas salvas neste aparelho.');drawMeta()}};
  box.append(c1,c2,sv);up1();up2();
}
// toques no Resumo (delegação: a tela é redesenhada a cada mudança)
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-retry]');if(!b)return;const m=b.dataset.retry;delete mesErro[m];const pc=garantirMes(m);render();pc.then(ch=>{if(ch)render()})});
function reFoco(attr,val){const f=[...document.querySelectorAll('#v-'+view+' ['+attr+']')].find(x=>x.getAttribute(attr)===val);if(f)f.focus({preventScroll:true})}
$('#v-res').addEventListener('click',ev=>{
  const c=ev.target.closest('[data-emp]'),r=ev.target.closest('[data-rk]'),re=ev.target.closest('[data-rke]'),rm=ev.target.closest('[data-rm]'),hj=ev.target.closest('[data-hoje]'),ve=ev.target.closest('[data-ev]'),wa=ev.target.closest('[data-wall]');
  if(wa){const ab=wa.getAttribute('aria-expanded')!=='true';document.querySelectorAll('#v-res [data-wx]').forEach(x=>x.hidden=!ab);wa.setAttribute('aria-expanded',String(ab));wa.textContent=ab?'Ver menos':'Ver todos';return}
  const km=ev.target.closest('[data-rkm]');
  if(ev.target.closest('[data-ped]')){setView('cfg');cfgS.ct='fech';showCfg();return}
  if(km)abrirMot(km.dataset.rkm,(typeof isDesk==='function'&&isDesk())?dkMes:resMes);
  else if(hj){const k=hoje();if(entries[k]){if(travado(k,eu.id))bloqueioAcao(k);else openForm(k,eu.id)}else openForm()}
  else if(rm){if(rm.disabled)return;const n=dMes(resMes,+rm.dataset.rm);resMes=n;const pc=garantirMes(n);renderRes();reFoco('data-rm',rm.dataset.rm);pc.then(ch=>{if(ch&&view==='res'&&resMes===n)renderRes()})}
  else if(ve){evoV=ve.dataset.ev==='sem'?'sem':'dia';try{localStorage.setItem(EVOK,evoV)}catch(e){}render();reFoco('data-ev',evoV)}
  else if(re){rankVE=re.dataset.rke;try{localStorage.setItem(RANKE,rankVE)}catch(e){}render();reFoco('data-rke',rankVE)}
  else if(c){resEmp=c.dataset.emp;render();reFoco('data-emp',resEmp)}
  else if(r){rankV=r.dataset.rk;try{localStorage.setItem(RANKK,rankV)}catch(e){}render();reFoco('data-rk',rankV)}
  else if(ev.target.closest('#at-edit'))abrirAtalhos();
});
function abrirAtalhos(){
  const E=meta.empresas||[],sel=new Set(atalhosIds()),box=$('#at-list');box.innerHTML='';
  const cnt=()=>{$('#at-n').textContent=sel.size+' de 5 escolhidas.';box.querySelectorAll('input').forEach(i=>i.disabled=!i.checked&&sel.size>=5)};
  E.forEach(x=>{const l=document.createElement('label'),i=document.createElement('input');l.className='ck';i.type='checkbox';i.checked=sel.has(x.id);
    i.onchange=()=>{if(i.checked)sel.add(x.id);else sel.delete(x.id);cnt()};l.append(i,document.createTextNode(x.nome||'Empresa'));box.append(l)});
  cnt();
  $('#at-ok').onclick=()=>{
    const ids=E.filter(x=>sel.has(x.id)).map(x=>x.id);
    try{localStorage.setItem(ATK+eu.id,JSON.stringify(ids))}catch(e){}
    if(resEmp&&!ids.includes(resEmp))resEmp='';
    $('#dlg-at').close();render();
  };
  $('#dlg-at').showModal();
}
$('#at-x').onclick=$('#at-cancel').onclick=()=>$('#dlg-at').close();
function docsMonth(m){
  const L=[];Object.keys(docs).filter(k=>k.startsWith(m)).forEach(k=>Object.entries(docs[k]).forEach(([mot,d])=>L.push([k,mot,d])));
  return L.sort((a,b)=>a[0]<b[0]?1:a[0]>b[0]?-1:motNome(a[1],(a[2].rotas||[])[0]).localeCompare(motNome(b[1],(b[2].rotas||[])[0])));
}
const semAc=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
// filtros de Dias (celular e desktop compartilham o estado: busca, motorista, empresa e período)
function diasFiltra(L){
  const E0=empresas()[0].id,q=semAc(dkDQ.trim());
  return L.filter(([k,mot,e])=>{
    if(dkDMot&&mot!==dkDMot)return false;
    if(dkDEmp&&!rotasDe(e).some(r=>(r.emp||E0)===dkDEmp))return false;
    if(dkDPer==='1'&&+k.slice(8)>15)return false;
    if(dkDPer==='2'&&+k.slice(8)<=15)return false;
    if(q&&!semAc(fd(k)+' '+dbr(k)+' '+motNome(mot,(e.rotas||[])[0])+' '+[...new Set(rotasDe(e).map(r=>empNome(r.emp,r)))].join(' ')).includes(q))return false;
    return true;
  });
}
const diasFiltrado=()=>!!(dkDQ||dkDMot||dkDEmp||dkDPer);
function diasLimpa(){dkDQ=dkDMot=dkDEmp=dkDPer='';dkDLim=100;const b=$('#dias-bar');if(b)b.dataset.sig='';renderDias(true)}
// barra de busca e filtros da lista de Dias; criada uma vez e mantida entre renderizações (o foco não se perde)
function diasBar(todas){
  let bar=$('#dias-bar');
  if(!bar){bar=document.createElement('div');bar.id='dias-bar';bar.className='dbar';$('#dias-list').before(bar);
    bar.addEventListener('input',e=>{if(e.target.id==='dm-q'){dkDQ=e.target.value;renderDias(true)}});
    bar.addEventListener('change',e=>{const t=e.target;if(t.id==='dm-m')dkDMot=t.value;else if(t.id==='dm-e')dkDEmp=t.value;else if(t.id==='dm-p')dkDPer=t.value;else return;renderDias(true)});
    bar.addEventListener('click',e=>{if(e.target.closest('#dm-x'))diasLimpa()})}
  const mots=[...new Set(todas.map(r=>r[1]))],E=empresas();
  if(dkDMot&&!mots.includes(dkDMot))dkDMot='';
  const comMot=isG()&&mots.length>1,comEmp=E.length>1,sig=[month,comMot?mots.join(','):'',comEmp?E.map(x=>x.id).join(','):'',isG()].join('|');
  if(bar.dataset.sig===sig&&bar.querySelector('#dm-q')){const x=bar.querySelector('#dm-x');if(x)x.hidden=!diasFiltrado();return}
  bar.dataset.sig=sig;
  const op=(v,l,on)=>`<option value="${esc(v)}"${on?' selected':''}>${esc(l)}</option>`;
  bar.innerHTML=`<input id="dm-q" type="search" inputmode="search" placeholder="${isG()?'Buscar dia, motorista ou empresa':'Ex.: 12/12 ou sáb'}" aria-label="Buscar dias" value="${esc(dkDQ)}" autocomplete="off">`
    +(comEmp?`<select id="dm-e" aria-label="Filtrar por empresa">${op('','Todas as empresas',!dkDEmp)}${E.map(x=>op(x.id,x.nome||'Empresa',x.id===dkDEmp)).join('')}</select>`:'')
    +(comMot?`<select id="dm-m" aria-label="Filtrar por motorista">${op('','Todos os motoristas',!dkDMot)}${mots.map(i=>op(i,motNome(i),i===dkDMot)).join('')}</select>`:'')
    +`<select id="dm-p" aria-label="Filtrar por período">${[['','Mês inteiro'],['1','1ª quinzena (1 a 15)'],['2','2ª quinzena (16 em diante)']].map(([v,l])=>op(v,l,v===dkDPer)).join('')}</select>`
    +`<button type="button" id="dm-x" class="ghost"${diasFiltrado()?'':' hidden'}>Limpar</button>`;
}
function renderDias(semCarga){
  if(isG())pillMes(month);{const r=$('#dm-row');if(r)r.hidden=isG()}
  if(!semCarga&&precisaCarga(month)){const m0=month;$('#mes').innerHTML=months().map(m=>`<option value="${m}" ${m===month?'selected':''}>${cap(mname(m))}</option>`).join('');$('#dias-list').innerHTML='<div class="card mut">Carregando…</div>';garantirMes(m0).then(()=>{if(view==='dias'&&month===m0)renderDias(true)});return}
  $('#mes').innerHTML=months().map(m=>`<option value="${m}" ${m===month?'selected':''}>${cap(mname(m))}</option>`).join('');
  const est=estadoMes(month);if(est){$('#dias-list').innerHTML=est;return}
  const todas=docsMonth(month),rows=diasFiltra(todas), nm=isG();diasBar(todas);
  $('#dias-list').innerHTML=`<div class="card">${bannerMes()}${rows.length?rows.map(([k,mot,e])=>{const l=(+e.gan||0)-(+e.dep||0),t=(+e.ent||0)+(+e.fal||0);
    return `<div class="it" role="button" tabindex="0" data-k="${k}" data-m="${esc(mot)}"><div><b>${travado(k,mot)?ic('lock','sm')+' ':''}${fd(k)}${travado(k,mot)&&pedAberto(k)?'<span class="mut" style="font-weight:500"> · pedido enviado</span>':''}${nm?' · '+esc(motNome(mot,(e.rotas||[])[0])):''}</b><div class="mut dmeta"><span>${plu(e.ent,'entregue','entregues')}</span>${+e.fal?`<span>${plu(e.fal,'insucesso','insucessos')}</span>`:''}${t?`<span>${pf(e.ent/t*100)}%</span>`:''}${(+e.bon||+e.bex)?`<span>bônus ${brl((+e.bon||0)+(+e.bex||0))}</span>`:''}</div><div class="mut">${esc([...new Set(rotasDe(e).map(r=>empNome(r.emp,r)))].join(', ')||'—')}</div><div class="mut dmeta">${+e.hr?`<span>${fmtH(e.hr)}</span>`:''}${+e.par?`<span>${plu(e.par,'parada','paradas')}</span>`:''}</div>${rotasLinha(e)}</div><div style="text-align:right"><b>${brl(l)}</b><div class="mut">${isG()?'Ganho':'Líquido'}</div>${!isG()&&+e.dep>0?`<div class="mut">bruto ${brl(+e.gan||0)}</div>`:''}</div></div>`}).join(''):(todas.length?'<div class="vazio"><b>Nenhum dia com esses filtros</b><div class="mut">Ajuste a busca, a empresa ou o período.</div><button type="button" class="ghost" data-dm-x>Limpar filtros</button></div>':'<div class="mut">Nenhum registro neste mês.</div>')}</div>`;
  document.querySelectorAll('#dias-list [data-dm-x]').forEach(b=>b.onclick=diasLimpa);
  document.querySelectorAll('#dias-list .it').forEach(b=>{const abre=()=>{if(travado(b.dataset.k,b.dataset.m)){bloqueioAcao(b.dataset.k);return}openForm(b.dataset.k,b.dataset.m)};b.onclick=abre;b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();abre()}}});
}
// prévia do que será exportado: período, totais e aviso quando não há registros (os botões de exportar ficam desativados)
function relPrev(){
  const box=$('#rprev');if(!box)return;
  const tipo=relTipo==='m'?'m':qzSel,[y,m]=relMonth.split('-').map(Number),last=new Date(y,m,0).getDate();
  const a=tipo==='q2'?16:1,b=tipo==='q1'?15:last,pd=n=>String(n).padStart(2,'0')+'/'+String(m).padStart(2,'0');
  const est=estadoMes(relMonth);if(est){document.querySelectorAll('[data-r]').forEach(x=>x.disabled=true);box.innerHTML=est;return}
  const R=relData(tipo,relMonth,{t:relEsc,id:relWho}),s=R.s,vazio=!R.dias.length;
  document.querySelectorAll('[data-r]').forEach(x=>x.disabled=vazio);
  const quem=relEsc==='g'?'Geral':(R.sub||'—');
  box.innerHTML=`<div class="rp-t"><b>${pd(a)} a ${pd(b)}/${y}</b><span class="mut">${esc(quem)}</span></div>`+(vazio
    ?'<div class="mut">Sem registros neste período. Escolha outro mês ou período.</div>'
    :`<div class="rp-g"><div><span class="mut">Dias</span><b>${s.dias}</b></div><div><span class="mut">Entregues</span><b>${num(s.ent,0)}</b></div><div><span class="mut">Taxa</span><b>${pct(s.suc)}</b></div><div><span class="mut">${R.bruto?'Ganho bruto':'Líquido'}</span><b>${brl(R.bruto?s.ger:s.liq)}</b></div></div>`+(R.comp?`<div class="rp-c mut">${esc(compTxt(R.comp))}</div>`:''));
}
function fillRelMonths(){
  const ms=months(); if(!ms.includes(relMonth))ms.push(relMonth);
  $('#rmes').innerHTML=ms.sort().reverse().map(m=>`<option value="${m}" ${m===relMonth?'selected':''}>${cap(mname(m))}</option>`).join('');
}
function syncRel(){
  relMonth=hoje().slice(0,7);
  document.querySelectorAll('[data-rt]').forEach(b=>b.classList.toggle('on',b.dataset.rt===relTipo));
  $('#rqwrap').hidden=relTipo==='m';$('#qz').value=qzSel;$('#rmsg').textContent='';
  syncEsc();
}
function fillWho(){
  const w=$('#rwwrap');if(relEsc==='g'){w.hidden=true;return}
  const all=Object.values(entries),L=relEsc==='m'?porMotorista(all,true):porEmpresa(all,true);
  const sel=$('#rwho');sel.innerHTML=L.map(o=>`<option value="${esc(o.id)}">${esc(o.nome)}</option>`).join('');
  if(!L.some(o=>o.id===relWho))relWho=L[0]?L[0].id:'';
  sel.value=relWho;w.hidden=false;
}
function syncEsc(){document.querySelectorAll('[data-rs]').forEach(b=>b.classList.toggle('on',b.dataset.rs===relEsc));fillWho();relPrev()}
document.querySelectorAll('[data-rs]').forEach(b=>b.onclick=()=>{relEsc=b.dataset.rs;relWho='';syncEsc()});
$('#rwho').onchange=e=>{relWho=e.target.value;relPrev()};
$('#rmes').onchange=e=>{relMonth=e.target.value;relPrev();Promise.all([garantirMes(relMonth),garantirMes(dMes(relMonth,-1))]).then(()=>relPrev())};
$('#qz').onchange=e=>{qzSel=e.target.value;relPrev()};
document.querySelectorAll('[data-rt]').forEach(b=>b.onclick=()=>{relTipo=b.dataset.rt;syncRel_keep();relPrev()});
function syncRel_keep(){document.querySelectorAll('[data-rt]').forEach(b=>b.classList.toggle('on',b.dataset.rt===relTipo));$('#rqwrap').hidden=relTipo==='m'}
document.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>exportar(b.dataset.r));
function fd(k){const d=new Date(k+'T12:00:00');return d.toLocaleDateString('pt-BR',{weekday:'short',day:'2-digit',month:'2-digit'})}


