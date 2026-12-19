/* ---------- relatórios (PDF A4 / Excel) ---------- */
let qzSel=(month===hoje().slice(0,7)&&new Date().getDate()>15)?'q2':'q1';
let dl=null; try{claude.use('downloads').then(x=>{dl=x}).catch(()=>{})}catch(e){}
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
  const cab=['Data',...(comMot?['Motorista']:[]),...(comEmp?['Empresa']:[]),'Entregues','Insucessos','Horas','Ganho',...(B?[]:['Despesas','Líquido'])];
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
  const linhas=partes.map(({x,mt,et})=>[fd(x.k),...(comMot?[mt]:[]),...(comEmp?[et]:[]),num(x.ent,0),num(x.fal,0),n2(x.hr),n2(x.gan),...(B?[]:[n2(x.dep),n2(x.liq)])]);
  const tabs=[{titulo:'Detalhamento diário',cab,linhas,esq:1+(comMot?1:0)+(comEmp?1:0),
    total:['Total · '+plu(s.dias,'dia','dias'),...(comMot?['']:[]),...(comEmp?['']:[]),num(s.ent,0),num(s.fal,0),n2(s.hr),n2(s.ger),...(B?[]:[n2(s.dep),n2(s.liq)])]}];
  const desemp=(tit,rot,lista,key)=>lista.length?[{titulo:tit,cab:[rot,'Dias trabalhados','Entregues','Insucessos','Taxa','Ganho'],esq:1,
    linhas:lista.slice().sort((p,q)=>q.ganho-p.ganho).map(o=>[nb(o.nome),num(diasDe(o.id,key),0),num(o.ent,0),num(o.fal,0),nb(pct(tx(o))),nb(brl(o.ganho))])}]:[];
  if(sc.t==='e'&&isG())tabs.push(...desemp('Desempenho dos motoristas','Motorista',mots,'motIds'));
  if(sc.t==='e'&&!isG())tabs.push(...desemp('Desempenho por empresas','Empresa',emps,'empIds'));
  return {tabs,dias,diasX,s,rows,comp,emps,empShow,mots,motShow,sc,bruto:sc.t==='e'||isG(),semDesp:isG(),sub,subL,escNome,tipo,cats:Object.entries(cats).sort((p,q)=>q[1]-p[1]),itens,
    titulo:tipo==='m'?'Relatório mensal':`Relatório quinzenal · ${tipo==='q1'?'1ª':'2ª'} quinzena`,
    periodo:`${pad2(a)}/${pad2(m)}/${y} a ${pad2(b)}/${pad2(m)}/${y}`,
    arquivo:`spacelogistics-${tipo==='m'?'mensal':'quinzenal-'+tipo.slice(1)}-${mes}${sc.t==='g'?'':'-'+(sc.t==='m'?'motorista':'empresa')+'-'+(slug(escNome)||'x')}`};
}
const nz=v=>isNaN(v)?'-':v;
function kp(R){const s=R.s,B=R.bruto,L=B?'Bruto':'Líquido';return [
  B?['Ganho bruto',brl(s.ger)]:['Ganho líquido',brl(s.liq)],B?['Rotas',num(s.rotas,0)]:['Ganho bruto',brl(s.ger)],[s.fixo?'Pacotes + valor fixo':'Ganho dos pacotes',brl(s.base+s.fixo)],['Bônus',brl(s.bonus)],...(R.semDesp?[]:[B?['Despesas','não atribuídas']:['Despesas',brl(s.dep)]]),
  ['Pacotes entregues',num(s.ent,0)],['Insucessos',num(s.fal,0)],['Taxa de sucesso',pct(s.suc)],['Dias trabalhados',num(s.dias,0)],['Horas trabalhadas',s.hr?fmtH(s.hr):'-'],
  ['Bruto por pacote',isNaN(s.ppp)?'-':brl(s.ppp)],[L+' por hora',isNaN(s.rh)?'-':brl(s.rh)],[L+' por parada',isNaN(s.rpar)?'-':brl(s.rpar)],['Pacotes por hora',isNaN(s.pph)?'-':num(s.pph,0)],[L+' médio/dia',s.dias?brl(s.liq/s.dias):'-']
 ].map(([l,v])=>[l,nb(v)])}
// símbolo da marca (versão negativa) para o cabeçalho dos PDFs
const LOGO_PDF='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAACgCAMAAAC8EZcfAAADAFBMVEVMaXH////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////+/v7///8LHzr/ah8Yx9jO0tidpbA8TGH+//8NITv////8/v+NlqMWKkPu8PIfMUoZx9j/civ/bycQIz7/+/n/9vFBUWaD4eomy9tB0d//bCL//v7/ayAkNk7r7e+TnKj/pXdSYHP/1L5odIW5v8c6SmAsPVTY2+DHy9KZ5u5O1OKS5e0fydkcyNn/gUEbLkf09Pb/sYr/7+f/28n/x6v/dTD/38/f4ubIztSKlKGyuMFbanu2vMVrd4f8/f3p6+207fLO8/b5+vtYZXgtzNyk6fBz3ujK8vbn+fv6/f44SV+9w8r/uJX/y7D/5tr/bSN7hpX/qHxGVWr/m2n/6d7/5NYZLEZyfo3/fTovQFg2R12e6O//lWDR1du0usPi5eits72Aipj2+Pmjq7VV1uNQXnHL0NXx+/zT9Pha2OTa9vl94Om8wslIV2zd9fjx8vQyQ1r/iUxfbH7/wKD/0LmFj5z/8+3Cx85jcIH/7OP/xKUnOFD//fve4OT/2MR0gI//jFL/+vebpK/f+PqXn6uQ5Oz3+frAxczF8fUhydq67vPj9vnc3uKqsbpUYnT/3cv/rIL/n26aoq3/hUbW2d6or7nm6OvP09hNXG96QS2G4utuPS/wZSA5z940zt3hYCJu3OcWIjlH0+DU8/aI4uvr+fv1/f5m2uXm9/nt+/z/roX/oXL/qn9aNzFj2eX/vJo1LDW0UyiU5e0kJzdNNDLVg12p6vBiOjDP0NXxiFSDRC2ZSypYNjL2+/zV8/bj6OtVY3Yb41e0AAAAQHRSTlMAKuG3Avf7MwH1QxFeUqKlOeQNFFwo0QscYQO8VpKqaiLqduho17m1lS1FzCSzHtlL8zUEF1vmek5NSXPy2r38jJHG4wAAAAlwSFlzAAAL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';
function pdfRel(R){
  const {jsPDF}=window.jspdf, doc=new jsPDF({unit:'mm',format:'a4'}), s=R.s;
  const AC=[22,80,224],DK=[11,31,58],GR=[86,98,122],CY=[24,199,216],OR=[255,106,31],LT=[242,245,250],UP=[10,107,48],DN=[179,38,30];
  const fit=(t,w)=>{t=nb(String(t));if(doc.getTextWidth(t)<=w)return t;while(t.length>1&&doc.getTextWidth(t+'...')>w)t=t.slice(0,-1);return t+'...'};
  const op=(v,f)=>{doc.saveGraphicsState();doc.setGState(new doc.GState({opacity:v}));f();doc.restoreGraphicsState()};
  // cabeçalho da marca: azul profundo, órbitas, símbolo, título e rota
  doc.setFillColor(...DK);doc.rect(0,0,210,44,'F');
  op(.16,()=>{doc.setDrawColor(...CY);doc.setLineWidth(.35);doc.circle(178,2,34,'S');doc.circle(178,2,24,'S');doc.circle(178,2,14,'S')});
  doc.addImage(LOGO_PDF,'PNG',12,7,13,13);
  doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(12);doc.text('SPACE',28,13,{charSpace:1.4});
  doc.setFontSize(7);doc.text('LOGISTICS',28,18,{charSpace:1.1});
  doc.setFontSize(17);doc.text(R.titulo,12,29);
  doc.setFont('helvetica','normal');doc.setFontSize(8.5);doc.setTextColor(197,208,228);
  doc.text(R.periodo+' · gerado em '+new Date().toLocaleDateString('pt-BR'),12,34.5);
  doc.setFillColor(...CY);doc.rect(12,39.3,2.2,2.2,'F');for(let x=17;x<193;x+=3)doc.circle(x,40.4,.28,'F');
  doc.setFillColor(...OR);doc.circle(197,40.4,1.7,'F');doc.setFillColor(...DK);doc.circle(197,40.4,.7,'F');
  let y=50;
  // relatório nominal: placa com o nome em destaque e foguete como marca d'água
  if(R.escNome){
    doc.setFillColor(...DK);doc.roundedRect(12,y,186,17,2,2,'F');
    op(.13,()=>{doc.setFillColor(255,255,255);doc.ellipse(185,y+8.5,3.2,7,'F');doc.triangle(181.8,y+12,178,y+17,181.8,y+16,'F');doc.triangle(188.2,y+12,192,y+17,188.2,y+16,'F');doc.triangle(182,y+3.5,185,y-.5,188,y+3.5,'F')});
    doc.setFillColor(...OR);doc.roundedRect(12,y,2.6,17,1.2,1.2,'F');
    doc.setFont('helvetica','bold');doc.setFontSize(6.5);doc.setTextColor(...CY);doc.text(R.subL.toUpperCase(),18,y+5.4,{charSpace:.8});
    doc.setFontSize(R.escNome.length>30?13:17);doc.setTextColor(255,255,255);doc.text(fit(R.escNome,150),18,y+13.2);
    y+=21;
  }
  // bloco de ganho (azul) e bloco da taxa de sucesso
  const val=R.bruto?s.ger:s.liq, hh=30;
  doc.setFillColor(...AC);doc.roundedRect(12,y,112,hh,2.5,2.5,'F');
  doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(214,226,252);doc.text(R.bruto?'Ganho bruto':'Ganho líquido',17,y+7);
  doc.setFont('helvetica','bold');doc.setFontSize(22);doc.setTextColor(255,255,255);doc.text(nb(brl(val)),17,y+17.5);
  { const ok=R.comp&&!isNaN(R.comp.dG),up=ok&&R.comp.dG>=0;
    const t=ok?pf(Math.abs(R.comp.dG)).replace(/,00$/,'')+'% vs '+R.comp.rotulo:'Sem período anterior para comparar';
    doc.setFontSize(7);const pw=doc.getTextWidth(nb(t))+(ok?10:6);
    if(ok){doc.setFillColor(255,255,255);doc.roundedRect(17,y+21,pw,5.6,2.8,2.8,'F');doc.setFillColor(...(up?UP:DN));
      if(up)doc.triangle(20,y+25,22.6,y+25,21.3,y+22.6,'F');else doc.triangle(20,y+22.6,22.6,y+22.6,21.3,y+25,'F');
      doc.setTextColor(...(up?UP:DN));doc.text(nb(t),24.4,y+24.9)}
    else{doc.setDrawColor(255,255,255);doc.setLineWidth(.3);doc.roundedRect(17,y+21,pw,5.6,2.8,2.8,'S');doc.setTextColor(255,255,255);doc.text(nb(t),20,y+24.9)}}
  doc.setFillColor(244,247,252);doc.setDrawColor(214,222,236);doc.setLineWidth(.3);doc.roundedRect(127,y,71,hh,2.5,2.5,'FD');
  doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.setTextColor(...GR);doc.text('Taxa de sucesso',132,y+7);
  doc.setFont('helvetica','bold');doc.setFontSize(17);doc.setTextColor(...DK);doc.text(nb(pct(s.suc)),132,y+16.5);
  { const bw=61,f=isNaN(s.suc)?0:Math.max(0,Math.min(1,s.suc));doc.setFillColor(214,222,236);doc.roundedRect(132,y+19.2,bw,2.2,1.1,1.1,'F');
    if(f>0){doc.setFillColor(...CY);doc.roundedRect(132,y+19.2,Math.max(2.2,bw*f),2.2,1.1,1.1,'F');doc.setFillColor(...OR);doc.circle(132+Math.max(1.1,bw*f-.2),y+20.3,1.3,'F')}}
  doc.setFont('helvetica','normal');doc.setFontSize(7);doc.setTextColor(...GR);doc.text(num(s.ent,0)+' entregues · '+num(s.fal,0)+' insucessos',132,y+26.5);
  y+=hh+4;
  // indicadores
  const L=R.bruto?'Bruto':'Líquido';
  const ind=[['Bônus',brl(s.bonus)],['Pacotes entregues',num(s.ent,0)],['Insucessos',num(s.fal,0)],['Dias trabalhados',num(s.dias,0)],['Horas trabalhadas',s.hr?fmtH(s.hr):'-'],['Bruto por pacote',isNaN(s.ppp)?'-':brl(s.ppp)],
    [L+' por hora',isNaN(s.rh)?'-':brl(s.rh)],[L+' por parada',isNaN(s.rpar)?'-':brl(s.rpar)],['Pacotes por hora',isNaN(s.pph)?'-':num(s.pph,0)],...(R.bruto?[]:[['Ganho bruto',brl(s.ger)],['Despesas',brl(s.dep)]])];
  const kw=(186-9)/4;
  ind.forEach(([l,v],i)=>{const x=12+(i%4)*(kw+3),yy=y+Math.floor(i/4)*14.5;
    doc.setFillColor(...LT);doc.roundedRect(x,yy,kw,12.5,1.8,1.8,'F');doc.setFillColor(...CY);doc.roundedRect(x,yy+2,1,8.5,.5,.5,'F');
    doc.setFont('helvetica','normal');doc.setFontSize(6.4);doc.setTextColor(...GR);doc.text(fit(l,kw-6),x+3.5,yy+4.8);
    doc.setFont('helvetica','bold');doc.setFontSize(9.5);doc.setTextColor(...DK);doc.text(fit(v,kw-6),x+3.5,yy+10)});
  y+=Math.ceil(ind.length/4)*14.5+3;
  // tabelas (as do modelo do app + resumos por empresa/motorista + despesas)
  const tabs=[...R.tabs];
  // como no app: só empresas com rotas no período e só quando há mais de uma
  const empsP=R.emps.filter(o=>o.rotas>0).sort((p,q)=>q.ganho-p.ganho);
  if(R.empShow&&empsP.length>1)tabs.push({titulo:'Por empresa',cab:['Empresa','Rotas','Entregues','Taxa','Ganho total'],esq:1,linhas:empsP.map(o=>[nb(o.nome),num(o.rotas,0),num(o.ent,0),nb(pct((o.ent+o.fal)?o.ent/(o.ent+o.fal):NaN)),nb(brl(o.ganho))])});
  if(R.motShow)tabs.push({titulo:'Por motorista',cab:['Motorista','Rotas','Entregues','Taxa','Ganho bruto'],esq:1,linhas:R.mots.slice().sort((p,q)=>q.ganho-p.ganho).map(o=>[nb(o.nome),num(o.rotas,0),num(o.ent,0),nb(pct((o.ent+o.fal)?o.ent/(o.ent+o.fal):NaN)),nb(brl(o.ganho))])});
  if(R.itens.length&&!R.semDesp){const tot=R.itens.reduce((t,d)=>t+d.val,0)||1;
    tabs.push({titulo:'Despesas',cab:['Data','Tipo','Valor','%'],esq:2,linhas:R.itens.map(d=>[d.k.slice(8)+'/'+d.k.slice(5,7)+'/'+d.k.slice(0,4),nb(d.cat),nb(brl(d.val)),pf(d.val/tot*100)+'%']),total:['Total','',nb(brl(R.itens.reduce((t,d)=>t+d.val,0))),'100,00%']})}
  const LIM=283, secT=txt=>{doc.setFillColor(...CY);doc.rect(12,y-2.6,2,2.6,'F');doc.setTextColor(...DK);doc.setFont('helvetica','bold');doc.setFontSize(9.5);doc.text(txt,16.5,y)};
  tabs.forEach(t=>{
    const W=t.cab.map((c,i)=>i<t.esq?(c==='Data'?1.25:2.4):(/Ganho|Líquido|Despesas|Valor/.test(c)?1.45:c.length>9?1.5:1)), f=186/W.reduce((a,b)=>a+b,0), cw=W.map(w=>w*f);
    const row=(vals,yy,bold)=>{let x=12;vals.forEach((v,i)=>{const l=i<t.esq,txt=bold&&i===0?String(v):fit(v,cw[i]-3);doc.text(txt,l?x+1.8:x+cw[i]-1.8,yy,{align:l?'left':'right'});x+=cw[i]})};
    const head=()=>{doc.setFillColor(...DK);doc.rect(12,y,186,6,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(7.4);row(t.cab,y+4.1,true);y+=6};
    // tabelas curtas ficam inteiras na mesma página; as longas só precisam do título, do cabeçalho e de duas linhas
    const need=t.linhas.length<=8?8+6+t.linhas.length*5.4+(t.total?6:0)+2:8+6+5.4*2;
    if(y+need>LIM){doc.addPage();y=16}
    y+=1;secT(t.titulo);y+=2.6;head();
    doc.setFont('helvetica','normal');doc.setFontSize(7.6);
    t.linhas.forEach((l,i)=>{
      // textos longos das colunas à esquerda quebram em até 2 linhas, em vez de cortar
      const cells=l.map((v,j)=>{if(j>=t.esq)return [fit(v,cw[j]-3)];const ls=doc.splitTextToSize(nb(String(v)),cw[j]-3);return ls.length>2?[ls[0],fit(ls.slice(1).join(' '),cw[j]-3)]:ls.length?ls:['']});
      const nl=Math.max(...cells.map(c=>c.length)),rh=nl>1?8.6:5.4;
      if(y+rh+(t.total&&i===t.linhas.length-1?6:0)>LIM){doc.addPage();y=14;head();doc.setFont('helvetica','normal');doc.setFontSize(7.6)}
      if(i%2){doc.setFillColor(...LT);doc.rect(12,y,186,rh,'F')}
      doc.setTextColor(...DK);let x=12;
      cells.forEach((c,j)=>{const lf=j<t.esq,off=nl>1&&c.length===1?1.6:0;c.forEach((ln,q)=>doc.text(ln,lf?x+1.8:x+cw[j]-1.8,y+3.8+off+q*3.3,{align:lf?'left':'right'}));x+=cw[j]});
      y+=rh});
    if(t.total){
      if(y+6>LIM){doc.addPage();y=14;head()}
      doc.setDrawColor(...DK);doc.setLineWidth(.35);doc.line(12,y,198,y);doc.setFillColor(232,238,252);doc.rect(12,y,186,6,'F');
      doc.setFont('helvetica','bold');doc.setTextColor(...DK);row(t.total,y+4,true);y+=6}
    y+=7});
  const nota=R.semDesp?'Ganho bruto = pacotes x valor + valor fixo + bônus.':R.bruto?'Relatório por empresa: as despesas são lançadas por dia e não são atribuídas a empresas (líquido = bruto).':'Líquido = ganho bruto - despesas; bruto = pacotes x valor + bônus.';
  y-=4;doc.setFont('helvetica','normal');doc.setFontSize(7);const nt=doc.splitTextToSize(nb(nota),186);
  if(y+nt.length*3>284){doc.addPage();y=16}
  doc.setFont('helvetica','normal');doc.setFontSize(7);doc.setTextColor(...GR);doc.text(nt,12,y);
  // rodapé: faixa azul fixa no fim de todas as páginas
  const np=doc.getNumberOfPages();for(let p=1;p<=np;p++){doc.setPage(p);
    doc.setFillColor(...DK);doc.rect(0,286.5,210,10.5,'F');doc.setFillColor(...OR);doc.circle(12.8,291.8,1.2,'F');doc.setFillColor(...DK);doc.circle(12.8,291.8,.45,'F');
    doc.setFontSize(7);doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.text('Cada entrega, uma missão cumprida.',16.5,290.6);
    doc.setFont('helvetica','normal');doc.setFontSize(6.2);doc.setTextColor(197,208,228);doc.text('Space Logistics · valores em reais (R$)',16.5,294.2);
    if(np>1){doc.setFontSize(7);doc.setTextColor(255,255,255);doc.text(p+'/'+np,198,291.8,{align:'right'})}}
  return doc.output('arraybuffer');
}
function xlsRel(R){
  const X=window.XLSX, s=R.s, CUR='"R$" #,##0.00', wb=X.utils.book_new();
  const fz=(ws,c,z,r0,r1)=>{for(let r=r0;r<=r1;r++){const c0=ws[X.utils.encode_cell({r,c})];if(c0&&c0.t==='n')c0.z=z}};
  // Resumo
  const B=R.bruto, it=[B?['Ganho bruto',s.ger,CUR]:['Ganho líquido',s.liq,CUR],B?['Rotas',s.rotas,'0']:['Ganho bruto',s.ger,CUR],['Ganho dos pacotes',s.base,CUR],...(s.fixo?[['Valores fixos (por rota)',s.fixo,CUR]]:[]),['Bônus',s.bonus,CUR],...(R.semDesp?[]:[B?['Despesas','não atribuídas a empresas',null]:['Despesas',s.dep,CUR]]),
    ['Pacotes entregues',s.ent,'0'],['Insucessos',s.fal,'0'],['Taxa de sucesso',isNaN(s.suc)?null:s.suc,'0.00%'],['Dias trabalhados',s.dias,'0'],['Horas trabalhadas (decimal)',s.hr,'0.00'],['Paradas',s.par,'0'],
    ['Bruto por pacote',isNaN(s.ppp)?null:s.ppp,CUR],[(B?'Bruto':'Líquido')+' por hora',isNaN(s.rh)?null:s.rh,CUR],[(B?'Bruto':'Líquido')+' por parada',isNaN(s.rpar)?null:s.rpar,CUR],['Pacotes por hora',isNaN(s.pph)?null:Math.round(s.pph),'0'],[(B?'Bruto':'Líquido')+' médio por dia',s.dias?s.liq/s.dias:null,CUR]];
  if(R.comp){it.push(['Ganho vs '+R.comp.rotulo+' (%)',isNaN(R.comp.dG)?null:R.comp.dG/100,'0.0%'],['Taxa vs '+R.comp.rotulo+' (pontos)',isNaN(R.comp.dS)?null:R.comp.dS,'0.00'],['Pacotes vs '+R.comp.rotulo+' (%)',isNaN(R.comp.dE)?null:R.comp.dE/100,'0.0%'])}
  const off=R.sub?1:0;
  const a1=[[R.titulo+(R.escNome?' - '+R.escNome:'')],['Período',R.periodo],['Gerado em',new Date().toLocaleDateString('pt-BR')],...(R.sub?[[R.subL,R.sub]]:[]),[],['Indicador','Valor'],...it.map(x=>[x[0],x[1]])];
  const catStart=a1.length+1;
  if(!R.semDesp){a1.push([],['Despesas por categoria','Valor','%']);R.cats.forEach(([c,v])=>a1.push([c,v,s.dep?v/s.dep:null]))}
  let eh=-1;
  const temMeta=isG()&&R.emps.some(o=>+o.metaGanho>0);   // a meta de ganhos só é visível ao gestor
  if(R.empShow){a1.push([]);eh=a1.length;a1.push(['Por empresa','Rotas','Entregues','Insucessos','Taxa de sucesso','Ganho dos pacotes','Valores fixos','Bônus automático','Bônus manual','Ganho total',...(temMeta?['Meta mensal',R.tipo==='m'?'% da meta':'% da meta mensal']:[])]);
    R.emps.forEach(o=>{const m=+o.metaGanho>0;a1.push([o.nome,o.rotas,o.ent,o.fal,(o.ent+o.fal)?o.ent/(o.ent+o.fal):null,o.base,o.fx,o.bon,o.bex,o.ganho,...(temMeta?[m?o.metaGanho:null,m?o.ganho/o.metaGanho:null]:[])])})}
  let mh=-1;
  if(R.motShow){a1.push([]);mh=a1.length;a1.push(R.semDesp?['Por motorista','Rotas','Entregues','Insucessos','Taxa de sucesso','Ganho bruto']:['Por motorista','Rotas','Entregues','Insucessos','Taxa de sucesso','Ganho bruto','Despesas','Ganho líquido']);
    R.mots.forEach(o=>a1.push(R.semDesp?[o.nome,o.rotas,o.ent,o.fal,(o.ent+o.fal)?o.ent/(o.ent+o.fal):null,o.ganho]:[o.nome,o.rotas,o.ent,o.fal,(o.ent+o.fal)?o.ent/(o.ent+o.fal):null,o.ganho,o.dep,o.liq]))}
  const w1=X.utils.aoa_to_sheet(a1);
  if(mh>=0){const a=mh+1,b=mh+R.mots.length;[[1,'0'],[2,'0'],[3,'0'],[4,'0.00%'],[5,CUR],[6,CUR],[7,CUR]].forEach(([c,z])=>fz(w1,c,z,a,b))}
  it.forEach((x,i)=>{const c0=w1[X.utils.encode_cell({r:5+off+i,c:1})];if(c0&&c0.t==='n')c0.z=x[2]});
  fz(w1,1,CUR,catStart+1,catStart+R.cats.length);fz(w1,2,'0.00%',catStart+1,catStart+R.cats.length);
  if(eh>=0){const a=eh+1,b=eh+R.emps.length;[[1,'0'],[2,'0'],[3,'0'],[4,'0.00%'],[5,CUR],[6,CUR],[7,CUR],[8,CUR],[9,CUR],[10,CUR],[11,'0.00%']].forEach(([c,z])=>fz(w1,c,z,a,b))}
  w1['!cols']=[30,20,12,12,14,16,14,16,14,14,14,10].map(wch=>({wch}));
  X.utils.book_append_sheet(wb,w1,'Resumo');
  // Dias
  const H=['Data','Dia','Início','Término','Horas (decimal)','Pacotes entregues','Insucessos','Taxa de sucesso','Valor por pacote','Ganho bruto','Bônus automático','Bônus manual',B?'Despesas (não atribuídas)':'Despesas',B?'Líquido (= bruto)':'Líquido','Paradas','Rotas','Observações'];
  // gestor: sem as colunas de despesas e de líquido (posições 12 e 13)
  const keepI=R.semDesp?[0,1,2,3,4,5,6,7,8,9,10,11,14,15,16]:[...Array(17).keys()],pick=row=>keepI.map(i=>row[i]);
  // Motorista e Empresa logo após a Data (igual ao PDF e ao app); as colunas seguintes deslocam xc posições
  const xm=isG()&&R.sc.t!=='m', xe=R.sc.t!=='e', xc=(xm?1:0)+(xe?1:0), cl=i=>X.utils.encode_col(i+xc);
  const A=[];A.push(pick(H));
  R.diasX.forEach((d,i)=>{const r=i+2;A.push(pick([d.k.slice(8)+'/'+d.k.slice(5,7)+'/'+d.k.slice(0,4),DIAS[new Date(d.k+'T12:00:00').getDay()],d.ini||'',d.fim||'',d.hr,d.ent,d.fal,(d.ent+d.fal)?{t:'n',f:`${cl(5)}${r}/(${cl(5)}${r}+${cl(6)}${r})`,v:d.ent/(d.ent+d.fal)}:null,d.un==null?null:+d.un,d.gan,d.bauto,d.bman,d.dep,{t:'n',f:`${cl(9)}${r}-${cl(12)}${r}`,v:d.liq},d.par,d.nRot,d.obs]))});
  const n=R.diasX.length, T=n+2, vtot=[0,0,0,0,s.hr,s.ent,s.fal,0,0,s.ger,R.diasX.reduce((t,d)=>t+d.bauto,0),R.diasX.reduce((t,d)=>t+d.bman,0),s.dep,s.liq,s.par,s.rotas];
  const tot=keepI.map((ci,j)=>ci===0?'Total':(ci<4||ci>15||ci===8)?null:ci===7?(s.tot?{t:'n',f:`${cl(5)}${T}/(${cl(5)}${T}+${cl(6)}${T})`,v:s.suc}:null):{t:'n',f:`SUM(${cl(j)}2:${cl(j)}${n+1})`,v:vtot[ci]});
  A.push(tot);
  // Motorista e Empresa por dia (ao final, para não deslocar as fórmulas)
  if(xc){A[0].splice(1,0,...(xm?['Motorista']:[]),...(xe?['Empresa']:[]));R.diasX.forEach((d,i)=>A[i+1].splice(1,0,...(xm?[d.motTxt]:[]),...(xe?[d.empTxt]:[])));A[A.length-1].splice(1,0,...Array(xc).fill(null))}
  const w2=X.utils.aoa_to_sheet(A);
  const fm=R.semDesp?{4:'0.00',5:'0',6:'0',7:'0.00%',8:CUR,9:CUR,10:CUR,11:CUR,12:'0.0',13:'0'}:{4:'0.00',5:'0',6:'0',7:'0.00%',8:CUR,9:CUR,10:CUR,11:CUR,12:CUR,13:CUR,14:'0.0',15:'0'};
  Object.entries(fm).forEach(([c,z])=>fz(w2,+c+xc,z,1,n+1));
  {const wc=pick([12,6,8,9,12,12,11,12,13,13,14,12,12,13,8,7,30]);wc.splice(1,0,...(xm?[26]:[]),...(xe?[26]:[]));w2['!cols']=wc.map(wch=>({wch}))}
  w2['!autofilter']={ref:X.utils.encode_range({s:{r:0,c:0},e:{r:n,c:keepI.length-1+xc}})};
  X.utils.book_append_sheet(wb,w2,'Dias');
  { const dt=R.tabs.find(t=>/^Desempenho/.test(t.titulo));
    if(dt){const lst=R.sc.t==='e'&&isG()?R.mots:R.emps,key=isG()?'motIds':'empIds';
      const rows=lst.map(o=>[o.nome,R.dias.filter(d=>d[key].includes(o.id)).length,o.ent,o.fal,(o.ent+o.fal)?o.ent/(o.ent+o.fal):null,o.ganho]);
      const wd=X.utils.aoa_to_sheet([dt.cab,...rows]);[[1,'0'],[2,'0'],[3,'0'],[4,'0.00%'],[5,CUR]].forEach(([c,z])=>fz(wd,c,z,1,rows.length));
      wd['!cols']=[28,16,12,12,10,14].map(wch=>({wch}));X.utils.book_append_sheet(wb,wd,isG()?'Desempenho motoristas':'Desempenho empresas')}}
  // Rotas
  const RT=[['Data','Dia','Rota','Início','Término','Horas (decimal)','Pacotes entregues','Insucessos','Taxa de sucesso','Valor por pacote','Ganho dos pacotes','Valor fixo','Paradas','Empresa','Motorista']];
  R.dias.forEach(d=>{rotasDe(d.e).forEach((r,i)=>{const q=RT.length+1,ent=+r.ent||0,fal=+r.fal||0;
    RT.push([d.k.slice(8)+'/'+d.k.slice(5,7)+'/'+d.k.slice(0,4),DIAS[new Date(d.k+'T12:00:00').getDay()],nomeRota(r,i),r.ini||'',r.fim||'',Math.round(rotaHoras(r)*100)/100,ent,fal,(ent+fal)?{t:'n',f:`G${q}/(G${q}+H${q})`,v:ent/(ent+fal)}:null,r.un==null||r.un===''?null:+r.un,{t:'n',f:`G${q}*J${q}`,v:ent*(+r.un||0)},+r.fx||0,+r.par||0,empNome(r.emp||empresas()[0].id,r),motNome(r.mot||motoristas()[0].id,r)])})});
  const nr=RT.length-1, TR=nr+2, sm=(c,v)=>({t:'n',f:`SUM(${c}2:${c}${nr+1})`,v});
  const rs=k=>R.dias.reduce((t,d)=>t+rotasDe(d.e).reduce((a,r)=>a+(+r[k]||0),0),0);
  if(nr)RT.push(['Total',null,null,null,null,sm('F',R.dias.reduce((t,d)=>t+rotasDe(d.e).reduce((a,r)=>a+Math.round(rotaHoras(r)*100)/100,0),0)),sm('G',rs('ent')),sm('H',rs('fal')),(rs('ent')+rs('fal'))?{t:'n',f:`G${TR}/(G${TR}+H${TR})`,v:rs('ent')/(rs('ent')+rs('fal'))}:null,null,sm('K',R.dias.reduce((t,d)=>t+rotasDe(d.e).reduce((a,r)=>a+(+r.ent||0)*(+r.un||0),0),0)),sm('L',rs('fx')),sm('M',rs('par')),null,null]);
  const w4=X.utils.aoa_to_sheet(RT);if(nr)w4['!autofilter']={ref:`A1:O${nr+1}`};
  [[5,'0.00'],[6,'0'],[7,'0'],[8,'0.00%'],[9,CUR],[10,CUR],[11,CUR],[12,'0.0']].forEach(([c,z])=>fz(w4,c,z,1,RT.length-1));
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
async function getDl(){if(dl)return dl;try{dl=await claude.use('downloads')}catch(e){}return dl}
async function salvar(nome,data,msgf=rmsg){
  const d=await getDl();
  if(d){
    try{const r=await d.save({filename:nome,data});msgf(r.status==='saved'?'Arquivo salvo: '+nome:'Arquivo enviado.')}
    catch(e){msgf(e&&e.code==='declined'?'Download cancelado.':'Não foi possível salvar o arquivo ('+((e&&e.code)||'erro')+').')}
    return;
  }
  // este navegador não oferece o recurso de download: tenta o método comum
  try{
    const mime=nome.endsWith('.csv')?'text/csv;charset=utf-8':nome.endsWith('.pdf')?'application/pdf':nome.endsWith('.json')?'application/json':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    const u=URL.createObjectURL(new Blob([data],{type:mime}));
    const a=document.createElement('a');a.href=u;a.download=nome;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(u),30000);
    msgf('Arquivo gerado: '+nome+'. Procure na pasta Downloads do aparelho.');
  }catch(e){msgf('Download indisponível aqui. Abra o painel pelo app do Claude, ou use "Copiar dados para planilha".')}
}
async function copiarDados(R){
  const f=n=>(Math.round(n*100)/100).toFixed(2).replace('.',',');
  const sd=R.semDesp,cut=a=>sd?a.filter((_,i)=>i!==11&&i!==12):a;
  const L=[cut(['Data','Dia','Início','Término','Horas','Entregues','Insucessos','Taxa de sucesso','Valor por pacote','Ganho bruto','Bônus','Despesas','Líquido','Paradas','Rotas']).join('\t')];
  R.dias.forEach(d=>L.push(cut([d.k.slice(8)+'/'+d.k.slice(5,7)+'/'+d.k.slice(0,4),DIAS[new Date(d.k+'T12:00:00').getDay()],d.ini,d.fim,f(d.hr),d.ent,d.fal,(d.ent+d.fal)?f(d.ent/(d.ent+d.fal)*100)+'%':'',d.un==null?'':f(+d.un),f(d.gan),f(d.bon),f(d.dep),f(d.liq),f(d.par),d.nRot]).join('\t')));
  try{await navigator.clipboard.writeText(L.join('\n'));rmsg('Dados copiados. Cole numa planilha (Google Planilhas ou Excel).')}
  catch(e){rmsg('Não foi possível copiar neste navegador.')}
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
$('#bk_copy').onclick=async()=>{try{const b=await api('GET','/backup');await navigator.clipboard.writeText(JSON.stringify(b));bmsg('Backup copiado. Cole em um lugar seguro.')}catch(e){bmsg(e instanceof ApiErr?errMsg(e):'Não foi possível copiar neste navegador. Use "Baixar backup".')}};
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
  const vp=[eu.veic,eu.placa].filter(Boolean).join(' - ');if(eu.motorista&&vp)c.append(mk$('div','Veículo: '+vp,'mut'));
  box.append(c);
  if(n){const w=mk$('div',null,'card');w.append(mk$('div',plu(n,'alteração','alterações')+' aguardando envio. Serão enviadas quando houver conexão.','mut'));const b=mk$('button','Enviar agora');b.type='button';b.style.marginTop='8px';b.onclick=async()=>{await flush();await carregar(true);drawConta()};w.append(b);box.append(w)}
  if(eu.gestor&&eu.motorista){
    const mc=mk$('div',null,'card');mc.append(mk$('b','Modo de uso'));
    const mt=mk$('div',null,'tabs');mt.style.margin='8px 0 0';
    [['gestor','Gestor'],['motorista','Motorista']].forEach(([v,t])=>{const b=mk$('button',t);b.type='button';b.dataset.modo=v;if((v==='motorista')===modoP)b.className='on';b.onclick=()=>setModo(v);mt.append(b)});
    mc.append(mt,mk$('div','Gestor: todos os motoristas e empresas, sem despesas. Motorista: só os seus dias, com as suas despesas, que ficam neste aparelho.','mut'));box.append(mc);
  }
  if(!isG()&&eu.motorista)box.append(cardDesp());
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
