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
  // títulos de cartão e de janela são cabeçalhos para leitor de tela (navegação por títulos)
  document.querySelectorAll('.card>b:first-child,.card>.row.sp>b:first-child,.pn>b:first-child,.dtt').forEach(b=>{if(!b.hasAttribute('role')){b.setAttribute('role','heading');b.setAttribute('aria-level',b.classList.contains('dtt')?'2':'3')}});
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
    if(!/^[a-z]+$/.test(v)||(v!=='des'&&!document.querySelector('[data-v="'+v+'"]')))return false;
    if((v==='cfg'||v==='mot'||v==='emp'||v==='pend'||v==='pag')&&!isG()||v==='des'&&isG())return false;
    setView(v);
    if(m&&/^\d{4}-\d{2}$/.test(m)){dkMes=resMes=m;PF.mot.mes=PF.emp.mes=m;month=m;garantirMes(m).then(c=>{if(c)render()})}
    if(id&&(v==='mot'||v==='emp')&&/^[\w-]{1,40}$/.test(id))PF[v].id=id;
    render();return true}catch(e){return false}
}
function render(){
  if(!eu)return;
  if((view==='cfg'||view==='mais'||view==='mot'||view==='emp'||view==='pend'||view==='pag')&&!isG()||view==='des'&&isG())view='res';
  document.querySelectorAll('section[id^="v-"]').forEach(x=>x.hidden=x.id!=='v-'+view);
  if(view==='meta'&&(isG()||!eu.motorista))view='res';
  { const pf0=isG()?'g':(eu.motorista?'m':'x');document.documentElement.setAttribute('data-perfil',pf0);try{localStorage.setItem('entregas_perfil',pf0)}catch(e){} if(window.__layout)window.__layout() }
  { const T={res:'Início',mot:'Motorista',emp:'Empresas',dias:'Dias',rel:'Relatórios',cfg:'Configurações',conta:'Conta',meta:'Meta',mais:'Mais',pend:'Pendências',pag:'Pagamentos',des:'Meu desempenho',ale:'Alertas'},pt=$('#ptit');if(pt)pt.textContent=T[view]||'' }
  { const ab=$('#add');if(ab)ab.hidden=!isG()&&!(meta.empresas||[]).length }
  document.querySelectorAll('#nav [data-v]').forEach(b=>{const v=b.dataset.v;b.hidden=isG()?(v==='dias'||v==='rel'||v==='meta'):(v==='mot'||v==='emp'||v==='mais')});
  const dk=typeof isDesk==='function'&&isDesk()&&DKV.includes(view);
  $('#cbtn').hidden=isG()&&dk;$('#mpill').hidden=dk||!(isG()&&(view==='res'||view==='mot'||view==='emp'||view==='dias'));{const dm=$('#dmes');if(dm)dm.hidden=!dk}{const dp=$('#dpills');if(dp&&!dk){dp.hidden=true;dp.innerHTML=''}}
  const metb=document.querySelector('#nav [data-v="meta"]');if(metb&&!isG())metb.hidden=!eu.motorista;
  const rm=document.querySelector('[data-rs="m"]');if(rm)rm.hidden=!isG();
  document.querySelectorAll('#nav [data-v],#cbtn,#side [data-v]').forEach(b=>{const on=b.dataset.v===view||(b.dataset.v==='mais'&&isG()&&['cfg','conta','dias','rel','pend','pag','ale'].includes(view))||(b.dataset.v==='res'&&(view==='des'||view==='ale'&&!isG()));b.classList.toggle('on',on);if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
  pintaPend();
  if(dk){dkRender();urlGrava();return}
  if(view==='res'||view==='des')renderRes();else if(view==='pend')renderPend();else if(view==='pag')renderPag();else if(view==='ale')renderAle();else if(view==='dias')renderDias();else if(view==='rel')fillRelMonths();else if(view==='conta')drawConta();else if(view==='meta')drawMeta();else if(view==='mot'||view==='emp')renderPf(view);;urlGrava()
}
function setView(v){
  view=v;if(v==='res'||v==='des')resMes=hoje().slice(0,7);if(v==='mot'||v==='emp')PF[v].mes=hoje().slice(0,7);if(v==='meta')metaD=null;
  if(v==='cfg'){cfgS.eid=null;cfgS.ct='fech';openCfg()}
  if(v==='rel')syncRel();
  window.scrollTo(0,0);render();
  { const b=document.querySelector('#nav [data-v="'+v+'"]'),t=b?b.textContent.trim():{cfg:'Configurações',conta:'Conta',dias:'Dias',rel:'Relatórios',pend:'Pendências',pag:'Pagamentos',des:'Meu desempenho',ale:'Alertas'}[v];if(t)anunciar('Tela: '+t) }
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
  garantirMes(pm).then(ch=>{compPend.delete(pm);if(ch&&['res','des','mot','emp'].includes(view))render()},()=>compPend.delete(pm));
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
// quem saiu da equipe: o que já ganhou conta, os dias que faltam não
const parados=()=>USERS.filter(u=>!u.ativo).map(u=>u.id);
// Previsão do mês corrente: soma o que já entrou aos dias que o motorista costuma trabalhar até o fim do mês
function projHtml(pred,mes,mg){
  const h=hoje();if(mes!==h.slice(0,7))return '';
  const pr=CALC.projetarMes(itensRitmo(pred),h,parados());if(pr==null)return '';
  return `<div class="hl2">Projeção do mês ${brl(pr)}${mg>0?' · '+pct(pr/mg)+' da meta':''}</div>`;
}
// insucessos do mês: quanto são, a média por dia e onde se concentram (o pior dia e os dias na meta estão em "Dias de destaque")
function insucessosHtml(rows,meta){
  const D=rows.map(([k,e])=>({k,fal:+e.fal||0,tot:(+e.ent||0)+(+e.fal||0)})).filter(d=>d.tot);
  const fal=D.reduce((a,d)=>a+d.fal,0);if(!fal)return '';
  const tot=D.reduce((a,d)=>a+d.tot,0),sem=D.filter(d=>!d.fal).length,list=rows.map(r=>r[1]);
  const grupos=[];if(isG()){grupos.push(['Por empresa',porEmpresa(list,false)]);grupos.push(['Por motorista',porMotorista(list,false)])}
  const gh=grupos.map(([t,L])=>{L=L.filter(o=>o.rotas>0);if(L.length<2)return '';const mx=Math.max(1,...L.map(o=>o.fal));
    return `<div style="margin-top:12px"><div class="mut">${t}</div>${L.sort((a,b)=>b.fal-a.fal).slice(0,5).map(o=>`<div style="margin-top:6px"><div class="row sp"><span>${esc(o.nome)}</span><b>${num(o.fal,0)}</b></div><div class="prog" role="img" aria-label="${esc(o.nome)}: ${plu(o.fal,'insucesso','insucessos')}"><i style="width:${(o.fal/mx*100).toFixed(1)}%"></i></div></div>`).join('')}</div>`}).join('');
  const sucT=tot?(tot-fal)/tot:NaN;
  return `<div class="card ins"><b>Onde estão os insucessos</b><div>${plu(fal,'insucesso','insucessos')} em ${num(tot,0)} pacotes (${pct(sucT)} de sucesso).</div><div class="mut">Média de ${num(fal/D.length,1)} por dia com registro · ${plu(sem,'dia','dias')} sem nenhum insucesso</div>${gh}</div>`;
}
const semanaCurta=k=>['dom','seg','ter','qua','qui','sex','sáb'][new Date(k+'T12:00:00').getDay()];
// itens de aviso (desempenho, metas, volume e liberações vencendo; o que pede uma ação do gestor fica em Pendências), estruturados: m = texto do celular; t/d/a/ak = título, detalhe, ação e atributo do botão (painel desktop)
function avisosItens(list){
  const out=[],mets=metasMot(list);
  porMotorista(list,false).forEach(o=>{const t=o.ent+o.fal,mt=mets[o.id]||0;if(t>=30&&mt>0&&o.ent/t*100<mt)out.push({tone:'bad',m:`${esc(o.nome)}: taxa ${pct(o.ent/t)} (meta ${pf(mt)}%)`,t:`${esc(o.nome)} com taxa de ${pct(o.ent/t)}`,d:`Meta de ${pf(mt)}% · ${num(o.ent,0)} pacotes no mês`,a:'Ver ficha',ak:`data-dx-mot="${esc(o.id)}"`})});
  const hj=new Date(hoje()+'T12:00:00');
  // queda de taxa: três últimos dias com registro, todos abaixo da meta do motorista
  const dK=Object.keys(docs).sort().reverse();
  Object.keys(mets).forEach(id=>{const mt=mets[id]||0;if(!(mt>0))return;
    const ult3=dK.filter(k=>docs[k][id]&&(+docs[k][id].ent||0)+(+docs[k][id].fal||0)>0).slice(0,3);
    if(ult3.length<3||Math.floor((hj-new Date(ult3[2]+'T12:00:00'))/864e5)>14)return;
    if(ult3.every(k=>{const e=docs[k][id],tt=(+e.ent||0)+(+e.fal||0);return e.ent/tt*100<mt})){
      const nm=motNome(id);out.push({tone:'bad',m:`${esc(nm)}: taxa abaixo da meta há 3 dias seguidos`,t:`${esc(nm)} abaixo da meta há 3 dias seguidos`,d:`Meta de ${pf(mt)}% · últimos registros: ${ult3.map(dbr).join(', ')}`,a:'Ver ficha',ak:`data-dx-mot="${esc(id)}"`})}});
  // queda de volume: média de pacotes por dia trabalhado, últimos 7 dias contra os 28 anteriores (por motorista e por empresa)
  volumeQueda().forEach(v=>{const x=num(v.q*100,0),nm=esc(v.nome),tt=`Volume em queda: ${nm} −${x}% nos últimos 7 dias`;
    out.push({tone:'warn',tip:VQ_TIP,m:tt,t:tt,d:`${num(v.j.m,0)} pacotes por dia trabalhado em ${plu(v.j.n,'dia','dias')}, contra ${num(v.b.m,0)} nos 28 dias anteriores (${plu(v.b.n,'dia','dias')})<span class="sr">. ${VQ_TIP}</span>`,a:v.t==='mot'?'Ver ficha':'Ver empresa',ak:v.t==='mot'?`data-dx-mot="${esc(v.id)}"`:`data-dx-emp="${esc(v.id)}"`})});
  // meta de ganhos do mês em risco (só no mês corrente, a partir do dia 8, projeção abaixo de 90% da meta)
  { const h=hoje(),mAtual=(typeof isDesk==='function'&&isDesk()?dkMes:resMes)===h.slice(0,7);
    if(mAtual&&+h.slice(8)>=8){
      porEmpresa(list,true).forEach(o=>{const mg=+o.metaGanho||0;if(!(mg>0)||!(o.ganho>0))return;const pr=CALC.projetarMes(itensRitmo({emp:o.id}),h,parados());
        if(pr!=null&&pr<mg*.9)out.push({tone:'warn',m:`${esc(o.nome)}: projeção de ${brl(pr)} para a meta de ${brl(mg)}`,t:`Meta de ${esc(o.nome)} em risco`,d:`Projeção do mês ${brl(pr)} (${pct(pr/mg)} da meta de ${brl(mg)})`,a:'Ver empresa',ak:`data-dx-emp="${esc(o.id)}"`})})}}
  const vence=(fech.liberacoes||[]).filter(l=>{const t=new Date(l.expira.replace(' ','T')+'Z')-Date.now();return t>0&&t<864e5});
  if(vence.length)out.push({tone:'warn',m:`${vence.length===1?'1 liberação de edição vence':vence.length+' liberações de edição vencem'} em menos de 24 h`,t:`${vence.length===1?'1 liberação de edição vence':vence.length+' liberações de edição vencem'} em menos de 24 h`,d:'Confira antes que expirem'});
  return out;
}
// celular: cada aviso com ficha abre a ficha (como no computador)
function avisosGestor(list){
  const L=avisosItens(list),out=L.length;
  const li=(x,i)=>{const tap=!!x.ak;
    return `<div class="wi${tap?' tap':''}"${i>1?' data-wx hidden':''}${x.tip?` title="${esc(x.tip)}"`:''}${tap?` role="button" tabindex="0" ${x.ak} aria-label="${esc((x.t||'').replace(/<[^>]*>/g,''))}. ${esc(x.a||'Abrir')}${x.tip?'. '+esc(x.tip):''}"`:''}><span>${x.m}</span>${tap?ic('right','sm'):''}</div>`};
  return out?`<div class="warn" role="status"><div class="wh"><b>${ic('alert')} Precisa de atenção · ${out}</b>${out>2?'<button type="button" class="wl" data-wall="1" aria-expanded="false">Ver todos</button>':''}</div>${L.map(li).join('')}</div>`:'';
}
/* ---------- Resumo: atalhos de empresas e ranking de motoristas (gestor) ---------- */
const RANKK='entregas_rank',ATK='entregas_atalhos_';
const rankTodos={mot:false,emp:false}; // "Ver todos" do ranking (sem isso, só as 5 primeiras)
let rankV=(()=>{try{const v=localStorage.getItem(RANKK);return v==='pac'||v==='ins'?v:'taxa'}catch(e){return 'taxa'}})();
let resEmp='',resMes=hoje().slice(0,7);
const RANKE='entregas_rank_emp';
let rankVE=(()=>{try{const v=localStorage.getItem(RANKE);return v==='pac'||v==='ins'?v:'taxa'}catch(e){return 'taxa'}})();
// empresas do acesso rápido: as que o gestor escolheu neste aparelho (sem escolha, todas; sem limite de quantidade)
function atalhosIds(){
  const E=meta.empresas||[];let ids=null;
  try{ids=JSON.parse(localStorage.getItem(ATK+(eu&&eu.id))||'null')}catch(e){}
  if(!Array.isArray(ids))return E.map(x=>x.id);
  return E.filter(x=>ids.includes(x.id)).map(x=>x.id);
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
  const nAll=rows.length,kk=emp?'emp':'mot',todos=rankTodos[kk];
  if(!todos)rows=rows.slice(0,5);
  const mx=Math.max(1,...rows.map(o=>st==='pac'?o.ent:o.fal));
  const COR=['var(--rk0)','var(--rk1)','var(--rk2)','var(--rk3)','var(--rk4)'];
  h+=`<ol class="rk rk2" aria-label="${tit} por ${V[st].toLowerCase()}">${rows.map((o,i)=>{
    const val=st==='taxa'?pct(o.tx):num(st==='pac'?o.ent:o.fal,0);
    const w=st==='taxa'?o.tx*100:(st==='pac'?o.ent:o.fal)/mx*100;
    const nm=emp?`<span class="nm">${esc(o.nome)}</span>`:`<button type="button" class="lk nm" data-rkm="${esc(o.id)}" aria-label="Abrir desempenho de ${esc(o.nome)}">${esc(o.nome)}</button>`;
    return `<li><div class="rr"><span><span class="n">${i+1}. </span>${nm}</span><span class="vl">${val}</span></div>
      <div class="tr" aria-hidden="true"><i style="width:${Math.max(0,Math.min(100,w))}%;background:${COR[i%COR.length]}"></i></div></li>`}).join('')}</ol><div class="row sp" style="margin-top:10px"><span class="mut">${todos||nAll<=5?plu(nAll,emp?'empresa':'motorista',emp?'empresas':'motoristas'):'Top 5 de '+nAll}${emp?'':' · toque no nome para ver o desempenho'}</span>${nAll>5?`<button type="button" class="ghost sm" data-rk-all="${kk}" aria-expanded="${todos}">${todos?'Ver menos':'Ver todos ('+nAll+')'}</button>`:''}</div></div>`;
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
const metaK=()=>'entregas_meta_'+(eu&&eu.id);
function lerMeta(){try{const o=JSON.parse(localStorage.getItem(metaK())||'null');return o&&typeof o==='object'?{mes:Math.max(0,+o.mes||0),pt:o.pt==='mes'?'mes':'sem',pv:Math.max(0,+o.pv||0)}:{mes:0,pt:'sem',pv:0}}catch(e){return {mes:0,pt:'sem',pv:0}}}
function gravMeta(o,quieto){try{localStorage.setItem(metaK(),JSON.stringify(o));return true}catch(e){if(!quieto)avisoErro('Não foi possível salvar neste aparelho.');return false}}
/* meta pessoal: vale a do servidor (segue o motorista em qualquer aparelho); a cópia local serve de reserva sem conexão e para migrar a meta antiga */
const metaVazia=o=>!(o&&(+o.mes>0||+o.pv>0));
const metaPend=()=>obMeus().find(x=>x.path==='/meta-pessoal');
const metaMigrada={};
function sincMeta(srv){
  if(!eu||!eu.motorista||srv===undefined||metaPend())return;
  if(srv&&typeof srv==='object'){gravMeta({mes:Math.max(0,+srv.mes||0),pt:srv.pt==='mes'?'mes':'sem',pv:Math.max(0,+srv.pv||0)},true);return}
  const L=lerMeta();   // o servidor não tem meta: a que existia só no aparelho é enviada uma vez
  if(!metaVazia(L)&&!metaMigrada[eu.id]){metaMigrada[eu.id]=1;enviarMeta(L)}
}
// grava no servidor pela fila de envios (offline ou sessão vencida: fica guardada e sai depois). Devolve 'ok' | 'fila' | 'recusado' | 'local'
async function enviarMeta(o){
  if(!metaSrvAtivo||!eu)return 'local';
  const body={mes:+o.mes||0,pt:o.pt==='mes'?'mes':'sem',pv:+o.pv||0},l=obAll().filter(x=>!(x.u===eu.id&&x.path==='/meta-pessoal'));
  l.push({q:novoQ(),u:eu.id,method:'PUT',path:'/meta-pessoal',body});obSave(l);
  await flush();
  return metaPend()?'fila':recMeus().some(x=>x.path==='/meta-pessoal')?'recusado':'ok';
}
function mselHtml(mes,at){
  mes=mes||resMes;at=at||'data-rm';
  const cur=hoje().slice(0,7),ms=months(),min=ms[ms.length-1]||cur;
  return `<div class="msel" role="group" aria-label="Mês exibido"><button type="button" ${at}="-1" aria-label="Mês anterior"${mes<=min?' disabled':''}>${ic('left')}</button><b>${cap(mname(mes))}</b><button type="button" ${at}="1" aria-label="Próximo mês"${mes>=cur?' disabled':''}>${ic('right')}</button></div>`;
}
const kc=(l,v,s,cls='')=>`<div class="kpi kc"><div class="l">${l}</div><div class="v ${cls}">${v}</div><div class="s">${s||''}</div></div>`;
function despDonut(ce,s){
  const hd=`<div class="row sp"><b>Despesas do mês</b><span class="mut dl">${ic('lock','sm')} só neste aparelho</span></div>`;
  if(!ce.length)return `<div class="card dsp">${hd}<div class="mut">Sem despesas neste mês. Elas ficam só neste aparelho.</div></div>`;
  const tot=ce.reduce((t,x)=>t+x[1],0)||1;
  return `<div class="card dsp">${hd}${ce.map(([c,v],i)=>`<div class="dsl"><div class="row sp"><span class="mut">${esc(c)} · ${pct(v/tot)}</span><b>${brl(v)}</b></div><div class="prog" role="img" aria-label="${esc(c)}: ${pct(v/tot)}"><i style="width:${(v/tot*100).toFixed(1)}%;background:var(--rk${i%5})"></i></div></div>`).join('')}<b class="dst2">${brl(s.dep)}</b></div>`;
}
const EVOK='entregas_evo';
let evoV=(()=>{try{return localStorage.getItem(EVOK)==='sem'?'sem':'dia'}catch(e){return 'dia'}})();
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
// destaque "Líquido no mês" com o anel da meta pessoal
function heroLiquido(cur,s){
    const M=lerMeta(),pm=M.mes>0?Math.min(100,Math.max(0,s.liq/M.mes*100)):0,C=2*Math.PI*40,pa=pf(Math.floor(pm*100+1e-6)/100); // para baixo: 100% só com a meta batida
    return `<div class="hero rg">${M.mes>0?`<svg role="img" aria-label="${pa}% da meta mensal" width="92" height="92" viewBox="0 0 100 100" style="flex:none"><circle cx="50" cy="50" r="40" fill="none" stroke="var(--hero-trk)" stroke-width="12"/><circle cx="50" cy="50" r="40" fill="none" stroke="var(--fh${CALC.faixaMeta(s.liq/M.mes)})" stroke-width="12" stroke-dasharray="${(pm/100*C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 50 50)"/><text x="50" y="55" text-anchor="middle" font-weight="800" font-size="13.5" fill="#fff">${pa}%</text></svg>`:''}
      <div style="min-width:0"><div class="hl2">Líquido no mês</div><div class="hv m">${brl(s.liq)}</div>${compHero(cur,s,'','liq')}</div></div>`;
}
// gestor: Início. Motorista: a tela "Meu desempenho" (o Início dele é curto e fica em fluxo.js)
function renderRes(){
  if(!isG()&&view!=='des'){renderInicioMot();return}
  rotaRelogio(false);
  const box=isG()?$('#v-res'):$('#v-des'),cur=resMes,isCur=cur===hoje().slice(0,7),G=isG();
  let comp=G?resEmp:'';
  if(comp&&!((meta.empresas||[]).some(x=>x.id===comp)&&atalhosIds().includes(comp)))comp=resEmp='';
  const em=comp?empresas().find(x=>x.id===comp):null;
  let rows=inMonth(cur);
  if(comp)rows=rows.map(([k,e])=>[k,visao(e,{emp:comp})]).filter(r=>r[1]);
  const list=rows.map(r=>r[1]), s=calc(list);
  const pe0=porEmpresa(list,true);
  carregaAnt(cur);
  let h=chipsHtml(comp)+(G?'':desTopo()+mselHtml());
  if(G)pillMes(cur);
  { const est=estadoMes(cur);if(est){box.innerHTML=h+est;return} }
  if(G){box.innerHTML=h+dkResHtml(cur,comp).h;return}
  {
    h+=heroLiquido(cur,s);
  }
  const metaSuc=comp?(+em.metaSuc||0):metaSucPond(pe0.map(o=>({m:+o.metaSuc||0,w:o.ent+o.fal})));
  const sucOk=!isNaN(s.suc)&&metaSuc>0&&s.suc*100>=metaSuc;
  const sucCls=isNaN(s.suc)||!(metaSuc>0)?'':sucOk?'pos':'neg';
  {
    const R=(l,sub,v,cls='')=>`<div class="r"><div><div style="font-weight:600">${l}</div><div class="mut">${sub}</div></div><b class="${cls}">${v}</b></div>`;
    const V=compVar(cur,rows,null)||{};
    h+=`<div class="card kl">${R('Pacotes entregues',subKpi(plu(s.fal,'insucesso','insucessos'),V.ent),num(s.ent,0))}${R('Taxa de sucesso',subKpi('',V.suc),pct(s.suc),sucCls)}${R('Líquido por hora',subKpi(`${isNaN(s.pph)?'—':num(s.pph,0)} pacotes/h`,V.rh),isNaN(s.rh)?'—':brl(s.rh))}${R('Líquido por parada',porParada(s),isNaN(s.rpar)?'—':brl(s.rpar))}${R('Horas trabalhadas',`${s.dias?fmtH(s.hr/s.dias):'—'} por dia`,fmtH(s.hr))}</div>`;
  }
  h+=(G?dkDestaques(rows,metaSuc):'')+insucessosHtml(rows,metaSuc);
  if(!G){const fd0=diasFaltaHtml(cur,rows);if(rows.length||fd0)h+=`<div class="card calc"><b>${(x=>x[0].toUpperCase()+x.slice(1))(mname(cur))} dia a dia</b><div class="mut">Pacotes entregues${metaSuc>0?' · '+ic('check','sm')+' verde = na meta, '+ic('down','sm')+' vermelho = abaixo da meta':''} · toque num dia para ver o ganho</div>${dkCal(rows,cur,metaSuc,eu.id)}${fd0}</div>`}
  if(!G){h+=dkQuinzHtml(rows,cur,metaSuc,{mot:eu.id})+seisMesesHtml(null,'liq',340,230,metaSuc||0)+dkCompMesHtml(cur,rows,null,'liq','card')}
  if(!comp){
    const E=empresas(), pe=pe0;
    if(!G&&pe.some(o=>o.rotas>0)&&(E.length>1||E.some(x=>+x.metaGanho||+x.metaSuc))){
      h+=`<div class="card"><b>Por empresa</b>${empContrib(pe.filter(o=>o.rotas>0),s.liq,'da receita líquida')}</div>`;
    }
  }
  if(!G){const cats={};list.forEach(e=>despDe(e).forEach(d=>cats[d.cat]=(cats[d.cat]||0)+(+d.val||0)));h+=despDonut(Object.entries(cats).sort((a,b)=>b[1]-a[1]),s)}
  box.innerHTML=h;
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
// rodapé do calendário do motorista: dias sem registro em % e a lista das datas (recolhida), cada uma com Registrar ou Pedir liberação
function diasFaltaHtml(m,rows,h=hoje()){
  const d=diasParados(rows.map(r=>r[0]),m,h);if(!d)return '';
  const feitos=new Set(rows.map(r=>r[0])),ult=new Date(+m.slice(0,4),+m.slice(5),0).getDate(),falta=[];
  // dias já passados sem registro (hoje só entra depois de lançado: o dia ainda está aberto)
  for(let n=1;n<=ult;n++){const k=m+'-'+String(n).padStart(2,'0');if(k<h&&!feitos.has(k))falta.push(k)}
  const rod=`<div class="nrf"><div class="row sp"><b>Dias não trabalhados</b><b>${pct(d.pct)}</b></div><div class="prog a" role="img" aria-label="${pct(d.pct)} dos dias sem registro"><i style="width:${(d.pct*100).toFixed(1)}%"></i></div><div class="mut">${d.parados} de ${plu(d.total,'dia','dias')} sem registro${m===h.slice(0,7)?' até hoje':''}</div>`;
  if(!falta.length)return rod+'</div>';
  const li=falta.map(k=>{const lk=travado(k,eu.id);
    return `<div class="row sp nrl"><span>${semanaCurta(k)}, ${dbr(k)}${lk?' · bloqueado':''}${lk&&pedAberto(k)?' · pedido enviado':''}</span>${lk?(pedAberto(k)?'':`<button type="button" data-pl="${k}" aria-label="Pedir liberação de ${dbr(k)}">Pedir liberação</button>`):`<button type="button" data-nr="${k}" aria-label="Registrar ${dbr(k)}">Registrar</button>`}</div>`}).join('');
  return rod+`<details class="nr"><summary>Ver as datas sem registro</summary>${li}</details></div>`;
}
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
  const box=$('#v-'+kind),S=PF[kind],isM=kind==='mot',L=isM?(meta.motoristas||[]):(meta.empresas||[]);
  const titulo=`<h2>${isM?'Motorista':'Empresas'}</h2>`;
  if(!L.length){box.innerHTML=titulo+`<div class="card mut">${isM?'Nenhum motorista cadastrado. Cadastre em Mais › Configurações › Cadastro de usuários.':'Nenhuma empresa cadastrada. Cadastre em Mais › Configurações › Cadastro de empresas.'}</div>`;return}
  if(!L.some(x=>x.id===S.id))S.id=L[0].id;
  const mes=S.mes;carregaAnt(mes);pillMes(mes);
  let h=titulo+`<div class="card" style="padding:10px 14px"><label for="pf-sel-${kind}" style="margin:0 0 4px">${isM?'Motorista':'Empresa'}</label><select id="pf-sel-${kind}">${L.map(x=>`<option value="${esc(x.id)}"${x.id===S.id?' selected':''}>${esc(isM?motNome(x.id):(x.nome||'Empresa'))}</option>`).join('')}</select></div>`;
  { const est=estadoMes(mes);if(est){box.innerHTML=h+est;return} }
  box.innerHTML=h+(isM?dkMotHtml(mes):dkEmpHtml(mes)).h;
}
['mot','emp'].forEach(kind=>{
  const box=$('#v-'+kind);
  box.addEventListener('click',ev=>{
    const S=PF[kind],km=ev.target.closest('[data-rkm]'),r=ev.target.closest('[data-rk]'),re=ev.target.closest('[data-rke]'),ra=ev.target.closest('[data-rk-all]');
    if(ra){rankTodos[ra.dataset.rkAll]=!rankTodos[ra.dataset.rkAll];render();reFoco('data-rk-all',ra.dataset.rkAll);return}
    if(km&&kind==='emp'){const id=km.dataset.rkm,igual=S.dm&&S.dm.emp===S.id&&S.dm.mes===S.mes&&S.dm.mot===id;S.dm=igual?null:{emp:S.id,mes:S.mes,mot:id};render();
      const bl=$('#pf-dm');if(bl){if(bl.scrollIntoView)bl.scrollIntoView({block:'nearest',behavior:(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches)?'auto':'smooth'});anunciar('Desempenho de '+((km.textContent||'').replace(/^\d+\.\s*/,'').trim()))}}
    else if(ev.target.closest('[data-dmx]')){S.dm=null;render()}
    else if(km)abrirMot(km.dataset.rkm,S.mes);
    else if(re){rankVE=re.dataset.rke;try{localStorage.setItem(RANKE,rankVE)}catch(e){}render();reFoco('data-rke',rankVE)}
    else if(r){rankV=r.dataset.rk;try{localStorage.setItem(RANKK,rankV)}catch(e){}render();reFoco('data-rk',rankV)}
  });
  box.addEventListener('change',ev=>{if(ev.target.id==='pf-sel-'+kind){PF[kind].id=ev.target.value;render()}});
});
// semana atual (domingo a sábado, como no calendário) e tela Meta do motorista (valores só neste aparelho)
function semAtual(){const d=new Date(hoje()+'T12:00:00'),w=d.getDay(),a=new Date(d);a.setDate(d.getDate()-w);const b=new Date(a);b.setDate(a.getDate()+6);
  const f=x=>x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0');return [f(a),f(b)]}
let metaD=null;
function drawMeta(){
  const box=$('#v-meta');if(!metaD)metaD=lerMeta();const M=metaD;box.innerHTML='';
  const cur=hoje().slice(0,7),sm=calc(inMonth(cur).map(r=>r[1])),[a,b]=semAtual();
  const pacSem=Object.keys(entries).filter(k=>k>=a&&k<=b).reduce((t,k)=>t+calc([entries[k]]).ent,0),pacMes=sm.ent;
  const h2=mk$('h2','Minhas metas');h2.style.cssText='margin:0';box.append(h2,mk$('div','Só você vê e edita. '+(metaSrvAtivo?'Ficam salvas na sua conta e aparecem em qualquer aparelho em que você entrar.':'Ficam salvas neste aparelho.')+(metaPend()?' Há alterações aguardando envio.':''),'mut metanota'));
  const bar=()=>{const d=mk$('div',null,'prog');d.setAttribute('aria-hidden','true');d.append(document.createElement('i'));return d};
  const pinta=(d,v,m)=>{const r=m>0?v/m:0;d.firstChild.style.width=Math.min(100,Math.max(0,r*100))+'%';d.className='prog et'+CALC.faixaMeta(r)};
  const fld=(inp,pre,suf)=>{const d=mk$('div',null,'fld');if(pre)d.append(mk$('span',pre));d.append(inp);if(suf)d.append(mk$('span',suf));return d};
  const c1=mk$('div',null,'card');c1.style.cssText='margin-top:14px;display:flex;flex-direction:column;gap:12px';
  const l1=mk$('label','Meta mensal (R$)'),i1=document.createElement('input');l1.htmlFor=i1.id='mm';i1.placeholder='0,00';moeda(i1,M.mes,v=>{M.mes=Math.max(0,v);up1()});
  const f1=i1;
  const t1=mk$('div',null,'mut');
  const p1=bar();
  const up1=()=>{const v=parseBR(i1.value);t1.textContent=v>0&&sm.liq>=v?`Meta batida: ${brl(sm.liq)} de ${brl(v)} (${pf(sm.liq/v*100)}%).`:v>0?`Já fez ${brl(sm.liq)} (${pf(sm.liq/v*100)}%). Faltam ${brl(Math.max(0,v-sm.liq))}.`:'Defina um valor para acompanhar o progresso no Início.';pinta(p1,sm.liq,v)};
  const g1=mk$('div');g1.append(l1,f1);c1.append(g1,p1,t1);
  const c2=mk$('div',null,'card');c2.style.cssText='display:flex;flex-direction:column;gap:12px';c2.append(mk$('b','Meta de pacotes entregues'));
  const tg=mk$('div',null,'tabs');tg.style.margin='0';tg.setAttribute('role','group');tg.setAttribute('aria-label','Período da meta');
  [['sem','Semanal'],['mes','Mensal']].forEach(([v,t])=>{const x=mk$('button',t);x.type='button';x.dataset.mp=v;x.setAttribute('aria-pressed',M.pt===v);if(M.pt===v)x.className='on';x.onclick=()=>{M.pt=v;drawMeta()};tg.append(x)});
  const i2=document.createElement('input');i2.type='number';i2.step='1';i2.inputMode='numeric';i2.value=M.pv||'';i2.placeholder='0';
  const l2=mk$('label',M.pt==='sem'?'Pacotes por semana':'Pacotes por mês');l2.htmlFor=i2.id='mp';
  const feito=M.pt==='sem'?pacSem:pacMes,t2=mk$('div',null,'mut');
  const p2=bar();
  const up2=()=>{const v=+i2.value||0;t2.textContent=v>0?`${feito>=v?'Meta batida. ':''}${M.pt==='sem'?'Esta semana':'Este mês'}: ${num(feito,0)} de ${num(v,0)} pacotes (${pf(feito/v*100)}%).`:'Defina uma quantidade para acompanhar.';pinta(p2,feito,v)};
  i2.oninput=()=>{M.pv=Math.max(0,Math.round(+i2.value||0));up2()};
  const g2=mk$('div');g2.append(l2,i2);c2.append(tg,g2,p2,t2);
  const sv=mk$('button','Salvar metas');sv.type='button';sv.className='p pl';sv.onclick=async()=>{
    if(!gravMeta(M))return;
    const salvo={...M};metaD=null;const est=await enviarMeta(salvo);
    aviso(est==='ok'?'Metas salvas na sua conta.':est==='fila'?'Sem conexão: metas salvas neste aparelho e enviadas quando a conexão voltar.':est==='recusado'?'O servidor não aceitou as metas. Elas continuam neste aparelho; veja os envios não aceitos.':'Metas salvas neste aparelho.',est==='recusado'?'erro':undefined);
    if(view==='meta')drawMeta();
  };
  box.append(c1,c2,sv);up1();up2();
}
// toques no Resumo (delegação: a tela é redesenhada a cada mudança)
document.addEventListener('click',ev=>{const b=ev.target.closest('[data-retry]');if(!b)return;const m=b.dataset.retry;delete mesErro[m];const pc=garantirMes(m);render();pc.then(ch=>{if(ch)render()})});
function reFoco(attr,val){const f=[...document.querySelectorAll('#v-'+view+' ['+attr+']')].find(x=>x.getAttribute(attr)===val);if(f)f.focus({preventScroll:true})}
['#v-res','#v-des','#v-ale'].forEach(q=>$(q).addEventListener('click',ev=>{
  const c=ev.target.closest('[data-emp]'),r=ev.target.closest('[data-rk]'),re=ev.target.closest('[data-rke]'),rm=ev.target.closest('[data-rm]'),hj=ev.target.closest('[data-hoje]'),wa=ev.target.closest('[data-wall]'),ra=ev.target.closest('[data-rk-all]'),nr=ev.target.closest('[data-nr]'),pl=ev.target.closest('[data-pl]'),dm=ev.target.closest('[data-dx-mot]'),de=ev.target.closest('[data-dx-emp]');
  if(ra){rankTodos[ra.dataset.rkAll]=!rankTodos[ra.dataset.rkAll];render();reFoco('data-rk-all',ra.dataset.rkAll);return}
  if(nr){abrirNovoEm(nr.dataset.nr);return}
  if(pl){pedirLib(pl.dataset.pl);return}
  if(!isDesk()&&dm){abrirMot(dm.dataset.dxMot,resMes);return}
  if(!isDesk()&&de){setView('emp');PF.emp.id=de.dataset.dxEmp;PF.emp.mes=resMes;render();return}
  if(wa){const ab=wa.getAttribute('aria-expanded')!=='true';document.querySelectorAll('#v-res [data-wx]').forEach(x=>x.hidden=!ab);wa.setAttribute('aria-expanded',String(ab));wa.textContent=ab?'Ver menos':'Ver todos';return}
  const km=ev.target.closest('[data-rkm]');
  if(km)abrirMot(km.dataset.rkm,(typeof isDesk==='function'&&isDesk())?dkMes:resMes);
  else if(hj){const k=hoje();if(entries[k]){if(travado(k,eu.id))bloqueioAcao(k);else openForm(k,eu.id)}else openForm()}
  else if(rm){if(rm.disabled)return;const n=dMes(resMes,+rm.dataset.rm);resMes=n;const pc=garantirMes(n);renderRes();reFoco('data-rm',rm.dataset.rm);pc.then(ch=>{if(ch&&(view==='res'||view==='des')&&resMes===n)renderRes()})}
  else if(re){rankVE=re.dataset.rke;try{localStorage.setItem(RANKE,rankVE)}catch(e){}render();reFoco('data-rke',rankVE)}
  else if(c){resEmp=c.dataset.emp;render();reFoco('data-emp',resEmp)}
  else if(r){rankV=r.dataset.rk;try{localStorage.setItem(RANKK,rankV)}catch(e){}render();reFoco('data-rk',rankV)}
  else if(ev.target.closest('#at-edit'))abrirAtalhos();
}));
$('#v-res').addEventListener('keydown',ev=>{if((ev.key==='Enter'||ev.key===' ')&&ev.target.classList&&ev.target.classList.contains('tap')){ev.preventDefault();ev.target.click()}});
function abrirAtalhos(){
  const E=meta.empresas||[],sel=new Set(atalhosIds()),box=$('#at-list');box.innerHTML='';
  const cnt=()=>{$('#at-n').textContent=sel.size+' de '+E.length+' escolhidas.'};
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
// escopo do total: mês e filtros ativos, em texto
function dkDiasEscopo(m){
  const p=[cap(mname(m))];
  if(dkDPer==='1')p.push('1ª quinzena');else if(dkDPer==='2')p.push('2ª quinzena');
  if(dkDEmp)p.push(empNome(dkDEmp));
  if(dkDMot)p.push(motNome(dkDMot));
  if(dkDQ.trim())p.push('busca “'+dkDQ.trim()+'”');
  return p.join(' · ');
}
// "Total do período": soma do que está na lista (respeita mês, quinzena, empresa, motorista e busca). L = [[data, motorista, dia]]
function diasTotalHtml(L,desk,escopo){
  if(!L.length)return '';
  const c=calc(L.map(r=>r[2])),dias=new Set(L.map(r=>r[0])).size,G=isG();
  if(!desk){ // celular: igual ao app (cartão com fundo de abas, título com os dias e três colunas)
    const K=[['Entregues',num(c.ent,0)],['Taxa',pct(c.suc)],['Horas',c.hr?fmtH(c.hr):'—'],[G?'Ganho':'Ganho bruto',brl(c.ger)]];
    if(!G)K.push(['Despesas',brl(c.dep)],['Líquido',brl(c.liq)]);
    return `<div class="card tot3${G?' q2':''}" id="dias-tot"><b>Total do período · ${plu(dias,'dia','dias')}</b><div class="t3">${K.map(k=>`<div><div class="mut">${k[0]}</div><b>${k[1]}</b></div>`).join('')}</div></div>`;
  }
  const K=[['Dias',String(dias),plu(L.length,'registro','registros')],['Entregues',num(c.ent,0),plu(c.fal,'insucesso','insucessos')],['Taxa de sucesso',pct(c.suc),''],['Horas',c.hr?fmtH(c.hr):'—',c.par?plu(c.par,'parada','paradas'):''],
    G?['Ganho',brl(c.ger),'']:['Ganho bruto',brl(c.ger),'']];
  if(!G)K.push(['Despesas',brl(c.dep),''],['Líquido',brl(c.liq),'']);
  const it=k=>`<div class="kpi kc"><div class="l">${k[0]}</div><div class="v">${k[1]}</div><div class="s">${k[2]||''}</div></div>`;
  return `<section class="pn" id="dias-tot"><header class="ph"><h3>Total do período</h3><span class="mut sm">${esc(escopo||'')}</span></header><div class="tpg tpd">${K.map(it).join('')}</div></section>`;
}
const diasFiltrado=()=>!!(dkDQ||dkDMot||dkDEmp||dkDPer);
function diasLimpa(){diasLimM=40;dkDQ=dkDMot=dkDEmp=dkDPer='';dkDLim=100;const b=$('#dias-bar');if(b)b.dataset.sig='';renderDias(true)}
// barra de busca e filtros da lista de Dias; criada uma vez e mantida entre renderizações (o foco não se perde)
function diasBar(todas){
  let bar=$('#dias-bar');
  if(!bar){bar=document.createElement('div');bar.id='dias-bar';bar.className='dbar';$('#dias-list').before(bar);
    bar.addEventListener('input',e=>{if(e.target.id==='dm-q'){dkDQ=e.target.value;diasLimM=40;renderDias(true)}});
    bar.addEventListener('change',e=>{const t=e.target;if(t.id==='dm-m')dkDMot=t.value;else if(t.id==='dm-e')dkDEmp=t.value;else if(t.id==='dm-p')dkDPer=t.value;else return;diasLimM=40;renderDias(true)});
    bar.addEventListener('click',e=>{if(e.target.closest('#dm-x'))diasLimpa()})}
  const mots=[...new Set(todas.map(r=>r[1]))],E=empresas();
  if(dkDMot&&!mots.includes(dkDMot))dkDMot='';
  const comMot=isG()&&mots.length>1,comEmp=E.length>1,sig=[month,comMot?mots.join(','):'',comEmp?E.map(x=>x.id).join(','):'',isG()].join('|');
  if(bar.dataset.sig===sig&&bar.querySelector('#dm-q')){const x=bar.querySelector('#dm-x');if(x)x.hidden=!diasFiltrado();diasFiltroResumo();return}
  bar.dataset.sig=sig;
  const op=(v,l,on)=>`<option value="${esc(v)}"${on?' selected':''}>${esc(l)}</option>`;
  const L=(l,id,h)=>`<div class="dbf"><label for="${id}">${l}</label>${h}</div>`;
  bar.innerHTML=L('Buscar dias','dm-q',`<input id="dm-q" type="search" inputmode="search" placeholder="${isG()?'Buscar dia, motorista ou empresa':'Ex.: 12/12 ou sáb'}" aria-label="Buscar dias" value="${esc(dkDQ)}" autocomplete="off">`)
    +`<details class="dd dfl"${diasFiltrado()&&!dkDQ?' open':''}><summary>Filtros<span class="mut" id="dm-fr"></span></summary><div class="ddp">`+(comMot?L('Motorista','dm-m',`<select id="dm-m" aria-label="Filtrar por motorista">${op('','Todos os motoristas',!dkDMot)}${mots.map(i=>op(i,motNome(i),i===dkDMot)).join('')}</select>`):'')
    +(comEmp?L('Empresa','dm-e',`<select id="dm-e" aria-label="Filtrar por empresa">${op('','Todas as empresas',!dkDEmp)}${E.map(x=>op(x.id,x.nome||'Empresa',x.id===dkDEmp)).join('')}</select>`):'')
    +L('Período','dm-p',`<select id="dm-p" aria-label="Filtrar por período">${[['','Mês inteiro'],['1','1ª quinzena (1 a 15)'],['2','2ª quinzena (16 em diante)']].map(([v,l])=>op(v,l,v===dkDPer)).join('')}</select>`)+'</div></details>'
    +`<button type="button" id="dm-x" class="ghost"${diasFiltrado()?'':' hidden'}>Limpar</button>`;
  diasFiltroResumo();
}
// o que está filtrado aparece mesmo com o painel fechado
function diasFiltroResumo(){
  const e=$('#dm-fr');if(!e)return;
  const E=empresas().find(x=>x.id===dkDEmp),p=[dkDMot&&motNome(dkDMot),dkDEmp&&(E?E.nome:'Empresa'),dkDPer&&(dkDPer==='1'?'1ª quinzena':'2ª quinzena')].filter(Boolean);
  e.textContent=p.length?': '+p.join(', '):'';
}
let diasLimM=40;
function renderDias(semCarga){
  if(isG())pillMes(month);{const r=$('#dm-row');if(r)r.hidden=isG()}
  if(!semCarga&&precisaCarga(month)){const m0=month;$('#mes').innerHTML=months().map(m=>`<option value="${m}" ${m===month?'selected':''}>${cap(mname(m))}</option>`).join('');diasBar(docsMonth(month));$('#dias-list').innerHTML='<div class="card mut">Carregando…</div>';garantirMes(m0).then(()=>{if(view==='dias'&&month===m0)renderDias(true)});return}
  $('#mes').innerHTML=months().map(m=>`<option value="${m}" ${m===month?'selected':''}>${cap(mname(m))}</option>`).join('');
  const todas=docsMonth(month);diasBar(todas);
  const est=estadoMes(month);if(est){$('#dias-list').innerHTML=est;return}
  const rows=diasFiltra(todas), nm=isG();
  const lim=diasLimM,vis=rows.slice(0,lim),bn=bannerMes();
  const cel=(l,v)=>`<div><div class="mut">${l}</div><b>${v}</b></div>`;
  const CF=isG()?conferirMapa():{};
  const card=([k,mot,e])=>{const l=(+e.gan||0)-(+e.dep||0),t=(+e.ent||0)+(+e.fal||0),lk=travado(k,mot),bon=(+e.bon||0)+(+e.bex||0),ped=lk&&!isG()&&pedAberto(k);
    const emp=[...new Set(rotasDe(e).map(r=>empNome(r.emp,r)))].join(', ');
    return `<div class="card it dc" role="button" tabindex="0" data-k="${k}" data-m="${esc(mot)}" aria-label="${semanaCurta(k)}, ${dbr(k)}${nm?', '+esc(motNome(mot,(e.rotas||[])[0])):''}${lk?', bloqueado':''}${ped?', pedido de liberação enviado':''}${CF[mot+'|'+k]?', conferir: '+esc(CF[mot+'|'+k].join('. ')):''}, abrir o dia"><div class="dch"><div class="dcl"><div class="dct">${lk?ic('lock','sm')+' ':''}${semanaCurta(k)}, ${dbr(k)}${seloConf(CF[mot+'|'+k])}</div>${nm?`<div class="dcm">${esc(motNome(mot,(e.rotas||[])[0]))}</div>`:''}${emp?`<div class="mut">${esc(emp)}</div>`:''}${ped?'<div class="dcp">Pedido de liberação enviado</div>':''}</div><div class="dcr"><div class="mut">${isG()?'Ganho':'Líquido'}</div><h3>${brl(l)}</h3>${!isG()&&+e.dep>0?`<div class="mut">bruto ${brl(+e.gan||0)}</div>`:''}</div></div><div class="t3${+e.par||bon?' n5':''}">${cel('Entregues',num(e.ent,0))}${cel('Insucessos',num(e.fal,0))}${cel('Taxa',t?pct(e.ent/t):'—')}${cel('Horas',+e.hr?fmtH(e.hr):'—')}${+e.par?cel('Paradas',num(e.par,0)):''}${bon?cel('Bônus',brl(bon)):''}</div></div>`};
  $('#dias-list').innerHTML=(bn?`<div class="card">${bn}</div>`:'')+diasTotalHtml(rows,false,dkDiasEscopo(month))+(rows.length?vis.map(card).join('')
    +(rows.length>lim?`<button type="button" class="dmais" id="dm-mais">Mostrar mais (${rows.length-lim} restantes)</button>`:'')
    +`<button type="button" class="dmais" id="dm-csv">Compartilhar CSV</button>`
    :(todas.length?'<div class="card vazio"><b>Nenhum registro com esses filtros.</b><button type="button" class="dmais" data-dm-x>Limpar filtros</button></div>':'<div class="card"><div class="mut">Nenhum registro neste mês.</div></div>'));
  { const mb=$('#dm-mais');if(mb)mb.onclick=()=>{diasLimM+=50;renderDias(true)};
    const cb=$('#dm-csv');if(cb)cb.onclick=()=>{
      const cab=['Data',...(isG()?['Motorista']:[]),'Empresas','Entregues','Insucessos','Taxa de sucesso','Horas (decimal)','Paradas','Bônus',isG()?'Ganho':'Líquido'];
      const lin=rows.map(([k,mot,e])=>{const t=(+e.ent||0)+(+e.fal||0);return [k,...(isG()?[motNome(mot,(e.rotas||[])[0])]:[]),[...new Set(rotasDe(e).map(r=>empNome(r.emp,r)))].join(', '),e.ent||0,e.fal||0,t?((e.ent/t*100).toFixed(2)).replace('.',','):'',dkNumCsv(e.hr),e.par||0,((+e.bon||0)+(+e.bex||0)).toFixed(2).replace('.',','),(((+e.gan||0)-(isG()?0:(+e.dep||0))).toFixed(2)).replace('.',',')]});
      const txt=dkCsvTexto([cab,...lin]);
      try{const b=new Blob([txt],{type:'text/csv;charset=utf-8'}),u=URL.createObjectURL(b),a=document.createElement('a');a.href=u;a.download='dias-'+month+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);aviso('Arquivo dias-'+month+'.csv gerado.')}catch(e){avisoErro('Não foi possível gerar o CSV.')}}}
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
    :`<div class="rp-g"><div><span class="mut">Dias</span><b>${s.dias}</b></div><div><span class="mut">Entregues</span><b>${num(s.ent,0)}</b></div><div><span class="mut">Taxa</span><b>${pct(s.suc)}</b></div><div><span class="mut">${R.bruto?'Ganho bruto':'Líquido'}</span><b>${brl(R.bruto?s.ger:s.liq)}</b></div></div>`+(R.comp?`<div class="rp-c mut">${esc(compTxt(R.comp))}</div>`:'')+(R.status?`<div class="rp-c"><span class="sel${R.pago?' ok':''}">${esc(R.status)}</span></div>`:''));
}
function fillRelMonths(){
  const ms=months(); if(!ms.includes(relMonth))ms.push(relMonth);
  $('#rmes').innerHTML=ms.sort().reverse().map(m=>`<option value="${m}" ${m===relMonth?'selected':''}>${cap(mname(m))}</option>`).join('');
  fillWho();relPrev();fqRender();
}
/* ---------- Fechamento da quinzena (gestor): uma linha por motorista, total, CSV e PDF por motorista ---------- */
let fqMes='',fqQz='';
const fqPer=(m,q)=>{const u=new Date(+m.slice(0,4),+m.slice(5),0).getDate(),a=q==='q2'?16:1,b=q==='q1'?15:u,p=n=>String(n).padStart(2,'0');return p(a)+'/'+m.slice(5)+' a '+p(b)+'/'+m.slice(5)+'/'+m.slice(0,4)};
function fqLinhas(){
  const ativo=id=>!!USERS.find(u=>u.id===id&&u.ativo);
  const L=motoristas().map(m=>({id:m.id,nome:motNome(m.id),R:relData(fqQz,fqMes,{t:'m',id:m.id,noAnt:1})})).filter(x=>x.R.dias.length||ativo(x.id));
  L.sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
  return {L,T:relData(fqQz,fqMes,{t:'g',noAnt:1})};
}
function fqRender(){
  const box=$('#fq');if(!box)return;
  if(!isG()){box.hidden=true;box.innerHTML='';return}
  if(!fqMes)[fqMes,fqQz]=quinzenaInicial();
  box.hidden=false;
  const ms=months();if(!ms.includes(fqMes))ms.push(fqMes);
  const cab=`<header class="ph"><h3>Fechamento da quinzena</h3><button type="button" class="ghost sm" data-dx-csv="fechamento" id="fq-csv">Exportar CSV</button></header>
    <div class="dtb fqb"><label class="sr" for="fq-mes">Mês</label><select id="fq-mes">${ms.sort().reverse().map(m=>`<option value="${m}"${m===fqMes?' selected':''}>${cap(mname(m))}</option>`).join('')}</select><label class="sr" for="fq-qz">Quinzena</label><select id="fq-qz"><option value="q1"${fqQz==='q1'?' selected':''}>1ª quinzena (dias 1 a 15)</option><option value="q2"${fqQz==='q2'?' selected':''}>2ª quinzena (dia 16 ao fim)</option></select></div>`;
  const est=estadoMes(fqMes);
  if(est){dkCsvDados.fechamento=null;box.innerHTML=`<section class="pn fq">${cab}${est}</section>`;const b=$('#fq-csv');if(b)b.disabled=true;return}
  const {L,T}=fqLinhas(),vazio=!T.dias.length,per=fqPer(fqMes,fqQz),f=n=>dkNumCsv(n),qn=qNum(fqQz),cob=pagMesCoberto(fqMes);
  // a baixa é por empresa e período; aqui aparece quanto dos dias desta quinzena já foi pago
  const it=diasPag(),PT=pagTodos(),ST={};L.forEach(x=>{if(x.R.dias.length&&cob)ST[x.id]=CALC.situacao(it,PT,x.id,fqMes+(qn===1?'-01':'-16'),fqFim(fqMes,fqQz))});
  const nCom=L.filter(x=>x.R.dias.length).length,nPago=Object.values(ST).filter(x=>x.estado==='pago').length,vPago=Object.values(ST).reduce((a,x)=>a+x.pago,0);
  const stTxt=x=>{const p=ST[x.id];return !p?'':p.estado==='pago'?'Pago em '+emBR(p.em):p.estado==='parte'?'Pago em parte':'A pagar'};
  const tr=L.map(x=>{const s=x.R.s,tem=x.R.dias.length>0,p=ST[x.id];
    const stc=!tem?'':!cob?'<span class="mut sm">—</span>':`<span class="fqw"><span class="sel${p.estado==='pago'?' ok':''}">${p.estado==='pago'?ic('check','sm')+' ':''}${stTxt(x)}</span>${p.estado==='nada'?'':`<span class="mut sm fqs">${brl(p.pago)}${p.estado==='parte'?` pagos, faltam ${brl(p.falta)}`:''}</span>`}</span>`;
    return `<tr><td><b>${esc(x.nome)}</b>${tem?'':'<span class="mut sm"> · sem registros</span>'}</td><td class="r" data-l="Dias">${tem?s.dias:'—'}</td><td class="r" data-l="Pacotes">${tem?num(s.ent,0):'—'}</td><td class="r" data-l="Taxa">${tem?pct(s.suc):'—'}</td><td class="r" data-l="Bônus">${tem&&s.bonus?brl(s.bonus):'—'}</td><td class="r" data-l="Ganho bruto"><b>${tem?brl(s.ger):'—'}</b></td><td class="r fqst" data-l="Status">${stc}</td><td class="r">${tem?`<button type="button" class="ghost sm" data-fq-pdf="${esc(x.id)}" aria-label="PDF de ${esc(x.nome)}">PDF</button>`:''}</td></tr>`}).join('');
  const t=T.s;
  const tot=vazio?'':`<tr class="tot"><td><b>Total</b></td><td class="r" data-l="Dias">${t.dias}</td><td class="r" data-l="Pacotes">${num(t.ent,0)}</td><td class="r" data-l="Taxa">${pct(t.suc)}</td><td class="r" data-l="Bônus">${t.bonus?brl(t.bonus):'—'}</td><td class="r" data-l="Ganho bruto"><b>${brl(t.ger)}</b></td><td class="r fqst" data-l="Status">${cob&&vPago?`<span class="fqs">${brl(vPago)} pagos</span>`:''}</td><td></td></tr>`;
  dkCsvDados.fechamento=vazio?null:{nome:`fechamento-${fqMes}-${fqQz}.csv`,cab:['Motorista','Dias','Pacotes','Taxa de sucesso','Bônus','Ganho bruto','Status','Valor pago'],
    linhas:[...L.filter(x=>x.R.dias.length).map(x=>{const p=ST[x.id];return [x.nome,x.R.s.dias,x.R.s.ent,isNaN(x.R.s.suc)?'':f(x.R.s.suc*100)+'%',f(x.R.s.bonus||0),f(x.R.s.ger),stTxt(x),p&&p.pago?f(p.pago):'']}),['Total',t.dias,t.ent,isNaN(t.suc)?'':f(t.suc*100)+'%',f(t.bonus||0),f(t.ger),cob?`${nPago} de ${nCom} pagos`:'',cob?f(vPago):'']]};
  box.innerHTML=`<section class="pn fq">${cab}<div class="mut" style="margin:0 0 8px" id="fq-per">${per}</div>`+(vazio?'<div class="mut">Sem registros nesta quinzena. Escolha outro mês ou quinzena.</div>'
    :(cob?passosHtml(L.filter(x=>x.R.dias.length)):'<div class="mut sm" style="margin:0 0 8px">O status de pagamento está disponível para os últimos 7 meses.</div>')
    +`<div class="tw"><table class="dt rs"><thead><tr><th scope="col" class="l">Motorista</th><th scope="col" class="r">Dias</th><th scope="col" class="r">Pacotes</th><th scope="col" class="r">Taxa de sucesso</th><th scope="col" class="r">Bônus</th><th scope="col" class="r">Ganho bruto</th><th scope="col" class="r">Status</th><th scope="col" class="r"><span class="sr">PDF</span></th></tr></thead><tbody>${tr}${tot}</tbody></table></div>`)+`</section>`;
  const b=$('#fq-csv');if(b)b.disabled=vazio;
}
/* baixa de um pagamento (gestor): marcar, mudar o valor ou desmarcar. g = item de pagLista(); p = baixa já feita */
const qNum=qz=>qz==='q2'?2:1;
let pgCtx=null;
// guarda a resposta do servidor na tela e na cópia deste aparelho
function pagGuarda(o){
  if(o.pagEmp)PAGEMP=o.pagEmp;if(o.pagamentos)PAGTOS=o.pagamentos;
  const f=b=>{if(b){b.pagEmp=PAGEMP;b.pagamentos=PAGTOS}};f(ultBoot);
  try{const c=lerCache();if(c&&c!==ultBoot){f(c);gravarCache(c)}}catch(e){}
}
function abrirPagto(g,p){
  const v0=p?pagoDe({...p,valor:null},diasPag())||0:g.falta,x=p||g,bruto=p&&p.valor!=null?null:v0;
  const emp=p?(p.emp==null?'todas as empresas':(empsPag().find(e=>e.id===p.emp)||{}).nome||'Outra empresa'):g.nome,per=CALC.nomePeriodo(p?p.ini:g.ini,x.fim);
  pgCtx={mot:x.mot,emp:p?p.emp:g.emp,g:g||null,p:p||null,txt:`${motNome(x.mot)}, ${emp}, ${per}`};
  $('#pg-t').textContent=p?'Pagamento registrado':'Marcar como pago';
  $('#pg-txt').textContent=`${motNome(x.mot)} · ${emp} · ${per}`+(bruto!=null?` · ganho bruto ${brl(bruto)}`:'')+(p?` · pago em ${emBR(p.em)}`:'');
  const v=$('#pg-valor');v.value=p&&p.valor!=null?pf(p.valor):'';v.placeholder=bruto!=null?pf(bruto):'Ganho bruto';v.removeAttribute('aria-invalid');$('#pg-msg').textContent='';
  $('#pg-ok').textContent=p?'Salvar valor':'Confirmar pago';
  const un=$('#pg-un');un.hidden=!p;un.textContent='Desmarcar';delete un.dataset.ok;
  $('#dlg-pg').showModal();v.focus();
}
async function gravarPagto(pago,valor){
  const c=pgCtx;if(!c)return;const b=$('#pg-ok'),u=$('#pg-un');b.disabled=u.disabled=true;$('#pg-msg').textContent='';
  try{
    if(c.p&&c.emp==null){ // baixa antiga, da quinzena inteira
      const body={mot:c.mot,mes:c.p.mes,q:c.p.q,pago};if(pago)body.valor=valor;
      const r=await api('PUT','/pagamentos',body);pagGuarda({pagamentos:PAGTOS.filter(p=>!(p.mot===c.mot&&p.mes===c.p.mes)).concat(r.pagamentos||[])});
    }else{const itens=c.g?CALC.itensBaixa(c.g,valor):[{mot:c.mot,emp:c.emp,ini:c.p.ini,fim:c.p.fim,...(pago?{valor,alterar:true}:{})}];pagGuarda(await api('PUT','/pagamentos/empresa',{pago,itens}))}
    $('#dlg-pg').close();aviso((pago?'Pagamento registrado: ':'Pagamento desmarcado: ')+c.txt+'.');
    render();
  }catch(e){$('#pg-msg').textContent=e.tipo==='rede'?'Sem conexão. O pagamento não foi gravado: tente de novo quando a conexão voltar.':errMsg(e)}
  finally{b.disabled=u.disabled=false}
}
$('#pg-x').onclick=$('#pg-cancel').onclick=()=>$('#dlg-pg').close();
$('#pg-valor').addEventListener('blur',e=>{if(e.target.value.trim()!=='')e.target.value=pf(parseBR(e.target.value))});
$('#pg-ok').onclick=()=>{
  const t=$('#pg-valor').value.trim(),v=parseBR(t);
  if(t!==''&&(!(v>=0)||v>1e6||!/\d/.test(t))){$('#pg-msg').textContent='Valor pago inválido. Use um valor entre 0 e 1.000.000,00 ou deixe em branco.';$('#pg-valor').setAttribute('aria-invalid','true');return}
  $('#pg-valor').removeAttribute('aria-invalid');
  const ja=pgCtx&&pgCtx.p;
  gravarPagto(true,t===''?(ja?null:undefined):v);
};
$('#pg-un').onclick=ev=>{const b=ev.currentTarget;if(!b.dataset.ok){b.dataset.ok='1';b.textContent='Confirmar desmarcação';return}gravarPagto(false)};
document.addEventListener('change',ev=>{
  const t=ev.target;if(!t||(t.id!=='fq-mes'&&t.id!=='fq-qz'))return;
  if(t.id==='fq-mes')fqMes=t.value;else fqQz=t.value;
  const m0=fqMes,pc=garantirMes(m0);fqRender();pc.then(ch=>{if(ch&&fqMes===m0)fqRender()});
});
// PDF nominal da quinzena; enviar=true abre o compartilhamento do aparelho (sem ele, baixa). Devolve se o arquivo saiu
async function fqPdf(id,mes,qz,enviar){
  try{
    if(mesCarregando.has(mes)){aviso('O mês ainda está carregando. Aguarde um instante.');return false}await garantirMes(mes);if(mesErro[mes]){avisoErro('Não foi possível carregar o mês. Tente de novo.');return false}
    const R=relData(qz,mes,{t:'m',id});
    if(!R.dias.length){avisoErro('Sem registros deste motorista na quinzena.');return false}
    if(!await carregarLib('pdf')){avisoErro('A biblioteca de PDF não carregou. Verifique a conexão e tente de novo.');return false}
    const nome=R.arquivo+'.pdf',pdf=pdfRel(R);
    if(enviar&&navigator.canShare&&!isDesk())try{
      const f=new File([pdf],nome,{type:'application/pdf'});
      if(navigator.canShare({files:[f]})){await navigator.share({files:[f],title:nome});return true}
    }catch(e){if(e&&e.name==='AbortError')return false} // a pessoa desistiu; outro erro: baixa o arquivo
    return !!await salvar(nome,pdf,aviso);
  }catch(e){avisoErro('Erro ao gerar o PDF.');return false}
}
document.addEventListener('click',async ev=>{
  const b=ev.target.closest&&ev.target.closest('[data-fq-pdf]');if(!b)return;
  b.disabled=true;try{await fqPdf(b.dataset.fqPdf,fqMes,fqQz)}finally{b.disabled=false} // mês e quinzena ficam fixos no toque, mesmo que o filtro mude depois
});
// ao abrir Relatórios: a quinzena corrente; se ainda não tem registros e a anterior tem, abre na anterior
function quinzenaInicial(){
  const h=hoje();let m=h.slice(0,7),q=+h.slice(8)>15?'q2':'q1';
  const tem=(mm,qq)=>Object.keys(entries).some(k=>k.startsWith(mm)&&(+k.slice(8)>15)===(qq==='q2'));
  if(!tem(m,q)){const m2=q==='q2'?m:dMes(m,-1),q2=q==='q2'?'q1':'q2';if(tem(m2,q2)){m=m2;q=q2}}
  return [m,q];
}
function syncRel(){
  [relMonth,qzSel]=quinzenaInicial();fqMes='';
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



// cartão "Comece por aqui" (Início do gestor sem empresas ou motoristas): cada passo leva à tela certa
document.addEventListener('click',ev=>{
  const b=ev.target.closest('[data-cm]');if(!b)return;
  const a=b.dataset.cm;
  if(a==='dia'){openForm();return}
  setView('cfg');cfgS.ct=a==='mot'?'mot':'emp';showCfg();
});
