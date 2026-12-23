const V='spacelogistics-p91';
const FILES=['./','./index.html','./manifest.json','./icon-192.png','./icon-512.png','./icon-maskable-512.png','./icon-monochrome-512.png','./apple-touch-icon.png','./favicon-48.png','./fonts/inter-latin-wght-normal.woff2','./fonts/inter-latin-ext-wght-normal.woff2','./fonts/space-grotesk-latin-700-normal.woff2','./fonts/space-grotesk-latin-ext-700-normal.woff2','./fonts/space-grotesk-latin-500-normal.woff2','./fonts/space-grotesk-latin-ext-500-normal.woff2','./fonts/ibm-plex-mono-latin-500-normal.woff2','./app.css','./desk.css','./js/tema.js','./js/base.js','./js/dados.js','./js/telas.js','./js/form.js','./js/config.js','./js/desktop.js','./js/fluxo.js','./js/lotes.js','./js/alertas.js','./js/recados.js','./js/analises.js','./js/relatorios.js','./js/sw-registro.js','./lib/calc.js','./lib/alertas.js','./lib/jspdf.umd.min.js','./lib/xlsx.full.min.js'];
const PRAZO=4000; // rede primeiro, mas com sinal fraco não espera mais que isso: usa a cópia desta mesma versão
const critico=f=>/\.(css|js)$/.test(f)&&!/\/lib\/(jspdf|xlsx)/.test(f)||f==='./manifest.json'||f==='./'||f==='./index.html'; // a própria página também é crítica: sem ela o app não abre offline logo após instalar
// só guarda respostas que realmente vieram deste site (nunca a tela de login do Access)
const boa=r=>r&&r.ok&&new URL(r.url).origin===location.origin&&!/cloudflareaccess\.com/.test(r.url);
const clean=r=>r.redirected?new Response(r.body,{status:r.status,statusText:r.statusText,headers:r.headers}):r;
// SEMPRE o cache desta versão (nunca caches.match, que olharia também versões antigas): página, código e estilos saem do mesmo conjunto
const daVersao=(req,opc)=>caches.open(V).then(c=>c.match(req,opc||{ignoreSearch:true}));
const PRONTO='./__pronto__';
self.addEventListener('install',e=>{
  // instalação atômica por versão: ou todos os arquivos críticos entram neste cache e a versão passa a valer, ou nada vale (a versão antiga continua)
  // fontes, ícones e bibliotecas pesadas são opcionais
  e.waitUntil((async()=>{
    const c=await caches.open(V);
    try{
      await Promise.all(FILES.map(f=>fetch(f,{cache:'reload',credentials:'include'}).then(r=>{if(boa(r))return c.put(f,clean(r));if(critico(f))throw new Error('falta '+f)},err=>{if(critico(f))throw err})));
      await c.put(PRONTO,new Response(V));
    }catch(err){
      try{if(!await c.match(PRONTO))await caches.delete(V)}catch(x){} // sobra pela metade: descarta
      throw err;
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));
});
// rede primeiro com prazo: resposta aceita da rede vence; rede falhando, resposta ruim ou passando do prazo, vale a cópia desta versão.
// Sem cópia, continua esperando a rede. As respostas da rede NÃO são gravadas no cache (ele só muda na instalação de uma versão nova), para a página, o código e os estilos nunca virem de versões diferentes.
function redeOuCopia(e,req,aceita,semRede,copia){
  copia=copia||(()=>daVersao(req));
  const net=fetch(req);net.catch(()=>{});e.waitUntil(net.then(()=>{},()=>{}));
  return new Promise(resolve=>{
    let fim=false;const fecha=r=>{if(!fim){fim=true;clearTimeout(t);resolve(r)}};
    const t=setTimeout(()=>{copia().then(c=>{if(c)fecha(c)},()=>{})},PRAZO);
    net.then(async res=>{
      if(fim)return;
      if(aceita(res))return fecha(res);
      let c=null;try{c=await copia()}catch(x){}
      fecha(c||res);
    },async()=>{
      if(fim)return;
      let c=null;try{c=await copia()}catch(x){}
      fecha(c||semRede());
    });
  });
}
self.addEventListener('fetch',e=>{
  const req=e.request,u=new URL(req.url);
  if(req.method!=='GET'||u.origin!==location.origin)return;
  if(u.pathname.startsWith('/api/')||u.pathname.startsWith('/cdn-cgi/')||u.pathname.startsWith('/oauth-retorno'))return; // dados e login: sempre direto da rede
  if(req.mode==='navigate'){
    // rede primeiro (o Access precisa poder pedir login); se a rede demorar mais de 4 s ou falhar, usa a página guardada desta versão
    e.respondWith(redeOuCopia(e,req,()=>true,()=>new Response('Sem conexão e sem cópia guardada. Abra o app uma vez com internet.',{status:503,headers:{'content-type':'text/plain; charset=utf-8'}}),()=>daVersao('./').then(r=>r||daVersao('./index.html'))));
    return;
  }
  if(/\/lib\/(calc|alertas)\.js$/.test(u.pathname)||/\/(app|desk)\.css$/.test(u.pathname)||/\/js\/[^/]+\.js$/.test(u.pathname)){ // código do app e cálculo: rede primeiro com prazo de 4 s; sem rede (ou lenta), a cópia desta versão
    e.respondWith(redeOuCopia(e,req,boa,()=>Response.error()));
    return;
  }
  e.respondWith(daVersao(req).then(r=>r||fetch(req).then(res=>{
    if(boa(res)){const c=clean(res.clone());caches.open(V).then(x=>x.put(req,c))}
    return res;
  })));
});

// notificações: todo envio precisa mostrar algo (exigência dos navegadores), mesmo se o conteúdo vier ilegível
self.addEventListener('push',e=>{
  let d={};try{d=e.data.json()||{}}catch(x){}
  e.waitUntil(self.registration.showNotification(String(d.titulo||'Space Logistics'),{body:String(d.texto||'Há uma novidade. Toque para abrir.'),lang:'pt-BR',icon:'./icon-192.png',badge:'./icon-monochrome-512.png',tag:String(d.tag||'geral'),renotify:true,data:{ir:d.ir}}));
});
const TELA={inicio:'res',pendencias:'pend',dias:'dias',alertas:'ale',recado:'ale'};
self.addEventListener('notificationclick',e=>{
  e.notification.close();const ir=(e.notification.data||{}).ir;
  e.waitUntil((async()=>{
    const L=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).filter(c=>/^\/(index\.html)?$/.test(new URL(c.url).pathname)),c=L.find(x=>x.focused)||L[0];
    if(c)try{await c.focus();c.postMessage({tipo:'aviso',ir});return}catch(x){}
    await self.clients.openWindow('./#v='+(TELA[ir]||'res'));
  })());
});
