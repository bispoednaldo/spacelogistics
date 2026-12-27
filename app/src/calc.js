// Cálculo do dia (horas, bônus e ganho). É o MESMO arquivo no app e na API:
// o servidor recalcula tudo com estas funções, então os números não dependem do aparelho do motorista.
(function (root, factory) {
  var x = factory();
  if (typeof module === 'object' && module.exports) module.exports = x;
  else root.CALC = x;
})(typeof self !== 'undefined' ? self : this, function () {
  function horas(ini, fim) {
    if (!ini || !fim) return null;
    var a = ini.split(':').map(Number), c = fim.split(':').map(Number);
    var m = (c[0] * 60 + c[1]) - (a[0] * 60 + a[1]);
    if (m < 0) m += 1440; // virou a meia-noite
    return m / 60;
  }
  var rotaHoras = function (r) { var h = horas(r.ini, r.fim); return h != null ? h : (+r.hr || 0); };
  // horas são gravadas em decimal com 2 casas (7,33 = 7h20): para somar e mostrar vale o minuto cheio, senão o total não bate com as linhas
  var emMin = function (h) { return Math.round((+h || 0) * 60); };
  var somaHoras = function (L) { return L.reduce(function (a, h) { return a + emMin(h); }, 0) / 60; };
  var fmtH = function (h) { var m = emMin(h); return Math.floor(m / 60) + 'h' + ('0' + m % 60).slice(-2) + 'min'; };
  // fim do dia = a rota que termina mais tarde (a que passa da meia-noite conta como dia seguinte), em qualquer ordem de lançamento
  var fimDoDia = function (R) {
    var t = -1, out = '';
    R.forEach(function (r) {
      if (!r.fim) return;
      var f = r.fim.split(':').map(Number), i = (r.ini || r.fim).split(':').map(Number), x = f[0] * 60 + f[1];
      if (x < i[0] * 60 + i[1]) x += 1440;
      if (x > t) { t = x; out = r.fim; }
    });
    return out;
  };
  var valRegra = function (r, ent) {
    return r.tipo === 'fixo' ? (+r.val || 0) : r.tipo === 'todos' ? ent * (+r.val || 0) : (ent - (+r.min || 0) + 1) * (+r.val || 0);
  };
  // regras que valem no dia: acumulativas somam; entre as condicionais vale só a de maior faixa atingida
  function regrasAplicadas(k, ent, regs) {
    if (!k) return [];
    var dw = new Date(k + 'T12:00:00').getDay();
    var ap = (regs || []).filter(function (r) {
      return (+r.dia === -1 || +r.dia === dw) && ent >= (+r.min || 0) && (!r.ini || k >= r.ini) && (!r.fim || k <= r.fim);
    });
    var out = ap.filter(function (r) { return r.modo !== 'cond'; }), cs = ap.filter(function (r) { return r.modo === 'cond'; });
    if (cs.length) out.push(cs.reduce(function (a, c) {
      var ma = +a.min || 0, mc = +c.min || 0;
      return (mc > ma || (mc === ma && valRegra(c, ent) > valRegra(a, ent))) ? c : a;
    }));
    return out;
  }
  var bonusAuto = function (k, ent, regs) {
    return regrasAplicadas(k, ent, regs).reduce(function (a, r) { return a + valRegra(r, ent); }, 0);
  };
  // ctx: { E: empresas, mdef: id do motorista padrão, empNome(id, rota), motNome(id, rota) }
  function montarDia(k, rotas, desp, obs, old, ctx) {
    var E = ctx.E, def = E[0].id, mdef = ctx.mdef;
    var R = rotas.map(function (r) {
      var id = r.emp || def, mid = r.mot || mdef;
      var o = { nome: String(r.nome || '').trim().slice(0, 40), emp: id, en: ctx.empNome(id, r).slice(0, 40), mot: mid, mn: ctx.motNome(mid, r).slice(0, 40),
        un: +r.un || 0, fx: +r.fx || 0, ent: +r.ent || 0, fal: +r.fal || 0, par: +r.par || 0, km: +r.km || 0, bex: +r.bex || 0, ini: r.ini || '', fim: r.fim || '' };
      if (r.i0 != null) o.i0 = r.i0; // posição no registro aberto (o servidor usa para casar o preço)
      o.hr = Math.round(rotaHoras({ ini: o.ini, fim: o.fim, hr: r.hr }) * 100) / 100;
      return o;
    });
    var sum = function (f) { return R.reduce(function (a, r) { return a + (+r[f] || 0); }, 0); };
    var ent = sum('ent'), pk = R.reduce(function (a, r) { return a + r.ent * r.un; }, 0), base = pk + sum('fx');
    var grp = {};
    R.forEach(function (r) { var g = grp[r.mot + '|' + r.emp] || (grp[r.mot + '|' + r.emp] = { m: r.mot, e: r.emp, n: 0 }); g.n += r.ent; });
    var oldL = old && Array.isArray(old.bonL) ? old.bonL : null;
    var leg = old && !oldL && old.bonE && typeof old.bonE === 'object' ? Object.assign({}, old.bonE) : null;
    var bonL = Object.keys(grp).map(function (key) {
      var g = grp[key], em = E.find(function (x) { return x.id === g.e; }), v;
      if (em) v = bonusAuto(k, g.n, em.regras);
      else {
        var o = oldL && oldL.find(function (b) { return b.m === g.m && b.e === g.e; });
        var lv = leg ? (+leg[g.e] || 0) : 0;
        v = o ? (+o.v || 0) : lv;
        if (leg) delete leg[g.e];
      }
      return { m: g.m, e: g.e, v: v };
    });
    var bonE = {}; bonL.forEach(function (b) { bonE[b.e] = (bonE[b.e] || 0) + b.v; });
    var bon = bonL.reduce(function (a, b) { return a + b.v; }, 0);
    var dsp = desp.filter(function (d) { return +d.val > 0; }).map(function (d) { return { cat: d.cat, val: +d.val, mot: d.mot || mdef }; });
    var v = { rotas: R, ent: ent, fal: sum('fal'), par: sum('par'), km: sum('km'), hr: Math.round(somaHoras(R.map(function (r) { return r.hr; })) * 100) / 100,
      ini: R.map(function (r) { return r.ini; }).filter(Boolean).sort()[0] || '', fim: fimDoDia(R),
      bex: sum('bex'), obs: obs || '', desp: dsp, dep: dsp.reduce(function (a, d) { return a + d.val; }, 0),
      un: ent ? Math.round(pk / ent * 100) / 100 : (R[0] ? R[0].un : 0), bon: bon, bonE: bonE, bonL: bonL };
    v.gan = base + v.bon + v.bex; v.base = base;
    return v;
  }
  /* ---------- ritmo de trabalho: cada motorista tem os seus dias da semana ---------- */
  var diaMs = 864e5;
  var ms = function (k) { return Date.parse(k + 'T12:00:00Z'); };
  var iso = function (t) { return new Date(t).toISOString().slice(0, 10); };
  var semanaDe = function (k) { return new Date(k + 'T12:00:00Z').getUTCDay(); };
  // para cada dia da semana: com que frequência o motorista trabalha e quanto ganha, entre `de` e `ate`
  function padrao(porData, de, ate) {
    var P = [0, 1, 2, 3, 4, 5, 6].map(function () { return { vezes: 0, feitos: 0, soma: 0 }; });
    var total = 0;
    for (var t = ms(de); t <= ms(ate); t += diaMs) {
      var k = iso(t), p = P[semanaDe(k)];
      total++; p.vezes++;
      if (k in porData) { p.feitos++; p.soma += porData[k]; }
    }
    return { dias: total, semana: P.map(function (p) { return { freq: p.vezes ? p.feitos / p.vezes : 0, media: p.feitos ? p.soma / p.feitos : 0 }; }) };
  }
  function porMotorista(itens) {
    var m = {};
    itens.forEach(function (x) { var d = m[x.mot] || (m[x.mot] = {}); d[x.data] = (d[x.data] || 0) + (+x.ganho || 0); });
    return m;
  }
  // previsão de ganho do mês corrente: o que já entrou + os dias que faltam, no padrão das últimas 8 semanas
  // itens: [{ mot, data, ganho }]. Devolve null enquanto há menos de uma semana de histórico.
  // parados: ids de quem não roda mais (desativado); o que já ganhou conta, os dias que faltam não
  function projetarMes(itens, hoje, parados) {
    var mes = hoje.slice(0, 7), M = porMotorista(itens), feito = 0, falta = 0, houve = false;
    var fim = iso(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 0, 12));
    Object.keys(M).forEach(function (id) {
      var d = M[id], datas = Object.keys(d).sort();
      datas.forEach(function (k) { if (k.slice(0, 7) === mes && k <= hoje) feito += d[k]; });
      var de = iso(Math.max(ms(datas[0]), ms(hoje) - 56 * diaMs)), ontem = iso(ms(hoje) - diaMs);
      if (ms(ontem) - ms(de) < 6 * diaMs) return;
      var P = padrao(d, de, ontem);
      houve = true;
      var saiu = (parados || []).indexOf(id) >= 0;
      for (var t = ms(hoje); t <= ms(fim); t += diaMs) {
        var k = iso(t);
        if (k in d) { if (k > hoje) falta += d[k]; continue; } // já lançado: vale o lançado
        if (saiu) continue;
        var p = P.semana[semanaDe(k)];
        falta += p.freq * p.media;
      }
    });
    return houve && feito > 0 ? feito + falta : null;
  }
  // ausência de um motorista: avisa quando ele deixou passar dias em que costuma trabalhar
  // datas: dias com registro. Devolve { dias, ultimo, alerta } ou null se nunca registrou.
  function ausencia(datas, hoje) {
    if (!datas.length) return null;
    var L = datas.slice().sort(), ultimo = L[L.length - 1], dias = Math.round((ms(hoje) - ms(ultimo)) / diaMs);
    var por = {}; L.forEach(function (k) { por[k] = 0; });
    var de = iso(Math.max(ms(L[0]), ms(ultimo) - 55 * diaMs));
    if (ms(ultimo) - ms(de) < 6 * diaMs) return { dias: dias, ultimo: ultimo, alerta: dias >= 5 };
    var P = padrao(por, de, ultimo), perdidos = 0;
    for (var t = ms(ultimo) + diaMs; t < ms(hoje); t += diaMs) if (P.semana[semanaDe(iso(t))].freq >= 0.5) perdidos++;
    return { dias: dias, ultimo: ultimo, alerta: perdidos >= 2 || dias >= 14 };
  }
  /* ---------- quinzenas: o que falta receber (motorista) e pagar (gestor) ---------- */
  var ultDia = function (mes) { return new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 0, 12)).getUTCDate(); };
  var quinzena = function (mes, q) { return { mes: mes, q: q, ini: mes + (q === 1 ? '-01' : '-16'), fim: mes + '-' + (q === 1 ? '15' : ultDia(mes)) }; };
  var quinzenaDe = function (k) { return quinzena(k.slice(0, 7), +k.slice(8) <= 15 ? 1 : 2); };
  var quinzenaAnterior = function (Q) { return Q.q === 2 ? quinzena(Q.mes, 1) : quinzena(iso(Date.UTC(+Q.mes.slice(0, 4), +Q.mes.slice(5, 7) - 1, 0, 12)).slice(0, 7), 2); };
  // a corrente e as 3 últimas que já terminaram (todas dentro dos 90 dias que chegam na abertura)
  var quinzenasRecentes = function (hoje) { var L = [quinzenaDe(hoje)]; while (L.length < 4) L.push(quinzenaAnterior(L[L.length - 1])); return L; };
  var resumoQuinzena = function (Q, itens, pagamentos) {
    var D = {}, r = { mes: Q.mes, q: Q.q, ini: Q.ini, fim: Q.fim, ger: 0, ent: 0, dias: 0, pago: false, valor: null, em: '' };
    itens.forEach(function (x) { if (x.data < Q.ini || x.data > Q.fim) return; D[x.data] = 1; r.ger += +x.ger || 0; r.ent += +x.ent || 0; });
    r.dias = Object.keys(D).length;
    var p = (pagamentos || []).find(function (y) { return y.mes === Q.mes && +y.q === Q.q; });
    if (p) { r.pago = true; r.valor = p.valor == null ? r.ger : +p.valor; r.em = p.em || ''; }
    return r;
  };
  // motorista: itens = [{ data, ger, ent }] e pagamentos SÓ dele. total = ganho bruto do que ainda não foi pago
  function aReceber(itens, pagamentos, hoje) {
    var L = quinzenasRecentes(hoje).map(function (Q) { return resumoQuinzena(Q, itens, pagamentos); });
    var ant = L.slice(1).filter(function (r) { return r.dias || r.pago; });
    return { atual: L[0], anteriores: ant, total: [L[0]].concat(ant).reduce(function (a, r) { return a + (r.pago ? 0 : r.ger); }, 0) };
  }
  // gestor: itens = [{ mot, data, ger, ent }]; quinzenas já terminadas com registros e sem pagamento marcado, da mais antiga para a mais nova
  function aPagar(itens, pagamentos, hoje) {
    var ids = {}, out = []; itens.forEach(function (x) { ids[x.mot] = 1; });
    quinzenasRecentes(hoje).slice(1).reverse().forEach(function (Q) {
      Object.keys(ids).forEach(function (id) {
        var r = resumoQuinzena(Q, itens.filter(function (x) { return x.mot === id; }), (pagamentos || []).filter(function (p) { return p.mot === id; }));
        if (r.dias && !r.pago) { r.mot = id; out.push(r); }
      });
    });
    return out;
  }
  /* ---------- data de pagamento: cada empresa tem um dia para a 1ª quinzena (pg1) e um para a 2ª (pg2); 0 = não informado ---------- */
  // é a primeira vez que o dia aparece depois do fim da quinzena. Mês sem esse dia (31, 30, 29): vale o último dia do mês
  function dataPagamento(mes, q, dia) {
    dia = Math.floor(+dia || 0); if (dia < 1 || dia > 31) return '';
    var m = q === 1 && dia > 15 ? mes : iso(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 1, 12)).slice(0, 7), d = Math.min(dia, ultDia(m));
    return m + '-' + (d < 10 ? '0' : '') + d;
  }
  // dias = [{ data, dia }] de um motorista; Q = { mes, q }. O ganho é separado por empresa, porque cada uma paga no seu dia.
  // Devolve { datas: [{ data, valor, emps }], txt, atraso }. Há atraso quando a última data marcada passou: o pagamento é marcado pela quinzena inteira.
  // empresas = as do cadastro e, para o motorista, também as que já saíram do cadastro dele mas aparecem nos dias
  function previsaoPagamento(dias, Q, empresas, hoje, motorista) {
    var F = quinzena(Q.mes, +Q.q), por = {}, nomes = {};
    var soma = function (id, v) { por[id] = (por[id] || 0) + v; };
    dias.forEach(function (x) {
      if (x.data < F.ini || x.data > F.fim) return;
      var R = x.dia.rotas || [], antes = R.reduce(function (a, r) { return a + (+r.ent || 0) * (+r.un || 0) + (+r.fx || 0) + (+r.bex || 0); }, 0);
      R.forEach(function (r) { if (r.en) nomes[r.emp || ''] = r.en; soma(r.emp || '', (+r.ent || 0) * (+r.un || 0) + (+r.fx || 0) + (+r.bex || 0)); });
      (x.dia.bonL || []).forEach(function (b) { antes += +b.v || 0; soma(b.e || '', +b.v || 0); });
      // registro antigo cujo total não bate com as rotas: a diferença fica com a primeira empresa, para a soma ser sempre a da quinzena
      var dif = (+x.dia.gan || 0) - antes; if (Math.abs(dif) >= 0.005) soma((R[0] && R[0].emp) || '', dif);
    });
    var G = {}, tem = false;
    Object.keys(por).forEach(function (id) {
      if (Math.abs(por[id]) < 0.005) return;
      var e = (empresas || []).find(function (y) { return y.id === id; }), k = e ? dataPagamento(Q.mes, +Q.q, +Q.q === 1 ? e.pg1 : e.pg2) : '';
      if (k) tem = true;
      var g = G[k] || (G[k] = { data: k, valor: 0, emps: [] }); g.valor += por[id]; var n = (e && e.nome) || nomes[id] || 'Outra empresa'; if (g.emps.indexOf(n) < 0) g.emps.push(n);
    });
    var L = Object.keys(G).sort(function (a, b) { return !a ? 1 : !b ? -1 : a < b ? -1 : 1; }).map(function (k) { return G[k]; });
    if (!tem) return { datas: L, txt: '', atraso: false };
    var ult = L.filter(function (g) { return g.data; }).pop().data, atraso = ult < hoje;
    var dm = function (k) { return k.slice(8) + '/' + k.slice(5, 7); };
    var brl = function (v) { return 'R$ ' + v.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d),)/g, '.'); };
    var txt = L.length === 1
      ? (ult === hoje ? 'Previsto para hoje' : !atraso ? 'Previsto para ' + dm(ult) : motorista ? 'Estava previsto para ' + dm(ult) : 'Atrasado: era para ' + dm(ult))
      : (atraso && !motorista ? 'Atrasado. ' : '') + L.map(function (g) { return g.emps.join(' e ') + ': ' + brl(g.valor) + (!g.data ? ', sem data' : g.data === hoje ? ' hoje' : ' em ' + dm(g.data)); }).join(' · ');
    return { datas: L, txt: txt, atraso: atraso };
  }
  // frase do cadastro: mostra em que datas os dias escolhidos caem, usando a quinzena de hoje como exemplo
  function exemploPagamento(pg1, pg2, hoje) {
    var mes = hoje.slice(0, 7), dma = function (k) { return k.slice(8) + '/' + k.slice(5, 7) + '/' + k.slice(0, 4); };
    var L = [[1, pg1], [2, pg2]].map(function (x) { var Q = quinzena(mes, x[0]), k = dataPagamento(mes, x[0], x[1]); return k ? 'De ' + (x[0] === 1 ? '1 a 15' : '16 a ' + Q.fim.slice(8)) + '/' + mes.slice(5, 7) + ': pagamento em ' + dma(k) + '.' : ''; }).filter(Boolean);
    return L.join(' ');
  }
  /* ---------- conferência automática: lançamentos fora do padrão ---------- */
  var mediana = function (L) { var s = L.slice().sort(function (a, b) { return a - b; }), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  // itens = [{ mot, data, dia: { ent, fal, hr, gan, rotas } }]. Devolve [{ mot, data, motivos: [texto] }], do mais recente para o mais antigo
  function conferirDias(itens) {
    var por = {}, out = [];
    var ritmo = function (d) { return +d.hr > 0 && +d.ent > 0 ? d.ent / d.hr : 0; };
    itens.forEach(function (x) { (por[x.mot] || (por[x.mot] = [])).push(x); });
    itens.forEach(function (x) {
      var d = x.dia, ent = +d.ent || 0, fal = +d.fal || 0, hr = +d.hr || 0, m = [], r = ritmo(d);
      var outros = por[x.mot].filter(function (y) { return y !== x && ritmo(y.dia) > 0; }).map(function (y) { return ritmo(y.dia); });
      var med = outros.length >= 4 ? mediana(outros) : 0;
      if (ent + fal > 0 && !hr) m.push('Sem horário de início e término');
      if (med && r > med * 1.6) m.push(Math.round(r) + ' pacotes por hora em ' + fmtH(hr) + ' (o habitual é ' + Math.round(med) + ')');
      else if (hr > 0 && hr < 2 && ent >= 30) m.push('Só ' + fmtH(hr) + ' de trabalho para ' + ent + ' pacotes');
      if (hr > 14) m.push('Jornada de ' + fmtH(hr));
      if (ent + fal >= 20 && fal / (ent + fal) > 0.3) m.push(Math.round(fal / (ent + fal) * 100) + '% de insucessos');
      if (ent > 0 && !(+d.gan > 0)) m.push('Sem ganho: confira o valor por pacote');
      var I = (d.rotas || []).filter(function (t) { return t.ini && t.fim; }).map(function (t) {
        var a = t.ini.split(':').map(Number), a0 = a[0] * 60 + a[1]; return [a0, a0 + Math.round(horas(t.ini, t.fim) * 60)];
      }).sort(function (a, b) { return a[0] - b[0]; });
      if (I.some(function (t, i) { return i && t[0] < I[i - 1][1]; })) m.push('Rotas com horários sobrepostos');
      if (m.length) out.push({ mot: x.mot, data: x.data, motivos: m });
    });
    return out.sort(function (a, b) { return a.data < b.data ? 1 : a.data > b.data ? -1 : 0; });
  }
  // dias da semana (0 = domingo) em que a pessoa costuma trabalhar nas últimas 8 semanas: para lembrar só nesses dias
  function diasHabituais(datas, hoje) {
    if (!datas.length) return [];
    var por = {}; datas.forEach(function (k) { por[k] = 0; });
    var pri = datas.slice().sort()[0], ontem = iso(ms(hoje) - diaMs), de = iso(Math.max(ms(pri), ms(hoje) - 56 * diaMs));
    if (ms(ontem) - ms(de) < 13 * diaMs) return []; // menos de 2 semanas de histórico: ainda não dá para saber
    return padrao(por, de, ontem).semana.map(function (p, i) { return p.freq >= 0.5 ? i : -1; }).filter(function (i) { return i >= 0; });
  }
  // texto curto do dia, para enviar por mensagem (sem despesas: são só do motorista)
  function resumoTexto(k, d, nome) {
    var n = function (x, c) { return (+x || 0).toFixed(c).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.'); };
    var tot = (+d.ent || 0) + (+d.fal || 0);
    return ['Space Logistics · ' + k.slice(8, 10) + '/' + k.slice(5, 7) + '/' + k.slice(0, 4) + (nome ? ' · ' + nome : ''),
      'Entregues: ' + n(d.ent, 0) + ' · Insucessos: ' + n(d.fal, 0) + (tot ? ' · Sucesso: ' + n(d.ent / tot * 100, 1) + '%' : ''),
      (+d.par ? 'Paradas: ' + n(d.par, 0) + ' · ' : '') + 'Horas: ' + fmtH(d.hr),
      'Ganho bruto: R$ ' + n(d.gan, 2)].join('\n');
  }
  // nome automático da rota sem nome: A, B, C… (depois de Z: AA, AB…)
  function nomeAuto(i) { var n = i, t = ''; do { t = String.fromCharCode(65 + (n % 26)) + t; n = Math.floor(n / 26) - 1; } while (n >= 0); return 'Rota ' + t; }
  // etapa da meta pessoal do motorista: 1 vermelho (até 1/3), 2 amarelo (até 2/3), 3 azul (até bater), 4 verde (meta batida)
  function faixaMeta(p) { p = +p || 0; return p >= 1 ? 4 : p >= 2 / 3 ? 3 : p >= 1 / 3 ? 2 : 1; }
  return { dataPagamento: dataPagamento, previsaoPagamento: previsaoPagamento, exemploPagamento: exemploPagamento, faixaMeta: faixaMeta, diasHabituais: diasHabituais, aReceber: aReceber, aPagar: aPagar, conferirDias: conferirDias, quinzenaDe: quinzenaDe, fmtH: fmtH, somaHoras: somaHoras, fimDoDia: fimDoDia, nomeAuto: nomeAuto, projetarMes: projetarMes, ausencia: ausencia, resumoTexto: resumoTexto, horas: horas, rotaHoras: rotaHoras, valRegra: valRegra, regrasAplicadas: regrasAplicadas, bonusAuto: bonusAuto, montarDia: montarDia };
});
