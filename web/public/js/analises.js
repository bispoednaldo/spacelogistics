/* Análises do painel desktop do gestor: dia da semana, quinzenas, rentabilidade por empresa, tendência de 4 semanas
   e dias com insucesso acima do normal. Só leem os dados já carregados (docs) e usam calc()/visao(). */
const DK_SEM=['dom','seg','ter','qua','qui','sex','sáb'];
// além da cor: o estado em relação à meta de sucesso também em texto (leitor de tela e quem não distingue cores)
const metaTxt=(tx,mt)=>(mt>0&&!isNaN(tx))?`<span class="sr"> ${tx*100>=mt?'na meta':'abaixo da meta'}</span>`:'';
const dkDow=k=>new Date(k+'T12:00:00').getDay();

// por dia da semana: média de ganho por dia trabalhado e taxa
function dkSemDia(rows){
  const B=DK_SEM.map(()=>({dias:new Set(),ent:0,fal:0,ger:0}));
  rows.forEach(([k,e])=>{const b=B[dkDow(k)],c=calc([e]);b.dias.add(k);b.ent+=c.ent;b.fal+=c.fal;b.ger+=c.ger});
  return B.map((b,i)=>({n:DK_SEM[i],d:b.dias.size,mg:b.dias.size?b.ger/b.dias.size:NaN,tx:(b.ent+b.fal)?b.ent/(b.ent+b.fal):NaN}));
}
function dkSemDiaHtml(rows,metaSuc){
  const S=dkSemDia(rows).filter(x=>x.d),mx=Math.max(1,...S.map(x=>x.mg)),best=S.reduce((a,x)=>!a||x.mg>a.mg?x:a,null);
  const linhas=S.map(x=>`<div class="wd${best&&x===best?' best':''}"><span class="wn">${x.n}</span><span class="wb" aria-hidden="true"><i style="width:${(x.mg/mx*100).toFixed(1)}%"></i></span><span class="wv">${brl(x.mg)}</span><span class="wt ${metaSuc>0?(x.tx*100>=metaSuc?'tx pos':'tx neg'):''}">${pct(x.tx)}${metaTxt(x.tx,metaSuc)}</span><span class="wc mut">${x.d+(x.d===1?' dia':' dias')}</span></div>`).join('')||'<p class="mut">Sem lançamentos neste mês.</p>';
  return `<section class="pn"><header class="ph"><h3>Por dia da semana</h3><span class="mut sm">Ganho médio por dia trabalhado${best?' · melhor: '+best.n:''}</span></header><div class="wdl" role="table" aria-label="Ganho médio e taxa por dia da semana">${linhas}</div></section>`;
}

// quinzenas do mês
// pagamento da quinzena: "Pago em dd/mm", "Pago em parte", "A receber" (motorista) ou "A pagar" (gestor). Meses fora do alcance dos dados de pagamento ficam sem selo
const pagMesCoberto=mes=>!isG()||mes>=dMes(hoje().slice(0,7),-6);
// quanto dos dias da quinzena já foi pago, somando as empresas
function pagQz(mot,mes,q,gestor){
  const s=CALC.situacao(diasPag(mot),pagTodos(),mot,mes+(+q===1?'-01':'-16'),mes+(+q===1?'-15':'-31'));
  return !s.estado?'':s.estado==='pago'?'Pago em '+emBR(s.em):s.estado==='parte'?'Pago em parte':gestor?'A pagar':'A receber';
}
function seloPag(mot,mes,q,gestor){
  const t=pagQz(mot,mes,q,gestor);if(!t)return '';const ok=/^Pago em \d/.test(t);
  return `<span class="sel${ok?' ok':''}">${ok?ic('check','sm')+' ':''}${t}</span>`;
}
function dkQuinzHtml(rows,m,metaSuc,pg){
  if(!isDesk()){ // celular (motorista e gestor): mesmo desenho do app (rótulo em cima e as duas quinzenas lado a lado)
    const liq=!!(pg&&!pg.gestor&&pg.mot),vg=c=>liq?c.liq:c.ger;
    const Q=[[],[]];rows.forEach(([k,e])=>Q[+k.slice(8)<=15?0:1].push([k,e]));
    const R=Q.map(L=>{const c=calc(L.map(r=>r[1])),dias=new Set(L.map(r=>r[0])).size;return {c,dias,mg:dias?vg(c)/dias:NaN}});
    const dl=(a,b)=>(isNaN(a)||isNaN(b)||!b)?'—':ic(a>=b?'up':'down','sm')+' '+num(Math.abs((a-b)/b*100),2)+'%';
    const cl=R[1].dias&&R[0].dias?(R[1].mg>=R[0].mg?'pos':'neg'):'';
    const lin=(t,f,forte)=>`<div class="qzl"><div class="mut">${t}</div><div class="qzv">${R.map(r=>`<div>${forte?`<h3>${f(r)}</h3>`:`<b>${f(r)}</b>`}</div>`).join('')}</div></div>`;
    return `<div class="card qza"><b>Quinzenas do mês</b><div class="qzv"><div class="mut">1ª (dia 1 a 15)</div><div class="mut">2ª (dia 16 em diante)</div></div>${pg&&pg.mot&&pagMesCoberto(m)?`<div class="qzv">${R.map((r,i)=>`<div>${r.dias?seloPag(pg.mot,m,i+1,!!pg.gestor):''}</div>`).join('')}</div>`:''}<div>${lin(liq?'Ganho líquido':'Ganho bruto',r=>brl(vg(r.c)),true)}${lin('Pacotes entregues',r=>num(r.c.ent,0))}${lin('Taxa de sucesso',r=>r.c.ent+r.c.fal?pct(r.c.suc)+(metaSuc>0?(r.c.suc*100>=metaSuc?' · na meta':' · abaixo da meta'):''):'—')}${lin('Dias com registro',r=>String(r.dias))}${lin('Ganho por dia',r=>r.dias?brl(r.mg):'—')}<div class="qzf"><span>2ª sobre a 1ª (ganho por dia)</span><b class="${cl}">${dl(R[1].mg,R[0].mg)}</b></div></div></div>`;
  }
  const Q=[[],[]];rows.forEach(([k,e])=>Q[+k.slice(8)<=15?0:1].push([k,e]));
  const R=Q.map(L=>{const c=calc(L.map(r=>r[1])),dias=new Set(L.map(r=>r[0])).size;return {c,dias,mg:dias?c.ger/dias:NaN}});
  const dl=(a,b)=>(isNaN(a)||isNaN(b)||!b)?'—':ic(a>=b?'up':'down','sm')+' '+pf(Math.abs((a-b)/b*100))+'%';
  const rw=(t,f)=>`<tr><td class="l">${t}</td>${R.map(r=>`<td class="r">${f(r)}</td>`).join('')}</tr>`;
  const cl=R[1].dias&&R[0].dias?(R[1].mg>=R[0].mg?'pos':'neg'):'';
  return `<section class="pn"><header class="ph"><h3>Quinzenas do mês</h3></header><div class="tw"><table class="dt qz"><thead><tr><th class="l"></th><th class="r">1ª (dia 1 a 15)</th><th class="r">2ª (dia 16 em diante)</th></tr></thead><tbody>
    ${rw('Ganho bruto',r=>`<b>${brl(r.c.ger)}</b>`)}${rw('Pacotes entregues',r=>num(r.c.ent,0))}${rw('Taxa de sucesso',r=>r.c.ent+r.c.fal?`<span class="${metaSuc>0?(r.c.suc*100>=metaSuc?'pos':'neg'):''}">${pct(r.c.suc)}</span>${metaSuc>0?(r.c.suc*100>=metaSuc?'<small class="ab pos"> na meta</small>':'<small class="ab neg"> abaixo da meta</small>'):''}`:'—')}${rw('Dias com registro',r=>r.dias)}${rw('Ganho por dia',r=>r.dias?brl(r.mg):'—')}${pg&&pagMesCoberto(m)?`<tr><td class="l">Pagamento</td>${R.map((r,i)=>`<td class="r">${r.dias?seloPag(pg.mot,m,i+1,!!pg.gestor):'—'}</td>`).join('')}</tr>`:''}
    </tbody><tfoot><tr><td class="l">2ª sobre a 1ª (ganho por dia)</td><td class="r"></td><td class="r ${cl}"><b>${dl(R[1].mg,R[0].mg)}</b></td></tr></tfoot></table></div></section>`;
}

// rentabilidade por empresa
function dkRentabHtml(rows){
  const E=empresas().map(em=>{const L=rows.map(([k,e])=>visao(e,{emp:em.id})).filter(Boolean);return L.length?{em,c:calc(L)}:null}).filter(Boolean);
  if(E.length<2)return ''; // com uma só empresa os mesmos números já estão nos indicadores do topo
  const f=v=>isNaN(v)?'—':brl(v);
  return `<section class="pn"><header class="ph"><h3>Rentabilidade por empresa</h3><span class="mut sm">O que cada empresa paga pelo tempo e pela rota</span></header><div class="tw"><table class="dt rs"><thead><tr><th class="l">Empresa</th><th class="r">Ganho por hora</th><th class="r">Ganho por parada</th><th class="r">Pacotes por hora</th><th class="r">Taxa</th></tr></thead><tbody>${E.map(({em,c})=>`<tr><td class="l"><b>${esc(em.nome)}</b></td><td class="r" data-l="Ganho por hora">${f(c.rh)}</td><td class="r" data-l="Ganho por parada">${f(c.rpar)}</td><td class="r" data-l="Pacotes por hora">${isNaN(c.pph)?'—':num(c.pph,0)}</td><td class="r" data-l="Taxa">${dkTxCell(c,+em.metaSuc||0)}</td></tr>`).join('')}</tbody></table></div></section>`;
}

// tendência: taxa de sucesso nas últimas 4 semanas (janelas de 7 dias terminando hoje, ou no fim do mês consultado)
function dkTendencia(pred,quem,mes){
  mes=mes||dkMes;const hk=hoje(),curMes=mes===hk.slice(0,7),fim=curMes?hk:mes+'-'+String(new Date(+mes.slice(0,4),+mes.slice(5),0).getDate()).padStart(2,'0');
  const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  const f0=new Date(fim+'T12:00:00'),W=[0,1,2,3].map(i=>{const a=new Date(f0);a.setDate(a.getDate()-i*7-6);const b=new Date(f0);b.setDate(b.getDate()-i*7);return [iso(a),iso(b)]}).reverse();
  const ids=quem||[...new Set(Object.keys(docs).flatMap(k=>Object.keys(docs[k])))];
  return ids.map(id=>{
    const C=W.map(([a,b])=>{const L=[];Object.keys(docs).forEach(k=>{if(k>=a&&k<=b&&docs[k][id]){const v=visao(docs[k][id],{mot:id,...pred});if(v)L.push(v)}});return L.length?calc(L):null});
    return {id,nome:motNome(id),C};
  }).filter(r=>r.C.some(Boolean)).map(r=>({...r,W}));
}
function dkTendHtml(pred,quem,titulo,mes){
  const T=dkTendencia(pred||{},quem,mes);if(!T.length)return '';
  const W=T[0].W,ht=W.map(([a,b])=>`<th class="r">${dbr(a)} a ${dbr(b)}</th>`).join('');
  const lin=T.map(r=>{
    const v=r.C.map(c=>c&&c.ent+c.fal?c.suc:NaN),ok=v.filter(x=>!isNaN(x)),d=ok.length>1?(ok[ok.length-1]-ok[0])*100:NaN;
    return `<tr><td class="l"><b>${esc(r.nome)}</b></td>${v.map((x,i)=>`<td class="r" data-l="${dbr(W[i][0])} a ${dbr(W[i][1])}">${isNaN(x)?'—':pct(x)}</td>`).join('')}<td class="r ${isNaN(d)?'':d>=0?'pos':'neg'}" data-l="Variação"><b>${isNaN(d)?'—':ic(d>=0?'up':'down','sm')+' '+num(Math.abs(d),2)+' pp'}</b></td></tr>`}).join('');
  return `<section class="pn"><header class="ph"><h3>${titulo||'Taxa de sucesso nas últimas 4 semanas'}</h3><span class="mut sm">Janelas de 7 dias, da mais antiga para a mais recente</span></header><div class="tw"><table class="dt rs"><thead><tr><th class="l">Motorista</th>${ht}<th class="r">Variação</th></tr></thead><tbody>${lin}</tbody></table></div></section>`;
}

// dias com insucesso acima do normal (média + 1,5 desvio, no mínimo 3 insucessos, com pelo menos 5 dias no mês)
// calendário: dia com insucessos maiores que a média diária do mês (dias com registro); a média exata é comparada, o tooltip a mostra arredondada
function dkAcimaMedia(rows){
  const P={};rows.forEach(([k,e])=>{P[k]=(P[k]||0)+calc([e]).fal});
  const ks=Object.keys(P);if(ks.length<2)return {out:{},mu:0};
  const mu=ks.reduce((t,k)=>t+P[k],0)/ks.length,out={};
  ks.forEach(k=>{if(P[k]>mu)out[k]=P[k]});return {out,mu};
}
function dkOutliers(rows){
  const P={};rows.forEach(([k,e])=>{const c=calc([e]);P[k]=(P[k]||0)+c.fal});
  const ks=Object.keys(P),v=ks.map(k=>P[k]);if(ks.length<5)return {};
  const mu=v.reduce((a,b)=>a+b,0)/v.length,sd=Math.sqrt(v.reduce((a,b)=>a+(b-mu)*(b-mu),0)/v.length),out={};
  ks.forEach(k=>{if(P[k]>=3&&P[k]>mu+1.5*sd)out[k]={fal:P[k],mu}});return out;
}

// Comparação com o mesmo período do mês anterior (dias 1 a N dos dois meses); só aparece com registro nos dois.
// Pacotes, taxa e ganho por hora ficam nos Indicadores (com a variação); aqui só o que não está lá. campo: 'ger' (gestor) ou 'liq' (motorista)
function periodosComp(cur,rows,flt){
  const {pm,d,lim}=periodoAnt(cur),lc=cur+'-'+String(d).padStart(2,'0');
  const A=rows.filter(([k])=>k<=lc).map(r=>r[1]);
  const B=inMonth(pm).filter(([k])=>k<=lim).map(r=>flt?visao(r[1],flt):r[1]).filter(Boolean);
  return {pm,d,A,B};
}
const varRel=(x,y,nm,suf)=>(isFinite(x)&&isFinite(y)&&y>0)?`<span class="${x>=y?'pos':'neg'}">${ic(x>=y?'up':'down','sm')} ${x>=y?'+':'−'}${num(Math.abs((x-y)/y)*100,1)}%${suf===false?'':' vs '+nm}</span>`:'';
// variação ± dos indicadores (mesmo período do mês anterior): { ent, suc, rh, ppp }
function compVar(cur,rows,flt){
  const {pm,A,B}=periodosComp(cur,rows,flt);
  if(!A.length||!B.length)return null;
  const a=calc(A),b=calc(B),nm=mname(pm).split(' ')[0].slice(0,3).toLowerCase();
  return {ent:varRel(a.ent,b.ent,nm),rh:varRel(a.rh,b.rh,nm),ppp:varRel(a.ppp,b.ppp,nm),
    suc:isFinite(a.suc)&&isFinite(b.suc)?`<span class="${a.suc>=b.suc?'pos':'neg'}">${ic(a.suc>=b.suc?'up':'down','sm')} ${a.suc>=b.suc?'+':'−'}${num(Math.abs(a.suc-b.suc)*100,2)} pp vs ${nm}</span>`:''};
}
const subKpi=(...p)=>p.filter(Boolean).join(' · ');
function dkCompMesHtml(cur,rows,flt,campo,cls){
  campo=campo||'ger';const {pm,d,A,B}=periodosComp(cur,rows,flt),nm=mname(pm).split(' ')[0],cn=mname(cur).split(' ')[0];
  if(!A.length||!B.length)return '';
  const a=calc(A),b=calc(B),liq=campo==='liq',v=x=>isNaN(x)?'—':brl(x);
  const L=[[liq?'Líquido por dia':'Ganho por dia',v(a[campo]/a.dias),v(b[campo]/b.dias),varRel(a[campo]/a.dias,b[campo]/b.dias,nm,false)]];
  if(!liq)L.push(['Dias com registro',String(a.dias),String(b.dias),'']);
  const tb=`<div class="tw"><table class="dt qz"><thead><tr><th class="l"></th><th class="r">${cap(cn)}</th><th class="r">${cap(nm)}</th><th class="r">Variação</th></tr></thead><tbody>${L.map(r=>`<tr><td class="l">${r[0]}</td><td class="r"><b>${r[1]}</b></td><td class="r">${r[2]}</td><td class="r">${r[3]}</td></tr>`).join('')}</tbody></table></div>`;
  return cls==='card'?`<div class="card"><b>Comparação com ${nm}</b><div class="mut" style="margin:2px 0 8px">Dias 1 a ${d} dos dois meses</div>${tb}</div>`
    :`<section class="pn"><header class="ph"><h3>Comparação com ${nm}</h3><span class="mut sm">Dias 1 a ${d} dos dois meses</span></header>${tb}</section>`;
}
// Dias não trabalhados em % do mês: uma linha por motorista ativo (gestor, maior % primeiro) ou só a própria (motorista)
function dkDiasNaoHtml(m,rows,equipe,cls){
  const D=docsMonth(m);let ids,datas;
  if(equipe){ids=[...new Set([...USERS.filter(u=>u.motorista&&u.ativo).map(u=>u.id),...D.map(x=>x[1])])];datas=id=>D.filter(x=>x[1]===id).map(x=>x[0])}
  else{ids=[eu.id];datas=()=>rows.map(r=>r[0])}
  const R=ids.map(id=>({id,nome:motNome(id),d:diasParados(datas(id),m)})).filter(x=>x.d).sort((a,b)=>b.d.pct-a.d.pct);
  if(!R.length)return '';
  const sub='Dias sem registro em % dos dias do mês'+(m===hoje().slice(0,7)?' até hoje':'');
  const li=R.map(x=>`<div style="margin-top:12px"><div class="row sp"><b>${equipe?esc(x.nome):x.d.parados+' de '+plu(x.d.total,'dia','dias')}</b><b>${pct(x.d.pct)}</b></div><div class="prog a" role="img" aria-label="${esc(x.nome)}: ${pct(x.d.pct)} dos dias sem registro"><i style="width:${(x.d.pct*100).toFixed(1)}%"></i></div>${equipe?`<div class="mut">${x.d.parados} de ${plu(x.d.total,'dia','dias')}</div>`:''}</div>`).join('');
  return cls==='card'?`<div class="card"><b>Dias não trabalhados</b><div class="mut">${sub}</div>${li}</div>`
    :`<section class="pn"><header class="ph"><h3>Dias não trabalhados</h3><span class="mut sm">${sub}</span></header>${li}</section>`;
}


/* ---------- Últimos 6 meses: ganho e taxa de sucesso de cada mês, lado a lado (o mês atual é parcial) ---------- */
const S6N=6;
const seisMeses=()=>{const c=hoje().slice(0,7),L=[];for(let i=S6N-1;i>=0;i--)L.push(dMes(c,-i));return L};
// carrega os meses que ainda não vieram (mecanismo dos meses antigos); erro de um mês não é repetido sozinho
function seisCarrega(){
  seisMeses().forEach(m=>{
    if(!precisaCarga(m)||mesCarregando.has(m)||mesErro[m])return;
    garantirMes(m).then(ch=>{if(ch&&['res','des','mot','emp'].includes(view))render()});
  });
}
// flt: null (tudo), {emp} ou {mot}; campo: 'ger' (bruto, gestor) ou 'liq' (líquido, motorista)
function seisDados(flt,campo){
  const cur=hoje().slice(0,7);
  return seisMeses().map(m=>{
    const rows=inMonth(m).map(([k,e])=>flt?visao(e,flt):e).filter(Boolean),c=calc(rows),n=c.ent+c.fal;
    return {m,v:+c[campo]||0,ent:c.ent,fal:c.fal,dias:c.dias,tx:n?c.ent/n:NaN,parcial:m===cur,vazio:!rows.length};
  });
}
const mesCurto=m=>new Date(+m.slice(0,4),+m.slice(5)-1,1).toLocaleDateString('pt-BR',{month:'short'}).replace('.','');
function seisMesesHtml(flt,campo,W=340,H=230,appMeta){
  const tit='Últimos 6 meses',nomeV=campo==='ger'?'Ganho bruto':'Líquido';
  seisCarrega();
  const ms=seisMeses(),cab=`<header class="ph"><h3>${tit}</h3><span class="mut sm">${nomeV} por mês e taxa de sucesso</span></header>`,env=h=>`<section class="pn s6">${cab}${h}</section>`;
  const err=ms.filter(m=>mesErro[m]);
  if(err.length)return env(`<div role="alert"><div class="mut" style="margin:4px 0 10px">Não foi possível carregar ${err.map(m=>esc(mname(m))).join(', ')}.</div><button type="button" class="p" data-retry6="1">Tentar de novo</button></div>`);
  if(ms.some(m=>mesCarregando.has(m)||precisaCarga(m)))return env(`<div class="sk" role="status" aria-busy="true" aria-label="Carregando os meses anteriores"><i></i><i></i><i></i><i></i></div>`);
  const D=seisDados(flt,campo),cp=W<500,fs=cp?10.5:12;
  if(appMeta!==undefined||!isDesk()){ // celular (motorista e gestor): mesmo desenho do app (colunas com o valor em cima e a taxa embaixo de cada mês)
    const rot=campo==='ger'?'bruto':'líquido',meta=+appMeta||0,mx=Math.max(1,...D.map(x=>x.v)),AL=100,kk=n=>Math.abs(n)>=1000?num(n/1000,1)+' mil':num(n,0),at=hoje().slice(0,7);
    const resumo=D.map(x=>x.vazio?`${cap(mname(x.m))}${x.parcial?' (parcial)':''}: sem registros`:`${cap(mname(x.m))}${x.parcial?' (parcial)':''}: ganho ${rot} ${brl(x.v)}, taxa de sucesso ${isFinite(x.tx)?pct(x.tx):'sem pacotes'}${meta>0&&isFinite(x.tx)?(x.tx*100>=meta?', na meta':', abaixo da meta'):''}`).join('. ');
    const cor=x=>!x.vazio&&isFinite(x.tx)&&meta>0?(x.tx*100>=meta?'pos':'neg'):'';
    return `<div class="card s6a"><b>Últimos 6 meses</b><div class="mut">Barras: ganho ${rot} do mês. Abaixo de cada mês: taxa de sucesso.</div><div role="img" aria-label="Últimos 6 meses. ${esc(resumo)}." class="s6g"><div class="s6b">${D.map(x=>`<div class="s6c"><span class="s6v">${x.vazio?'—':kk(x.v)}</span><i style="height:${x.vazio?0:Math.max(3,Math.max(0,x.v)/mx*AL)}px${x.parcial?';opacity:.55':''}"></i></div>`).join('')}</div><hr><div class="s6l">${D.map(x=>`<div class="s6c"><span class="${x.parcial?'cur':''}">${mesCurto(x.m)}/${x.m.slice(2,4)}</span>${x.parcial?'<small>parcial</small>':''}<b class="${cor(x)}">${!x.vazio&&isFinite(x.tx)?num(x.tx*100,1)+'%':'—'}</b></div>`).join('')}</div></div><div class="mut">${cap(mname(at))} é parcial: ainda está em andamento.${meta>0?` Taxa em verde = na meta (${num(meta,2)}%), em vermelho = abaixo.`:''}</div></div>`;
  }
  const mx0=Math.max(1,...D.map(x=>x.v)),pas=[50,100,200,250,500,1000,2000,2500,5000,10000,20000,50000].find(p=>mx0/p<=4)||100000,mx=Math.ceil(mx0/pas)*pas;
  const tv=D.map(x=>x.tx*100).filter(x=>!isNaN(x)),need=100-(tv.length?Math.min(...tv):80),R0=[20,40,60,80,100].find(r=>r>=need+2)||100,lo=100-R0;
  const L=cp?44:54,Rr=cp?40:50,T=18,B=cp?40:44,ph=H-T-B,pw=W-L-Rr,st=pw/D.length,ym=t=>T+ph-(t-lo)/R0*ph;
  const k=n=>n>=1000?num(n/1000,1)+' mil':num(n,0);
  let g='';for(let i=0;i<=4;i++){const y=T+ph-ph*i/4;g+=`<line x1="${L}" x2="${W-Rr}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" stroke="var(--bd)"/><text x="${L-10}" y="${(y+4).toFixed(1)}" text-anchor="end" font-size="${fs}" fill="var(--mut)">${k(mx*i/4)}</text><text x="${W-Rr+(cp?6:10)}" y="${(y+4).toFixed(1)}" font-size="${fs}" fill="var(--mut)">${num(lo+R0*i/4,0)}%</text>`}
  const pts=[],nm=x=>cap(mname(x.m))+(x.parcial?' (parcial)':'');
  const txt=x=>x.vazio?'sem registros':`${nomeV} ${brl(x.v)}, ${plu(x.ent,'pacote','pacotes')}, taxa de sucesso ${pct(x.tx)}`;
  const bars=D.map((x,i)=>{
    const h=x.v/mx*ph,cx=L+st*i+st/2,bw=Math.min(54,st-(cp?14:24)),y=T+ph-h;
    if(!isNaN(x.tx))pts.push({x:cx,y:ym(x.tx*100)});
    return(x.v>0?`<rect x="${(cx-bw/2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(2,h).toFixed(1)}" rx="6" fill="var(--acb)"${x.parcial?' fill-opacity=".45" stroke="var(--acb)" stroke-width="1.6" stroke-dasharray="4 3"':''}/><text x="${cx.toFixed(1)}" y="${Math.max(11,y-5).toFixed(1)}" text-anchor="middle" font-size="${fs-1}" font-weight="600" fill="var(--tx)" aria-hidden="true">${k(x.v)}</text>`:'')
      +`<text x="${cx.toFixed(1)}" y="${H-(cp?22:24)}" text-anchor="middle" font-size="${fs}" font-weight="${x.parcial?700:500}" fill="${x.parcial?'var(--tx)':'var(--mut)'}">${mesCurto(x.m)}</text><text x="${cx.toFixed(1)}" y="${H-(cp?8:9)}" text-anchor="middle" font-size="${fs-1.5}" fill="var(--mut)">${x.parcial?'parcial':x.m.slice(0,4)}</text>`
      +(x.vazio?'':`<rect class="evh" data-evt="${esc(nm(x))}" data-evv="${esc(brl(x.v)+' · '+plu(x.ent,'pacote','pacotes')+' · taxa '+pct(x.tx))}" x="${(L+st*i).toFixed(1)}" y="${T}" width="${st.toFixed(1)}" height="${ph}" fill="transparent" tabindex="0" role="button" aria-label="${esc(nm(x)+': '+txt(x))}"/>`);
  }).join('');
  const ln=pts.length>1?`<polyline points="${pts.map(q=>q.x.toFixed(1)+','+q.y.toFixed(1)).join(' ')}" fill="none" stroke="var(--tx)" stroke-width="2.2" stroke-linejoin="round"/>`:'';
  const dots=pts.map(q=>`<circle cx="${q.x.toFixed(1)}" cy="${q.y.toFixed(1)}" r="${cp?4:5}" fill="var(--card)" stroke="var(--tx)" stroke-width="2.4" pointer-events="none"/>`).join('');
  const alt=`${tit}: ${nomeV.toLowerCase()} e taxa de sucesso de ${nm(D[0])} a ${nm(D[D.length-1])}; o mês atual é parcial; toque numa barra para ver os valores`;
  const leg=`<div class="lgd"><span><i class="sw b"></i>${nomeV} (R$)</span><span><i class="sw l"></i>Taxa (%)</span></div>`;
  return `<section class="pn s6">${cab.replace('</header>',leg+'</header>')}<div class="evw"><svg class="dkc" role="group" aria-label="${esc(alt)}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${g}${bars}${ln}${dots}</svg><div class="evtip" role="status" hidden></div></div>
    <table class="sr"><caption>${tit}</caption><thead><tr><th scope="col">Mês</th><th scope="col">${nomeV}</th><th scope="col">Pacotes entregues</th><th scope="col">Taxa de sucesso</th></tr></thead><tbody>${D.map(x=>`<tr><th scope="row">${esc(nm(x))}</th><td>${x.vazio?'sem registros':brl(x.v)}</td><td>${x.vazio?'—':num(x.ent,0)}</td><td>${pct(x.tx)}</td></tr>`).join('')}</tbody></table></section>`;
}
document.addEventListener('click',ev=>{
  if(!ev.target.closest||!ev.target.closest('[data-retry6]'))return;
  seisMeses().forEach(m=>{delete mesErro[m]});render();
});

/* ---------- Alertas de queda de volume (gestor) ---------- */
// média de pacotes entregues por dia trabalhado: últimos 7 dias contra os 28 dias anteriores a eles
const VQ_TIP='Compara a média de pacotes entregues por dia trabalhado nos últimos 7 dias com a dos 28 dias anteriores. O aviso aparece quando a média cai 25% ou mais e há pelo menos 3 dias trabalhados em cada período.';
function volumeQueda(){
  const h=hoje(),dd=n=>{const d=new Date(h+'T12:00:00');d.setDate(d.getDate()-n);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
  const a0=dd(6),b0=dd(34),E0=(empresas()[0]||{}).id,S={mot:{},emp:{}};
  const soma=(t,id,k,ent,fal)=>{if(!(ent+fal>0))return;const o=(S[t][id]||(S[t][id]={j:{},b:{}}))[k>=a0?'j':'b'];o[k]=(o[k]||0)+ent};
  Object.keys(docs).forEach(k=>{if(k<b0||k>h)return;Object.entries(docs[k]).forEach(([m,e])=>{
    soma('mot',m,k,+e.ent||0,+e.fal||0);
    const pe={};rotasDe(e).forEach(r=>{const i=r.emp||E0,o=pe[i]||(pe[i]={ent:0,fal:0});o.ent+=+r.ent||0;o.fal+=+r.fal||0});
    Object.entries(pe).forEach(([i,o])=>soma('emp',i,k,o.ent,o.fal))})});
  const med=o=>{const d=Object.keys(o);return {n:d.length,m:d.length?d.reduce((t,k)=>t+o[k],0)/d.length:0}};
  const out=[];
  ['mot','emp'].forEach(t=>Object.keys(S[t]).forEach(id=>{
    if(t==='mot'&&!USERS.some(u=>u.id===id&&u.motorista&&u.ativo))return;
    const em=t==='emp'?(meta.empresas||[]).find(x=>x.id===id):null;if(t==='emp'&&!em)return;
    const j=med(S[t][id].j),b=med(S[t][id].b);
    if(j.n<3||b.n<3||!(b.m>0))return;
    const q=(b.m-j.m)/b.m;if(q<0.25)return;
    // só é queda se a semana inteira também rendeu menos (mesma regra de lib/alertas.js)
    const K=Object.keys(S[t][id].b),w=new Set(K.map(k=>Math.floor((Date.parse(dd(7))-Date.parse(k))/6048e5))).size;if(w<2||1-j.m*j.n/(b.m*b.n/w)<0.25)return;
    out.push({t,id,nome:t==='mot'?motNome(id):(em.nome||'Empresa'),q,j,b});
  }));
  return out.sort((x,y)=>y.q-x.q);
}
