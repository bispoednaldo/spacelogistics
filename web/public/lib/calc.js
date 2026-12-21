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
  function projetarMes(itens, hoje) {
    var mes = hoje.slice(0, 7), M = porMotorista(itens), feito = 0, falta = 0, houve = false;
    var fim = iso(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 0, 12));
    Object.keys(M).forEach(function (id) {
      var d = M[id], datas = Object.keys(d).sort();
      datas.forEach(function (k) { if (k.slice(0, 7) === mes && k <= hoje) feito += d[k]; });
      var de = iso(Math.max(ms(datas[0]), ms(hoje) - 56 * diaMs)), ontem = iso(ms(hoje) - diaMs);
      if (ms(ontem) - ms(de) < 6 * diaMs) return;
      var P = padrao(d, de, ontem);
      houve = true;
      for (var t = ms(hoje); t <= ms(fim); t += diaMs) {
        var k = iso(t);
        if (k in d) { if (k > hoje) falta += d[k]; continue; } // já lançado: vale o lançado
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
  return { fmtH: fmtH, somaHoras: somaHoras, fimDoDia: fimDoDia, nomeAuto: nomeAuto, projetarMes: projetarMes, ausencia: ausencia, resumoTexto: resumoTexto, horas: horas, rotaHoras: rotaHoras, valRegra: valRegra, regrasAplicadas: regrasAplicadas, bonusAuto: bonusAuto, montarDia: montarDia };
});
