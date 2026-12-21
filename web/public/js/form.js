/* ---------- formulário ---------- */
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// nomes automáticos ("Rota A", "Rota B"…): só rotas sem nome recebem um, sempre a primeira letra livre, sem repetir nenhum nome já existente (nem um "Rota X" digitado pela pessoa; sem diferenciar maiúsculas)
const nomeChave=t=>String(t||'').trim().replace(/\s+/g,' ').toLowerCase();
function nomeiaRotas(L){
  const usados=new Set(L.map(r=>nomeChave(r.nome)).filter(Boolean));let j=0;
  L.forEach(r=>{if(String(r.nome||'').trim())return;let n;do{n=CALC.nomeAuto(j++)}while(usados.has(nomeChave(n)));usados.add(nomeChave(n));r.nome=n});
  return L;
}
const nomeRota=(r,i)=>((r&&r.nome)||'').trim()||CALC.nomeAuto(i);
const nRotas=e=>Array.isArray(e.rotas)&&e.rotas.length?e.rotas.length:1;
// dia sem rotas (registro antigo) = uma única rota
const rotasDe=e=>{
  if(Array.isArray(e.rotas)&&e.rotas.length){const semBex=e.rotas.every(r=>r.bex==null);return e.rotas.map((r,i)=>semBex&&i===0?{...r,bex:+e.bex||0}:r)}
  return [{nome:'',un:e.un!=null?e.un:((+e.ent)?Math.round(((+e.gan||0)-(+e.bon||0)-(+e.bex||0))/e.ent*100)/100:''),ent:e.ent,fal:e.fal,par:e.par,km:e.km,ini:e.ini||'',fim:e.fim||'',hr:e.hr,bex:e.bex}];
};
const baseDe=e=>rotasDe(e).reduce((a,r)=>a+(+r.ent||0)*(+r.un||0)+(+r.fx||0),0);
const rotaHoras=CALC.rotaHoras;
const rotasLinha=e=>nRotas(e)>1?`<div class="mut">${rotasDe(e).map((r,i)=>esc(nomeRota(r,i))+(motoristas().length>1?' ('+esc(motNome(r.mot||motoristas()[0].id,r))+')':'')+': '+(+r.ent||0)).join(' · ')}</div>`:'';
const CATS=['Combustível','Alimentação','Manutenção','Pedágio / Estacionamento','Lavagem','Multa','Outros'];
let ddraft=[];
const rotaEdit=(r,i0,mot,E)=>({i0,nome:r.nome||'',emp:r.emp||E[0].id,en:r.en||'',mot,mn:motNome(mot),un:r.un==null?'':r.un,fx:r.fx||0,ent:r.ent==null?'':r.ent,fal:r.fal==null?0:r.fal,par:r.par==null?'':r.par,km:r.km||'',bex:r.bex||0,ini:r.ini||'',fim:r.fim||'',hr:r.hr});
const despDe=e=>Array.isArray(e.desp)?e.desp:((+e.dep)?[{cat:'Outros',val:+e.dep}]:[]);
function drawDesp(){
  const box=$('#desps');box.innerHTML='';
  ddraft.forEach((d,i)=>{
    // mesmo desenho do app: categorias em botões, "Valor (R$)" e "Remover" na linha de baixo
    const it=document.createElement('div');it.className='fxi';
    const ch=document.createElement('div');ch.className='fxcs';ch.setAttribute('role','group');ch.setAttribute('aria-label','Categoria da despesa '+(i+1));
    const cur=CATS.includes(d.cat)?d.cat:'Outros';
    CATS.forEach(c=>{
      const b=document.createElement('button');b.type='button';b.className='fxc'+(c===cur?' on':'');b.textContent=c;b.dataset.cat=c;b.setAttribute('aria-pressed',String(c===cur));
      b.onclick=()=>{d.cat=c;ch.querySelectorAll('.fxc').forEach(x=>{const o=x===b;x.classList.toggle('on',o);x.setAttribute('aria-pressed',String(o))})};
      ch.append(b);
    });
    const r=document.createElement('div');r.className='row fxv';
    const w=document.createElement('div');w.className='fxw';
    const l=document.createElement('label');l.textContent='Valor (R$)';l.htmlFor='dv'+i;
    const n=document.createElement('input');n.id='dv'+i;n.placeholder='R$ 0,00';moeda(n,d.val,v=>{d.val=v;totDesp();preview()});
    w.append(l,n);
    const x=document.createElement('button');x.type='button';x.className='fxr';x.textContent='Remover';x.setAttribute('aria-label','Remover despesa '+(i+1));x.onclick=()=>{ddraft.splice(i,1);drawDesp();preview()};
    r.append(w,x);it.append(ch,r);
    box.append(it);
  });
  totDesp();
}
$('#dadd').onclick=()=>{const ul=rotasDraft[rotasDraft.length-1];ddraft.push({cat:'Combustível',val:0,mot:formMot});drawDesp();$('#dbody').hidden=false;$('#dtog').setAttribute('aria-expanded','true')};
$('#dtog').onclick=()=>{const b=$('#dbody');b.hidden=!b.hidden;$('#dtog').setAttribute('aria-expanded',String(!b.hidden))};
const horas=CALC.horas;
const fmtH=CALC.fmtH;
const DIAS=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const REGRAS_PADRAO=[{dia:0,min:70,tipo:'fixo',val:50},{dia:-1,min:120,tipo:'todos',val:1}];
const regrasGlobais=()=>Array.isArray(meta.regras)?meta.regras.map(r=>(r.tipo==='pkg'&&+r.dia===-1&&+r.min===120&&+r.val===1)?{...r,tipo:'todos'}:r):REGRAS_PADRAO;
// sem empresas cadastradas: uma empresa "Padrão" com as regras antigas
function empresas(){
  if(Array.isArray(meta.empresas)&&meta.empresas.length)return meta.empresas;
  return [{id:'padrao',nome:'Padrão',un:meta.unit||'',metaGanho:0,metaSuc:0,regras:regrasGlobais()}];
}
const empNome=(id,r)=>((empresas().find(x=>x.id===id)||{}).nome)||(r&&r.en)||'Empresa';
// motoristas: sem cadastro, um motorista principal associado a todas as empresas
function motoristas(){
  if(Array.isArray(meta.motoristas)&&meta.motoristas.length)return meta.motoristas;
  const m=meta.mot||{};
  return [{id:'principal',nome:m.nome||'',veic:m.veic||'',placa:m.placa||'',emps:empresas().map(e=>e.id)}];
}
function motNome(id,r){
  const M=motoristas(),i=M.findIndex(x=>x.id===id);
  if(i>=0)return (M[i].nome||'').trim()||('Motorista '+(i+1));
  return (r&&r.mn)||'Motorista';
}
const infoMot=(m,i)=>[(m.nome||'').trim()||('Motorista '+(i+1)),m.veic,m.placa].map(x=>String(x||'').trim()).filter(Boolean).join(' - ');
// empresas que o motorista pode lançar
function empsDe(motId){
  const M=motoristas(),m=M.find(x=>x.id===motId)||M[0];
  const L=empresas().filter(e=>(m.emps||[]).includes(e.id));
  return L.length?L:empresas();
}
// bônus por (motorista, empresa); registros antigos têm só bonE e ficam com o primeiro motorista
function bonLDe(e){
  if(Array.isArray(e.bonL))return e.bonL;
  const m=motoristas()[0].id,E0=empresas()[0].id;
  const bE=e.bonE&&typeof e.bonE==='object'?e.bonE:{[E0]:+e.bon||0};
  return Object.entries(bE).map(([id,v])=>({m,e:id,v:+v||0}));
}
// soma de uma rota no acumulador de um motorista ou de uma empresa (única regra de agregação por rota)
function acumRota(o,r){o.ent+=+r.ent||0;o.fal+=+r.fal||0;o.base+=(+r.ent||0)*(+r.un||0);o.fx+=+r.fx||0;o.bex+=+r.bex||0;o.rotas++;o.km+=+r.km||0;o.hr=CALC.somaHoras([o.hr,rotaHoras(r)])}
function porMotorista(list,todas){
  const M=motoristas(),def=M[0].id,out={};
  const get=(id,r)=>out[id]||(out[id]={id,nome:motNome(id,r),ent:0,fal:0,base:0,fx:0,bon:0,bex:0,rotas:0,km:0,hr:0,dep:0});
  if(todas)M.forEach(x=>get(x.id));
  list.forEach(e=>{
    rotasDe(e).forEach(r=>{const o=get(r.mot||def,r);acumRota(o,r)});
    bonLDe(e).forEach(b=>{get(b.m||def).bon+=+b.v||0});
    despDe(e).forEach(d=>{get(d.mot||def).dep+=+d.val||0});
  });
  return Object.values(out).map(o=>{const g=o.base+o.fx+o.bon+o.bex;return {...o,ganho:g,liq:g-o.dep}});
}
// recorte de um dia para um motorista e/ou empresa (relatórios filtrados)
function visao(e,pred){
  const M0=motoristas()[0].id,E0=empresas()[0].id;
  const ok=(m,em)=>(!pred.mot||(m||M0)===pred.mot)&&(!pred.emp||(em||E0)===pred.emp);
  const R=rotasDe(e).filter(r=>ok(r.mot,r.emp));
  if(!R.length)return null;
  const L=bonLDe(e).filter(b=>ok(b.m,b.e));
  const D=pred.emp?[]:despDe(e).filter(d=>!pred.mot||(d.mot||M0)===pred.mot);
  const sum=f=>R.reduce((a,r)=>a+(+r[f]||0),0);
  const ent=sum('ent'),pk=R.reduce((a,r)=>a+(+r.ent||0)*(+r.un||0),0),fx=sum('fx'),bex=sum('bex'),bon=L.reduce((a,b)=>a+(+b.v||0),0);
  const bonE={};L.forEach(b=>{bonE[b.e]=(bonE[b.e]||0)+(+b.v||0)});
  const dep=D.reduce((a,d)=>a+(+d.val||0),0);
  return {rotas:R,ent,fal:sum('fal'),par:sum('par'),km:sum('km'),hr:Math.round(CALC.somaHoras(R.map(rotaHoras))*100)/100,
    ini:R.map(r=>r.ini).filter(Boolean).sort()[0]||'',fim:CALC.fimDoDia(R),
    bex,bon,bonE,bonL:L,gan:pk+fx+bex+bon,dep,desp:D,un:ent?Math.round(pk/ent*100)/100:(R[0]?R[0].un:0),obs:''};
}
function porEmpresa(list,todas){
  const E=empresas(),def=E[0].id,out={};
  const get=(id,r)=>out[id]||(out[id]={id,nome:empNome(id,r),ent:0,fal:0,base:0,fx:0,bon:0,bex:0,rotas:0,km:0,hr:0});
  if(todas)E.forEach(x=>get(x.id));
  list.forEach(e=>{
    rotasDe(e).forEach(r=>{const o=get(r.emp||def,r);acumRota(o,r)});
    const bE=e.bonE&&typeof e.bonE==='object'?e.bonE:{[def]:+e.bon||0};
    Object.entries(bE).forEach(([id,v])=>{get(id).bon+=+v||0});
  });
  return Object.values(out).map(o=>{const em=E.find(x=>x.id===o.id)||{};return {...o,ganho:o.base+o.fx+o.bon+o.bex,metaGanho:+em.metaGanho||0,metaSuc:+em.metaSuc||0}});
}
const valRegra=CALC.valRegra, regrasAplicadas=CALC.regrasAplicadas, bonusAuto=CALC.bonusAuto;
// o cálculo mora em lib/calc.js (o servidor usa o mesmo arquivo e refaz a conta ao salvar)
function montarDia(k,rotas,desp,obs,old){
  return CALC.montarDia(k,rotas,desp,obs,old,{E:empresas(),mdef:formMot||motoristas()[0].id,empNome,motNome});
}
let rotasDraft=[];
const novaRota=()=>{const p=rotasDraft[rotasDraft.length-1],M=motoristas();
  const mid=formMot,perm=empsDe(mid);
  const em=perm.find(x=>x.id===(p&&p.emp))||perm[0];
  return {nome:'',mot:mid,mn:motNome(mid,p),emp:em.id,en:em.nome,un:(p&&p.emp===em.id)?p.un:(em.un||meta.unit||''),fx:(p&&p.emp===em.id)?(p.fx||0):(+em.fx||0),ent:'',fal:0,par:'',km:'',bex:0,ini:p?p.fim:'',fim:''}};
// dia novo numa data que já tem registro deste motorista: rotas (e despesas) existentes + as novas, com os nomes automáticos já resolvidos
function juntaDia(k,mot){
  if($('#frm').dataset.k||!temReg(k,mot))return null;
  const prev=docs[k][mot],E0=empresas(),rotas=[...rotasDe(prev).map((r,i0)=>rotaEdit(r,i0,mot,E0)),...rotasDraft.map(r=>({...r}))];nomeiaRotas(rotas);
  return {prev,rotas,desp:[...(isG()?[]:despDe(prev).map(d=>({...d,mot}))),...ddraft]};
}
// nome que cada rota do formulário vai receber (título do cartão e dica do campo); somando a um dia existente, continua a sequência dele
function pintaNomes(){
  const J=juntaDia($('#f_date').value,formMot),N=J?J.rotas.slice(-rotasDraft.length).map(r=>r.nome):rotasDraft.map((r,i)=>nomeRota(r,i));
  document.querySelectorAll('#rotas .rt').forEach((c,i)=>{const t=c.querySelector('.rtit'),n=c.querySelector('input[data-f=nome]');if(t)t.textContent=N[i]||'';if(n)n.placeholder=(rotasDraft[i]&&String(rotasDraft[i].nome||'').trim())?CALC.nomeAuto(i):(N[i]||'')});
}
function preview(){
  const k=$('#f_date').value, E=empresas();
  const J=juntaDia(k,formMot),v=J?montarDia(k,J.rotas,J.desp,'',J.prev):montarDia(k,rotasDraft,ddraft,'',null);
  pintaNomes();
  const box=$('#prev_g');box.innerHTML='';
  const L=(a,b,bold)=>{const d=document.createElement('div');d.className='row sp';const x=document.createElement('span'),y=document.createElement('span');x.textContent=a;y.textContent=b;if(bold){d.style.fontWeight='700'}d.append(x,y);box.append(d)};
  const top=document.createElement('div');top.className='row sp';
  const l1=document.createElement('div'),l2=document.createElement('div');l2.style.textAlign='right';
  l1.innerHTML='<div class="e1" style="color:var(--oks)"></div><div class="big2"></div>';
  l1.firstChild.textContent=J?'Total do dia':isG()?'Ganho do dia':'Ganho estimado';l1.lastChild.textContent=brl(v.gan);top.append(l1);
  if(J){const g0=+J.prev.gan||0;l1.append(mk$('div','Novas rotas: '+brl(v.gan-g0)+' · já registrado: '+brl(g0),'jdia'))}
  if(!isG()){l2.innerHTML='<div style="color:var(--oks)">Líquido para você</div><div style="font-size:16px;font-weight:700"></div>';l2.lastChild.textContent=brl(v.gan-v.dep);top.append(l2)}
  box.append(top);
  const dd=document.createElement('details');const ds=document.createElement('summary');ds.textContent='Ver cálculo';dd.append(ds);const det=document.createElement('div');det.style.cssText='margin-top:6px;display:grid;gap:2px';dd.append(det);box.append(dd);
  const D=(a,b)=>{const d=document.createElement('div');d.className='row sp';const x=document.createElement('span'),y=document.createElement('span');x.textContent=a;y.textContent=b;d.append(x,y);det.append(d)};
  const RD=J?J.rotas:rotasDraft;
  RD.forEach((r,i)=>{if(+r.ent)D(`${nomeRota(r,i)}: ${+r.ent} × ${brl(+r.un||0)}`,brl((+r.ent||0)*(+r.un||0)));if(+r.fx)D(`${nomeRota(r,i)}: valor fixo`,brl(+r.fx))});
  if(RD.length>1)D('Pacotes entregues no dia',String(v.ent));
  const mm=motoristas().length>1;
  v.bonL.forEach(b=>D(v.bonL.length>1?'Bônus '+empNome(b.e,rotasDraft.find(r=>(r.emp||E[0].id)===b.e))+(mm?' · '+motNome(b.m,rotasDraft.find(r=>(r.mot||motoristas()[0].id)===b.m)):''):'Bônus automático',brl(b.v)));
  {const nomes=[];const E2=empresas();
   const grp={};RD.forEach(r=>{const e=r.emp||E2[0].id;grp[e]=(grp[e]||0)+(+r.ent||0)});
   Object.entries(grp).forEach(([e,n])=>{const em=E2.find(x=>x.id===e);if(em)regrasAplicadas(k,n,em.regras).forEach(r=>nomes.push((r.nome||'Bonificação')+(Object.keys(grp).length>1?' ('+em.nome+')':'')))});
   if(nomes.length){const d=document.createElement('div');d.style.fontSize='12px';d.textContent='Bonificações aplicadas: '+nomes.join(', ');det.append(d)}}
  if(v.bex)D('Bônus manual',brl(v.bex));
  if(v.dep)D('Despesas','− '+brl(v.dep));
  D('Horas trabalhadas',v.hr?fmtH(v.hr):'— informe início e término');
  if(v.hr)D('Ganho por hora (bruto)',brl(v.gan/v.hr));
}
const DW=document.getElementById('f_datew');
function dataChip(){
  const k=$('#f_date').value,t=$('#f_datet');
  if(!k){t.textContent='Data';return}
  const d=new Date(k+'T12:00:00'),cur=k===hoje();
  t.textContent=(cur?'Hoje, ':'')+d.toLocaleDateString('pt-BR',{day:'numeric',month:'short'}).replace(' de ',' ').replace('.','')+(cur||k.slice(0,4)===hoje().slice(0,4)?'':' '+k.slice(0,4));
}
function totDesp(){const t=ddraft.reduce((a,d)=>a+(+d.val||0),0);$('#dtot').textContent=t>0?'+ '+brl(t):'+ Adicionar'}
function drawRotas(){
  const box=$('#rotas');box.innerHTML='';box.classList.toggle('multi',rotasDraft.length>1);
  const E=empresas();
  rotasDraft.forEach((r,i)=>{
    const c=document.createElement('div');c.className='rt';
    if(rotasDraft.length>1){const t=document.createElement('b');t.className='rtit';t.setAttribute('role','heading');t.setAttribute('aria-level','2');t.textContent=CALC.nomeAuto(i);c.append(t)}
    const wrap=(lab,el,cls)=>{const w=document.createElement('div');if(cls)w.className=cls;const l=document.createElement('label');l.textContent=lab+(/^(Entregues|Insucessos|Início|Término)$/.test(lab)?' *':'');w.append(l,el);return w};
    const mk=(f,lab,type,cls)=>{
      const n=document.createElement('input');n.type=type;n.dataset.f=f;
      if(type==='number'){n.step=(f==='un'||f==='bex'||f==='fx')?'0.01':'1';n.inputMode=(f==='un'||f==='bex'||f==='fx')?'decimal':'numeric'}
      if(f==='nome'){n.placeholder=nomeRota({},i);n.maxLength=40}
      if(f==='un'||f==='ent'||f==='fal'||f==='ini'||f==='fim'||f==='par')n.required=true;
      if(f==='ent'||f==='fal'||f==='par')n.placeholder='';
      if(f==='un')n.placeholder='0,00';
      const din=f==='un'||f==='fx'||f==='bex';
      if(din)moeda(n,r[f],v=>{r[f]=v;preview()});else n.value=r[f]==null?'':r[f];
      if(!isG()&&(f==='un'||f==='fx')){n.readOnly=true;n.title='Definido pelo gestor na empresa';n.style.opacity='.75'}
      if(!din)n.oninput=()=>{r[f]=n.value;preview()};
      return wrap(lab,n,cls);
    };
    // data e empresa (como no app: logo abaixo do título, fora do cartão da rota; as demais rotas só escolhem a empresa)
    const tr=document.createElement('div');tr.className='trow';const col=(l,el)=>{const w=document.createElement('div');w.className='tcol';const lb=document.createElement('span');lb.className='tl';lb.textContent=l;lb.setAttribute('aria-hidden','true');w.append(lb,el);return w};
    const perm=empsDe(formMot),orfa=r.emp&&!E.some(x=>x.id===r.emp),naoAss=r.emp&&!orfa&&!perm.some(x=>x.id===r.emp);
    const opcs=perm.map(x=>[x.id,x.nome]);
    if(naoAss)opcs.push([r.emp,empNome(r.emp,r)+' (não associada)']);
    if(orfa)opcs.push([r.emp,(r.en||'Empresa removida')+' (removida)']);
    if(i===0){
      const chip=document.createElement('div');chip.className='chipf';
      const ct=document.createElement('span');chip.append(ct);
      if(perm.length>1||orfa||naoAss){
        const sel=document.createElement('select');sel.setAttribute('aria-label','Empresa');
        opcs.forEach(([id,nm])=>{const o=document.createElement('option');o.value=id;o.textContent=nm;sel.append(o)});
        sel.value=r.emp||perm[0].id;
        ct.textContent=sel.options[sel.selectedIndex]?sel.options[sel.selectedIndex].textContent:'';
        sel.onchange=()=>{r.emp=sel.value;const em=E.find(x=>x.id===sel.value);if(em){r.en=em.nome;if(+em.un)r.un=em.un;r.fx=+em.fx||0}drawRotas();preview()};
        chip.classList.add('chsel');chip.append(sel);chip.insertAdjacentHTML('beforeend',ic('chev','sm'));
      }else ct.textContent=(perm[0]&&perm[0].nome)||r.en||'Empresa';
      tr.append(col('Data',DW),col('Empresa',chip));$('#topo').replaceChildren(tr);
    }else{
      const cs=document.createElement('div');cs.className='fxcs';cs.setAttribute('role','group');cs.setAttribute('aria-label','Empresa da rota '+(i+1));
      opcs.forEach(([id,nm])=>{const b=document.createElement('button');b.type='button';b.className='fxc'+(id===r.emp?' on':'');b.textContent=nm;b.setAttribute('aria-pressed',String(id===r.emp));
        b.onclick=()=>{r.emp=id;const em=E.find(x=>x.id===id);if(em){r.en=em.nome;if(+em.un)r.un=em.un;r.fx=+em.fx||0}drawRotas();preview()};cs.append(b)});
      c.append(cs);
    }
    const gd=(cl,...xs)=>{const d=document.createElement('div');d.className=cl;d.append(...xs);return d};
    c.append(gd('g2',mk('ent','Entregues','number','bn ent'),mk('fal','Insucessos','number','bn fal')));
    c.append(gd('g3',mk('ini','Início','time','sm3'),mk('fim','Término','time','sm3'),mk('par','Paradas','number','sm3')));
    const emR=E.find(x=>x.id===r.emp),fixo=!!emR&&(+emR.fx>0)&&!(+emR.un>0); // empresa paga valor fixo por rota: sem valor por pacote
    if(!isG()&&!fixo&&!(+r.un)){const w=mk$('div','O gestor ainda não definiu o valor por pacote desta empresa.','mut neg');c.append(w)}
    const dt=document.createElement('details');dt.className='more';
    const sm=document.createElement('summary');sm.textContent=(fixo||!isG())?'Detalhes da rota':'Valor por pacote e detalhes da rota';dt.append(sm);
    const g=document.createElement('div');g.className='f2';
    const nm=mk('nome','Nome da rota (opcional)','text');nm.style.gridColumn='1/-1';
    g.append(nm,...(fixo?[]:[mk('un','Valor por pacote (R$)','number')]),...((+r.fx||E.some(x=>+x.fx))?[mk('fx','Valor fixo da rota (R$)','number')]:[]),...(isG()?[mk('bex','Bônus manual (R$)','number')]:[]));
    dt.append(g);c.append(dt);
    if(rotasDraft.length>1){const rm=document.createElement('button');rm.type='button';rm.className='fxr rrm';rm.textContent='Remover rota';rm.setAttribute('aria-label','Remover rota '+(i+1));rm.onclick=()=>{rotasDraft.splice(i,1);drawRotas();preview()};c.append(rm)}
    box.append(c);
  });
  dataChip();
}
$('#radd2').onclick=()=>{rotasDraft.push(novaRota());drawRotas();preview()};
const chkTrava=()=>{
  const k=$('#f_date').value,t=!!k&&travado(k,formMot),pb=$('#f_pedir');
  delete $('#fmsg').dataset.ex;
  $('#fmsg').textContent=t?(fech.fechados.includes(k.slice(0,7))?'Este mês está fechado.':'Lançamento retroativo.')+(pedAberto(k)?' Pedido enviado: aguarde o gestor liberar.':pedRecusado(k)?' O gestor recusou o pedido deste dia.':' Peça ao gestor para liberar este dia.'):'';
  pb.hidden=!(t&&!pedAberto(k));return t};
$('#f_pedir').onclick=()=>{const k=$('#f_date').value;if(k)pedirLib(k)};
// Um motorista pode fazer mais de uma rota por dia: salvar um dia NOVO numa data que já tem registro acrescenta as rotas ao dia existente
// (ver o envio abaixo); não há aviso nem bloqueio. Só a MUDANÇA de data de um dia em edição para uma data ocupada é recusada (o servidor também recusa).
let gravou=null;  // {k,mot} do último dia gravado por este formulário
function chkExiste(){
  const k=$('#f_date').value,m=$('#fmsg'),old=$('#frm').dataset.k;
  const propria=!!gravou&&gravou.k===k&&gravou.mot===formMot;
  const ex=!!old&&!!k&&k!==old&&!propria&&temReg(k,formMot);
  if(ex){if(!m.textContent||m.dataset.ex){m.textContent=msgOcupada(k,formMot);m.className='neg';m.dataset.ex='1'}}
  else if(m.dataset.ex){m.textContent='';delete m.dataset.ex}
  return ex;
}
const esperaMes={};
function carregaMesForm(k){
  const m=k.slice(0,7);if(esperaMes[m])return esperaMes[m];
  if(!precisaCarga(m)&&!mesCarregando.has(m))return Promise.resolve(false);
  const p=mesCarregando.has(m)?new Promise(ok=>{const t=setInterval(()=>{if(!mesCarregando.has(m)){clearInterval(t);ok(true)}},100)}):garantirMes(m);
  return esperaMes[m]=p.finally(()=>{delete esperaMes[m]});
}
$('#f_date').addEventListener('input',()=>{dataChip();preview();chkTrava();chkExiste();
  const k=$('#f_date').value;if(/^20\d\d-/.test(k)&&k<=hoje())carregaMesForm(k).then(()=>{if($('#dlg').open&&$('#f_date').value===k){preview();chkExiste()}})});
// o campo de data fica por cima do botão (invisível): abre o calendário ao tocar/clicar em qualquer ponto
$('#f_date').addEventListener('click',()=>{try{$('#f_date').showPicker()}catch(e){}});
/* rascunho: um dia novo em preenchimento sobrevive a fechar a janela, recarregar ou perder a bateria (fica só neste aparelho) */
const RASK=()=>'entregas_rascunho_'+(eu?eu.id:'');
const rasLer=()=>{try{const r=JSON.parse(localStorage.getItem(RASK())||'null');return r&&Date.now()-r.t<864e5?r:null}catch(e){return null}};
const rasLimpa=()=>{try{localStorage.removeItem(RASK())}catch(e){}};
let rasT=0;
function rasGrava(){
  clearTimeout(rasT);rasT=setTimeout(()=>{
    if(!$('#dlg').open||$('#frm').dataset.k)return;
    const tem=rotasDraft.some(r=>r.ent!==''||+r.fal>0||r.ini||r.fim||r.par!=='');
    if(!tem){rasLimpa();return}
    try{localStorage.setItem(RASK(),JSON.stringify({t:Date.now(),k:$('#f_date').value,mot:formMot,rotas:rotasDraft,...(formRota?{rota:rotaId(formRota)}:{})}))}catch(e){}
  },400);
}
let formVer=null,formSnap=null,formRota=null; // formRota: rota do cronômetro que este formulário vai lançar (apagada do aparelho só quando ele for salvo)
// celular: o formulário ocupa a tela toda e voltar pergunta antes de descartar o que foi digitado (como no app)
const celular=()=>{try{return !!(window.matchMedia&&matchMedia('(max-width:600px)').matches)}catch(e){return false}};
const snapForm=()=>JSON.stringify([$('#f_date').value,formMot,rotasDraft,ddraft]);
const formSujo=()=>formSnap!==null&&snapForm()!==formSnap;
function fechaForm(pergunta){
  if(pergunta&&celular()&&formSujo()&&!confirm('Descartar o que você digitou?\nAs alterações desta tela não foram salvas.'))return false;
  $('#dlg').close();return true;
}
function openForm(k,mot,rota){
  if(!(meta.empresas||[]).length){avisoErro(isG()?'Cadastre uma empresa em Configurações › Cadastro de empresas.':'Nenhuma empresa liberada para você. Fale com o gestor.');return}
  const M=meta.motoristas||[];
  if(!M.length){avisoErro('Cadastre um motorista em Configurações › Cadastro de usuários para lançar rotas.');return}
  gravou=null;salvando=false;{const sv=$('#sv');if(sv)sv.disabled=false}
  formMot=mot||(eu.motorista&&M.some(x=>x.id===eu.id)?eu.id:(lastMot&&M.some(x=>x.id===lastMot)?lastMot:M[0].id));
  const e=k?(docs[k]&&docs[k][formMot]):null, E=empresas();
  $('#dt').textContent=k?'Editar dia':'Registrar dia';
  $('#f_date').value=k||hoje();$('#f_date').max=hoje();
  $('#f_share').hidden=!e;
  $('#fmsg').textContent='';delete $('#fmsg').dataset.ex;$('#fmsg').className='neg';$('#ferr').textContent='';$('#ferr').className='neg';
  const fm=$('#f_mot');
  $('#f_motw').hidden=!(isG()&&M.length>0);
  fm.innerHTML=M.map(x=>`<option value="${esc(x.id)}">${esc(motNome(x.id))}</option>`).join('');fm.value=formMot;fm.disabled=!!k;
  $('#dwrap').hidden=isG();
  ddraft=(e&&!isG())?despDe(e).map(d=>({...d,mot:formMot})):[];drawDesp();
  rotasDraft=[];
  rotasDraft=e?rotasDe(e).map((r,i0)=>rotaEdit(r,i0,formMot,E)):[novaRota()];
  formRota=!k&&rota?rota:null;
  if(formRota){$('#f_date').value=rota.data;rotasDraft[0].ini=rota.ini;rotasDraft[0].fim=rota.fim||''}
  drawRotas();$('#dbody').hidden=true;$('#dtog').setAttribute('aria-expanded','false');
  $('#del').style.display=k?'':'none';
  $('#frm').dataset.k=k||'';
  $('#fhi').textContent=($('#hi')||{}).textContent||'';$('#fnm').textContent=($('#nm')||{}).textContent||'';
  $('#dlg .fbody').scrollTop=0;
  // versão do dia no momento em que foi aberto (e não na hora de salvar)
  formVer=e?{chave:formMot+'|'+k,v:VER[formMot+'|'+k]}:null;
  formSnap=snapForm();
  // vindo do cronômetro, só volta o rascunho desta mesma rota: um rascunho antigo não troca a data nem os horários
  let ras=!k?rasLer():null;if(ras&&formRota&&ras.rota!==rotaId(formRota))ras=null;
  if(ras&&(meta.motoristas||[]).some(x=>x.id===ras.mot)){
    if(!formRota&&ras.rota){const g=rotaLer();if(g&&rotaId(g)===ras.rota)formRota=g}
    formMot=ras.mot;fm.value=formMot;$('#f_date').value=ras.k&&ras.k<=hoje()?ras.k:hoje();
    rotasDraft=ras.rotas.map(r=>({...r,mot:formMot,mn:motNome(formMot)}));drawRotas();
    $('#fmsg').textContent='Rascunho recuperado. Confira e salve.';$('#fmsg').className='mut';
  }
  $('#f_novo').hidden=!ras;
  {const c=$('#f_conf'),m=k&&isG()?conferirMapa()[formMot+'|'+k]:null;c.hidden=!m;c.innerHTML=m?seloConf(m)+'<span>'+esc(m.join('. '))+'.</span>':''}
  preview();chkTrava();chkExiste();
  $('#dlg').showModal();
  // foco no primeiro campo a preencher (motorista, para o gestor; senão, entregues)
  try{const fm0=$('#f_mot'),f1=(!fm0.disabled&&!$('#f_motw').hidden)?fm0:document.querySelector('#rotas input[data-f=ent]');if(f1)f1.focus({preventScroll:true})}catch(e){}
}
// abre o formulário de um dia novo já na data indicada (datas sem registro)
function abrirNovoEm(k){
  openForm();
  const d=$('#f_date');if(!d||!k)return;
  if($('#frm').dataset.k)return;
  d.value=k;d.dispatchEvent(new Event('input',{bubbles:true}));
}
$('#f_novo').onclick=()=>{rasLimpa();$('#f_novo').hidden=true;const k=$('#frm').dataset.k,g=formRota;$('#dlg').close();openForm(k||undefined,undefined,g||undefined)};
['input','change','click'].forEach(ev=>$('#dlg').addEventListener(ev,rasGrava));
$('#f_mot').onchange=()=>{
  formMot=$('#f_mot').value;const pm=empsDe(formMot);
  rotasDraft.forEach(r=>{r.mot=formMot;r.mn=motNome(formMot);if(!pm.some(x=>x.id===r.emp)){const em=pm[0];r.emp=em.id;r.en=em.nome;if(+em.un)r.un=em.un;r.fx=+em.fx||0}});
  ddraft.forEach(d=>d.mot=formMot);drawRotas();preview();chkTrava();chkExiste();
};
// campos principais obrigatórios: o que estiver em branco recebe borda vermelha e nada é salvo
function limpaObrig(el){
  const sel=el?[el]:[...document.querySelectorAll('#dlg [aria-invalid]')];
  if(!el){document.querySelectorAll('#dlg .inv').forEach(w=>w.classList.remove('inv'));document.querySelectorAll('#dlg .obrig').forEach(t=>t.remove())}
  sel.forEach(x=>{x.removeAttribute('aria-invalid');
    const keep=[];(x.getAttribute('aria-describedby')||'').split(/\s+/).filter(Boolean).forEach(i=>{const t=document.getElementById(i);if(t&&t.classList.contains('obrig'))t.remove();else keep.push(i)});
    if(keep.length)x.setAttribute('aria-describedby',keep.join(' '));else x.removeAttribute('aria-describedby')});
}
function validarForm(){
  let nOb=0;
  const marca=(el,w,msg)=>{w.classList.add('inv');el.setAttribute('aria-invalid','true');
    const t=document.createElement('span');t.className='obrig';t.id='ob'+(++nOb);t.textContent=msg||'Obrigatório';if(w.classList.contains('chipf'))w.after(t);else w.append(t);
    el.setAttribute('aria-describedby',[(el.getAttribute('aria-describedby')||'').trim(),t.id].filter(Boolean).join(' '))};
  limpaObrig();
  const bad=[];
  const d=$('#f_date');if(!d.value){marca(d,$('#f_datew'));bad.push(d)}
  document.querySelectorAll('#rotas input[required]').forEach(i=>{
    if(i.readOnly||String(i.value).trim()!=='')return;
    const w=i.parentElement;marca(i,w);bad.push(i);
    const dt=i.closest('details');if(dt)dt.open=true;
  });
  // limites do dia (os mesmos do servidor): inteiros de 0 a 5000; paradas não superam entregues + insucessos
  document.querySelectorAll('#rotas .rt').forEach(rt=>{
    const g=f=>rt.querySelector('input[data-f='+f+']');
    const vl=(i,max)=>{if(!i||i.readOnly||bad.includes(i))return null;const t=String(i.value).trim();if(t==='')return null;const x=Number(t);
      if(!Number.isInteger(x)||x<0||x>max){marca(i,i.parentElement,'Use um número inteiro de 0 a '+max);bad.push(i);return null}return x};
    const e=vl(g('ent'),5000),f=vl(g('fal'),5000),p=vl(g('par'),5000);
    if(p!=null&&e!=null&&p>e+(f||0)){marca(g('par'),g('par').parentElement,'Paradas não podem superar entregues + insucessos ('+(e+(f||0))+')');bad.push(g('par'))}
  });
  const m=$('#ferr');
  if(bad.length){m.textContent='Preencha os campos destacados em vermelho para salvar.';m.className='neg';try{bad[0].focus({preventScroll:true});bad[0].scrollIntoView({block:'center',behavior:'smooth'})}catch(e){}return false}
  return true;
}
$('#dlg').addEventListener('input',ev=>{const w=ev.target.closest&&ev.target.closest('.inv');if(w&&String(ev.target.value).trim()!==''){limpaObrig(ev.target);w.classList.remove('inv');if(!document.querySelector('#dlg .inv')&&$('#ferr').textContent.startsWith('Preencha os campos'))$('#ferr').textContent=''}});
let salvando=false;  // trava síncrona contra duplo toque em Salvar
$('#frm').onsubmit=ev=>{
  ev.preventDefault();
  if(salvando||!$('#dlg').open)return;
  $('#ferr').textContent='';
  const old=$('#frm').dataset.k, mot=formMot;
  if($('#f_date').value&&chkTrava())return;
  if(!validarForm())return;
  const k=$('#f_date').value;
  // mês fora dos últimos 90 dias: é preciso saber se o dia já existe antes de gravar (senão o servidor recusa por conflito)
  {const m0=k.slice(0,7);if(k<=hoje()&&(precisaCarga(m0)||mesCarregando.has(m0))){
    $('#ferr').textContent='Conferindo os registros de '+mname(m0)+'…';$('#ferr').className='mut';const sv=$('#sv');if(sv)sv.disabled=true;
    carregaMesForm(k).then(()=>{if(sv)sv.disabled=false;if(!$('#dlg').open||$('#f_date').value!==k)return;
      if(mesErro[m0]){$('#ferr').textContent=mesErro[m0];$('#ferr').className='neg';return}$('#frm').onsubmit(new Event('submit',{cancelable:true}))});
    return}}
  if(old&&old!==k&&temReg(k,mot)){chkExiste();$('#ferr').textContent=msgOcupada(k,mot);$('#ferr').className='neg';return}
  rotasDraft.forEach(r=>{r.mot=mot;r.mn=motNome(mot)});ddraft.forEach(d=>d.mot=mot);
  const prev=docs[old||k]&&docs[old||k][mot];
  // dia novo numa data que já tem registro deste motorista: as rotas novas entram depois das que já existem (versão atual do dia)
  const junta=juntaDia(k,mot);
  const v=montarDia(k,junta?junta.rotas:rotasDraft,junta?junta.desp:ddraft,'',prev);
  delete v.base;
  const falha=t=>{$('#ferr').textContent=t;$('#ferr').className='neg'};
  if(k>hoje()){falha(MSG.data_futura);return}
  if(v.hr>24){falha(MSG.jornada_impossivel);return}
  const longa=v.rotas.find(r=>r.hr>16);
  if(longa&&!confirm(`Uma rota ficou com ${fmtH(longa.hr)} (${longa.ini} às ${longa.fim}). Está certo?`))return;
  lastMot=mot;
  salvando=true;{const sv=$('#sv');if(sv)sv.disabled=true}gravou={k,mot};
  if(formRota){rotaApaga(formRota);formRota=null}
  rasLimpa();const nNovas=rotasDraft.length;saveEntry(k,v,old&&old!==k?old:'',formVer&&formVer.chave===mot+'|'+(old||k)?formVer.v:undefined); month=k.slice(0,7); $('#dlg').close();
  if(junta)aviso((nNovas>1?'Rotas adicionadas':'Rota adicionada')+' ao dia '+dbr(k)+'.');
};
$('#del').onclick=()=>{
  const k=$('#frm').dataset.k,mot=formMot,bk=k&&docs[k]&&docs[k][mot]?JSON.parse(JSON.stringify(docs[k][mot])):null;
  if(k)delEntry(k);$('#dlg').close();
  if(bk)avisoAcao('Dia '+fd(k)+' excluído.','Desfazer',()=>{formMot=mot;putDia(k,mot,bk)});
};
// resumo do dia salvo, para mandar por mensagem
$('#f_share').onclick=async()=>{
  const k=$('#frm').dataset.k,d=k&&docs[k]&&docs[k][formMot];if(!d)return;
  const t=CALC.resumoTexto(k,d,motNome(formMot));
  try{if(navigator.share){await navigator.share({text:t});return}await navigator.clipboard.writeText(t);$('#ferr').textContent='Resumo copiado. Cole na conversa.';$('#ferr').className='mut'}
  catch(e){if(e.name!=='AbortError'){$('#ferr').textContent='Não foi possível compartilhar neste aparelho.';$('#ferr').className='neg'}}
};
$('#x').onclick=()=>$('#dlg').close();
$('#fback').onclick=()=>fechaForm(true);
$('#dlg').addEventListener('cancel',ev=>{if(celular()&&formSujo()){ev.preventDefault();fechaForm(true)}});
$('#dlg').addEventListener('close',()=>{formSnap=null});
$('#add').onclick=()=>openForm();
$('#add2').onclick=()=>openForm();

