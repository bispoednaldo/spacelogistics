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
function dkQuinzHtml(rows,m,metaSuc){
  const Q=[[],[]];rows.forEach(([k,e])=>Q[+k.slice(8)<=15?0:1].push([k,e]));
  const R=Q.map(L=>{const c=calc(L.map(r=>r[1])),dias=new Set(L.map(r=>r[0])).size;return {c,dias,mg:dias?c.ger/dias:NaN}});
  const dl=(a,b)=>(isNaN(a)||isNaN(b)||!b)?'—':(a>=b?'↑ ':'↓ ')+pf(Math.abs((a-b)/b*100))+'%';
  const rw=(t,f)=>`<tr><td class="l">${t}</td>${R.map(r=>`<td class="r">${f(r)}</td>`).join('')}</tr>`;
  const cl=R[1].dias&&R[0].dias?(R[1].mg>=R[0].mg?'pos':'neg'):'';
  return `<section class="pn"><header class="ph"><h3>Quinzenas do mês</h3></header><div class="tw"><table class="dt qz"><thead><tr><th class="l"></th><th class="r">1ª (dia 1 a 15)</th><th class="r">2ª (dia 16 em diante)</th></tr></thead><tbody>
    ${rw('Ganho bruto',r=>`<b>${brl(r.c.ger)}</b>`)}${rw('Pacotes entregues',r=>num(r.c.ent,0))}${rw('Taxa de sucesso',r=>r.c.ent+r.c.fal?`<span class="${metaSuc>0?(r.c.suc*100>=metaSuc?'pos':'neg'):''}">${pct(r.c.suc)}</span>${metaSuc>0?(r.c.suc*100>=metaSuc?'<small class="ab pos"> na meta</small>':'<small class="ab neg"> abaixo da meta</small>'):''}`:'—')}${rw('Dias com registro',r=>r.dias)}${rw('Ganho por dia',r=>r.dias?brl(r.mg):'—')}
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
    return `<tr><td class="l"><b>${esc(r.nome)}</b></td>${v.map((x,i)=>`<td class="r" data-l="${dbr(W[i][0])} a ${dbr(W[i][1])}">${isNaN(x)?'—':pct(x)}</td>`).join('')}<td class="r ${isNaN(d)?'':d>=0?'pos':'neg'}" data-l="Variação"><b>${isNaN(d)?'—':(d>=0?'↑ ':'↓ ')+num(Math.abs(d),2)+' pp'}</b></td></tr>`}).join('');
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
const varRel=(x,y,nm,suf)=>(isFinite(x)&&isFinite(y)&&y>0)?`<span class="${x>=y?'pos':'neg'}">${x>=y?'↑ +':'↓ −'}${num(Math.abs((x-y)/y)*100,1)}%${suf===false?'':' vs '+nm}</span>`:'';
// variação ± dos indicadores (mesmo período do mês anterior): { ent, suc, rh, ppp }
function compVar(cur,rows,flt){
  const {pm,A,B}=periodosComp(cur,rows,flt);
  if(!A.length||!B.length)return null;
  const a=calc(A),b=calc(B),nm=mname(pm).split(' ')[0].slice(0,3).toLowerCase();
  return {ent:varRel(a.ent,b.ent,nm),rh:varRel(a.rh,b.rh,nm),ppp:varRel(a.ppp,b.ppp,nm),
    suc:isFinite(a.suc)&&isFinite(b.suc)?`<span class="${a.suc>=b.suc?'pos':'neg'}">${a.suc>=b.suc?'↑ +':'↓ −'}${num(Math.abs(a.suc-b.suc)*100,2)} pp vs ${nm}</span>`:''};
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
  const li=R.map(x=>`<div style="margin-top:12px"><div class="row sp"><b>${equipe?esc(x.nome):x.d.parados+' de '+plu(x.d.total,'dia','dias')}</b><b>${pct(x.d.pct)}</b></div><div class="prog" role="img" aria-label="${esc(x.nome)}: ${pct(x.d.pct)} dos dias sem registro"><i style="width:${(x.d.pct*100).toFixed(1)}%"></i></div>${equipe?`<div class="mut">${x.d.parados} de ${plu(x.d.total,'dia','dias')}</div>`:''}</div>`).join('');
  return cls==='card'?`<div class="card"><b>Dias não trabalhados</b><div class="mut">${sub}</div>${li}</div>`
    :`<section class="pn"><header class="ph"><h3>Dias não trabalhados</h3><span class="mut sm">${sub}</span></header>${li}</section>`;
}
