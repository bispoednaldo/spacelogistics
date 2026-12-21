(function(){
// Ponte de retorno do login: recebe ?code/?state/?error e reabre o app (gestaoentregas://oauth).
// Não guarda nada, não registra o código e não envia nada a lugar algum.
var PACOTE='br.com.spacelogistics.entregas',OK=/^[A-Za-z0-9._~+\/=%-]+$/,MAX=2048; // letras, números e . _ ~ - + / = % (nunca espaço, controle, < > " ' & ; \)
// lê um parâmetro sem tratar "+" como espaço (códigos válidos podem ter "+"); a codificação com % é desfeita uma vez
function bruto(busca,nome){
  var partes=String(busca||'').replace(/^\?/,'').split('&');
  for(var i=0;i<partes.length;i++){var j=partes[i].indexOf('='),k=j<0?partes[i]:partes[i].slice(0,j);if(k!==nome)continue;var v=j<0?'':partes[i].slice(j+1);try{return decodeURIComponent(v)}catch(e){return v}}
  return null;
}
function montar(busca){
  var q=new URLSearchParams(busca),code=bruto(busca,'code'),state=bruto(busca,'state'),err=q.get('error'),desc=q.get('error_description');
  if(code===null&&err===null)return{erro:'Link inválido, volte ao app e tente entrar de novo.'};
  var p=[];
  function seguro(v){return typeof v==='string'&&v.length>0&&v.length<=MAX&&OK.test(v)}
  if(code!==null){if(!seguro(code))return{erro:'Link inválido, volte ao app e tente entrar de novo.'};p.push('code='+encodeURIComponent(code))}
  if(state!==null){if(!seguro(state))return{erro:'Link inválido, volte ao app e tente entrar de novo.'};p.push('state='+encodeURIComponent(state))}
  if(err!==null){if(err.length>MAX)return{erro:'Link inválido, volte ao app e tente entrar de novo.'};p.push('error='+encodeURIComponent(err))}
  if(desc!==null&&err!==null){if(desc.length>MAX)return{erro:'Link inválido, volte ao app e tente entrar de novo.'};p.push('error_description='+encodeURIComponent(desc))}
  var qs=p.join('&');
  return{app:'gestaoentregas://oauth?'+qs,intent:'intent://oauth?'+qs+'#Intent;scheme=gestaoentregas;package='+PACOTE+';end',erro_login:err!==null&&code===null};
}
window.__oauthMontar=montar;
var msg=document.getElementById('or-msg'),acoes=document.getElementById('or-acoes');
if(!msg||!acoes)return;
var r=montar(window.location.search);
// o código não fica na barra de endereço nem no histórico depois de lido
try{window.history.replaceState(null,'',window.location.pathname)}catch(e){}
if(r.erro){msg.textContent=r.erro;msg.className='or-msg or-erro';return}
document.getElementById('or-voltar').setAttribute('href',r.app);
document.getElementById('or-android').setAttribute('href',r.intent);
acoes.hidden=false;
if(r.erro_login){msg.textContent='Não foi possível entrar. Toque em Voltar ao app.';msg.className='or-msg or-erro'}
else msg.textContent='Login concluído. Voltando ao app...';
try{(window.__oauthIr||function(u){window.location.href=u})(r.app)}catch(e){}
})();
