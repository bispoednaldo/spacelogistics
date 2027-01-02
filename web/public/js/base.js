const $=s=>document.querySelector(s);
const ic=(n,c='')=>`<svg class="ic ${c}" aria-hidden="true" focusable="false"><use href="#i-${n}"/></svg>`;
// campos de valor/percentual: texto com vírgula, sempre exibidos com duas casas (2,50)
const parseBR=x=>{let t=String(x==null?'':x).replace(/[\sR$%]/g,'');if(!t)return 0;if(t.includes(','))t=t.replace(/\./g,'').replace(',','.');const v=parseFloat(t);return isFinite(v)?v:0};
function moeda(n,v,set){
  n.type='text';n.inputMode='decimal';n.autocomplete='off';n.removeAttribute('step');n.removeAttribute('min');n.removeAttribute('max');
  n.value=(v===''||v==null||!(+v))?'':(+v).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
  n.addEventListener('input',()=>set(parseBR(n.value)));
  n.addEventListener('blur',()=>{if(n.value.trim()!=='')n.value=(parseBR(n.value)).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})});
  return n;
}
const pf=n=>(+n||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
const plu=(n,a,p)=>(typeof num==='function'?num(n,0):String(n))+' '+(+n===1?a:p);
const pct=n=>isFinite(n)?pf(n*100)+'%':'—';
const brl=n=>(n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const num=(n,d=1)=>(n||0).toLocaleString('pt-BR',{maximumFractionDigits:d});

// "hoje" é sempre o de Brasília (UTC-3), igual ao do servidor, e corrigido pela diferença entre o relógio do aparelho e o do servidor
let SKEW=0,PEDIDOS=[],ultAtu=0;
const FMT_SP=(()=>{try{return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'})}catch(e){return null}})();
const HORA_SP=(()=>{try{return new Intl.DateTimeFormat('en-GB',{timeZone:'America/Sao_Paulo',hour:'2-digit',hourCycle:'h23'})}catch(e){return null}})();
function hoje(){
  const t=Date.now()+SKEW;
  if(FMT_SP){const s=FMT_SP.format(new Date(t));if(/^\d{4}-\d\d-\d\d$/.test(s))return s}
  return new Date(t-3*3600e3).toISOString().slice(0,10);
}
// o resto do app nunca usa o relógio/fuso do aparelho para decidir dia, mês ou saudação: usa estes
const hojeBR=()=>{const k=hoje();return k.slice(8)+'/'+k.slice(5,7)+'/'+k.slice(0,4)};
function horaSP(){try{if(HORA_SP){const h=parseInt(HORA_SP.format(new Date(Date.now()+SKEW)),10);if(h>=0&&h<24)return h}}catch(e){}return new Date(Date.now()+SKEW-3*3600e3).getUTCHours()}
let entries={}, meta={ganho:0,suc:98,empresas:[],motoristas:[]}, month=hoje().slice(0,7), tab='res';
let eu=null, docs={}, USERS=[], formMot=null, lastMot=null;
let desde='', mesesSrv=[], fech={fechados:[],liberacoes:[]}, carregados=new Set();
// usuário com os dois perfis escolhe, em Conta, se usa o app como gestor ou como motorista ("meu painel")
const MODOK='entregas_modo';let modoP=false,ultBoot=null;
const isG=()=>!!(eu&&eu.gestor&&!modoP);
/* despesas são do motorista: ficam SÓ neste aparelho (nunca vão ao servidor nem ao gestor) */
const DK='entregas_desp_';let DESPL={};
const dkey=()=>DK+(eu&&eu.id);
const BKD=()=>'entregas_bkp_desp_'+(eu&&eu.id);
const ultBkpDesp=()=>{try{return localStorage.getItem(BKD())||''}catch(e){return ''}};
// backup automático semanal: se há despesas lançadas e a última cópia automática tem 7 dias ou mais, guarda uma nova cópia
// (mantém as 4 últimas). As cópias ficam só neste aparelho, como as próprias despesas: nada vai ao servidor nem ao gestor.
const BKA=()=>'entregas_bkpauto_desp_'+(eu&&eu.id);
function bkpAutoLer(){try{const a=JSON.parse(localStorage.getItem(BKA())||'[]');return Array.isArray(a)?a:[]}catch(e){return []}}
function bkpAuto(){
  try{
    if(!eu||!eu.motorista||isG()||!Object.keys(DESPL).length)return false;
    const L=bkpAutoLer(),u=L.length?L[L.length-1].d:'';
    if(u&&(new Date(hoje()+'T12:00:00')-new Date(u+'T12:00:00'))/864e5<7)return false;
    L.push({d:hoje(),x:JSON.parse(JSON.stringify(DESPL))});
    localStorage.setItem(BKA(),JSON.stringify(L.slice(-4)));return true;
  }catch(e){return false}   // sem espaço/armazenamento indisponível: não atrapalha o app
}
function lerDesp(){try{DESPL=JSON.parse(localStorage.getItem(dkey())||'{}')||{}}catch(e){DESPL={}}}
function gravDesp(){try{localStorage.setItem(dkey(),JSON.stringify(DESPL))}catch(e){avisoErro('Não foi possível guardar as despesas neste aparelho.')}}
const despDoDia=k=>{const L=DESPL[k]||[];return {desp:L.map(d=>({cat:d.cat,val:+d.val,mot:eu.id})),dep:L.reduce((a,d)=>a+(+d.val||0),0)}};
// só os dias do próprio motorista recebem as despesas guardadas; o gestor nunca as vê
const comDesp=(k,mot,d)=>(d&&eu&&mot===eu.id&&!isG())?{...d,...despDoDia(k)}:d;

/* ---------- API (Cloudflare Pages Functions + D1; login pelo Zero Trust Access) ---------- */
class ApiErr extends Error{constructor(tipo,codigo,dados){super(codigo||tipo);this.tipo=tipo;this.codigo=codigo;this.dados=dados||{}}}
// prazo de espera: sem resposta em 12 s vale como falha de rede (backup/restauração/recálculo têm prazo maior)
const PRAZO_API=12000,PRAZO_LONGO=90000;
async function api(method,path,body,cab){
  let r;const ac=typeof AbortController==='function'?new AbortController():null;
  const t=ac?setTimeout(()=>ac.abort(),/^\/(backup|recalcular)/.test(path)?PRAZO_LONGO:PRAZO_API):0;
  try{r=await fetch('/api'+path,{method,headers:{'x-app':'1','content-type':'application/json',...(cab||{})},body:body==null?undefined:JSON.stringify(body),credentials:'same-origin',redirect:'manual',cache:'no-store',signal:ac?ac.signal:undefined})}
  catch(e){clearTimeout(t);throw new ApiErr('rede',e&&e.name==='AbortError'?'tempo_esgotado':'')}
  clearTimeout(t);
  // redirecionamento opaco = o Access mandou para a tela de login; 401 em JSON = a API não reconheceu o login (códigos diferentes)
  if(r.type==='opaqueredirect')throw new ApiErr('sessao','redirecionado');
  if(r.status===401){let c='nao_autenticado';try{c=(await r.json()).erro||c}catch(e){}throw new ApiErr('sessao',c)}
  // limite de envios ou falha do servidor: o item fica na fila e sai no próximo envio
  if(r.status===429||r.status>=500){let c='';try{c=(await r.json()).erro}catch(e){}throw new ApiErr('rede',c||('http_'+r.status))}
  const ct=(r.headers&&r.headers.get('content-type'))||'';
  if(!ct.includes('json'))throw new ApiErr(r.ok?'sessao':'rede',r.ok?'resposta_html':'http_'+r.status); // página de login do Access no lugar do JSON
  let j={};try{j=await r.json()}catch(e){}
  if(!r.ok)throw new ApiErr('http',j.erro||('http_'+r.status),j);
  return j;
}
const MSG={email_invalido:'E-mail inválido.',sem_perfil:'Marque pelo menos um perfil: gestor ou motorista.',motorista_sem_empresa:'Associe pelo menos uma empresa ao motorista.',
  email_ja_cadastrado:'Já existe um usuário com esse e-mail.',nao_remover_proprio_gestor:'Você não pode tirar o seu próprio perfil de gestor, nem desativar ou excluir a si mesmo.',
  ultimo_gestor:'É preciso manter pelo menos um gestor ativo.',tem_registros:'Este usuário já tem registros lançados. Desative-o em vez de excluir.',
  empresa_nao_liberada:'Esta empresa não está liberada para o motorista.',empresa_invalida:'Empresa inexistente. Atualize a página.',so_gestor:'Apenas gestores podem fazer isso.',
  so_proprios_dados:'Você só pode alterar os seus próprios registros.',sem_rotas:'Inclua ao menos uma rota.',backup_invalido:'Backup inválido.',motorista_inexistente:'Motorista não encontrado.',
  horario_invalido:'Horário inválido. Use de 00:00 a 23:59.',jornada_impossivel:'As rotas somam mais de 24 horas. Confira início e término.',data_futura:'Essa data ainda não chegou.',
  erro_interno:'O servidor não conseguiu gravar este envio.',config_invalida:'Configuração inválida. Recarregue a página.',
  recado_texto:'Escreva a mensagem, com até 300 caracteres.',recado_destino:'Escolha ao menos um motorista.',recado_invalido:'Não foi possível enviar. Atualize a página e tente de novo.',
  pedido_inexistente:'Este pedido já foi respondido.',aparelho_invalido:'Este navegador não foi aceito para notificações.',motivo_obrigatorio:'Informe o motivo do pedido.',mes_fechado:'Este mês está fechado. Peça ao gestor para liberar a edição.',retroativo:'Lançamento retroativo: peça ao gestor para liberar este dia.',periodo_invalido:'Período inválido.',pagamento_mudou:'Este pagamento mudou em outro lugar. Atualize a página.',periodo_aberto:'Este período ainda não terminou.',empresa_inexistente:'Empresa não encontrada. Atualize a página.',mes_invalido:'Mês inválido.',escopo_invalido:'Escolha dia, semana ou mês.',data_invalida:'Data inválida.',conflito:'Este dia foi alterado em outro lugar.',data_ocupada:'Já existe um registro na nova data. Abra-o para editar.',
  csrf:'Requisição recusada. Atualize a página.',grande:'Arquivo grande demais.',
  meta_invalida:'Meta inválida. Confira os valores.',quinzena_invalida:'Quinzena inválida.',pago_invalido:'Pedido de pagamento inválido.',mes_futuro:'Esse mês ainda não chegou.',valor_invalido:'Valor pago inválido.',valor_implausivel:'Valor fora do permitido.',
  conflito_config:'As empresas foram alteradas por outra pessoa enquanto você editava. A lista foi recarregada: confira e refaça a sua alteração.',
  conferencia_invalida:'Não foi possível registrar a conferência. Recarregue a página.',
  empresas_vazias:'Não é possível salvar sem nenhuma empresa. Mantenha ao menos uma.',empresa_repetida:'Há duas empresas com o mesmo identificador. Revise o cadastro.',caminho_invalido:'Endereço inválido.',muitos_pedidos:'Você já tem muitos pedidos abertos. Aguarde o gestor responder.',acesso_indisponivel:'Servidor temporariamente indisponível. O que falta enviar continua guardado e será enviado de novo.'};
const errMsg=e=>e.tipo==='rede'&&e.codigo==='acesso_indisponivel'?MSG.acesso_indisponivel:e.tipo==='rede'?'Sem conexão. A alteração fica pendente e é enviada quando a conexão voltar.':e.tipo==='sessao'?'Sua sessão expirou. Recarregue a página para entrar de novo.':(MSG[e.codigo]||(e.dados&&typeof e.dados.msg==='string'&&e.dados.msg)||'Não foi possível concluir ('+(e.codigo||'erro')+').');
// anuncia mudanças de tela/mês para leitores de tela
function anunciar(t){const l=document.getElementById('live');if(!l)return;l.textContent='';setTimeout(()=>{l.textContent=t},30)}
/* ---------- avisos (toasts) ----------
   informação: some depois de um tempo proporcional ao texto (mín. 8 s, ≈60 ms por caractere, máx. 30 s);
   erro/alerta: fica até a pessoa tocar em "Fechar" (ou Esc); o contador pausa com o dedo, o mouse ou o foco sobre o aviso;
   até 3 avisos empilhados: um aviso novo só substitui outro depois do tempo mínimo; "Desfazer" fica ao menos 10 s. */
const AV_MIN=8000,AV_MAX_MS=30000,AV_POR_CHAR=60,AV_DESFAZER=10000,AV_PILHA=3,AV_SK='entregas_avisos';
let AVS=[];
const avMs=t=>Math.min(AV_MAX_MS,Math.max(AV_MIN,String(t).length*AV_POR_CHAR));
function avSalva(){try{const L=AVS.filter(a=>a.erro&&!a.acao).map(a=>({t:a.texto,c:a.criado}));if(L.length)sessionStorage.setItem(AV_SK,JSON.stringify(L));else sessionStorage.removeItem(AV_SK)}catch(e){}}
function avPinta(){const x=$('#toast');if(x)x.hidden=!AVS.length;avAncora();avSalva()}
/* o <dialog> modal vai para a camada superior do navegador e deixa o resto da página inerte: um aviso fora dele ficaria escondido e sem toque.
   Por isso, com janela modal aberta, o próprio #toast passa a morar dentro da última janela aberta (e volta ao <body> quando ela fecha). */
const avPilhaDlg=[];
function avAncora(){
  const x=$('#toast');if(!x)return;
  for(let i=avPilhaDlg.length-1;i>=0;i--)if(!avPilhaDlg[i].open||!avPilhaDlg[i].isConnected)avPilhaDlg.splice(i,1);
  const alvo=avPilhaDlg.length?avPilhaDlg[avPilhaDlg.length-1]:document.body;
  if(x.parentNode!==alvo)alvo.append(x);
}
try{
  const P=window.HTMLDialogElement&&window.HTMLDialogElement.prototype;
  if(P&&!P.__avAncora){
    P.__avAncora=true;
    const sm=P.showModal,cl=P.close;
    if(sm)P.showModal=function(...a){const r=sm.apply(this,a);const i=avPilhaDlg.indexOf(this);if(i>=0)avPilhaDlg.splice(i,1);if(this.open)avPilhaDlg.push(this);avAncora();return r};
    if(cl)P.close=function(...a){const r=cl.apply(this,a);avAncora();return r};
  }
  document.addEventListener('close',avAncora,true); // fechou sozinha (Esc, formulário)
  document.addEventListener('cancel',()=>setTimeout(avAncora,0),true);
}catch(e){}
function avFecha(a){clearTimeout(a.timer);if(a.el.parentNode)a.el.remove();AVS=AVS.filter(y=>y!==a);avPinta()}
function avArma(a){clearTimeout(a.timer);if(a.erro||a.hold.size)return;a.ini=Date.now();a.timer=setTimeout(()=>avFecha(a),a.rest)}
function avSegura(a,fonte,on){
  if(a.erro)return;
  if(on){if(!a.hold.size){clearTimeout(a.timer);a.rest=Math.max(3000,a.rest-(Date.now()-a.ini))}a.hold.add(fonte)}
  else{a.hold.delete(fonte);if(!a.hold.size)avArma(a)}
}
function avNovo(texto,{erro=false,rotulo='',fn=null,ms=0}={}){
  const x=$('#toast');if(!x)return null;texto=String(texto);
  // mesma mensagem já na tela: renova o tempo em vez de empilhar de novo
  const dup=AVS.find(a=>a.texto===texto&&a.erro===erro&&!a.acao&&!rotulo);
  if(dup){dup.criado=Date.now();dup.rest=ms||avMs(texto);avArma(dup);return dup}
  const el=document.createElement('div');el.className='tm'+(erro?' erro':'');
  el.setAttribute('role',erro?'alert':'status'); // o contêiner #toast não é região viva: cada aviso se anuncia sozinho (sem leitura dupla)
  const sp=document.createElement('span');sp.className='tt';sp.textContent=texto;el.append(sp);
  const a={el,texto,erro,acao:!!rotulo,criado:Date.now(),rest:ms||avMs(texto),hold:new Set(),timer:0,ini:0};
  if(rotulo){const bt=document.createElement('button');bt.type='button';bt.className='ta';bt.textContent=rotulo;bt.onclick=()=>{avFecha(a);fn&&fn()};el.append(bt)}
  const cx=document.createElement('button');cx.type='button';cx.className='tx';cx.setAttribute('aria-label','Fechar aviso');if(erro)cx.textContent='Fechar';else cx.innerHTML=ic('x');cx.onclick=()=>avFecha(a);el.append(cx);
  el.addEventListener('mouseenter',()=>avSegura(a,'m',true));el.addEventListener('mouseleave',()=>avSegura(a,'m',false));
  el.addEventListener('focusin',()=>avSegura(a,'f',true));el.addEventListener('focusout',()=>avSegura(a,'f',false));
  el.addEventListener('touchstart',()=>avSegura(a,'t',true),{passive:true});
  ['touchend','touchcancel'].forEach(n=>el.addEventListener(n,()=>avSegura(a,'t',false),{passive:true}));
  // pilha: passando de 3, sai o mais antigo que já ficou o tempo mínimo na tela (nunca um erro; nunca um aviso recém-chegado)
  AVS.push(a);x.append(el);
  while(AVS.length>AV_PILHA){const v=AVS.find(y=>y!==a&&!y.erro&&Date.now()-y.criado>=AV_MIN);if(!v)break;avFecha(v)}
  while(AVS.length>AV_PILHA+3){avFecha(AVS[0])}   // limite duro: nunca cresce sem fim
  avArma(a);avPinta();return a;
}
const aviso=(t,tipo)=>avNovo(t,{erro:tipo==='erro'});
const avisoErro=t=>avNovo(t,{erro:true});
// aviso com uma ação (ex.: Desfazer); a ação vale enquanto o aviso está na tela (no mínimo 10 s)
function avisoAcao(t,rotulo,fn,ms=AV_DESFAZER){return avNovo(t,{rotulo,fn,ms:Math.max(ms,AV_DESFAZER,avMs(t))})}
// Esc fecha o aviso mais recente (se há janela aberta, só com o foco dentro do aviso, para não competir com ela)
document.addEventListener('keydown',ev=>{
  if(ev.key!=='Escape'||!AVS.length)return;
  const dentro=!!(ev.target&&ev.target.closest&&ev.target.closest('#toast'));
  if(!dentro&&document.querySelector('dialog[open]'))return;
  avFecha(AVS[AVS.length-1]);
});
// erros que ainda estavam na tela quando a página foi recarregada voltam (ficam até serem fechados)
try{const L=JSON.parse(sessionStorage.getItem(AV_SK)||'[]');if(Array.isArray(L))L.slice(-AV_PILHA).forEach(o=>{if(o&&typeof o.t==='string'&&Date.now()-(+o.c||0)<6e5){const a=avNovo(o.t,{erro:true});if(a)a.criado=+o.c||a.criado}})}catch(e){}

/* envios pendentes (sem conexão ou sessão vencida) ficam guardados neste aparelho */
// guardar no aparelho pode falhar (sem espaço, modo privado): avisa uma vez por sessão em vez de falhar em silêncio
let avisouArmazenamento=false;
function avisoArmazenamento(t){if(avisouArmazenamento)return;avisouArmazenamento=true;avisoErro(t||'Sem espaço neste aparelho: os dados não ficarão guardados para uso sem internet.')}
const OBK='entregas_pendentes';
const obAll=()=>{try{return JSON.parse(localStorage.getItem(OBK)||'[]')}catch(e){return[]}};
const obSave=l=>{try{if(l.length)localStorage.setItem(OBK,JSON.stringify(l));else localStorage.removeItem(OBK)}catch(e){avisoArmazenamento('Sem espaço neste aparelho: o que ainda não foi enviado pode ser perdido se você fechar o app.')}};
const obMeus=()=>obAll().filter(x=>eu&&x.u===eu.id);
/* versão de cada dia vinda do servidor; um envio feito sobre versão antiga é recusado em vez de apagar o mais novo */
let VER={};
const verDe=(mot,k)=>(mot+'|'+k) in VER?VER[mot+'|'+k]:'0';
const alvo=p=>{const x=/^\/dias\/([^/]+)\/(\d{4}-\d\d-\d\d)(?:\?de=(\d{4}-\d\d-\d\d))?$/.exec(p);return x?{mot:x[1],data:x[2],de:x[3]||'',key:x[1]+'|'+x[2],base:x[1]+'|'+(x[3]||x[2])}:null};
const comV=x=>x.v==null?x.path:x.path+(x.path.includes('?')?'&':'?')+'v='+encodeURIComponent(x.v);
/* envios que o servidor não aceitou: ficam guardados até a pessoa decidir o que fazer */
const RBK='entregas_recusados';
const recAll=()=>{try{return JSON.parse(localStorage.getItem(RBK)||'[]')}catch(e){return[]}};
const recSave=l=>{try{localStorage.setItem(RBK,JSON.stringify(l))}catch(e){}};
const recMeus=()=>recAll().filter(x=>eu&&x.u===eu.id);
function recusar(item,e){
  const a=alvo(item.path),d=e.dados||{};
  recSave([...recAll(),{...item,id:Date.now()+'-'+Math.random().toString(36).slice(2,7),erro:e.codigo,msg:e.codigo==='data_ocupada'&&a?msgOcupada(a.data,a.mot):errMsg(e),servidor:d.atual||null,vs:d.v,data:a?a.data:'',mot:a?a.mot:''}]);
}
// depois de um envio aceito, o que ainda está na fila para o mesmo dia passa a partir da versão nova
function aceito(l,item,r){
  const a=alvo(item.path);if(!a||!r)return;
  const v=item.method==='DELETE'?'0':r.v;if(v==null)return;
  VER[a.key]=v;if(a.de)VER[a.mot+'|'+a.de]='0';
  l.forEach(x=>{const b=alvo(x.path);if(!b||x.u!==item.u)return;if(b.base===a.key)x.v=v;else if(a.de&&b.base===a.mot+'|'+a.de)x.v='0'});
}
// o dia aceito entra também na cópia do último boot: trocar de perfil ou reabrir sem internet não traz o dia antigo de volta
function bootDia(item,r){
  const a=alvo(item.path);if(!a||!r)return;
  const f=b=>{if(!b||!Array.isArray(b.dias))return;
    b.dias=b.dias.filter(d=>!(d.mot===a.mot&&(d.data===a.data||d.data===a.de)));
    if(item.method!=='DELETE')b.dias.push({mot:a.mot,data:a.data,dia:r.dia||item.body,v:r.v})};
  f(ultBoot);try{const c=lerCache();if(c&&c!==ultBoot){f(c);gravarCache(c)}}catch(e){}
}
/* A fila é a única porta de saída: todo envio é guardado no aparelho ANTES de ir para a rede e só sai quando o servidor responde.
   Cada item tem um número próprio (q), porque a fila pode mudar enquanto um envio está em andamento. */
let fluxo=null;
const FALHAS_MAX=5,FEITOS=new Map(); // resultado de cada envio, para quem está esperando por ele
const novoQ=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
// motivos que pausam a fila e mantêm o item; só erro de validação do lançamento vai para "não aceitos"
const PAUSA_FILA=new Set(['sem_acesso','inativo','sessao','csrf']);
// devolve quantos envios saíram da fila (aceitos ou recusados): quem chama precisa reler o servidor
function flush(){
  if(!eu)return Promise.resolve(0);
  return fluxo||(fluxo=esvaziar().finally(()=>{fluxo=null;setSt()}));
}
async function esvaziar(){
  let n=0;
  for(;;){
    let l=obAll();const item=l.find(x=>x.u===eu.id);if(!item)break;
    if(!item.q){item.q=novoQ();obSave(l)} // fila gravada por versão anterior
    try{
      const r=await api(item.method,comV(item),item.body);
      l=obAll().filter(x=>x.q!==item.q);aceito(l,item,r);obSave(l);bootDia(item,r);FEITOS.set(item.q,{r});n++;
    }catch(e){
      l=obAll();const at=l.find(x=>x.q===item.q);
      if(!at)continue; // trocado por um mais novo enquanto ia (metas): o resultado deste não importa
      if(e.codigo==='erro_interno'){ // falha que se repete no mesmo envio não pode travar a fila
        at.falhas=(at.falhas||0)+1;obSave(l);
        if(at.falhas<FALHAS_MAX){FEITOS.set(item.q,{e});break}
      }else if(e.tipo==='rede'||e.tipo==='sessao'){FEITOS.set(item.q,{e});break}
      else if(PAUSA_FILA.has(e.codigo)){ // acesso/sessão: não é erro do lançamento; a fila pausa e o item continua guardado
        if(typeof showGate==='function'&&(e.codigo==='sem_acesso'||e.codigo==='inativo'))showGate(e.codigo,(e.dados||{}).email);
        else avisoErro('Envio pausado: '+errMsg(e)+' O que falta enviar continua guardado neste aparelho.');
        break;
      }
      // recusado: sai da fila e vai para os não aceitos, junto com o que dependia dele
      const a=alvo(item.path);l=l.filter(x=>x!==at);recusar(item,e);FEITOS.set(item.q,{e,recusado:true});
      if(a)l=l.filter(x=>{const b=alvo(x.path);if(x.u!==item.u||!b||b.base!==a.key)return true;recusar(x,e);FEITOS.set(x.q,{e,recusado:true});return false});
      obSave(l);n++;avisoErro((e.codigo==='data_ocupada'&&a?msgOcupada(a.data,a.mot):errMsg(e))+' O lançamento ficou guardado em “não aceitos”.');
    }
  }
  return n;
}
window.addEventListener('online',async()=>{if(await flush())carregar(true)});
async function enviar(method,path,body,v){
  const a=alvo(path),item={q:novoQ(),u:eu.id,method,path,body,v:v!==undefined?v:a?verDe(a.mot,a.de||a.data):undefined};
  const antes=obMeus().length,l=obAll();l.push(item);obSave(l);
  if(!obAll().some(x=>x.q===item.q)){ // aparelho sem espaço: vai direto, sem cópia
    try{const r=await api(method,comV(item),body);bootDia(item,r);if(a&&r&&r.v!=null)VER[a.key]=r.v;return r}catch(e){avisoErro(errMsg(e));return}
  }
  await flush();
  const F=FEITOS.get(item.q)||{};FEITOS.clear();
  if(F.recusado){await carregar(true);return}
  if(F.e){if(F.e.tipo==='sessao')showGate('sessao',null,F.e.codigo);else avisoErro(F.e.codigo==='erro_interno'?'O servidor falhou agora. O lançamento está guardado neste aparelho e será enviado de novo.':errMsg(F.e));return}
  if(antes&&F.r){await carregar(true);return}
  return F.r;
}
/* ---- tela dos envios não aceitos ---- */
const recResumo=(m,d,p)=>p==='/meta-pessoal'?'metas pessoais':m==='DELETE'?'excluir o dia':d?`${num(d.ent,0)} entregues · ${plu(+d.fal||0,'insucesso','insucessos')} · ${brl(+d.gan||0)}`:'sem registro';
function pintaRec(){
  const b=$('#rec');if(!b)return;const n=recMeus().length;
  b.hidden=!n;b.textContent=n?plu(n,'envio não aceito','envios não aceitos')+' · toque para resolver':'';
  if($('#dlg-rec').open)listaRec();
}
function listaRec(){
  const L=recMeus(),box=$('#rec-l');
  if(!L.length){$('#dlg-rec').close();return}
  box.innerHTML=L.map(x=>{const c=x.erro==='conflito',lib=(x.erro==='mes_fechado'||x.erro==='retroativo')&&!isG();
    return `<div class="card" data-rec="${esc(x.id)}"><b>${x.data?fd(x.data):'Envio'}${isG()&&x.mot?' · '+esc(motNome(x.mot)):''}</b>
      <div class="mut" style="margin:4px 0">${esc(c?'Este dia foi alterado em outro lugar depois que você o abriu.':x.msg)}</div>
      <div>Seu: ${recResumo(x.method,x.body,x.path)}</div>${c?`<div>No servidor: ${recResumo('PUT',x.servidor,x.path)}</div>`:''}
      <div class="row" style="margin-top:8px">${lib?'<button type="button" data-ra="lib">Pedir liberação</button>':''}<button type="button" class="p" data-ra="env">${c?'Usar o meu':'Tentar de novo'}</button><button type="button" data-ra="del">${c?'Manter o do servidor':'Descartar'}</button></div></div>`}).join('');
}
document.addEventListener('click',async ev=>{
  if(ev.target.closest('#rec')){listaRec();$('#dlg-rec').showModal();return}
  if(ev.target.closest('#rec-x')){$('#dlg-rec').close();return}
  const bt=ev.target.closest('[data-ra]');if(!bt)return;
  const id=bt.closest('[data-rec]').dataset.rec,x=recAll().find(y=>y.id===id);if(!x)return;
  const tirar=()=>{recSave(recAll().filter(y=>y.id!==id));pintaRec()};
  if(bt.dataset.ra==='lib'){$('#dlg-rec').close();pedirLib(x.data);return}
  if(bt.dataset.ra==='del'){
    if(x.erro!=='conflito'&&!bt.dataset.ok){bt.dataset.ok='1';bt.textContent='Confirmar descarte';return}
    tirar();return;
  }
  const l=obAll();l.push({q:novoQ(),u:x.u,method:x.method,path:x.path,body:x.body,v:x.erro==='conflito'?x.vs:x.v});obSave(l);tirar();
  await flush();await carregar(true);
});
// versão do aplicativo web (a mesma do cache em sw.js; um teste confere que as duas andam juntas)
const WEB_VERSAO='p97';
// nova versão do app: o service worker novo assumiu o controle; avisa e deixa recarregar quando não há formulário aberto
let novaVersaoAvisada=false;
function avisarNovaVersao(){
  if(novaVersaoAvisada)return;
  const dlg=document.getElementById('dlg');
  if(dlg&&dlg.open){dlg.addEventListener('close',()=>setTimeout(avisarNovaVersao,300),{once:true});return}
  novaVersaoAvisada=true;
  // mesmo desenho do aviso do app: título em cima; "Atualizar" e "Depois" lado a lado na linha de baixo (fica até a pessoa escolher)
  const x=document.getElementById('upd');x.textContent='';
  const t=document.createElement('b');t.textContent='Nova versão disponível.';
  const a=document.createElement('button');a.type='button';a.className='p ua';a.textContent='Atualizar';a.onclick=()=>{x.hidden=true;location.reload()};
  const d=document.createElement('button');d.type='button';d.className='ud';d.textContent='Depois';d.onclick=()=>{x.hidden=true};
  const bs=document.createElement('div');bs.className='ub';bs.append(a,d);
  x.append(t,bs);x.hidden=false;
}
try{
  if('serviceWorker' in navigator){
    const tinha=!!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange',()=>{if(tinha)avisarNovaVersao()});
  }
}catch(e){}
