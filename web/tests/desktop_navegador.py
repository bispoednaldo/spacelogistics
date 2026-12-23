"""Layout por equipamento: gestor em tela larga recebe o painel desktop (menu lateral); celular/tela estreita e motorista, o layout móvel."""
import json, mimetypes, pathlib, re
from playwright.sync_api import sync_playwright
RAIZ=pathlib.Path(__file__).resolve().parent.parent;PUB=RAIZ/'public'
CSP=re.search(r'Content-Security-Policy: (.+)',(PUB/'_headers').read_text()).group(1).strip()
EMP=[{"id":"e1","nome":"J&T Mooca","un":2.5,"fx":0,"metaGanho":5000,"metaSuc":98,"regras":[]},
     {"id":"e2","nome":"Shopee Osasco","un":3,"fx":0,"metaGanho":3000,"metaSuc":96,"regras":[]},
     {"id":"e3","nome":"Loggi","un":2,"fx":0,"metaGanho":0,"metaSuc":0,"regras":[]}]
def boot(g):
    me={"id":"u1","email":"a@x.com","nome":"Ednaldo","gestor":g,"motorista":not g,"veic":"","placa":"","emps":["e1","e2","e3"],"ativo":True}
    mots=[("u2","Zeddie"),("u3","Mariana Souza"),("u4","Carlos Eduardo")]
    us=[me]+[{**me,"id":i,"gestor":False,"motorista":True,"nome":n,"email":i+"@x.com"} for i,n in mots] if g else [me]
    def dia(m,emp,n,f,un):
        return {"ent":n,"fal":f,"par":0,"km":20,"hr":6,"gan":n*un,"dep":0,"bon":0,"desp":[],"bonL":[],"bonE":{},"rotas":[{"emp":emp,"en":"x","mot":m,"mn":"Z","un":un,"ent":n,"fal":f,"km":20,"hr":6,"ini":"08:00","fim":"14:00"}]}
    dd=[("u2","e1",2.5,[("2026-12-02",120,6),("2026-12-03",125,9),("2026-12-13",200,10)]),("u3","e2",3,[("2026-12-04",150,3),("2026-12-10",160,5)]),("u4","e1",2.5,[("2026-12-05",90,14),("2026-12-11",100,12)])]
    dias=[{"mot":m,"data":d,"dia":dia(m,e,n,f,un)} for m,e,un,L in dd for d,n,f in L]
    if not g: dias=[x for x in dias if x["mot"]=="u2"]; me["id"]="u2"; me["nome"]="Zeddie"; 
    return {"eu":me,"config":{"empresas":EMP},"usuarios":us,"dias":dias,"desde":"2026-09-15","meses":["2026-12"],"fechamento":{"fechados":[],"liberacoes":[]}}
def servir(r,g):
    url=r.request.url
    if '/api/' in url:
        c=boot(g) if '/api/boot' in url else {"dias":[],"itens":[],"mais":False,"ok":True}
        return r.fulfill(status=200,content_type='application/json',body=json.dumps(c))
    caminho=re.sub(r'^https?://[^/]+','',url).split('?')[0];f=PUB/(caminho.lstrip('/') or 'index.html')
    if not f.is_file(): return r.fulfill(status=404,body='')
    r.fulfill(status=200,body=f.read_bytes(),headers={'content-type':mimetypes.guess_type(f.name)[0] or 'application/octet-stream','Content-Security-Policy':CSP})

def abrir(b,g,w,h):
    ctx=b.new_context(viewport={"width":w,"height":h},service_workers="block");pg=ctx.new_page();errs=[]
    pg.on("pageerror",lambda x,e=errs:e.append(str(x)+" @ "+str(getattr(x,"stack",""))[:600]));pg.route("**/*",lambda r:servir(r,g))
    pg.add_init_script("Date.now=(()=>{const o=Date.now,t=new Date('2026-12-14T12:00:00').getTime()-o();return()=>o()+t})();")
    pg.goto("http://app.test/");pg.wait_for_selector('#st:has-text("%s")'%("gestor" if g else "motorista"),state="attached");pg.wait_for_timeout(250);return pg,errs
with sync_playwright() as p:
    b=p.chromium.launch()
    pg,e=abrir(b,True,1440,900)
    assert pg.get_attribute('html','data-layout')=='desk'
    assert pg.is_visible('#side') and not pg.is_visible('#nav') and pg.is_visible('#ptit'),'desktop: menu lateral, sem menu inferior'
    assert pg.inner_text('#ptit')=='Início'
    for v,t in (('mot','Motorista'),('emp','Empresas'),('ale','Alertas'),('pend','Pendências'),('dias','Dias'),('rel','Relatórios'),('cfg','Configurações'),('conta','Conta'),('res','Início')):
        pg.click(f'#side [data-v={v}]');pg.wait_for_timeout(150);assert pg.inner_text('#ptit')==t and pg.is_visible(f'#v-{v}'),v
        assert 'on' in (pg.get_attribute(f'#side [data-v={v}]','class') or ''),v
    # telas próprias do desktop (não é o layout de celular adaptado)
    pg.click('#side [data-v=res]');pg.wait_for_timeout(150)
    assert pg.is_visible('#dmes') and not pg.is_visible('#mpill'),'mês global na barra superior'
    # Início (layout Híbrido): menu em dois grupos, atalhos de empresa na barra, destaque + indicadores, alertas, gráfico combinado, faixa de dias, rankings
    assert pg.locator('#side .sgrp').count()==2 and pg.locator('#side .snav .sb').count()==8,'menu: Início/Motorista/Empresas + grupos Acompanhamento e Ajustes'
    assert pg.is_visible('#dpills') and pg.locator('#dpills [data-dx-comp]').count()==4,'atalhos de empresa na barra superior'
    assert pg.locator('#v-res .hero.dkh').count()==1 and pg.locator('#v-res .kbar .kb').count()==4,'destaque escuro + 4 indicadores'
    assert pg.locator('#v-res .alc .ala').count()==1 and pg.is_visible('#v-res .alc [data-ir=ale]'),'cartão de alertas'
    assert pg.locator('#v-res .pn.evo svg.dkc').count()==1 and pg.locator('#v-res .pn.evo svg.dkc polyline').count()==1 and pg.locator('#v-res .pn.evo svg.dkc line[stroke-dasharray]').count()==1,'gráfico combinado: barras + linha de taxa + meta'
    assert pg.locator('#v-res .pn.s6').count()==1 and 'Últimos 6 meses' in pg.inner_text('#v-res .pn.s6'),'card Últimos 6 meses (sem o bloco Evolução antigo)'
    assert pg.locator('#v-res .heat').count()==0 and pg.locator('#v-res .cal').count()==0 and 'Evolução' not in pg.inner_text('#v-res'),'sem faixa de dias, calendário nem Evolução (redundantes com o gráfico)'
    assert 'Melhor dia' not in pg.inner_text('#v-res .pn.evo') and 'Dias de destaque' in pg.inner_text('#v-res') and 'Dias não trabalhados' in pg.inner_text('#v-res') and 'Meta de ganhos' in pg.inner_text('#v-res .hero'),'melhor/pior dia só em Dias de destaque; bloco Dias não trabalhados; meta somada no destaque'
    assert pg.locator('#v-res .dkrk .card').count()==2 and pg.locator('#v-res .dkrk table.dt').count()==0,'rankings de motoristas e de empresas'
    pg.locator('#v-res .evh').first.click();pg.wait_for_timeout(100);assert pg.is_visible('#v-res .evtip') and 'taxa' in pg.inner_text('#v-res .evtip'),'tooltip com ganho e taxa'
    pg.click('#v-res [data-dx-ev=sem]');pg.wait_for_timeout(150);assert pg.locator('#v-res .pn.evo svg.dkc .evh').count()<=6,'semanal'
    pg.click('#v-res [data-dx-ev=dia]');pg.wait_for_timeout(100)
    pg.click('#v-res [data-rk=pac]');pg.wait_for_timeout(150);assert pg.is_visible('#v-res .dkrk') and pg.locator('#v-res .dkrk [data-rk=pac].on').count()==1,'ranking por pacotes sem sair do layout desktop'
    assert pg.locator('#v-res .hy1').count()==1,'continua no layout desktop depois de clicar no ranking'
    pg.click('#dpills [data-dx-comp=e1]');pg.wait_for_timeout(200)
    assert pg.locator('#dpills [data-dx-comp=e1].on').count()==1 and pg.locator('#v-res .alc').count()==0 and pg.locator('#v-res .kbar .kb').count()==5 and pg.locator('#v-res .dkrk .card').count()==1,'filtro por empresa'
    pg.click('#dpills [data-dx-comp=""]');pg.wait_for_timeout(150)
    pg.evaluate("abrirMot('u4')");pg.wait_for_timeout(200);assert pg.is_visible('#v-mot'),'"Ver ficha" abre o motorista'
    pg.click('#side [data-v=res]');pg.wait_for_timeout(150)
    if pg.is_enabled('#dm-prev'):
        m0=pg.input_value('#dm-sel');pg.click('#dm-prev');pg.wait_for_timeout(300);assert pg.input_value('#dm-sel')!=m0,'mês anterior'
        pg.click('#dm-next');pg.wait_for_timeout(300);assert pg.input_value('#dm-sel')==m0,'volta ao mês atual'
    pg.click('#side [data-v=mot]');pg.wait_for_timeout(150);assert pg.locator('#dpills [data-dx-sel]').count()==3 and pg.locator('#v-mot .hy1 .kbar').count()==1 and pg.locator('#v-mot .cal').count()==0 and pg.locator('#v-mot .rgr').count()==3 and pg.locator('#v-mot .rgr .gd.me').count()==3 and pg.locator('#v-mot tbody tr.lk-row').count()>=1,'Motorista: ficha sem calendário, régua de comparação (ponto vermelho) e registros do mês'
    pg.click('#dpills [data-dx-sel]:nth-child(2)');pg.wait_for_timeout(200);assert pg.locator('#dpills [data-dx-sel].on').count()==1,'troca de motorista'
    pg.click('#side [data-v=emp]');pg.wait_for_timeout(150);assert pg.locator('#dpills [data-dx-sel]').count()==3 and pg.locator('#v-emp .hy1 .kbar').count()==1 and pg.locator('#v-emp .cal').count()==0 and pg.locator('#v-emp .sp2').count()==1 and pg.locator('#v-emp tbody tr.lk-row').count()>=1,'Empresas: seletor na barra + ficha no mesmo desenho'
    pg.click('#side [data-v=dias]');pg.wait_for_timeout(150);assert pg.locator('#v-dias table.dt tbody tr').count()>=1,'Dias: tabela'
    n0=pg.locator('#v-dias table.dt tbody tr').count();pg.click('#dpills [data-dx-dmot]:nth-child(2)');pg.wait_for_timeout(150);assert pg.locator('#v-dias table.dt tbody tr').count()<n0,'Dias: filtro por motorista'
    pg.click('#side [data-v=conta]');pg.wait_for_timeout(150);assert not pg.is_visible('#dpills'),'seletores só nas telas que os usam'
    # recursos do celular também no desktop: tema, status, sair
    assert pg.is_visible('#sstat') and pg.is_visible('#ssair') and pg.locator('#sfoot [data-dx-tema]').count()==3,'rodapé do menu: status, tema e sair'
    pg.click('#sfoot [data-dx-tema=escuro]');pg.wait_for_timeout(100);assert pg.get_attribute('html','data-tema')=='escuro' and 'on' in pg.get_attribute('#sfoot [data-dx-tema=escuro]','class'),'tema escuro pelo menu lateral'
    pg.click('#sfoot [data-dx-tema=claro]');assert pg.get_attribute('html','data-tema')=='claro'
    pg.click('#sfoot [data-dx-tema=auto]');assert pg.get_attribute('html','data-tema') is None,'tema automático'
    pg.click('#side [data-v=cfg]');pg.wait_for_timeout(150);assert pg.evaluate("getComputedStyle(document.querySelector('#v-cfg>.tabs.t1')).flexDirection")=='column','Configurações: seções em lista vertical'
    pg.click('#side [data-v=rel]');pg.wait_for_timeout(150);assert pg.evaluate("getComputedStyle(document.querySelector('#v-rel>.card')).display")=='grid','Relatórios em duas colunas'
    pg.click('#side [data-v=dias]');pg.wait_for_timeout(100)
    assert pg.evaluate("document.documentElement.scrollWidth<=innerWidth"),'sem rolagem horizontal'
    pg.click('#add2');pg.wait_for_selector('#dlg[open]');pg.click('#x')
    # regressão: o formulário não pode ter conteúdo sobreposto (colisão de classes CSS do desktop com as rotas)
    pg.click('#add2');pg.wait_for_selector('#dlg[open]');pg.wait_for_timeout(200)
    assert pg.evaluate("(()=>{const r=document.querySelector('#rotas .rt');return r.scrollHeight<=r.getBoundingClientRect().height+2})()"),'rota do formulário cortada no desktop'
    assert pg.evaluate("(()=>{const d=document.querySelector('#dlg');return d.scrollHeight<=d.clientHeight+2||getComputedStyle(d).overflowY==='auto'})()")
    pg.click('#x')
    # estado na URL, atalhos de teclado e análises
    pg.click('#side [data-v=mot]');pg.wait_for_timeout(200)
    h=pg.evaluate("location.hash");assert h.startswith('#v=mot'),'URL guarda a seção: '+h
    assert pg.locator('.an2 .wdl').count()>=1,'análises na ficha do motorista'
    pg.keyboard.press('2');pg.wait_for_timeout(200);assert pg.evaluate("location.hash").startswith('#v=dias'),'atalho 2 abre Dias'
    pg.keyboard.press('/');assert pg.evaluate("document.activeElement.id")=='dx-q','/ foca a busca de Dias'
    pg.reload();pg.wait_for_selector('#st:has-text("gestor")',state="attached");pg.wait_for_timeout(400)
    assert pg.evaluate("view")=='dias','recarregar restaura a seção pela URL'
    # redimensiona: estreito vira layout móvel e volta a desktop
    pg.set_viewport_size({"width":900,"height":800});pg.wait_for_timeout(150)
    assert pg.get_attribute('html','data-layout')=='mob' and pg.is_visible('#nav') and not pg.is_visible('#side'),'abaixo de 1100 px: layout móvel'
    pg.set_viewport_size({"width":1280,"height":800});pg.wait_for_timeout(150);assert pg.get_attribute('html','data-layout')=='desk'
    assert e==[],e
    pg2,e2=abrir(b,False,1440,900)
    assert pg2.get_attribute('html','data-layout')=='mob' and not pg2.is_visible('#side'),'motorista nunca recebe o painel do gestor'
    assert e2==[],e2
    pg3,e3=abrir(b,True,390,844);assert pg3.get_attribute('html','data-layout')=='mob' and pg3.is_visible('#nav') and not pg3.is_visible('#side')
    # Dias no celular (gestor): mês na pílula do cabeçalho, filtros de empresa/período/motorista + busca, estado vazio com "Limpar filtros"
    pg3.evaluate("setView('dias')");pg3.wait_for_timeout(300)
    assert pg3.is_visible('#mpill') and not pg3.is_visible('#dm-row'),'Dias (gestor, celular): mês na pílula, sem seletor repetido no corpo'
    assert not pg3.is_visible('#dm-e'),'filtros recolhidos';pg3.click('#dias-bar .dfl summary')
    n0=pg3.locator('#dias-list .it').count();assert n0>=7 and pg3.is_visible('#dm-e') and pg3.is_visible('#dm-p') and pg3.is_visible('#dm-m') and pg3.is_visible('#dm-q')
    pg3.select_option('#dm-e','e2');pg3.wait_for_timeout(100);n1=pg3.locator('#dias-list .it').count();assert 0<n1<n0,'filtro por empresa'
    pg3.select_option('#dm-p','2');pg3.wait_for_timeout(100);assert pg3.locator('#dias-list .it').count()==0 and pg3.is_visible('#dias-list [data-dm-x]'),'estado vazio com Limpar filtros'
    pg3.click('#dias-list [data-dm-x]');pg3.wait_for_timeout(150);assert pg3.locator('#dias-list .it').count()==n0 and pg3.input_value('#dm-p')=='','limpar filtros'
    pg3.fill('#dm-q','mariana');pg3.wait_for_timeout(100);assert pg3.locator('#dias-list .it').count()==2,'busca'
    pg3.click('#dm-x');pg3.wait_for_timeout(100)
    assert pg3.evaluate("document.documentElement.scrollWidth<=innerWidth"),'sem rolagem horizontal'
    # calendário: o tooltip nunca sai do bloco do calendário; registro do dia aberto trava a rolagem da página de trás
    pg3.evaluate("setView('emp')");pg3.wait_for_timeout(400)
    assert pg3.locator('.cal').count()==0,'gestor: calendário só existe na versão do motorista'
    for i in range(pg3.locator('.cal [data-cal]').count()):
        c=pg3.locator('.cal [data-cal]').nth(i);c.scroll_into_view_if_needed();c.click();pg3.wait_for_timeout(50)
        r=pg3.evaluate("(()=>{const t=document.querySelector('.caltip:not([hidden])'),w=t.closest('.calw').getBoundingClientRect(),a=t.getBoundingClientRect();return a.top>=w.top-1&&a.bottom<=w.bottom+1&&a.left>=w.left-1&&a.right<=w.right+1})()")
        assert r,'tooltip do calendário saiu do bloco (dia %d)'%i
    pg3.evaluate("window.scrollTo(0,300)");pg3.evaluate("openForm()");pg3.wait_for_timeout(250)
    assert pg3.evaluate("getComputedStyle(document.documentElement).overflow")=='hidden','página de trás deve ficar sem rolagem com o registro aberto'
    pg3.mouse.move(20,400);pg3.mouse.wheel(0,500);pg3.wait_for_timeout(150);assert pg3.evaluate("scrollY")==300,'página de trás não pode rolar'
    pg3.evaluate("document.querySelector('#dlg').close()");pg3.wait_for_timeout(100)
    assert pg3.evaluate("getComputedStyle(document.documentElement).overflow")!='hidden','rolagem volta ao fechar'
    pg4,e4=abrir(b,False,390,844);pg4.evaluate("setView('dias')");pg4.wait_for_timeout(300)
    pg4.click('#dias-bar .dfl summary')
    assert pg4.is_visible('#dm-p') and pg4.is_visible('#dm-q') and pg4.is_visible('#dm-e') and not pg4.is_visible('#dm-m'),'Dias (motorista): período, busca e empresa (3 empresas); sem filtro de motorista'
    pg4.select_option('#dm-p','2');pg4.wait_for_timeout(100);assert pg4.locator('#dias-list .it').count()==0 and pg4.is_visible('#dias-list [data-dm-x]'),'motorista: 2ª quinzena sem dias'
    assert e4==[],e4
    # p75: tabela .sr (só leitor de tela) não pode alargar a página; "+" clicável; fechamento da quinzena alcançável; alvos de toque
    TELAS=['res','mot','emp','pend','dias','rel','cfg','conta','mais']
    for w in (360,1100):
        pg5,e5=abrir(b,True,w,800)
        for v in TELAS:
            pg5.evaluate("setView(%r)"%v);pg5.wait_for_timeout(250)
            iw,sw=pg5.evaluate("[innerWidth,document.documentElement.scrollWidth]")
            assert iw==w and sw<=iw,'%dpx: %s alarga a página (scrollWidth %d)'%(w,v,sw)
        if w==360:
            assert pg5.evaluate("(()=>{const r=document.querySelector('#add').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.width>=44&&r.height>=44})()"),'botão + dentro da tela e com 44 px'
            pg5.evaluate("setView('res')");pg5.wait_for_timeout(150);pg5.click('#add');pg5.wait_for_selector('#dlg[open]')
            assert pg5.evaluate("document.activeElement.id")=='f_mot' or pg5.evaluate("document.activeElement.matches('#rotas input')"),'foco inicial no primeiro campo'
            pg5.click('#fback')  # celular: tela cheia com seta de voltar (sem alterações: fecha direto)
            assert not pg5.evaluate("document.getElementById('dlg').open")
        assert e5==[],e5
    for w in (768,1100,1280):
        pg5,e5=abrir(b,True,w,900);pg5.evaluate("setView('rel')");pg5.wait_for_timeout(350)
        r=pg5.evaluate("""()=>{const iw=innerWidth,bs=[...document.querySelectorAll('#fq [data-fq-pago],#fq [data-fq-pdf]')].map(x=>x.getBoundingClientRect());const tw=document.querySelector('#fq .tw');
          return {n:bs.length,fora:bs.filter(r=>r.left<0||r.right>iw||r.width<1).length,corte:tw.scrollWidth>tw.clientWidth+1,pag:document.documentElement.scrollWidth>iw}}""")
        assert r['n']>=6 and r['fora']==0 and not r['corte'] and not r['pag'],'fechamento da quinzena a %dpx: %s'%(w,r)
        assert e5==[],e5
    pg5,e5=abrir(b,True,390,844)
    for v in ('res','rel','dias','pend'):
        pg5.evaluate("setView(%r)"%v);pg5.wait_for_timeout(250)
        peq=pg5.evaluate("[...document.querySelectorAll('#nav .tb:not([hidden]),.tabs button,#fq-csv,.seg button,.pcd button,.pdg button')].filter(x=>x.offsetParent&&x.getBoundingClientRect().height<43.5).map(x=>x.textContent.trim()+':'+Math.round(x.getBoundingClientRect().height))")
        assert not peq,'alvos de toque menores que 44 px em %s: %s'%(v,peq)
    # p87: motorista (Início curto e Meu desempenho) sem estourar a largura e com alvos de 44 px; Início mostra a rota sem rolar
    for w in (320,390,768,1440):
        pg6,e6=abrir(b,False,w,844)
        for v in ('res','des'):
            pg6.evaluate("setView(%r)"%v);pg6.wait_for_timeout(250)
            iw,sw=pg6.evaluate("[innerWidth,document.documentElement.scrollWidth]");assert sw<=iw,'%dpx motorista: %s alarga a página (%d)'%(w,v,sw)
            peq=pg6.evaluate("[...document.querySelectorAll('.rota button,.irc button,.dvolta')].filter(x=>x.offsetParent&&(x.getBoundingClientRect().height<43.5||x.getBoundingClientRect().width<43.5)).map(x=>x.textContent)");assert not peq,peq
        assert e6==[],e6
    pg6,e6=abrir(b,False,390,844);pg6.click('[data-rota=ini]');assert 'Desde ' in pg6.inner_text('#rota-t')
    pg6.reload();pg6.wait_for_selector('#rota-t');assert pg6.is_visible('[data-rota=fim]'),'a rota continua depois de recarregar'
    pg6.click('[data-rota=fim]');pg6.wait_for_selector('#dlg[open]');assert pg6.evaluate("document.activeElement.dataset.f")=='ent','foco em Entregues';assert e6==[],e6
    b.close()
print('layout desktop/móvel OK')
