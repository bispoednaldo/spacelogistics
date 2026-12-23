// Alertas: o que mudou, com contexto e sugestão. É o MESMO arquivo no app, na web e na API.
// As contas e a decisão de avisar são daqui; a IA só reescreve o contexto e a sugestão (e, sem ela, valem os textos daqui).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./calc.js'));
  else root.ALERTAS = factory(root.CALC);
})(typeof self !== 'undefined' ? self : this, function (CALC) {
  var DIA = 864e5;
  var ms = function (k) { return Date.parse(k + 'T12:00:00Z'); };
  var iso = function (t) { return new Date(t).toISOString().slice(0, 10); };
  var soma = function (k, n) { return iso(ms(k) + n * DIA); };
  var dw = function (k) { return new Date(ms(k)).getUTCDay(); };
  var segunda = function (k) { return soma(k, -((dw(k) + 6) % 7)); };
  var dbr = function (k) { return k.slice(8, 10) + '/' + k.slice(5, 7); };
  var num = function (x, c) { return (+x || 0).toFixed(c || 0).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
  var brl = function (x) { return 'R$ ' + num(x, 2); };
  var pct = function (x) { return num(x * 100, 1) + '%'; };
  var plu = function (n, a, b) { return num(n) + ' ' + (n === 1 ? a : b); };
  var tot = function (L, f) { return L.reduce(function (a, r) { return a + (+r.dia[f] || 0); }, 0); };
  var taxa = function (L) { var e = tot(L, 'ent'), f = tot(L, 'fal'); return e + f ? e / (e + f) : 0; };
  var comPac = function (r) { return (+r.dia.ent || 0) + (+r.dia.fal || 0) > 0; };
  var ordem = function (a, b) { return a.data < b.data ? -1 : a.data > b.data ? 1 : 0; };
  var MOTIVOS = [['rota', 'Rota nova'], ['veiculo', 'Troca de veículo'], ['transito', 'Chuva ou trânsito'], ['endereco', 'Endereços difíceis'], ['volume', 'Volume diferente'], ['outro', 'Outro motivo']];
  var nomeMotivo = function (m) { var x = MOTIVOS.find(function (y) { return y[0] === m; }); return x ? x[1] : ''; };
  // identifica o conteúdo: texto da IA feito para números antigos não vale para os novos
  var marca = function (t) { var h = 5381; for (var i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36); };

  // respostas: [{ tipo, alvo, chave, resp: 'resolvido'|'inutil', motivo, em: 'AAAA-MM-DD…' }]
  function vale(a, resp, hoje) {
    var desde = function (n) { return soma(hoje, -n); }, inut = 0;
    for (var i = 0; i < resp.length; i++) {
      var r = resp[i], k = String(r.em || '').slice(0, 10);
      if (r.chave === a.chave) return false;
      if (r.tipo !== a.tipo) continue;
      if (r.resp === 'inutil') { if (k >= desde(60)) inut++; if (r.alvo === a.alvo && k >= desde(30)) return false; }
      else if (a.tom !== 'bom' && r.alvo === a.alvo && k >= desde(14)) return false; // já explicado
    }
    return inut < 3;
  }
  function fecha(L, resp, hoje) {
    return L.filter(function (a) { return vale(a, resp || [], hoje); }).sort(function (a, b) { return b.peso - a.peso; })
      .map(function (a) { a.ctx = a.ctx || []; a.marca = marca(a.titulo + a.fato + a.ctx.join('|')); return a; });
  }
  // usa o texto da IA só quando foi feito para estes mesmos números
  function texto(a, textos) {
    var t = (textos || []).find(function (x) { return x.chave === a.chave && x.marca === a.marca; });
    return { contexto: t && t.contexto ? t.contexto : a.ctx.join(' '), sugestao: t && t.sugestao ? t.sugestao : a.sug, ia: !!t };
  }

  // o que mais mudou junto: fatos do sistema e motivos já marcados pelo gestor
  // o servidor guarda o instante em UTC: às 22h do dia 14 no Brasil ele já é dia 15
  function noBrasil(em) { var t = Date.parse(String(em).replace(' ', 'T') + (String(em).length > 10 ? 'Z' : 'T12:00:00Z')); return isNaN(t) ? String(em).slice(0, 10) : new Date(t - 3 * 36e5).toISOString().slice(0, 10); }
  function contexto(mot, novos, antes, resp, hoje) {
    var out = [], chaves = {};
    antes.forEach(function (r) { (r.dia.rotas || []).forEach(function (t) { chaves['e' + t.emp] = 1; chaves['r' + String(t.nome || '').toLowerCase()] = 1; }); });
    if (antes.length >= 3) novos.some(function (r) {
      return (r.dia.rotas || []).some(function (t) {
        if (t.emp && !chaves['e' + t.emp]) { out.push('Começou na empresa ' + (t.en || 'nova') + ' em ' + dbr(r.data) + '.'); return true; }
        if (t.nome && !/^rota [a-z]{1,2}$/i.test(t.nome) && !chaves['r' + t.nome.toLowerCase()]) { out.push('Começou a rota ' + t.nome + ' em ' + dbr(r.data) + '.'); return true; }
        return false;
      });
    });
    var va = antes.length ? tot(antes, 'ent') / antes.length : 0, vn = novos.length ? tot(novos, 'ent') / novos.length : 0;
    if (va && Math.abs(vn / va - 1) >= 0.25) out.push('O volume por dia está ' + Math.round(Math.abs(vn / va - 1) * 100) + '% ' + (vn > va ? 'maior' : 'menor') + ' que o habitual.');
    var f = tot(novos, 'fal'), pior = novos.slice().sort(function (a, b) { return (+b.dia.fal || 0) - (+a.dia.fal || 0); })[0];
    if (novos.length > 1 && f >= 6 && (+pior.dia.fal || 0) / f >= 0.5) out.push(Math.round(pior.dia.fal / f * 100) + '% dos insucessos vieram do dia ' + dbr(pior.data) + '.');
    var m = (resp || []).filter(function (r) { return r.alvo === mot && r.motivo && String(r.em).slice(0, 10) >= soma(hoje, -45); }).sort(function (a, b) { return a.em < b.em ? 1 : -1; })[0];
    if (m) out.push('Em ' + dbr(noBrasil(m.em)) + ' você marcou: ' + nomeMotivo(m.motivo).toLowerCase() + '.');
    return out;
  }
  var alvoSuc = function (L, E) { // meta de taxa das empresas em que rodou, pesada pelos pacotes
    var s = 0, p = 0;
    L.forEach(function (r) { (r.dia.rotas || []).forEach(function (t) { var e = E.find(function (x) { return x.id === t.emp; }), n = (+t.ent || 0) + (+t.fal || 0); if (e && +e.metaSuc > 0 && n) { s += e.metaSuc * n; p += n; } }); });
    return p ? s / p : 0;
  };

  // e: { dias: [{ mot, data, dia }], usuarios, empresas, resp, hoje }
  function gestor(e) {
    var out = [], hoje = e.hoje, sem = segunda(hoje), mes = hoje.slice(0, 7), E = e.empresas || [], resp = e.resp || [];
    var add = function (o) { out.push(o); };
    (e.usuarios || []).filter(function (u) { return u.motorista && u.ativo; }).forEach(function (u) {
      var L = e.dias.filter(function (r) { return r.mot === u.id && r.data <= hoje && comPac(r); }).sort(ordem);
      var nome = u.nome || 'Motorista', novos = L.slice(-4), antes = L.slice(0, -4).slice(-24);
      var base = function (tipo, o) { o.tipo = tipo; o.alvo = u.id; o.chave = tipo + '|' + u.id + '|' + sem; add(o); };
      var recente = novos.length && novos[novos.length - 1].data >= soma(hoje, -7), pior = novos.slice().sort(function (a, b) { return taxa([a]) - taxa([b]); })[0], caiu = false, abaixo = false;
      if (recente && novos.length === 4 && antes.length >= 4 && tot(novos, 'ent') + tot(novos, 'fal') >= 40) {
        var ta = taxa(antes), tn = taxa(novos), cx = contexto(u.id, novos, antes, resp, hoje);
        var per = 'nos últimos 4 dias trabalhados. Nos ' + antes.length + ' anteriores, ';
        if (ta - tn >= 0.03) { caiu = true; base('taxa_queda', { tom: 'atencao', peso: 90 + (ta - tn) * 100, titulo: 'Taxa de sucesso caiu', fato: nome + ': ' + pct(tn) + ' ' + per + pct(ta) + '.', ctx: cx, sug: 'Confira os insucessos do dia ' + dbr(pior.data) + ', o de menor taxa.', ir: { tela: 'dia', mot: u.id, data: pior.data } }); }
        else if (tn - ta >= 0.03) base('taxa_alta', { tom: 'bom', peso: 40, titulo: 'Taxa de sucesso subiu', fato: nome + ': ' + pct(tn) + ' ' + per + pct(ta) + '.', ctx: cx, sug: 'Vale reconhecer o motorista e entender o que mudou.', ir: { tela: 'motorista', mot: u.id } });
        var ga = tot(antes, 'ent') ? tot(antes, 'gan') / tot(antes, 'ent') : 0, gn = tot(novos, 'ent') ? tot(novos, 'gan') / tot(novos, 'ent') : 0;
        if (ga && gn && Math.abs(gn / ga - 1) >= 0.2) base('ganho_pacote', { tom: 'atencao', peso: 60, titulo: 'Ganho por pacote mudou', fato: nome + ': ' + brl(gn) + ' por pacote ' + per + brl(ga) + '.', ctx: cx, sug: 'Confira o valor por pacote e os bônus lançados nesses dias.', ir: { tela: 'dia', mot: u.id, data: novos[3].data } });
      }
      if (recente && !caiu && L.length >= 3) {
        var u3 = L.slice(-3), alvo = alvoSuc(L.slice(-28), E);
        if (alvo && u3[0].data >= soma(hoje, -14) && u3.every(function (r) { return taxa([r]) * 100 < alvo; }))
          { abaixo = true; base('taxa_meta', { tom: 'atencao', peso: 70, titulo: 'Taxa abaixo da meta', fato: nome + ': ' + pct(taxa(u3)) + ' nos últimos 3 dias trabalhados. A meta é ' + num(alvo, 1) + '%.', ctx: contexto(u.id, u3, L.slice(0, -3).slice(-24), resp, hoje), sug: 'Converse com o motorista sobre o que mais atrapalhou nesses dias.', ir: { tela: 'motorista', mot: u.id } }); }
      }
      var noMes = L.filter(function (r) { return r.data.slice(0, 7) === mes; }), am = alvoSuc(noMes, E);
      if (!caiu && !abaixo && am && tot(noMes, 'ent') + tot(noMes, 'fal') >= 30 && taxa(noMes) * 100 < am) {
        var pm0 = noMes.slice().sort(function (a, b) { return taxa([a]) - taxa([b]); })[0];
        base('taxa_meta', { tom: 'atencao', peso: 68, titulo: 'Taxa abaixo da meta', fato: nome + ': ' + pct(taxa(noMes)) + ' no mês. A meta é ' + num(am, 1) + '%.', ctx: noMes.length > 1 ? ['O dia de menor taxa foi ' + dbr(pm0.data) + ', com ' + pct(taxa([pm0])) + '.'] : [], sug: 'Veja o que aconteceu no dia ' + dbr(pm0.data) + '.', ir: { tela: 'dia', mot: u.id, data: pm0.data } });
      }
      var s7 = L.filter(function (r) { return r.data > soma(hoje, -7); }), s28 = L.filter(function (r) { return r.data <= soma(hoje, -7) && r.data > soma(hoje, -35); });
      if (s7.length >= 3 && s28.length >= 3) {
        var a7 = tot(s7, 'ent') / s7.length, a28 = tot(s28, 'ent') / s28.length;
        if (a28 && 1 - a7 / a28 >= 0.25) base('volume', { tom: 'atencao', peso: 65, titulo: 'Volume em queda', fato: nome + ': ' + num(a7) + ' pacotes por dia trabalhado nos últimos 7 dias. Nos 28 anteriores, ' + num(a28) + '.', ctx: contexto(u.id, s7, s28, resp, hoje).filter(function (t) { return t.indexOf('O volume') !== 0; }), sug: 'Veja se a empresa reduziu as rotas ou se houve troca de região.', ir: { tela: 'motorista', mot: u.id } });
      }
      var longos = L.filter(function (r) { return r.data > soma(hoje, -7) && +r.dia.hr > 11; });
      if (longos.length >= 2) base('jornada', { tom: 'atencao', peso: 80, titulo: 'Dias longos', fato: nome + ': ' + longos.length + ' dias com mais de 11 horas na última semana.', ctx: ['O mais longo foi ' + dbr(longos.slice().sort(function (a, b) { return b.dia.hr - a.dia.hr; })[0].data) + '.'], sug: 'Cansaço aumenta o risco no trânsito. Avalie dividir a carga.', ir: { tela: 'motorista', mot: u.id } });
    });
    if (+e.vencendo > 0) add({ tipo: 'liberacao', alvo: 'geral', chave: 'liberacao|geral|' + hoje, tom: 'atencao', peso: 50, titulo: 'Liberação perto do fim', fato: plu(+e.vencendo, 'liberação de edição vence', 'liberações de edição vencem') + ' em menos de 24 horas.', ctx: [], sug: 'Confira se o motorista já corrigiu o dia.', ir: { tela: 'liberacoes' } });
    if ((e.usuarios || []).filter(function (u) { return u.motorista && u.ativo; }).length > 1) E.forEach(function (x) { // com um só motorista, o alerta dele já diz tudo
      var por = {}; e.dias.forEach(function (r) { if (r.data > hoje) return; (r.dia.rotas || []).forEach(function (t) { if (t.emp === x.id) por[r.data] = (por[r.data] || 0) + (+t.ent || 0); }); });
      var K = Object.keys(por), md = function (L) { return L.reduce(function (a, k) { return a + por[k]; }, 0) / L.length; }, j = K.filter(function (k) { return k > soma(hoje, -7); }), b = K.filter(function (k) { return k <= soma(hoje, -7) && k > soma(hoje, -35); });
      if (j.length >= 3 && b.length >= 3 && md(b) && 1 - md(j) / md(b) >= 0.25) add({ tipo: 'volume_empresa', alvo: x.id, chave: 'volume_empresa|' + x.id + '|' + sem, tom: 'atencao', peso: 64, titulo: 'Volume em queda', fato: x.nome + ': ' + num(md(j)) + ' pacotes por dia trabalhado nos últimos 7 dias. Nos 28 anteriores, ' + num(md(b)) + '.', ctx: [], sug: 'Pergunte à empresa se houve redução de rotas.', ir: { tela: 'empresa', id: x.id } });
    });
    // projeções: só depois de uma semana de mês
    if (+hoje.slice(8) >= 8) {
      var ativos = (e.usuarios || []).filter(function (u) { return u.motorista && u.ativo; }).map(function (u) { return u.id; });
      var parados = e.dias.map(function (r) { return r.mot; }).filter(function (id, i, L) { return ativos.indexOf(id) < 0 && L.indexOf(id) === i; });
      E.forEach(function (x) {
        if (!(+x.metaGanho > 0)) return;
        var it = [], feito = 0;
        e.dias.forEach(function (r) { var g = 0, tem = false; (r.dia.rotas || []).forEach(function (t) { if (t.emp === x.id) { tem = true; g += (+t.ent || 0) * (+t.un || 0) + (+t.fx || 0) + (+t.bex || 0); } }); if (!tem) return; g += +((r.dia.bonE || {})[x.id]) || 0; it.push({ mot: r.mot, data: r.data, ganho: g }); if (r.data.slice(0, 7) === mes) feito += g; });
        var p = it.length ? CALC.projetarMes(it, hoje, parados) : null;
        if (p != null && feito > 0 && p < x.metaGanho * 0.9) add({ tipo: 'projecao_meta', alvo: x.id, chave: 'projecao_meta|' + x.id + '|' + sem, tom: 'atencao', peso: 75, titulo: 'Projeção abaixo da meta', fato: x.nome + ': ' + brl(p) + ' previstos no mês. A meta é ' + brl(x.metaGanho) + '.', ctx: ['Já entraram ' + brl(feito) + '.'], sug: 'Faltam ' + brl(x.metaGanho - p) + '. Veja se cabem mais dias ou rotas nesta empresa.', ir: { tela: 'empresa', id: x.id } });
      });
      var ma = soma(mes + '-01', -1).slice(0, 7), ant = e.dias.filter(function (r) { return r.data.slice(0, 7) === ma; });
      if (ant.length >= 8) {
        var pm = CALC.projetarMes(e.dias.map(function (r) { return { mot: r.mot, data: r.data, ganho: +r.dia.gan || 0 }; }), hoje, parados), ta2 = tot(ant, 'gan');
        if (pm != null && ta2 && Math.abs(pm / ta2 - 1) >= 0.15) { var up = pm > ta2; add({ tipo: 'projecao_mes', alvo: 'geral', chave: 'projecao_mes|geral|' + sem, tom: up ? 'bom' : 'atencao', peso: up ? 35 : 72, titulo: up ? 'Mês acima do anterior' : 'Mês abaixo do anterior', fato: brl(pm) + ' previstos no mês, ' + Math.round(Math.abs(pm / ta2 - 1) * 100) + '% ' + (up ? 'a mais' : 'a menos') + ' que os ' + brl(ta2) + ' do mês passado.', ctx: [], sug: up ? 'Confira se os pagamentos previstos acompanham esse ritmo.' : 'Compare os dias trabalhados e o volume com o mês passado.', ir: { tela: 'inicio' } }); }
      }
    }
    return fecha(out, resp, hoje);
  }

  // resumo do dia anterior para o gestor. Na segunda traz a semana; nos dias 1 e 16, a quinzena que terminou
  function resumo(e) {
    var hoje = e.hoje, k = soma(hoje, -1), U = (e.usuarios || []).filter(function (u) { return u.motorista && u.ativo; });
    var nomes = {}; (e.usuarios || []).forEach(function (u) { nomes[u.id] = u.nome || 'Motorista'; });
    var D = e.dias.filter(function (r) { return r.data === k; }), linhas = [], n = D.length;
    var dia = n ? plu(n, 'motorista', 'motoristas') + ' · ' + plu(tot(D, 'ent'), 'pacote', 'pacotes') + (D.some(comPac) ? ' · ' + pct(taxa(D)) + ' de sucesso' : '') : 'Nenhum dia lançado.';
    D.forEach(function (r) {
      var ant = e.dias.filter(function (x) { return x.mot === r.mot && x.data < k && comPac(x); });
      if (nomes[r.mot] && ant.length >= 5 && ant.every(function (x) { return +x.dia.ent < +r.dia.ent; })) linhas.push({ t: 'Destaque', x: nomes[r.mot] + ' teve o melhor dia: ' + plu(+r.dia.ent, 'pacote', 'pacotes') + '.' });
    });
    var falta = U.filter(function (u) {
      if (D.some(function (r) { return r.mot === u.id; })) return false;
      return CALC.diasHabituais(e.dias.filter(function (r) { return r.mot === u.id && r.data < k; }).map(function (r) { return r.data; }), k).indexOf(dw(k)) >= 0;
    }).map(function (u) { return u.nome || 'Motorista'; });
    if (falta.length) linhas.push({ t: 'Sem lançamento', x: falta.join(', ') + '.' });
    var periodo = function (a, b) { return e.dias.filter(function (r) { return r.data >= a && r.data <= b; }); };
    if (dw(hoje) === 1) {
      var A = periodo(soma(hoje, -7), k), B = periodo(soma(hoje, -14), soma(hoje, -8)), pa = tot(A, 'ent'), pb = tot(B, 'ent');
      if (A.length) linhas.push({ t: 'Semana', x: plu(pa, 'pacote', 'pacotes') + ' · ' + pct(taxa(A)) + ' de sucesso' + (pb && pa !== pb ? ' · ' + num(Math.abs(pa / pb - 1) * 100) + '% ' + (pa > pb ? 'a mais' : 'a menos') + ' que na anterior' : '') + '.' });
    }
    if (+hoje.slice(8) === 1 || +hoje.slice(8) === 16) {
      var Q = CALC.quinzenaDe(k), q = periodo(Q.ini, Q.fim);
      if (q.length) linhas.push({ t: 'Quinzena encerrada', x: brl(tot(q, 'gan')) + ' brutos em ' + plu(q.length, 'dia lançado', 'dias lançados') + '.', valor: true });
    }
    var r = { chave: 'resumo|' + k, data: k, titulo: 'Resumo de ' + dbr(k), dia: dia, linhas: linhas, vazio: !n && !linhas.length };
    r.marca = marca(dia + linhas.map(function (l) { return l.x; }).join('|'));
    return r;
  }
  // texto da notificação: sem valores em dinheiro, porque aparece na tela bloqueada
  function aviso(r, alertas, pend) {
    var L = [r.dia.replace(/\.$/, '') + '.'].concat(r.linhas.filter(function (l) { return !l.valor; }).map(function (l) { return l.t + ': ' + l.x; }));
    if (r.linhas.some(function (l) { return l.valor; })) L.push('Quinzena encerrada: veja o fechamento.');
    var f = []; if (alertas) f.push(plu(alertas, 'alerta', 'alertas')); if (pend) f.push(plu(pend, 'pendência', 'pendências'));
    if (f.length) L.push(f.join(' e ') + ' para ver.');
    return { titulo: r.titulo, texto: L.join(' ').slice(0, 400) };
  }

  // e: { dias: [{ data, dia }], meta (R$ líquidos no mês), desp: [{ data, cat, val }] ou null, resp, hoje }. desp e meta só existem no aparelho
  function motorista(e) {
    var hoje = e.hoje, sem = segunda(hoje), mes = hoje.slice(0, 7), out = [];
    var L = e.dias.filter(function (r) { return r.data <= hoje && comPac(r); }).sort(ordem), ult = L[L.length - 1], temDesp = Array.isArray(e.desp);
    var add = function (tipo, chave, o) { o.tipo = tipo; o.alvo = 'eu'; o.chave = tipo + '|' + chave; out.push(o); };
    if (ult && ult.data >= soma(hoje, -3) && L.length >= 6) {
      var ant = L.slice(0, -1), melhor = Math.max.apply(null, ant.map(function (r) { return +r.dia.ent || 0; }));
      if (+ult.dia.ent > melhor) add('recorde', ult.data, { tom: 'bom', peso: 60, titulo: 'Seu melhor dia!', fato: plu(+ult.dia.ent, 'pacote entregue', 'pacotes entregues') + ' em ' + dbr(ult.data) + '. O recorde anterior era ' + num(melhor) + '.', sug: 'Parabéns! Aproveite para descansar bem.', ir: { tela: 'dia', data: ult.data } });
      var n4 = L.slice(-4), a = L.slice(0, -4).slice(-24);
      if (a.length >= 4 && taxa(n4) - taxa(a) >= 0.02) add('taxa_alta', sem, { tom: 'bom', peso: 50, titulo: 'Sua taxa de sucesso subiu', fato: pct(taxa(n4)) + ' nos últimos 4 dias trabalhados. Nos ' + a.length + ' anteriores, ' + pct(taxa(a)) + '.', sug: 'Ótimo trabalho. Continue no seu ritmo.', ir: { tela: 'desempenho' } });
      var s = 0; for (var i = L.length - 1; i >= 0 && taxa([L[i]]) >= 0.98; i--) s++;
      if (s >= 5) add('sequencia', L[L.length - s].data + '|' + Math.floor(s / 5), { tom: 'bom', peso: 45, titulo: plu(s, 'dia seguido', 'dias seguidos') + ' com 98% ou mais', fato: 'Desde ' + dbr(L[L.length - s].data) + ' você mantém a taxa de sucesso no alto.', sug: 'Sequência excelente!', ir: { tela: 'desempenho' } });
    }
    var longos = L.filter(function (r) { return r.data > soma(hoje, -7) && +r.dia.hr > 11; });
    if (longos.length >= 2) add('jornada', sem, { tom: 'atencao', peso: 95, titulo: 'Semana puxada', fato: longos.length + ' dias com mais de 11 horas nos últimos 7 dias.', sug: 'Descanse antes da próxima rota. Sua segurança vem primeiro.', ir: { tela: 'dias' } });
    var dep = function (a, b) { return (e.desp || []).filter(function (d) { return d.data >= a && d.data <= b; }); }, sd = function (D) { return D.reduce(function (x, d) { return x + (+d.val || 0); }, 0); };
    var M = L.filter(function (r) { return r.data.slice(0, 7) === mes; }), liq = tot(M, 'gan') - sd(dep(mes + '-01', hoje));
    if (+e.meta > 0 && M.length) {
      if (liq >= +e.meta) add('meta_batida', mes, { tom: 'bom', peso: 100, titulo: 'Meta do mês batida!', fato: brl(liq) + ' líquidos. A sua meta era ' + brl(+e.meta) + '.', sug: 'Parabéns! O que vier agora é além da meta.', ir: { tela: 'meta' } });
      else {
        var hab = CALC.diasHabituais(L.map(function (r) { return r.data; }), hoje), fim = iso(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 0, 12)), rest = 0;
        if (!hab.length) hab = [1, 2, 3, 4, 5, 6];
        for (var k = hoje; k <= fim; k = soma(k, 1)) if (hab.indexOf(dw(k)) >= 0 && !M.some(function (r) { return r.data === k; })) rest++;
        var R = L.filter(function (r) { return r.data > soma(hoje, -28); }), med = R.length ? (tot(R, 'gan') - sd(dep(soma(hoje, -27), hoje))) / R.length : 0, falta = +e.meta - liq;
        if (rest && +hoje.slice(8) >= 5) {
          var pd = falta / rest, ok = med > 0 && pd <= med * 1.1;
          add('meta', sem, { tom: 'info', peso: ok ? 55 : 58, titulo: ok ? 'Meta ao seu alcance' : 'Como está a sua meta', fato: 'Faltam ' + brl(falta) + ' em ' + plu(rest, 'dia', 'dias') + ' de trabalho: ' + brl(pd) + ' por dia. A sua média recente é ' + brl(med) + '.', sug: ok ? 'No seu ritmo de sempre, você chega lá.' : 'Está acima do seu ritmo habitual. Se precisar, ajuste a meta em vez de esticar a jornada.', ir: { tela: 'meta' } });
        }
      }
    }
    if (temDesp) {
      var s7 = dep(soma(hoje, -6), hoje), s28 = dep(soma(hoje, -34), soma(hoje, -7)), g7 = sd(s7), g28 = sd(s28) / 4;
      if (s28.length >= 3 && g7 >= 50 && g7 >= g28 * 1.4) {
        var c = {}; s7.forEach(function (d) { c[d.cat] = (c[d.cat] || 0) + (+d.val || 0); });
        var top = Object.keys(c).sort(function (x, y) { return c[y] - c[x]; })[0];
        add('despesas', sem, { tom: 'atencao', peso: 70, titulo: 'Despesas acima do habitual', fato: brl(g7) + ' nos últimos 7 dias. A sua média é ' + brl(g28) + ' por semana.', sug: 'O maior gasto foi ' + top + ': ' + brl(c[top]) + '.', local: true, ir: { tela: 'dias' } });
      }
    }
    return fecha(out, e.resp, hoje);
  }
  var ROTULO = { dia: 'Abrir dia', motorista: 'Ver ficha', empresa: 'Ver empresa', inicio: 'Ver mês', desempenho: 'Ver desempenho', dias: 'Ver dias', meta: 'Ver meta', liberacoes: 'Ver liberações' };
  return { ROTULO: ROTULO, gestor: gestor, motorista: motorista, resumo: resumo, aviso: aviso, texto: texto, MOTIVOS: MOTIVOS, nomeMotivo: nomeMotivo };
});
