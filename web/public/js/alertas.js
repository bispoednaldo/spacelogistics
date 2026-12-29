/* ===== Alertas: o que mudou, com contexto e sugestão. Sem conversa: a pessoa lê e age =====
   Os números e a decisão de avisar vêm de lib/alertas.js. O gestor responde no servidor; o motorista, só neste aparelho. */
const AREK=()=>'entregas_alertas_'+(eu&&eu.id);
const aleLocais=()=>{try{const a=JSON.parse(localStorage.getItem(AREK())||'[]');return Array.isArray(a)?a:[]}catch(e){return []}};
const aleTextos=()=>(ultBoot&&ultBoot.alertaTextos)||[];
const aleDias=()=>{const L=[];Object.keys(docs).forEach(k=>Object.keys(docs[k]).forEach(m=>L.push({mot:m,data:k,dia:docs[k][m]})));return L};
let aleSel='',aleFoco=''; // alerta com a escolha do motivo aberta
function alertas(){
  if(!eu)return [];
  if(isG())return ALERTAS.gestor({dias:aleDias(),usuarios:USERS,empresas:meta.empresas||[],resp:(ultBoot&&ultBoot.alertaRespostas)||[],hoje:hoje(),
    vencendo:(fech.liberacoes||[]).filter(l=>{const t=new Date(l.expira.replace(' ','T')+'Z')-Date.now();return t>0&&t<864e5}).length});
  if(!eu.motorista)return [];
  const D=[];Object.keys(DESPL).forEach(k=>(DESPL[k]||[]).forEach(d=>D.push({data:k,cat:d.cat,val:+d.val||0})));
  return ALERTAS.motorista({dias:aleDias().filter(x=>x.mot===eu.id),meta:+lerMeta().mes||0,desp:D,resp:aleLocais(),hoje:hoje()});
}
const resumoDia=()=>isG()&&aleDias().length?ALERTAS.resumo({dias:aleDias(),usuarios:USERS,hoje:hoje()}):null;
function pintaAle(){const n=isG()?alertas().length:0;document.querySelectorAll('[data-aln]').forEach(x=>{x.hidden=!n;x.innerHTML=n?`${n}<span class="sr"> ${n===1?'alerta':'alertas'}</span>`:''})}
const nbs=t=>esc(t).replace(/R\$ /g,'R$\u00a0'); // valor não quebra no meio da linha
const aleIcone=a=>a.tom==='bom'?'trofeu':a.tom==='info'?'target':'alert';
function alertaHtml(a,cls='card'){
  const t=ALERTAS.texto(a,aleTextos()),i=a.ir,b=(k,x,c='')=>`<button type="button" class="${c}" data-al="${k}" data-ch="${esc(a.chave)}">${x}</button>`;
  const ir=i.tela==='motorista'?`<button type="button" class="p" data-dx-mot="${esc(i.mot)}">`:i.tela==='empresa'?`<button type="button" class="p" data-dx-emp="${esc(i.id)}">`:`<button type="button" class="p" data-al="ir" data-ch="${esc(a.chave)}">`;
  const pe=aleSel===a.chave?`<div role="group" aria-label="O que explica?"><p class="cx" tabindex="-1" data-alp>O que explica?</p><div class="mts">${ALERTAS.MOTIVOS.map(([k,n])=>`<button type="button" data-al="mot" data-m="${k}" data-ch="${esc(a.chave)}">${n}</button>`).join('')}${b('mot','Sem motivo')}${b('volta','Voltar','g')}</div></div>`
    :`<div class="pdb">${view==='res'&&i.tela==='inicio'?'':ir+ALERTAS.ROTULO[i.tela]+'</button>'}${b('ok',isG()?'Já resolvi':'Entendi')}${view==='ale'?b('nao','Não é útil','g'):''}</div>`;
  return `<article class="${cls} ala ${a.tom}" data-ala="${esc(a.chave)}"><h3>${ic(aleIcone(a))} ${esc(a.titulo)}</h3><p>${nbs(a.fato)}</p>${t.contexto?`<p class="cx">${nbs(t.contexto)}</p>`:''}<p class="sg">${ic('ideia')}<span><span class="sr">Sugestão: </span>${nbs(t.sugestao)}</span></p>${pe}</article>`;
}
// semana de cada motorista pelos quatro pontos: dias, pacotes, insucessos e taxa
const desempenhos=()=>isG()?ALERTAS.desempenho({dias:aleDias(),usuarios:USERS,empresas:meta.empresas||[],hoje:hoje()}):[];
let aleTodosD=false;
function desempenhoHtml(d){
  const t=ALERTAS.texto(d,aleTextos()),id='dsp-'+esc(d.alvo);
  return `<article class="card dsp" aria-labelledby="${id}"><div class="dst"><h3 id="${id}">${ic('user')} ${esc(d.nome)}</h3><span class="${['igual','menos','novo'].includes(d.nivel)?'mut':'sel'+(d.nivel==='bom'?' ok':'')}">${esc(d.rotulo)}</span></div><p class="cx">${esc(d.periodo)}${d.itens[0].antes?' · média: semanas anteriores em que rodou':''}</p>
    <dl class="dsq">${d.itens.map(i=>`<div><dt>${i.rot}</dt><dd><b class="${i.tom==='bom'?'pos':i.tom==='ruim'?'neg':''}">${esc(i.v)}${i.tom?`<span class="sr">, ${i.tom==='bom'?'melhor':'pior'} que a média</span>`:''}</b>${i.antes?`<span class="mut">média ${esc(i.antes)}</span>`:''}</dd></div>`).join('')}</dl>
    <p>${nbs(t.contexto)}</p><p class="sg">${ic('ideia')}<span><span class="sr">Sugestão: </span>${nbs(t.sugestao)}</span></p>
    <div class="pdb"><button type="button" data-dx-mot="${esc(d.alvo)}" aria-label="Ver ficha de ${esc(d.nome)}">Ver ficha</button></div></article>`;
}
function desempenhosHtml(){
  const L=desempenhos(),V=aleTodosD?L:L.slice(0,4);if(!L.length)return '';
  return `<h3 class="dspt">Desempenho dos motoristas</h3>${V.map(desempenhoHtml).join('')}${L.length>V.length?`<button type="button" data-ale-todos>Ver mais ${plu(L.length-V.length,'motorista','motoristas')}</button>`:''}`;
}
document.addEventListener('click',ev=>{if(ev.target.closest&&ev.target.closest('[data-ale-todos]')){aleTodosD=true;aleFoco='.dsp:nth-of-type(5) button';aleRepinta()}});
function resumoHtml(r){
  const t=ALERTAS.texto({...r,ctx:[],sug:''},aleTextos()),n=pendencias().n;
  return `<section class="card ale-r"><h3>${ic('manha')} ${esc(r.titulo)}</h3><p class="rd">${esc(r.dia)}</p>${t.contexto?`<p>${nbs(t.contexto)} ${nbs(t.sugestao)}</p>`:''}${r.linhas.length?`<ul>${r.linhas.map(l=>`<li><b>${esc(l.t)}:</b> ${nbs(l.x)}</li>`).join('')}</ul>`:''}${n?`<div class="pdb" style="margin-top:var(--s3)"><button type="button" data-ir="pend">Ver ${plu(n,'pendência','pendências')}</button></div>`:''}</section>`;
}
// Início: o alerta mais importante (motorista) ou o resumo de ontem em uma linha e o alerta mais importante (gestor)
function cartaoAlertas(){
  const L=alertas(),r=resumoDia(),tem=r&&!r.vazio,R=msgNovos(),n=L.length+R.length;if(!n&&!tem)return '';
  const todos=n>1||tem;
  return `<section class="card alc" aria-labelledby="alc-t"><div class="row sp"><b id="alc-t">${ic('ideia')} Alertas${n?' · '+n:''}</b>${todos?`<button type="button" class="lnk" data-ir="ale" aria-label="Ver todos os alertas">Ver todos</button>`:''}</div>${tem?`<p class="mut" style="margin:0 0 var(--s2)">${esc(r.titulo)}: ${esc(r.dia)}</p>`:''}${R.length?recadoHtml(R[0],''):L.length?alertaHtml(L[0],''):''}</section>`;
}
function renderAle(){
  const L=alertas(),r=resumoDia();
  $('#v-ale').innerHTML=(isG()?'<h2>Alertas</h2>':`<div class="destp"><button type="button" class="dvolta" data-ir="res" aria-label="Voltar ao Início">${ic('left')}</button><h2>Alertas</h2></div>`)
    +`<div class="ale-l">${r?resumoHtml(r):''}${desempenhosHtml()}${isG()?msgForm():msgNovos().map(x=>recadoHtml(x)).join('')}${L.map(a=>alertaHtml(a)).join('')||(msgNovos().length?'':`<div class="card pdz" role="status">${ic('feito')}<b>Nenhum alerta novo. Quando algo mudar, aparece aqui.</b></div>`)}${isG()?'':msgLidos()}</div>`
    +`<p class="mut ale-n">Os números são calculados pelo sistema. As análises e as sugestões podem ser escritas por IA.</p>`;
}
const aleRepinta=()=>{render();if(aleFoco){const x=document.querySelector(aleFoco);if(x)x.focus({preventScroll:true});aleFoco=''}};
// resp: 'resolvido' | 'inutil' | '' (desfaz)
async function aleResponde(a,resp,motivo){
  if(isG()){
    const r=await api('PUT','/alertas',{chave:a.chave,tipo:a.tipo,alvo:a.alvo,resp,motivo:motivo||''});
    const f=b=>{if(b)b.alertaRespostas=r.respostas||[]};f(ultBoot);try{const c=lerCache();if(c&&c!==ultBoot){f(c);gravarCache(c)}}catch(e){}
  }else{
    const L=aleLocais().filter(x=>x.chave!==a.chave);if(resp)L.push({tipo:a.tipo,alvo:a.alvo,chave:a.chave,resp,em:hoje()});
    try{localStorage.setItem(AREK(),JSON.stringify(L.slice(-120)))}catch(e){throw new ApiErr('http','armazenamento')}
  }
  aleSel='';aleFoco='#v-'+view+' [data-al],#v-'+view+' [data-ir]';aleRepinta();
}
document.addEventListener('click',async ev=>{
  const b=ev.target.closest&&ev.target.closest('[data-al]');if(!b)return;const k=b.dataset.al,a=alertas().find(x=>x.chave===b.dataset.ch);if(!a){render();return}
  if(k==='ir'){const i=a.ir;if(i.tela==='dia')openForm(i.data,i.mot||eu.id);else if(i.tela==='liberacoes')setView('cfg');else setView({desempenho:'des',dias:'dias',meta:'meta',inicio:'res'}[i.tela]||'res');return}
  if(k==='ok'&&isG()){aleSel=a.chave;aleFoco='[data-alp]';aleRepinta();return}
  if(k==='volta'){aleSel='';aleFoco='[data-al=ok]';aleRepinta();return}
  const resp=k==='nao'?'inutil':'resolvido',m=b.dataset.m||'';
  b.closest('.ala').querySelectorAll('button').forEach(x=>{x.disabled=true});
  try{await aleResponde(a,resp,m);avisoAcao(k==='nao'?'Certo. Vou mostrar menos alertas como este.':isG()?'Alerta resolvido.':'Alerta guardado.','Desfazer',()=>aleResponde(a,'').catch(e=>avisoErro(semRede(e))))}
  catch(e){render();avisoErro(e.codigo==='armazenamento'?'Não foi possível guardar neste aparelho.':semRede(e))}
});
