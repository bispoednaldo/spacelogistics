/* ---------- relatórios (PDF A4 / Excel) ---------- */
let qzSel=(month===hoje().slice(0,7)&&+hoje().slice(8)>15)?'q2':'q1';
const nb=t=>String(t).replace(/ /g,' ').replace(/—/g,'-');
const pad2=n=>String(n).padStart(2,'0');
const rmsg=t=>{const m=$('#rmsg');if(m)m.textContent=t};
const sgn=(x,d,suf)=>isNaN(x)?'sem base':(x>=0?'+':'-')+pf(Math.abs(x)).replace(/,00$/,'')+suf;
// texto da variação; ascii=true evita caracteres que a fonte do PDF não tem
function compTxt(c,ascii){return 'vs '+c.rotulo+': ganho '+sgn(c.dG,0,'%')+', taxa '+sgn(c.dS,0,' pp')+', pacotes '+sgn(c.dE,0,'%')}
function relData(tipo,mes,sc){
  sc=sc||{t:'g'};
  const [y,m]=mes.split('-').map(Number), last=new Date(y,m,0).getDate();
  const a=tipo==='q2'?16:1, b=tipo==='q1'?15:last;
  let rows=Object.entries(entries).filter(([k])=>k.startsWith(mes)&&+k.slice(8,10)>=a&&+k.slice(8,10)<=b).sort((p,q)=>p[0]<q[0]?-1:1);
  const rowsAll=rows;   // dias inteiros: as despesas são por dia, não por empresa (igual ao app)
  if(sc.t!=='g'){const pred=sc.t==='m'?{mot:sc.id}:{emp:sc.id};rows=rows.map(([k,e])=>[k,visao(e,pred)]).filter(r=>r[1])}
  const dias=rows.map(([k,e])=>{const gan=+e.gan||0,bon=(+e.bon||0)+(+e.bex||0),dep=+e.dep||0;
    return {k,e,gan,bon,bauto:+e.bon||0,bman:+e.bex||0,dep,liq:gan-dep,ent:+e.ent||0,fal:+e.fal||0,par:+e.par||0,hr:+e.hr||0,ini:e.ini||'',fim:e.fim||'',un:e.un,nRot:nRotas(e)}});
  const s=calc(rows.map(r=>r[1])); s.bonus=dias.reduce((t,d)=>t+d.bon,0); s.fixo=rows.reduce((t,[k,e])=>t+rotasDe(e).reduce((a,r)=>a+(+r.fx||0),0),0); s.base=s.ger-s.bonus-s.fixo;
  const lst=rows.map(r=>r[1]);
  let emps=porEmpresa(lst,true);
  if(sc.t!=='g')emps=emps.filter(o=>o.rotas>0).map(o=>({...o,metaGanho:0,metaSuc:0}));
  const empShow=sc.t==='e'?false:sc.t==='g'?(emps.length>1||emps.some(o=>o.metaGanho||o.metaSuc)):emps.length>1;
  const mots=porMotorista(lst,true).filter(o=>o.rotas>0), motShow=sc.t==='g'&&mots.length>1;
  const escNome=sc.t==='m'?((mots[0]||{}).nome||''):sc.t==='e'?((emps[0]||{}).nome||''):'';
  let subL='',sub='';
  if(sc.t==='m'){const M=motoristas(),i=M.findIndex(x=>x.id===sc.id);subL='Motorista';sub=i>=0?infoMot(M[i],i):escNome}
  else if(sc.t==='e'){subL='Empresa';sub=escNome}
  else if(motoristas().length===1){const m=motoristas()[0];if((m.nome||'').trim()||m.veic||m.placa){subL='Motorista';sub=infoMot(m,0)}}
  const slug=t=>String(t).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,24);
  const cats={},itens=[];rows.forEach(([k,e])=>despDe(e).forEach(d=>{cats[d.cat]=(cats[d.cat]||0)+(+d.val||0)}));
  (sc.t==='e'&&!isG()?rowsAll:rows).forEach(([k,e])=>despDe(e).forEach(d=>itens.push({k,cat:d.cat,val:+d.val||0})));
  // comparação com o período anterior (quinzena anterior ou mês anterior), mesmo recorte de motorista/empresa
  let comp=null;
  if(!sc.noAnt){
    const pm=dMes(mes,-1),t2=tipo==='q1'?'q2':tipo==='q2'?'q1':'m',m2=tipo==='q2'?mes:pm;
    const A=relData(t2,m2,{...sc,noAnt:1});
    if(A.dias.length&&dias.length){
      const bruto0=sc.t==='e'||isG(),v=x=>bruto0?x.ger:x.liq,va=v(A.s),vn=v(s);
      comp={rotulo:(t2==='m'?'mês anterior':t2==='q1'?'1ª quinzena':'2ª quinzena de '+mname(m2).split(' ')[0]),
        dG:va>0?(vn-va)/va*100:NaN,dS:(isNaN(s.suc)||isNaN(A.s.suc))?NaN:(s.suc-A.s.suc)*100,dE:A.s.ent>0?(s.ent-A.s.ent)/A.s.ent*100:NaN}}}
  // colunas e tabelas do relatório (mesmo modelo do app)
  const M0=motoristas()[0].id,E0=empresas()[0].id,uniq=a=>[...new Set(a)];
  dias.forEach(d=>{const rr=rotasDe(d.e);d.motIds=uniq(rr.map(r=>r.mot||M0));d.empIds=uniq(rr.map(r=>r.emp||E0));
    d.motTxt=uniq(rr.map(r=>motNome(r.mot||M0,r))).join(', ')||'-';d.empTxt=uniq(rr.map(r=>empNome(r.emp||E0,r))).join(', ')||'-'});
  const diasDe=(ids,k)=>dias.filter(d=>d[k].includes(ids)).length;
  const comMot=isG()&&sc.t!=='m', comEmp=sc.t!=='e', B=sc.t==='e'||isG();
  const cab=['Data',...(comMot?['Motorista']:[]),...(comEmp?['Empresa']:[]),'Entregues','Insucessos','Horas','Ganho','Bônus',...(B?[]:['Despesas','Líquido'])];
  const tx=o=>(o.ent+o.fal)?o.ent/(o.ent+o.fal):NaN;
  const fd=k=>k.slice(8)+'/'+k.slice(5,7)+'/'+k.slice(0,4), n2=v=>pf(v);
  // gestor: uma linha por motorista em cada dia (igual ao app); os demais perfis, uma linha por dia
  // uma linha por motorista (gestor) e por empresa em cada dia, cada uma com os próprios valores; as despesas (por dia) ficam na primeira linha do dia
  const partes=dias.flatMap(d=>{
    const mots=comMot?d.motIds.slice().sort((p,q)=>motNome(p).localeCompare(motNome(q),'pt-BR')):[null];
    const out=[];
    mots.forEach(mid=>{
      const base=mid?visao(d.e,sc.t==='e'?{mot:mid,emp:sc.id}:{mot:mid}):d.e; if(!base)return;
      const emps=comEmp?uniq(rotasDe(base).map(r=>r.emp||E0)).sort((p,q)=>empNome(p).localeCompare(empNome(q),'pt-BR')):[null];
      emps.forEach(eid=>{const v=eid?visao(base,{emp:eid}):base; if(v)out.push({d,v,mt:comMot?motNome(mid,rotasDe(v)[0]):'',et:comEmp?empNome(eid,rotasDe(v)[0]):''})})});
    if(!out.length)out.push({d,v:d.e,mt:d.motTxt,et:d.empTxt});
    // despesas (por dia) entram na primeira linha do dia
    out.forEach((q,i)=>{const gan=+q.v.gan||0,bon=(+q.v.bon||0)+(+q.v.bex||0),dep=i===0?(+d.dep||0):0;
      q.x={k:d.k,e:q.v,gan,bon,bauto:+q.v.bon||0,bman:+q.v.bex||0,dep,liq:gan-dep,ent:+q.v.ent||0,fal:+q.v.fal||0,par:+q.v.par||0,hr:+q.v.hr||0,ini:q.v.ini||'',fim:q.v.fim||'',un:q.v.un,nRot:nRotas(q.v),motTxt:q.mt||d.motTxt,empTxt:q.et||d.empTxt,motIds:d.motIds,empIds:d.empIds,obs:d.obs}});
    return out});
  const diasX=partes.map(q=>q.x);
  const linhas=partes.map(({x,mt,et})=>[fd(x.k),...(comMot?[mt]:[]),...(comEmp?[et]:[]),num(x.ent,0),num(x.fal,0),x.hr?fmtH(x.hr):'-',n2(x.gan-x.bon),n2(x.bon),...(B?[]:[n2(x.dep),n2(x.liq)])]);
  const tabs=[{titulo:'Detalhamento diário',cab,linhas,esq:1+(comMot?1:0)+(comEmp?1:0),
    total:['Total · '+plu(s.dias,'dia','dias'),...(comMot?['']:[]),...(comEmp?['']:[]),num(s.ent,0),num(s.fal,0),s.hr?fmtH(s.hr):'-',n2(s.ger-s.bonus),n2(s.bonus),...(B?[]:[n2(s.dep),n2(s.liq)])]}];
  const desemp=(tit,rot,lista,key)=>lista.length?[{titulo:tit,cab:[rot,'Dias trabalhados','Entregues','Insucessos','Taxa','Ganho','Bônus'],esq:1,
    linhas:lista.slice().sort((p,q)=>q.ganho-p.ganho).map(o=>[nb(o.nome),num(diasDe(o.id,key),0),num(o.ent,0),num(o.fal,0),nb(pct(tx(o))),nb(brl(o.ganho-o.bon-o.bex)),nb(brl(o.bon+o.bex))])}]:[];
  if(sc.t==='e'&&isG())tabs.push(...desemp('Desempenho dos motoristas','Motorista',mots,'motIds'));
  if(sc.t==='e'&&!isG())tabs.push(...desemp('Desempenho por empresas','Empresa',emps,'empIds'));
  // status de pagamento da quinzena (só relatório de um motorista numa quinzena): Pago em dd/mm | A pagar (gestor) | A receber (motorista)
  const qn=tipo==='q1'?1:tipo==='q2'?2:0,status=(sc.t==='m'&&qn&&pagMesCoberto(mes)&&dias.length)?pagQz(sc.id,mes,qn,isG()):'';
  return {tabs,dias,diasX,s,rows,comp,emps,empShow,mots,motShow,sc,status,pago:/^Pago em \d/.test(status),bruto:sc.t==='e'||isG(),semDesp:isG(),sub,subL,escNome,tipo,cats:Object.entries(cats).sort((p,q)=>q[1]-p[1]),itens,
    titulo:tipo==='m'?'Relatório mensal':`Relatório quinzenal · ${tipo==='q1'?'1ª':'2ª'} quinzena`,
    periodo:`${pad2(a)}/${pad2(m)}/${y} a ${pad2(b)}/${pad2(m)}/${y}`,
    arquivo:`spacelogistics-${tipo==='m'?'mensal':'quinzenal-'+tipo.slice(1)}-${mes}${sc.t==='g'?'':'-'+(sc.t==='m'?'motorista':'empresa')+'-'+(slug(escNome)||'x')}`};
}
// símbolo da marca (versão negativa) para o cabeçalho dos PDFs
const FOGUETE_PDF='data:image/png;base64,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';
const LOGO_PDF='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAACgCAMAAAC8EZcfAAADAFBMVEVMaXH////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////+/v7///8LHzr/ah8Yx9jO0tidpbA8TGH+//8NITv////8/v+NlqMWKkPu8PIfMUoZx9j/civ/bycQIz7/+/n/9vFBUWaD4eomy9tB0d//bCL//v7/ayAkNk7r7e+TnKj/pXdSYHP/1L5odIW5v8c6SmAsPVTY2+DHy9KZ5u5O1OKS5e0fydkcyNn/gUEbLkf09Pb/sYr/7+f/28n/x6v/dTD/38/f4ubIztSKlKGyuMFbanu2vMVrd4f8/f3p6+207fLO8/b5+vtYZXgtzNyk6fBz3ujK8vbn+fv6/f44SV+9w8r/uJX/y7D/5tr/bSN7hpX/qHxGVWr/m2n/6d7/5NYZLEZyfo3/fTovQFg2R12e6O//lWDR1du0usPi5eits72Aipj2+Pmjq7VV1uNQXnHL0NXx+/zT9Pha2OTa9vl94Om8wslIV2zd9fjx8vQyQ1r/iUxfbH7/wKD/0LmFj5z/8+3Cx85jcIH/7OP/xKUnOFD//fve4OT/2MR0gI//jFL/+vebpK/f+PqXn6uQ5Oz3+frAxczF8fUhydq67vPj9vnc3uKqsbpUYnT/3cv/rIL/n26aoq3/hUbW2d6or7nm6OvP09hNXG96QS2G4utuPS/wZSA5z940zt3hYCJu3OcWIjlH0+DU8/aI4uvr+fv1/f5m2uXm9/nt+/z/roX/oXL/qn9aNzFj2eX/vJo1LDW0UyiU5e0kJzdNNDLVg12p6vBiOjDP0NXxiFSDRC2ZSypYNjL2+/zV8/bj6OtVY3Yb41e0AAAAQHRSTlMAKuG3Avf7MwH1QxFeUqKlOeQNFFwo0QscYQO8VpKqaiLqduho17m1lS1FzCSzHtlL8zUEF1vmek5NSXPy2r38jJHG4wAAAAlwSFlzAAAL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';
// indicadores do PDF em três blocos, um por linha e sempre nesta ordem: dinheiro, trabalho feito e médias (igual ao app)
function indRel(R){
  const s=R.s,v=x=>isNaN(x)?'-':brl(x),L=R.bruto?'Ganho total':'Líquido';
  return [
    [R.bruto?'De onde vem o ganho total':'De onde vem o líquido',[['Ganho sem bônus',brl(s.ger-s.bonus)],['Bônus',brl(s.bonus)],...(R.bruto?[]:[['Ganho total com bônus',brl(s.ger)],['Despesas',brl(s.dep)]])]],
    ['Trabalho no período',[['Dias trabalhados',num(s.dias,0)],['Horas trabalhadas',s.hr?fmtH(s.hr):'-'],['Pacotes entregues',num(s.ent,0)],['Insucessos',num(s.fal,0)]]],
    ['Médias',[['Pacotes por hora',isNaN(s.pph)?'-':num(s.pph,0)],['Ganho total por pacote',v(s.ppp)],[L+' por hora',v(s.rh)],[L+' por parada',v(s.rpar)]]]];
}
function pdfRel(R){
  const {jsPDF}=window.jspdf, doc=new jsPDF({unit:'mm',format:'a4'}), s=R.s;
  const AC=[22,80,224],DK=[11,31,58],GR=[86,98,122],CY=[24,199,216],OR=[255,106,31],LT=[242,245,250],UP=[10,107,48],DN=[179,38,30];
  const fit=(t,w)=>{t=nb(String(t));if(doc.getTextWidth(t)<=w)return t;while(t.length>1&&doc.getTextWidth(t+'...')>w)t=t.slice(0,-1);return t+'...'};
  const op=(v,f)=>{doc.saveGraphicsState();doc.setGState(new doc.GState({opacity:v}));f();doc.restoreGraphicsState()};
  // geometria idêntica à do PDF do app (595 px = 210 mm): margens de 10 mm, conteúdo de 190 mm
  const MX=10,W=190;
  doc.setFillColor(...DK);doc.rect(0,0,210,52,'F');
  op(.22,()=>{doc.setDrawColor(...CY);doc.setLineWidth(.35);doc.circle(180,-4,53,'S');doc.circle(180,-4,38,'S');doc.circle(180,-4,23,'S')});
  doc.addImage(LOGO_PDF,'PNG',MX,8,13.4,13.4);
  doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(11.5);doc.text('SPACE',MX+16.4,14.6,{charSpace:2.6});
  doc.setFontSize(6.4);doc.text('LOGISTICS',MX+16.4,19.6,{charSpace:2.2});
  doc.setFontSize(15.5);doc.text(R.titulo,MX,36.6);
  doc.setFont('helvetica','normal');doc.setFontSize(7.8);doc.setTextColor(197,208,228);
  doc.text(R.periodo+' · gerado em '+hojeBR(),MX,41.8);
  doc.setFillColor(...CY);doc.rect(MX,44.6,3.5,3.5,'F');for(let x=MX+5.2;x<MX+W-5.4;x+=2.1)doc.circle(x,46.35,.28,'F');
  doc.setFillColor(...OR);doc.circle(MX+W-2.1,46.35,2.1,'F');doc.setFillColor(...DK);doc.circle(MX+W-2.1,46.35,1,'F');
  let y=R.escNome?57:58.4;
  // relatório nominal: placa com o nome em destaque e ícone Bootstrap Icons "rocket-takeoff-fill" como marca d'água
  if(R.escNome){
    const ph=22.6;
    doc.setFillColor(...DK);doc.roundedRect(MX,y,W,ph,3,3,'F');
    op(.16,()=>doc.addImage(FOGUETE_PDF,'PNG',MX+W-22,y+3.1,16.4,16.4));
    doc.setFillColor(...OR);doc.roundedRect(MX,y,2.1,ph,1,1,'F');
    doc.setFont('helvetica','bold');doc.setFontSize(6.4);doc.setTextColor(...CY);doc.text(R.subL.toUpperCase(),MX+7.8,y+7,{charSpace:.9});
    doc.setFontSize(R.escNome.length>30?15:17);doc.setTextColor(255,255,255);doc.text(fit(R.escNome,150),MX+7.8,y+16.4);
    y+=ph+4.2;
  }
  // situação do pagamento: faixa própria acima dos valores, como no app
  if(R.status){const c=R.pago?[[227,245,234],[18,161,80],[10,92,46]]:[[255,248,230],[242,178,0],[122,88,0]];
    doc.setFillColor(...c[0]);doc.setDrawColor(...c[1]);doc.setLineWidth(.3);doc.roundedRect(MX,y,W,8.4,3,3,'FD');
    doc.setFont('helvetica','bold');doc.setFontSize(7.8);doc.setTextColor(...c[2]);doc.text(fit('Pagamento da quinzena: '+R.status,W-8),MX+4.2,y+5.5);y+=8.4+3.4}
  // bloco de ganho (azul) e bloco da taxa de sucesso
  const val=R.bruto?s.ger:s.liq, hh=37, bw1=103.2, x2=MX+bw1+4.2, w2=W-bw1-4.2;
  doc.setFillColor(...AC);doc.roundedRect(MX,y,bw1,hh,4.9,4.9,'F');
  doc.setFont('helvetica','normal');doc.setFontSize(7.8);doc.setTextColor(220,230,255);doc.text(R.bruto?'Ganho total com bônus':'Ganho líquido',MX+5.6,y+8.6);
  doc.setFont('helvetica','bold');doc.setFontSize(21);doc.setTextColor(255,255,255);doc.text(nb(brl(val)),MX+5.6,y+20);
  { const ok=R.comp&&!isNaN(R.comp.dG),up=ok&&R.comp.dG>=0,py=y+24.6,ph2=7.3;
    const t=ok?pf(Math.abs(R.comp.dG)).replace(/,00$/,'')+'% vs '+R.comp.rotulo:'Sem período anterior para comparar';
    doc.setFontSize(7.8);const pw=doc.getTextWidth(nb(t))+(ok?10.5:8);
    if(ok){doc.setFillColor(255,255,255);doc.roundedRect(MX+5.6,py,pw,ph2,3.65,3.65,'F');doc.setFillColor(...(up?UP:DN));
      if(up)doc.triangle(MX+9,py+4.8,MX+12,py+4.8,MX+10.5,py+2.2,'F');else doc.triangle(MX+9,py+2.4,MX+12,py+2.4,MX+10.5,py+5,'F');
      doc.setTextColor(...(up?UP:DN));doc.text(nb(t),MX+13.6,py+4.9)}
    else{doc.setDrawColor(220,230,255);doc.setLineWidth(.3);doc.roundedRect(MX+5.6,py,pw,ph2,3.65,3.65,'S');doc.setFont('helvetica','normal');doc.setTextColor(255,255,255);doc.text(nb(t),MX+9.6,py+4.9)}}
  doc.setFillColor(242,245,250);doc.setDrawColor(217,224,236);doc.setLineWidth(.3);doc.roundedRect(x2,y,w2,hh,4.9,4.9,'FD');
  doc.setFont('helvetica','normal');doc.setFontSize(7.8);doc.setTextColor(...GR);doc.text('Taxa de sucesso',x2+5.6,y+8.6);
  doc.setFont('helvetica','bold');doc.setFontSize(15.5);doc.setTextColor(...DK);doc.text(nb(pct(s.suc)),x2+5.6,y+17.4);
  { const bw=w2-11.2,by=y+22.2,f=isNaN(s.suc)?0:Math.max(0,Math.min(1,s.suc));doc.setFillColor(217,224,236);doc.roundedRect(x2+5.6,by,bw,2.8,1.4,1.4,'F');
    if(f>0){doc.setFillColor(...CY);doc.roundedRect(x2+5.6,by,Math.max(2.8,bw*f),2.8,1.4,1.4,'F');doc.setFillColor(255,255,255);doc.circle(x2+5.6+Math.max(1.4,bw*f),by+1.4,2.3,'F');doc.setFillColor(...OR);doc.circle(x2+5.6+Math.max(1.4,bw*f),by+1.4,1.9,'F')}}
  doc.setFont('helvetica','normal');doc.setFontSize(7.1);doc.setTextColor(...GR);doc.text(num(s.ent,0)+' entregues · '+num(s.fal,0)+' insucessos',x2+5.6,y+31.4);
  y+=hh+4.2;
  // indicadores
  indRel(R).forEach(([tit,its])=>{
    doc.setFont('helvetica','bold');doc.setFontSize(7.1);doc.setTextColor(...DK);doc.text(tit,MX,y+2.4);y+=4.4;
    const n=its.length,kw=(W-(n-1)*2.8)/n,kh=13;
    its.forEach(([l,v],i)=>{const x=MX+i*(kw+2.8);
      doc.setFillColor(...LT);doc.roundedRect(x,y,kw,kh,3.5,3.5,'F');doc.setFillColor(...CY);doc.roundedRect(x+1.8,y+2.6,1.05,kh-5.2,.5,.5,'F');
      doc.setFont('helvetica','normal');doc.setFontSize(6.4);doc.setTextColor(...GR);doc.text(fit(l,kw-6),x+4.9,y+5.2);
      doc.setFont('helvetica','bold');doc.setFontSize(9.2);doc.setTextColor(...DK);doc.text(fit(v,kw-6),x+4.9,y+10.2)});
    y+=kh+3.4});
  y-=1.3;
  // tabelas (as do modelo do app + resumos por empresa/motorista + despesas)
  const tabs=[...R.tabs];
  // como no app: só empresas com rotas no período e só quando há mais de uma
  const empsP=R.emps.filter(o=>o.rotas>0).sort((p,q)=>q.ganho-p.ganho);
  if(R.empShow&&empsP.length>1)tabs.push({titulo:'Por empresa',cab:['Empresa','Rotas','Entregues','Taxa','Ganho','Bônus'],esq:1,linhas:empsP.map(o=>[nb(o.nome),num(o.rotas,0),num(o.ent,0),nb(pct((o.ent+o.fal)?o.ent/(o.ent+o.fal):NaN)),nb(brl(o.ganho-o.bon-o.bex)),nb(brl(o.bon+o.bex))])});
  if(R.motShow)tabs.push({titulo:'Por motorista',cab:['Motorista','Rotas','Entregues','Taxa','Ganho','Bônus'],esq:1,linhas:R.mots.slice().sort((p,q)=>q.ganho-p.ganho).map(o=>[nb(o.nome),num(o.rotas,0),num(o.ent,0),nb(pct((o.ent+o.fal)?o.ent/(o.ent+o.fal):NaN)),nb(brl(o.ganho-o.bon-o.bex)),nb(brl(o.bon+o.bex))])});
  if(R.itens.length&&!R.semDesp){const tot=R.itens.reduce((t,d)=>t+d.val,0)||1;
    tabs.push({titulo:'Despesas',cab:['Data','Tipo','Valor','%'],esq:2,linhas:R.itens.map(d=>[d.k.slice(8)+'/'+d.k.slice(5,7)+'/'+d.k.slice(0,4),nb(d.cat),nb(brl(d.val)),pf(d.val/tot*100)+'%']),total:['Total','',nb(brl(R.itens.reduce((t,d)=>t+d.val,0))),'100,00%']})}
  const LIM=276.5, TOP=8, RH=7.9, HH=8.1, secT=(txt,yy)=>{doc.setFillColor(...CY);doc.roundedRect(MX,yy-2.8,3.2,3.2,.7,.7,'F');doc.setTextColor(...DK);doc.setFont('helvetica','bold');doc.setFontSize(8.9);doc.text(txt,MX+5.2,yy)};
  tabs.forEach(t=>{
    const W2=t.cab.map((c,i)=>i<t.esq?(c==='Data'?1.25:2.4):(/Ganho|Bônus|Líquido|Despesas|Valor/.test(c)?1.45:c==='Entregues'?1.25:c==='Horas'?1.35:c.length>9?1.4:1)), f=W/W2.reduce((a,b)=>a+b,0), cw=W2.map(w=>w*f);
    const row=(vals,yy,bold)=>{let x=MX;vals.forEach((v,i)=>{const l=i<t.esq,txt=bold&&i===0?String(v):fit(v,cw[i]-4.2);doc.text(txt,l?x+2.1:x+cw[i]-2.1,yy,{align:l?'left':'right'});x+=cw[i]})};
    const head=()=>{doc.setFillColor(...DK);doc.rect(MX,y,W,HH,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(6.7);row(t.cab,y+HH/2+1.1,true);y+=HH};
    // tabelas curtas ficam inteiras na mesma página; as longas só precisam do título, do cabeçalho e de duas linhas
    const need=5.6+6.5+(t.linhas.length<=8?HH+t.linhas.length*RH+(t.total?RH+.5:0):HH+RH*2);
    if(y+need>LIM){doc.addPage();y=TOP-5.6}
    y+=5.6;secT(t.titulo,y+3.4);y+=6.5;head();
    doc.setFont('helvetica','normal');doc.setFontSize(7.1);
    t.linhas.forEach((l,i)=>{
      // textos longos das colunas à esquerda quebram em até 2 linhas, em vez de cortar
      const cells=l.map((v,j)=>{if(j>=t.esq)return [fit(v,cw[j]-4.2)];const ls=doc.splitTextToSize(nb(String(v)),cw[j]-4.2);return ls.length>2?[ls[0],fit(ls.slice(1).join(' '),cw[j]-4.2)]:ls.length?ls:['']});
      const nl=Math.max(...cells.map(c=>c.length)),rh=nl>1?RH+3.6:RH;
      if(y+rh+(t.total&&i===t.linhas.length-1?RH+.5:0)>LIM){doc.addPage();y=TOP;head();doc.setFont('helvetica','normal');doc.setFontSize(7.1)}
      if(i%2){doc.setFillColor(...LT);doc.rect(MX,y,W,rh,'F')}
      doc.setDrawColor(227,233,243);doc.setLineWidth(.2);doc.line(MX,y+rh,MX+W,y+rh);
      doc.setTextColor(...DK);let x=MX;
      cells.forEach((c,j)=>{const lf=j<t.esq,off=nl>1&&c.length===1?1.8:0;c.forEach((ln,q)=>doc.text(ln,lf?x+2.1:x+cw[j]-2.1,y+RH/2+1.15+off+q*3.6,{align:lf?'left':'right'}));x+=cw[j]});
      y+=rh});
    if(t.total){
      if(y+RH+.5>LIM){doc.addPage();y=TOP;head()}
      doc.setFillColor(255,255,255);doc.rect(MX,y,W,RH+.5,'F');doc.setDrawColor(...DK);doc.setLineWidth(.7);doc.line(MX,y,MX+W,y);
      doc.setFont('helvetica','bold');doc.setFontSize(7.1);doc.setTextColor(...DK);row(t.total,y+RH/2+1.6,true);y+=RH+.5}
    });
  const nota=R.semDesp?'Ganho = pacotes x valor + valor fixo, sem o bônus. Ganho total = ganho + bônus.':R.bruto?'Ganho = pacotes x valor + valor fixo, sem o bônus. Ganho total = ganho + bônus. No relatório por empresa as despesas não entram, porque são lançadas por dia.':'Ganho = pacotes x valor + valor fixo, sem o bônus. Líquido = ganho + bônus - despesas.';
  doc.setFont('helvetica','normal');doc.setFontSize(6.4);const nt=doc.splitTextToSize(nb(nota),W);
  y+=2.8+2.2;
  if(y+nt.length*3>LIM){doc.addPage();y=TOP+2}
  doc.setTextColor(...GR);doc.text(nt,MX,y);
  // rodapé: faixa azul fixa no fim de todas as páginas (sem numeração, como no app)
  const np=doc.getNumberOfPages();for(let p=1;p<=np;p++){doc.setPage(p);
    doc.setFillColor(...DK);doc.rect(0,280.1,210,16.9,'F');doc.setFillColor(...OR);doc.circle(MX+2.1,288.5,2.1,'F');doc.setFillColor(...DK);doc.circle(MX+2.1,288.5,1,'F');
    doc.setFontSize(7.4);doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.text('Cada entrega, uma missão cumprida.',MX+7.5,287.6);
    doc.setFont('helvetica','normal');doc.setFontSize(6);doc.setTextColor(197,208,228);doc.text('Space Logistics · valores em reais (R$)',MX+7.5,291.3)}
  return doc.output('arraybuffer');
}
function xlsRel(R){
  const X=window.XLSX, s=R.s, CUR='"R$" #,##0.00', DUR='[h]"h"mm"min"', dur=h=>Math.round((+h||0)*60)/1440, wb=X.utils.book_new();
  const fz=(ws,c,z,r0,r1)=>{for(let r=r0;r<=r1;r++){const c0=ws[X.utils.encode_cell({r,c})];if(c0&&c0.t==='n')c0.z=z}};
  // Resumo
  const B=R.bruto, it=[B?['Ganho total com bônus',s.ger,CUR]:['Ganho líquido',s.liq,CUR],B?['Rotas',s.rotas,'0']:['Ganho total com bônus',s.ger,CUR],['Ganho sem bônus',s.ger-s.bonus,CUR],['Ganho dos pacotes',s.base,CUR],...(s.fixo?[['Valores fixos (por rota)',s.fixo,CUR]]:[]),['Bônus',s.bonus,CUR],...(R.diasX.some(d=>d.bman)?[['Bônus automático',R.diasX.reduce((t,d)=>t+d.bauto,0),CUR],['Bônus manual',R.diasX.reduce((t,d)=>t+d.bman,0),CUR]]:[]),...(R.semDesp?[]:[B?['Despesas','não atribuídas a empresas',null]:['Despesas',s.dep,CUR]]),
    ['Pacotes entregues',s.ent,'0'],['Insucessos',s.fal,'0'],['Taxa de sucesso',isNaN(s.suc)?null:s.suc,'0.00%'],['Dias trabalhados',s.dias,'0'],['Horas trabalhadas',dur(s.hr),DUR],['Paradas',s.par,'0'],
    ['Ganho total por pacote',isNaN(s.ppp)?null:s.ppp,CUR],[(B?'Ganho total':'Líquido')+' por hora',isNaN(s.rh)?null:s.rh,CUR],[(B?'Ganho total':'Líquido')+' por parada',isNaN(s.rpar)?null:s.rpar,CUR],['Pacotes por hora',isNaN(s.pph)?null:Math.round(s.pph),'0'],[(B?'Ganho total':'Líquido')+' médio por dia',s.dias?s.liq/s.dias:null,CUR]];
  if(R.comp){it.push(['Ganho vs '+R.comp.rotulo+' (%)',isNaN(R.comp.dG)?null:R.comp.dG/100,'0.00%'],['Taxa vs '+R.comp.rotulo+' (pontos)',isNaN(R.comp.dS)?null:R.comp.dS,'0.00'],['Pacotes vs '+R.comp.rotulo+' (%)',isNaN(R.comp.dE)?null:R.comp.dE/100,'0.00%'])}
  const off=R.sub?1:0;
  const a1=[[R.titulo+(R.escNome?' - '+R.escNome:'')],['Período',R.periodo],['Gerado em',hojeBR()],...(R.sub?[[R.subL,R.sub]]:[]),[],['Indicador','Valor'],...it.map(x=>[x[0],x[1]])];
  const catStart=a1.length+1;
  if(!R.semDesp){a1.push([],['Despesas por categoria','Valor','%']);R.cats.forEach(([c,v])=>a1.push([c,v,s.dep?v/s.dep:null]))}
  let eh=-1;
  const temMeta=isG()&&R.emps.some(o=>+o.metaGanho>0);   // a meta de ganhos só é visível ao gestor
  if(R.empShow){a1.push([]);eh=a1.length;a1.push(['Por empresa','Rotas','Entregues','Insucessos','Taxa de sucesso','Ganho dos pacotes','Valores fixos','Bônus automático','Bônus manual','Ganho total',...(temMeta?['Meta mensal',R.tipo==='m'?'% da meta':'% da meta mensal']:[])]);
    R.emps.forEach(o=>{const m=+o.metaGanho>0;a1.push([o.nome,o.rotas,o.ent,o.fal,(o.ent+o.fal)?o.ent/(o.ent+o.fal):null,o.base,o.fx,o.bon,o.bex,o.ganho,...(temMeta?[m?o.metaGanho:null,m?o.ganho/o.metaGanho:null]:[])])})}
  let mh=-1;
  if(R.motShow){a1.push([]);mh=a1.length;a1.push(R.semDesp?['Por motorista','Rotas','Entregues','Insucessos','Taxa de sucesso','Ganho','Bônus']:['Por motorista','Rotas','Entregues','Insucessos','Taxa de sucesso','Ganho','Bônus','Despesas','Ganho líquido']);
    R.mots.forEach(o=>a1.push(R.semDesp?[o.nome,o.rotas,o.ent,o.fal,(o.ent+o.fal)?o.ent/(o.ent+o.fal):null,o.ganho-o.bon-o.bex,o.bon+o.bex]:[o.nome,o.rotas,o.ent,o.fal,(o.ent+o.fal)?o.ent/(o.ent+o.fal):null,o.ganho-o.bon-o.bex,o.bon+o.bex,o.dep,o.liq]))}
  const w1=X.utils.aoa_to_sheet(a1);
  if(mh>=0){const a=mh+1,b=mh+R.mots.length;[[1,'0'],[2,'0'],[3,'0'],[4,'0.00%'],[5,CUR],[6,CUR],[7,CUR],[8,CUR]].forEach(([c,z])=>fz(w1,c,z,a,b))}
  it.forEach((x,i)=>{const c0=w1[X.utils.encode_cell({r:5+off+i,c:1})];if(c0&&c0.t==='n')c0.z=x[2]});
  fz(w1,1,CUR,catStart+1,catStart+R.cats.length);fz(w1,2,'0.00%',catStart+1,catStart+R.cats.length);
  if(eh>=0){const a=eh+1,b=eh+R.emps.length;[[1,'0'],[2,'0'],[3,'0'],[4,'0.00%'],[5,CUR],[6,CUR],[7,CUR],[8,CUR],[9,CUR],[10,CUR],[11,'0.00%']].forEach(([c,z])=>fz(w1,c,z,a,b))}
  w1['!cols']=[30,20,12,12,14,16,14,16,14,14,14,10].map(wch=>({wch}));
  X.utils.book_append_sheet(wb,w1,'Resumo');
  // Dias
  const H=['Data','Dia','Início','Término','Horas','Pacotes entregues','Insucessos','Taxa de sucesso','Valor por pacote','Ganho','Bônus',null,B?'Despesas (não atribuídas)':'Despesas',B?'Líquido (= bruto)':'Líquido','Paradas','Rotas','Observações'];
  // a posição 11 ficou vaga: automático e manual viraram uma coluna só. Gestor: também sem despesas e líquido (12 e 13)
  const keepI=R.semDesp?[0,1,2,3,4,5,6,7,8,9,10,14,15,16]:[0,1,2,3,4,5,6,7,8,9,10,12,13,14,15,16],pick=row=>keepI.map(i=>row[i]);
  // Motorista e Empresa logo após a Data (igual ao PDF e ao app); as colunas seguintes deslocam xc posições
  const xm=isG()&&R.sc.t!=='m', xe=R.sc.t!=='e', xc=(xm?1:0)+(xe?1:0), cl=i=>X.utils.encode_col(i+xc);
  const A=[];A.push(pick(H));
  R.diasX.forEach((d,i)=>{const r=i+2;A.push(pick([d.k.slice(8)+'/'+d.k.slice(5,7)+'/'+d.k.slice(0,4),DIAS[new Date(d.k+'T12:00:00').getDay()],d.ini||'',d.fim||'',dur(d.hr),d.ent,d.fal,(d.ent+d.fal)?{t:'n',f:`${cl(5)}${r}/(${cl(5)}${r}+${cl(6)}${r})`,v:d.ent/(d.ent+d.fal)}:null,d.un==null?null:+d.un,d.gan-d.bon,d.bon,null,d.dep,{t:'n',f:`${cl(9)}${r}+${cl(10)}${r}-${cl(11)}${r}`,v:d.liq},d.par,d.nRot,d.obs]))});
  const n=R.diasX.length, T=n+2, vtot=[0,0,0,0,dur(s.hr),s.ent,s.fal,0,0,s.ger-s.bonus,s.bonus,0,s.dep,s.liq,s.par,s.rotas];
  const tot=keepI.map((ci,j)=>ci===0?'Total':(ci<4||ci>15||ci===8)?null:ci===7?(s.tot?{t:'n',f:`${cl(5)}${T}/(${cl(5)}${T}+${cl(6)}${T})`,v:s.suc}:null):{t:'n',f:`SUM(${cl(j)}2:${cl(j)}${n+1})`,v:vtot[ci]});
  A.push(tot);
  // Motorista e Empresa por dia (ao final, para não deslocar as fórmulas)
  if(xc){A[0].splice(1,0,...(xm?['Motorista']:[]),...(xe?['Empresa']:[]));R.diasX.forEach((d,i)=>A[i+1].splice(1,0,...(xm?[d.motTxt]:[]),...(xe?[d.empTxt]:[])));A[A.length-1].splice(1,0,...Array(xc).fill(null))}
  const w2=X.utils.aoa_to_sheet(A);
  const fm=R.semDesp?{4:DUR,5:'0',6:'0',7:'0.00%',8:CUR,9:CUR,10:CUR,11:'0.0',12:'0'}:{4:DUR,5:'0',6:'0',7:'0.00%',8:CUR,9:CUR,10:CUR,11:CUR,12:CUR,13:'0.0',14:'0'};
  Object.entries(fm).forEach(([c,z])=>fz(w2,+c+xc,z,1,n+1));
  {const wc=pick([12,6,8,9,12,12,11,12,13,13,14,12,12,13,8,7,30]);wc.splice(1,0,...(xm?[26]:[]),...(xe?[26]:[]));w2['!cols']=wc.map(wch=>({wch}))}
  w2['!autofilter']={ref:X.utils.encode_range({s:{r:0,c:0},e:{r:n,c:keepI.length-1+xc}})};
  X.utils.book_append_sheet(wb,w2,'Dias');
  { const dt=R.tabs.find(t=>/^Desempenho/.test(t.titulo));
    if(dt){const lst=R.sc.t==='e'&&isG()?R.mots:R.emps,key=isG()?'motIds':'empIds';
      const rows=lst.map(o=>[o.nome,R.dias.filter(d=>d[key].includes(o.id)).length,o.ent,o.fal,(o.ent+o.fal)?o.ent/(o.ent+o.fal):null,o.ganho-o.bon-o.bex,o.bon+o.bex]);
      const wd=X.utils.aoa_to_sheet([dt.cab,...rows]);[[1,'0'],[2,'0'],[3,'0'],[4,'0.00%'],[5,CUR],[6,CUR]].forEach(([c,z])=>fz(wd,c,z,1,rows.length));
      wd['!cols']=[28,16,12,12,10,14,14].map(wch=>({wch}));X.utils.book_append_sheet(wb,wd,isG()?'Desempenho motoristas':'Desempenho empresas')}}
  // Rotas
  const RT=[['Data','Dia','Rota','Início','Término','Horas','Pacotes entregues','Insucessos','Taxa de sucesso','Valor por pacote','Ganho dos pacotes','Valor fixo','Paradas','Empresa','Motorista']];
  R.dias.forEach(d=>{rotasDe(d.e).forEach((r,i)=>{const q=RT.length+1,ent=+r.ent||0,fal=+r.fal||0;
    RT.push([d.k.slice(8)+'/'+d.k.slice(5,7)+'/'+d.k.slice(0,4),DIAS[new Date(d.k+'T12:00:00').getDay()],nomeRota(r,i),r.ini||'',r.fim||'',dur(rotaHoras(r)),ent,fal,(ent+fal)?{t:'n',f:`G${q}/(G${q}+H${q})`,v:ent/(ent+fal)}:null,r.un==null||r.un===''?null:+r.un,{t:'n',f:`G${q}*J${q}`,v:ent*(+r.un||0)},+r.fx||0,+r.par||0,empNome(r.emp||empresas()[0].id,r),motNome(r.mot||motoristas()[0].id,r)])})});
  const nr=RT.length-1, TR=nr+2, sm=(c,v)=>({t:'n',f:`SUM(${c}2:${c}${nr+1})`,v});
  const rs=k=>R.dias.reduce((t,d)=>t+rotasDe(d.e).reduce((a,r)=>a+(+r[k]||0),0),0);
  if(nr)RT.push(['Total',null,null,null,null,sm('F',R.dias.reduce((t,d)=>t+rotasDe(d.e).reduce((a,r)=>a+dur(rotaHoras(r)),0),0)),sm('G',rs('ent')),sm('H',rs('fal')),(rs('ent')+rs('fal'))?{t:'n',f:`G${TR}/(G${TR}+H${TR})`,v:rs('ent')/(rs('ent')+rs('fal'))}:null,null,sm('K',R.dias.reduce((t,d)=>t+rotasDe(d.e).reduce((a,r)=>a+(+r.ent||0)*(+r.un||0),0),0)),sm('L',rs('fx')),sm('M',rs('par')),null,null]);
  const w4=X.utils.aoa_to_sheet(RT);if(nr)w4['!autofilter']={ref:`A1:O${nr+1}`};
  [[5,DUR],[6,'0'],[7,'0'],[8,'0.00%'],[9,CUR],[10,CUR],[11,CUR],[12,'0.0']].forEach(([c,z])=>fz(w4,c,z,1,RT.length-1));
  w4['!cols']=[12,6,20,8,9,12,12,11,12,13,14,12,8,18,18].map(wch=>({wch}));
  X.utils.book_append_sheet(wb,w4,'Rotas');
  // Despesas (só no relatório do próprio motorista)
  if(!R.semDesp){
  const D=[['Data','Tipo','Valor','%']], tt=R.itens.reduce((t,d)=>t+d.val,0);
  R.itens.forEach((d,i)=>D.push([d.k.slice(8)+'/'+d.k.slice(5,7)+'/'+d.k.slice(0,4),d.cat,d.val,{t:'n',f:`IF(C$${R.itens.length+2}=0,0,C${i+2}/C$${R.itens.length+2})`,v:tt?d.val/tt:0}]));
  const m=R.itens.length; if(m)D.push(['Total','',{t:'n',f:`SUM(C2:C${m+1})`,v:tt},{t:'n',f:`SUM(D2:D${m+1})`,v:tt?1:0}]);
  const w3=X.utils.aoa_to_sheet(D);fz(w3,2,CUR,1,m+1);fz(w3,3,'0.00%',1,m+1);w3['!cols']=[{wch:12},{wch:28},{wch:14},{wch:10}];
  if(m)w3['!autofilter']={ref:`A1:D${m+1}`};
  X.utils.book_append_sheet(wb,w3,'Despesas');
  }
  return X.write(wb,{bookType:'xlsx',type:'array'});
}
async function salvar(nome,data,msgf=rmsg){
  try{
    const mime=nome.endsWith('.csv')?'text/csv;charset=utf-8':nome.endsWith('.pdf')?'application/pdf':nome.endsWith('.json')?'application/json':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const u=URL.createObjectURL(new Blob([data],{type:mime}));
    const a=document.createElement('a');a.href=u;a.download=nome;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(u),30000);
    msgf('Arquivo gerado: '+nome+'. Procure na pasta Downloads do aparelho.');return true;
  }catch(e){msgf('Não foi possível baixar o arquivo neste navegador. Tente no Chrome ou use "Copiar dados para planilha".')}
}
// copiar para a área de transferência com plano B: se o navegador recusar, mostra o texto selecionado (e oferece baixar o arquivo)
async function copiarTexto(txt,nomeArq,msgf,ok){
  let feito=false;
  try{await navigator.clipboard.writeText(txt);feito=true}catch(e){
    try{const t=document.createElement('textarea');t.value=txt;t.setAttribute('readonly','');t.style.cssText='position:fixed;top:0;left:0;opacity:0';document.body.append(t);t.select();feito=!!document.execCommand('copy');t.remove()}catch(e2){}
  }
  document.querySelectorAll('.cpfb').forEach(x=>x.remove());
  if(feito){msgf(ok);return true}
  msgf('Não foi possível copiar automaticamente. Copie o texto abaixo (já está selecionado) ou baixe o arquivo.');
  const alvo=msgf===rmsg?$('#rmsg'):[...document.querySelectorAll('.cmsg')].find(x=>x.offsetParent);
  const box=document.createElement('div');box.className='cpfb';
  const ta=document.createElement('textarea');ta.readOnly=true;ta.value=txt;ta.rows=6;ta.setAttribute('aria-label','Texto para copiar');ta.style.cssText='width:100%;font:12px/1.4 var(--mono,monospace);margin-top:8px';
  const bt=document.createElement('button');bt.type='button';bt.className='g';bt.textContent='Baixar arquivo '+nomeArq.slice(nomeArq.lastIndexOf('.'));bt.onclick=()=>salvar(nomeArq,nomeArq.endsWith('.csv')?'\ufeff'+txt.replace(/\t/g,';'):txt,msgf);
  box.append(ta,bt);(alvo||$('#rmsg')||document.body).after(box);
  try{ta.focus();ta.select()}catch(e){}
  return false;
}
async function copiarDados(R){
  const f=n=>(Math.round(n*100)/100).toFixed(2).replace('.',',');
  const sd=R.semDesp,cut=a=>sd?a.filter((_,i)=>i!==11&&i!==12):a;
  const L=[cut(['Data','Dia','Início','Término','Horas (decimal)','Entregues','Insucessos','Taxa de sucesso','Valor por pacote','Ganho','Bônus','Despesas','Líquido','Paradas','Rotas']).join('\t')];
  R.dias.forEach(d=>L.push(cut([d.k.slice(8)+'/'+d.k.slice(5,7)+'/'+d.k.slice(0,4),DIAS[new Date(d.k+'T12:00:00').getDay()],d.ini,d.fim,f(d.hr),d.ent,d.fal,(d.ent+d.fal)?f(d.ent/(d.ent+d.fal)*100)+'%':'',d.un==null?'':f(+d.un),f(d.gan-d.bon),f(d.bon),f(d.dep),f(d.liq),f(d.par),d.nRot]).join('\t')));
  await copiarTexto(L.join('\n'),R.arquivo+'.csv',rmsg,'Dados copiados. Cole numa planilha (Google Planilhas ou Excel).');
}
// PDF e Excel são pesados (≈1,3 MB): só são baixados na primeira exportação (e ficam em cache para uso offline)
const LIBS={pdf:['lib/jspdf.umd.min.js',()=>window.jspdf],xls:['lib/xlsx.full.min.js',()=>window.XLSX]},libP={};
function carregarLib(k){
  const [src,ok]=LIBS[k];if(ok())return Promise.resolve(true);
  return libP[k]||(libP[k]=new Promise(res=>{const s=document.createElement('script');s.src=src;s.onload=()=>res(!!ok());s.onerror=()=>{delete libP[k];res(false)};document.head.append(s)}));
}
async function exportar(kind){
  await garantirMes(relMonth);await garantirMes(dMes(relMonth,-1));
  const R=relData(relTipo==='m'?'m':qzSel,relMonth,{t:relEsc,id:relWho});
  if(!R.dias.length){rmsg('Sem registros neste período.');return}
  if(kind==='tsv'){copiarDados(R);return}
  try{
    if(kind==='pdf'){rmsg('Preparando o PDF…');if(!await carregarLib('pdf')){rmsg('A biblioteca de PDF não carregou. Verifique a conexão e tente de novo.');return}salvar(R.arquivo+'.pdf',pdfRel(R))}
    else{rmsg('Preparando o Excel…');if(!await carregarLib('xls')){rmsg('A biblioteca de Excel não carregou. Verifique a conexão e tente de novo.');return}salvar(R.arquivo+'.xlsx',xlsRel(R))}
  }catch(e){rmsg('Erro ao gerar o relatório.')}
}

/* ---------- backup (gestor) ---------- */
const bmsg=cmsg;
$('#bk_copy').onclick=async()=>{let b;try{b=await api('GET','/backup')}catch(e){bmsg(errMsg(e));return}await copiarTexto(JSON.stringify(b),'backup-spacelogistics-'+hoje()+'.json',bmsg,'Backup copiado. Cole em um lugar seguro.')};
$('#bk_dl').onclick=async()=>{try{const b=await api('GET','/backup');salvar('backup-spacelogistics-'+hoje()+'.json',JSON.stringify(b),bmsg)}catch(e){bmsg(errMsg(e))}};
async function importar(txt){
  let o,nota='';try{o=JSON.parse(txt)}catch(e){bmsg('Backup inválido.');return}
  try{
    let r;
    if(o&&o.v===3)r=await api('POST','/backup',o);
    else if(o&&o.e&&typeof o.e==='object'){
      const mot=$('#bk_mot').value;if(!mot){bmsg('Este é um backup da versão antiga. Escolha o motorista que receberá os registros.');return}
      r=await api('POST','/backup',{modo:'v2',motorista:mot,e:o.e,m:o.m});
      // despesas não vão ao servidor: se o motorista escolhido é quem está usando este aparelho, guardam-se aqui
      const src={};Object.entries(o.e).forEach(([k,v])=>{const L=despDe(v||{});if(L.length)src[k]=L});
      const lim=limparDesp(src);
      if(lim.n&&eu.motorista&&mot===eu.id){Object.assign(DESPL,lim.out);gravDesp();nota=' '+lim.n+(lim.n===1?' dia com despesas ficou':' dias com despesas ficaram')+' só neste aparelho'+(modoP?'.':' (veja em Conta › Modo de uso › Motorista).')}
      else if(lim.n)nota=' As despesas do backup não foram importadas: ficam só no aparelho de cada motorista.';
    }else{bmsg('Backup inválido.');return}
    await carregar(true);$('#bk_txt').value='';openCfg();
    bmsg((r.dias||0)+((r.dias||0)===1?' dia importado.':' dias importados.')+(r.empresas?' '+r.empresas+(r.empresas===1?' empresa importada.':' empresas importadas.'):'')+(r.ignorados?' '+r.ignorados+(r.ignorados===1?' ignorado.':' ignorados.'):'')+nota);
  }catch(e){bmsg(errMsg(e))}
}
$('#bk_imp').onclick=()=>{const t=$('#bk_txt').value.trim();if(t){if(confirm('Importar o backup? Dias com a mesma data e motorista serão substituídos.'))importar(t)}else bmsg('Cole o backup na caixa acima, ou escolha o arquivo.')};
$('#bk_file').onchange=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>{if(confirm('Importar o backup? Dias com a mesma data e motorista serão substituídos.'))importar(String(r.result))};r.readAsText(f);e.target.value=''};

const TEMAK='entregas_tema';
const temaAtual=()=>{try{const t=localStorage.getItem(TEMAK);return t==='claro'||t==='escuro'?t:'auto'}catch(e){return 'auto'}};
function setTema(v){
  try{if(v==='auto')localStorage.removeItem(TEMAK);else localStorage.setItem(TEMAK,v)}catch(e){}
  if(v==='claro'||v==='escuro')document.documentElement.setAttribute('data-tema',v);else document.documentElement.removeAttribute('data-tema');
}
function limparDesp(d){
  const out={};let n=0;
  Object.entries(d||{}).forEach(([k,L])=>{
    if(!/^\d{4}-\d{2}-\d{2}$/.test(k)||!Array.isArray(L))return;
    const l=L.slice(0,60).map(x=>({cat:CATS.includes(x&&x.cat)?x.cat:'Outros',val:Math.min(1e6,+(x&&x.val)||0)})).filter(x=>x.val>0);
    if(l.length){out[k]=l;n++}
  });
  return {out,n};
}
function setModo(v){
  try{if(v==='motorista')localStorage.setItem(MODOK,'motorista');else localStorage.removeItem(MODOK)}catch(e){}
  if(!ultBoot)return;
  resEmp='';aplicarBoot(ultBoot);view='conta';setSt();render();
}
function cardDesp(){
  const c=mk$('div',null,'card'),ks=Object.keys(DESPL),tot=ks.reduce((t,k)=>t+DESPL[k].reduce((a,d)=>a+(+d.val||0),0),0);
  c.append(mk$('b','Despesas deste aparelho'),
    mk$('div','Suas despesas ficam só neste aparelho: não vão para o servidor e o gestor não as vê. O app guarda uma cópia automática por semana (as 4 últimas), também só neste aparelho. Para não perder tudo se trocar de aparelho ou limpar os dados do navegador, baixe um arquivo de backup de vez em quando.','mut'),
    mk$('div',ks.length?ks.length+(ks.length===1?' dia com despesas':' dias com despesas')+' · total '+brl(tot):'Nenhuma despesa guardada ainda.','mut'),
    mk$('div',(()=>{const A=bkpAutoLer(),u=A.length?A[A.length-1].d:'';return u?'Backup automático semanal: última cópia em '+dbr(u)+'/'+u.slice(0,4)+'.':(ks.length?'Backup automático semanal: a primeira cópia será feita em breve.':'')})(),'mut'),
    mk$('div',ultBkpDesp()?'Último arquivo baixado: '+dbr(ultBkpDesp())+'/'+ultBkpDesp().slice(0,4)+'.':'','mut'));
  const msg=mk$('div',null,'mut'),r=mk$('div',null,'row bkr'),f=document.createElement('input');
  msg.style.marginTop='8px';r.style.marginTop='8px';f.type='file';f.accept='.json,application/json';f.hidden=true;
  const b1=mk$('button','Baixar backup');b1.type='button';
  b1.onclick=()=>{if(!ks.length){msg.textContent='Ainda não há despesas para guardar.';return}salvar('despesas-'+hoje()+'.json',JSON.stringify({v:1,t:'despesas',d:DESPL}),t=>{msg.textContent=t});try{localStorage.setItem(BKD(),hoje())}catch(e){}};
  const b2=mk$('button','Restaurar backup');b2.type='button';b2.onclick=()=>f.click();
  f.onchange=()=>{const fl=f.files[0];if(!fl)return;const rd=new FileReader();
    rd.onload=()=>{
      let o;try{o=JSON.parse(String(rd.result))}catch(e){msg.textContent='Arquivo inválido.';return}
      if(!o||o.t!=='despesas'||typeof o.d!=='object'){msg.textContent='Este não é um backup de despesas.';return}
      if(!confirm('Restaurar despesas? Os dias do arquivo substituem os dias correspondentes deste aparelho.'))return;const lim=limparDesp(o.d);Object.assign(DESPL,lim.out);gravDesp();
      Object.keys(docs).forEach(k=>{if(docs[k][eu.id])docs[k][eu.id]=comDesp(k,eu.id,docs[k][eu.id])});rebuild();
      drawConta();const m2=$('#v-conta .dmsg');if(m2)m2.textContent=lim.n+(lim.n===1?' dia com despesas restaurado.':' dias com despesas restaurados.');
    };rd.readAsText(fl);f.value=''};
  const b3=mk$('button','Restaurar cópia automática');b3.type='button';
  b3.onclick=()=>{const A=bkpAutoLer();if(!A.length){msg.textContent='Ainda não há cópia automática.';return}
    const u=A[A.length-1];if(!confirm('Restaurar a cópia automática de '+dbr(u.d)+'/'+u.d.slice(0,4)+'? Ela substitui os dias correspondentes.'))return;const lim=limparDesp(u.x);Object.assign(DESPL,lim.out);gravDesp();
    Object.keys(docs).forEach(k=>{if(docs[k][eu.id])docs[k][eu.id]=comDesp(k,eu.id,docs[k][eu.id])});rebuild();
    drawConta();const m2=$('#v-conta .dmsg');if(m2)m2.textContent=lim.n+(lim.n===1?' dia com despesas restaurado':' dias com despesas restaurados')+' da cópia de '+dbr(u.d)+'/'+u.d.slice(0,4)+'.'};
  r.append(b1,b2,b3,f);msg.className='mut dmsg';c.append(r,msg);return c;
}
function drawConta(){
  const p=[eu.gestor?'Gestor':'',eu.motorista?'Motorista':''].filter(Boolean).join(' e ');
  const n=obMeus().length;
  const box=$('#v-conta');box.innerHTML='';box.append(mk$('h2','Conta'));
  const c=mk$('div',null,'card');
  c.append(mk$('b',eu.nome||eu.email),mk$('div',eu.email,'mut'),mk$('div','Perfil: '+p,'mut'));
  if(eu.motorista)c.append(mk$('div','Veículo: '+(eu.veic||'não informado')+(eu.placa?' · placa '+eu.placa:''),'mut'));
  box.append(c);
  if(n){const w=mk$('div',null,'card');w.append(mk$('div',plu(n,'alteração','alterações')+' aguardando envio. Serão enviadas quando houver conexão.','mut'));const b=mk$('button','Enviar agora');b.type='button';b.style.marginTop='8px';b.onclick=async()=>{await flush();await carregar(true);drawConta()};w.append(b);box.append(w)}
  if(eu.gestor&&eu.motorista){
    const mc=mk$('div',null,'card');mc.append(mk$('b','Modo de uso'));
    const mt=mk$('div',null,'tabs');mt.style.margin='8px 0 0';
    [['gestor','Gestor'],['motorista','Motorista']].forEach(([v,t])=>{const b=mk$('button',t);b.type='button';b.dataset.modo=v;if((v==='motorista')===modoP)b.className='on';b.onclick=()=>setModo(v);mt.append(b)});
    mc.append(mt);box.append(mc);
  }
  if(!isG()&&eu.motorista)box.append(cardDesp());
  box.append(cardAvisos());
  const tc=mk$('div',null,'card');tc.append(mk$('b','Tema'));
  const tg=mk$('div',null,'tabs');tg.style.margin='8px 0 0';
  [['claro','Claro'],['escuro','Escuro'],['auto','Automático']].forEach(([v,t])=>{const b=mk$('button',t);b.type='button';b.dataset.tema=v;if(v===temaAtual())b.className='on';b.onclick=()=>{setTema(v);tg.querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b))};tg.append(b)});
  tc.append(tg,mk$('div','Automático segue o tema do seu aparelho. A escolha vale neste aparelho.','mut'));box.append(tc);
  const s=mk$('button','Sair');s.type='button';s.onclick=sair;box.append(s);
  box.append(mk$('div','Versão '+WEB_VERSAO,'mut vers'));
}

// ao voltar para o app (depois de 1 min), atualiza pedidos, liberações e dados — sem interromper quem está digitando
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&eu)bkpAuto();if(!document.hidden&&eu&&Date.now()-ultAtu>60000&&!document.querySelector('dialog[open]'))carregar(true)});
init();
