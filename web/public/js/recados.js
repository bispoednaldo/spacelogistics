/* ===== Mensagens do gestor para os motoristas (tela Alertas) =====
   O gestor escreve e escolhe quem recebe; chega como notificação e fica nos Alertas do motorista até ele tocar em Entendi. */
const REC_MAX=300;
let msgD={id:'',texto:'',fora:new Set(),msg:'',erro:false}; // o que está sendo escrito continua ao redesenhar a tela
const msgEnv=()=>(ultBoot&&ultBoot.recadosEnviados)||[];
const msgMeus=()=>!isG()&&eu&&eu.motorista?((ultBoot&&ultBoot.recados)||[]):[];
const msgNovos=()=>msgMeus().filter(r=>!r.lido);
const msgMots=()=>USERS.filter(u=>u.motorista&&u.ativo).sort((a,b)=>(a.nome||'').localeCompare(b.nome||'','pt-BR'));
// data e hora de Brasília: "21/12 às 23:50"
const msgEm=t=>{const d=new Date(Date.parse(String(t).replace(' ','T')+'Z')-3*3600e3);return isNaN(d)?'':d.toISOString().slice(8,10)+'/'+d.toISOString().slice(5,7)+' às '+d.toISOString().slice(11,16)};
const msgNomes=L=>L.length<2?L.join(''):L.slice(0,-1).join(', ')+' e '+L[L.length-1];
function recadoHtml(r,cls='card'){return `<article class="${cls} ala" data-rec="${esc(r.id)}"><h3>${ic('recado')} Mensagem de ${esc(r.de)}</h3><p class="rtx">${esc(r.texto)}</p><p class="cx">${msgEm(r.em)}</p><div class="pdb"><button type="button" class="p" data-rc="lido" data-id="${esc(r.id)}">Entendi</button></div></article>`}
function msgLidos(){
  const L=msgMeus().filter(r=>r.lido).slice(0,5);if(!L.length)return '';
  return `<section class="card rec"><h3>Mensagens já lidas</h3><ul>${L.map(r=>`<li><div><p>${esc(r.texto)}</p><div class="mut">${esc(r.de)} · ${msgEm(r.em)}</div></div></li>`).join('')}</ul></section>`;
}
function msgLeitura(r){
  const l=r.para.filter(p=>p.lido).length;if(r.para.length===1)return `${esc(motNome(r.para[0].mot))} · ${l?'Lida':'Ainda não lida'}`;
  return l===r.para.length?`Lida pelos ${l} motoristas`:`Lida por ${l} de ${r.para.length} motoristas`;
}
function msgForm(){
  const M=msgMots(),E=msgEnv().slice(0,5),b=(id,t,on)=>`<button type="button" data-rc="para" data-id="${esc(id)}" aria-pressed="${on}">${esc(t)}</button>`,todos=!M.some(m=>msgD.fora.has(m.id));
  if(!M.length)return '';
  return `<section class="card rec" aria-labelledby="rec-t"><h3 id="rec-t">${ic('recado')} Enviar alerta aos motoristas</h3>`
    +(M.length>1?`<div class="rec-p" role="group" aria-label="Quem recebe">${b('','Todos',todos)}${M.map(m=>b(m.id,m.nome||'Motorista',!todos&&!msgD.fora.has(m.id))).join('')}</div>`:`<div class="mut">Para ${esc(M[0].nome||'Motorista')}</div>`)
    +`<div><label for="rec-x">Mensagem</label><textarea id="rec-x" maxlength="${REC_MAX}" aria-describedby="rec-d">${esc(msgD.texto)}</textarea><div class="rec-n mut"><span id="rec-d">Aparece na tela bloqueada do celular. Evite valores e dados pessoais.</span><span id="rec-c">${msgD.texto.length}/${REC_MAX}</span></div></div>`
    +`<p class="${msgD.erro?'neg':'mut'}" id="rec-m" role="status" style="margin:0"${msgD.msg?'':' hidden'}>${esc(msgD.msg)}</p><button type="button" class="p" data-rc="envia"${msgD.texto.trim()?'':' disabled'}>Enviar alerta</button>`
    +(E.length?`<ul aria-label="Alertas enviados">${E.map(r=>`<li><div><p>${esc(r.texto)}</p><div class="mut">${msgEm(r.em)} · ${msgLeitura(r)}</div></div><button type="button" class="g" data-rc="apaga" data-id="${esc(r.id)}" aria-label="Apagar a mensagem de ${msgEm(r.em)}">Apagar</button></li>`).join('')}</ul>`:'')+`</section>`;
}
function msgBoot(f){f(ultBoot);try{const c=lerCache();if(c&&c!==ultBoot){f(c);gravarCache(c)}}catch(e){}}
document.addEventListener('input',ev=>{
  if(ev.target.id!=='rec-x')return;msgD.texto=ev.target.value;msgD.id='';msgD.msg='';$('#rec-c').textContent=msgD.texto.length+'/'+REC_MAX;$('#rec-m').hidden=true;$('[data-rc=envia]').disabled=!msgD.texto.trim();
});
document.addEventListener('click',async ev=>{
  const b=ev.target.closest&&ev.target.closest('[data-rc]');if(!b)return;const k=b.dataset.rc,id=b.dataset.id||'',foco=s=>{render();const x=document.querySelector(s);if(x)x.focus({preventScroll:true})};
  if(k==='para'){
    const M=msgMots(),todos=!M.some(m=>msgD.fora.has(m.id));msgD.id='';msgD.msg='';
    if(!id)msgD.fora=new Set();
    else if(todos)msgD.fora=new Set(M.filter(m=>m.id!==id).map(m=>m.id)); // saindo de "Todos": fica só quem foi tocado
    else{msgD.fora[msgD.fora.has(id)?'delete':'add'](id);if(M.every(m=>msgD.fora.has(m.id)))msgD.fora=new Set()}
    foco(`[data-rc=para][data-id="${id}"]`);return}
  b.disabled=true;
  try{
    if(k==='envia'){
      const para=msgMots().filter(m=>!msgD.fora.has(m.id));msgD.id=msgD.id||(window.crypto&&crypto.randomUUID?crypto.randomUUID():'r'+Date.now()+Math.random().toString(36).slice(2)); // o mesmo envio repetido não duplica
      b.textContent='Enviando…';const r=await api('POST','/recados',{id:msgD.id,para:para.map(m=>m.id),texto:msgD.texto});
      msgBoot(x=>{if(x)x.recadosEnviados=r.recadosEnviados||[]});const s=(r.semAviso||[]).map(motNome);
      msgD={id:'',texto:'',fora:msgD.fora,erro:false,msg:'Alerta enviado.'+(s.length?` ${msgNomes(s)} ${s.length>1?'vão ver ao abrir o app: não têm':'vai ver ao abrir o app: não tem'} notificações ativas.`:'')};foco('#rec-x');
    }else if(k==='apaga'){
      if(!confirm('Apagar esta mensagem? Ela some da tela dos motoristas.')){b.disabled=false;return}
      const r=await api('DELETE','/recados/'+id);msgBoot(x=>{if(x)x.recadosEnviados=r.recadosEnviados||[]});foco('#rec-x');aviso('Mensagem apagada.');
    }else if(k==='lido'){
      const r=await api('PUT','/recados/'+id+'/lido');msgBoot(x=>{((x&&x.recados)||[]).forEach(y=>{if(y.id===id)y.lido=r.lido})});foco('#v-'+view+' button');
    }
  }catch(e){if(k==='envia'){msgD.erro=true;msgD.msg=semRede(e);foco('[data-rc=envia]')}else{b.disabled=false;avisoErro(semRede(e));if(e.tipo==='http')carregar(true)}}
});
