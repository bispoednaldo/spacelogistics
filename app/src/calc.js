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
  /* ---------- pagamentos: cada empresa tem a sua regra ----------
     e.pag = null: por quinzena, nos dias e.pg1 (1ª) e e.pg2 (2ª); 0 = sem data
     { t:'sem', fecha, dia, mais }: a semana fecha no dia da semana `fecha` e é paga no primeiro `dia` depois disso, mais `mais` semanas (0 = domingo)
     { t:'mes', fecha, dia }: o mês fecha no dia `fecha` (31 = último dia) e é pago no primeiro dia `dia` depois disso
     { t:'dias', cada, ini, apos }: períodos de `cada` dias contados a partir de `ini`, pagos `apos` dias depois do fim */
  var SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var soma = function (k, n) { return iso(ms(k) + n * diaMs); };
  var mesMais = function (m, n) { return iso(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1 + n, 1, 12)).slice(0, 7); };
  var noMes = function (m, d) { d = Math.min(d, ultDia(m)); return m + '-' + (d < 10 ? '0' : '') + d; }; // mês sem esse dia (31, 30, 29): vale o último
  var depois = function (k, d) { var x = noMes(k.slice(0, 7), d); return x > k ? x : noMes(mesMais(k.slice(0, 7), 1), d); }; // primeira vez que o dia d aparece depois de k
  // período da empresa em que o dia k cai: { ini, fim, prev }. prev '' = sem data de pagamento
  function periodo(e, k) {
    var g = e && e.pag, fim, ini;
    if (g && g.t === 'sem') {
      fim = soma(k, (g.fecha - semanaDe(k) + 7) % 7);
      return { ini: soma(fim, -6), fim: fim, prev: soma(fim, ((g.dia - g.fecha + 7) % 7 || 7) + 7 * (+g.mais || 0)) };
    }
    if (g && g.t === 'mes') {
      var m = k.slice(0, 7); fim = noMes(m, g.fecha); if (k > fim) fim = noMes(mesMais(m, 1), g.fecha);
      return { ini: soma(noMes(mesMais(fim.slice(0, 7), -1), g.fecha), 1), fim: fim, prev: depois(fim, g.dia) };
    }
    if (g && g.t === 'dias') {
      ini = soma(g.ini, Math.floor(Math.round((ms(k) - ms(g.ini)) / diaMs) / g.cada) * g.cada); fim = soma(ini, g.cada - 1);
      return { ini: ini, fim: fim, prev: soma(fim, g.apos) };
    }
    var Q = quinzenaDe(k), d = e ? +(Q.q === 1 ? e.pg1 : e.pg2) || 0 : 0;
    return { ini: Q.ini, fim: Q.fim, prev: d ? depois(Q.fim, d) : '' };
  }
  var dm = function (k) { return k.slice(8) + '/' + k.slice(5, 7); };
  function nomePeriodo(ini, fim) {
    var m = ini.slice(0, 7), n = MESES[+m.slice(5) - 1], u = noMes(m, 31);
    if (fim === u && ini === m + '-01') return 'mês de ' + n;
    if (ini === m + '-01' && fim === m + '-15') return '1ª quinzena de ' + n;
    if (ini === m + '-16' && fim === u) return '2ª quinzena de ' + n;
    return ini === fim ? dm(ini) : (m === fim.slice(0, 7) ? ini.slice(8) : dm(ini)) + ' a ' + dm(fim);
  }
  // a regra em uma frase, para o cadastro e o histórico. '' = sem regra definida
  function descrevePagamento(e) {
    var g = e.pag;
    if (g && g.t === 'sem') return 'semanal, ' + SEMANA[g.dia] + (g.mais ? ', ' + g.mais + (g.mais === 1 ? ' semana' : ' semanas') + ' depois' : '') + ' (fecha ' + (g.fecha === 0 || g.fecha === 6 ? 'no ' : 'na ') + SEMANA[g.fecha] + ')';
    if (g && g.t === 'mes') return 'mensal, dia ' + g.dia + ' (fecha no ' + (g.fecha >= 31 ? 'último dia do mês' : 'dia ' + g.fecha) + ')';
    if (g && g.t === 'dias') return (g.cada === 1 ? 'todo dia' : 'a cada ' + g.cada + ' dias') + (g.apos ? ', ' + g.apos + (g.apos === 1 ? ' dia' : ' dias') + ' depois do fim' : ', no último dia do período');
    var q = [+e.pg1 ? '1ª no dia ' + (+e.pg1) : '', +e.pg2 ? '2ª no dia ' + (+e.pg2) : ''].filter(Boolean);
    return q.length ? 'quinzenal, ' + q.join(' e ') : '';
  }
  // o período de hoje e o seguinte, com as datas, para quem cadastra conferir se a regra está certa. '' = sem data
  function exemploPagamento(e, hoje) {
    var a = periodo(e, hoje), b = periodo(e, soma(a.fim, 1));
    return [a, b].filter(function (x) { return x.prev; }).map(function (x) { return (x.ini === x.fim ? 'Dia ' + dm(x.ini) : 'De ' + dm(x.ini) + ' a ' + dm(x.fim)) + ': pagamento em ' + dm(x.prev) + '.'; }).join(' ');
  }
  // ganho e pacotes de um dia separados por empresa: { id: { v, ent, en } }. A soma é sempre o ganho do dia
  function porEmpresa(d) {
    var O = {}, R = d.rotas || [], t = 0, de = function (id) { return O[id] || (O[id] = { v: 0, ent: 0, en: '' }); };
    R.forEach(function (r) { var x = de(r.emp || ''), v = (+r.ent || 0) * (+r.un || 0) + (+r.fx || 0) + (+r.bex || 0); x.v += v; x.ent += +r.ent || 0; x.en = x.en || r.en || ''; t += v; });
    (d.bonL || []).forEach(function (b) { de(b.e || '').v += +b.v || 0; t += +b.v || 0; });
    // registro antigo cujo total não bate com as rotas: a diferença fica com a primeira empresa
    var dif = (+d.gan || 0) - t; if (Math.abs(dif) >= 0.005) de((R[0] && R[0].emp) || '').v += dif;
    return O;
  }
  // os dois tipos de baixa num formato só, da mais antiga para a mais nova. Baixas antigas ({ mes, q }) valem para todas as empresas do motorista naquela quinzena: emp = null.
  // bruto = ganho dos dias no momento da baixa (as antigas não têm)
  function juntaPagamentos(antigos, novos) {
    return (antigos || []).map(function (p) { var Q = quinzena(p.mes, +p.q); return { mot: p.mot, emp: null, ini: Q.ini, fim: Q.fim, valor: p.valor, bruto: null, em: p.em, por: p.por, mes: p.mes, q: +p.q }; })
      .concat(novos || []).sort(function (a, b) { var x = a.em || '', y = b.em || ''; return x < y ? -1 : x > y ? 1 : 0; });
  }
  // separa os dias por empresa e liga cada pedaço a uma baixa só: a primeira que o cobre. A baixa vale pelos dias, então mudar a regra da empresa não reabre o que já foi pago.
  // Devolve { L: [{ mot, data, emp, v, ent, en, p }], S: [{ p, v, ult }] }; em S, v = ganho atual dos dias da baixa e ult = o último pedaço dela
  function liga(itens, P) {
    var L = [], S = [];
    itens.forEach(function (x) {
      var O = porEmpresa(x.dia);
      Object.keys(O).forEach(function (id) {
        var o = O[id]; if (Math.abs(o.v) < 0.005) return;
        var p = P.find(function (y) { return y.mot === x.mot && (y.emp == null || y.emp === id) && y.ini <= x.data && y.fim >= x.data; }) || null, l = { mot: x.mot, data: x.data, emp: id, v: o.v, ent: o.ent, en: o.en, p: p };
        L.push(l); if (!p) return;
        var s = S.find(function (y) { return y.p === p; }); if (!s) S.push(s = { p: p, v: 0, ult: l });
        s.v += o.v; if (l.data >= s.ult.data) s.ult = l;
      });
    });
    return { L: L, S: S };
  }
  // o que entrou nos dias depois da baixa (rota incluída ou corrigida): continua a pagar
  var sobra = function (s) { var x = s.p.bruto == null ? 0 : s.v - s.p.bruto; return x >= 0.005 ? x : 0; };
  // quanto foi pago numa baixa por um conjunto de dias dela: se o conjunto é a baixa toda, o valor dela; senão, o ganho bruto dos dias
  var pagoEm = function (s, v, ini, fim) {
    var toda = Math.abs(v - s.v) < 0.005 && ((s.p.ini >= ini && s.p.fim <= fim) || (s.p.bruto != null && s.v >= s.p.bruto - 0.005));
    return !toda ? v : s.p.valor != null ? +s.p.valor : s.p.bruto != null ? +s.p.bruto : s.v;
  };
  // itens = [{ mot, data, dia }]; P = juntaPagamentos(...). Um item por motorista, empresa e período, do que vence antes para o que vence depois.
  // falta = o que ainda não foi pago; baixas = o que gravar para pagar (ver itensBaixa). Entram os períodos em aberto e os que venceram nos últimos 62 dias, inteiros dentro dos 90 dias carregados
  function pagamentos(itens, P, empresas, hoje) {
    var G = {}, E = {}, de62 = soma(hoje, -62), de90 = soma(hoje, -90), W = liga(itens.filter(function (x) { return x.data <= hoje; }), P);
    (empresas || []).forEach(function (e) { if (!E[e.id]) E[e.id] = e; });
    W.L.forEach(function (o) {
      var id = o.emp, c = periodo(E[id], o.data); if (c.ini < de90 && c.fim < hoje || (c.prev > c.fim ? c.prev : c.fim) < de62) return;
      var k = o.mot + '|' + id + '|' + c.ini, g = G[k] || (G[k] = { mot: o.mot, emp: id, nome: '', ini: c.ini, fim: c.fim, prev: c.prev, ger: 0, falta: 0, valor: 0, ent: 0, dias: 0, em: '', aberto: c.fim >= hoje, baixas: [], de: '', novo: 0, B: [] });
      g.nome = (E[id] && E[id].nome) || g.nome || o.en || 'Outra empresa';
      g.ger += o.v; g.ent += o.ent; g.dias++;
      if (!o.p) { g.novo += o.v; if (!g.de || o.data < g.de) g.de = o.data; return; }
      if ((o.p.em || '') > g.em) g.em = o.p.em || '';
      var b = g.B.find(function (y) { return y.p === o.p; }); if (!b) g.B.push(b = { p: o.p, v: 0 }); b.v += o.v;
      var s = W.S.find(function (y) { return y.p === o.p; }), x = s.ult === o ? sobra(s) : 0;
      if (x) { g.falta += x; g.baixas.push({ ini: o.p.ini, fim: o.p.fim, bruto: s.v, mais: x, antes: o.p.bruto }); }
    });
    return Object.keys(G).map(function (k) {
      var g = G[k];
      g.B.forEach(function (b) { g.valor += pagoEm(W.S.find(function (y) { return y.p === b.p; }), b.v, g.ini, g.fim); });
      g.falta += g.novo; if (g.novo) g.baixas.push({ ini: g.B.length ? g.de : g.ini, fim: g.fim, bruto: g.novo });
      g.pago = !g.baixas.length;
      g.vence = !g.pago && !g.aberto && (!g.prev || g.prev <= hoje); // chegou o dia de pagar (sem data cadastrada: assim que o período fecha). É o que vira pendência
      g.atraso = !g.pago && !g.aberto && !!g.prev && g.prev < hoje;
      delete g.B; delete g.novo; delete g.de;
      return g;
    }).sort(function (a, b) { var x = a.prev || a.fim, y = b.prev || b.fim; return x < y ? -1 : x > y ? 1 : a.nome < b.nome ? -1 : a.nome > b.nome ? 1 : a.mot < b.mot ? -1 : a.mot > b.mot ? 1 : 0; });
  }
  // baixas em que os dias de hoje somam menos do que foi pago: dia corrigido para menos, apagado ou passado para outra empresa. Só avisa; acertar a diferença é com o gestor.
  // desde = primeiro dia carregado: baixa que começa antes dele não tem todos os dias à mão
  function pagoAMais(itens, P, desde) {
    var W = liga(itens, P);
    return P.filter(function (p) { return p.bruto != null && p.ini >= desde; }).map(function (p) { var s = W.S.find(function (y) { return y.p === p; }); return { p: p, v: p.bruto - (s ? s.v : 0) }; }).filter(function (x) { return x.v >= 0.005; });
  }
  // o que mandar ao servidor para pagar g. valor (opcional) = total pago; sem ele vale o ganho bruto
  function itensBaixa(g, valor) {
    var resto = valor == null ? null : +valor, n = g.baixas.length;
    return g.baixas.map(function (b, i) {
      var o = { mot: g.mot, emp: g.emp, ini: b.ini, fim: b.fim, bruto: Math.round(b.bruto * 100) / 100 }, cheio = b.mais != null ? b.mais : b.bruto, v = cheio;
      if (resto != null) { v = i === n - 1 ? resto : Math.min(cheio, resto); resto -= v; }
      v = Math.round(v * 100) / 100;
      if (b.mais != null) { o.mais = Math.max(0, v); o.antes = b.antes; } else if (valor != null) o.valor = v;
      return o;
    });
  }
  function textoPrevisto(g, hoje, motorista) {
    return g.pago || !g.prev ? '' : g.prev === hoje ? 'Previsto para hoje' : g.prev > hoje ? 'Previsto para ' + dm(g.prev) : g.aberto ? '' : (motorista ? 'Estava previsto para ' : 'Atrasado: era para ') + dm(g.prev);
  }
  // situação dos dias de um motorista entre duas datas (fechamento, relatórios): estado 'pago', 'parte' ou 'nada'
  function situacao(itens, P, mot, ini, fim) {
    var r = { ger: 0, falta: 0, pago: 0, em: '', estado: '' }, W = liga(itens.filter(function (x) { return x.mot === mot; }), P), B = [];
    W.L.forEach(function (o) {
      if (o.data < ini || o.data > fim) return;
      r.ger += o.v; r.estado = 'nada'; if (!o.p) { r.falta += o.v; return; }
      if ((o.p.em || '') > r.em) r.em = o.p.em || '';
      var s = W.S.find(function (y) { return y.p === o.p; }), b = B.find(function (y) { return y.s === s; }); if (!b) B.push(b = { s: s, v: 0 });
      b.v += o.v; if (s.ult === o) r.falta += sobra(s);
    });
    B.forEach(function (b) { r.pago += pagoEm(b.s, b.v, ini, fim); });
    if (B.length) r.estado = Math.abs(r.falta) < 0.005 ? 'pago' : 'parte';
    return r;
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
  return { periodo: periodo, nomePeriodo: nomePeriodo, descrevePagamento: descrevePagamento, exemploPagamento: exemploPagamento, porEmpresa: porEmpresa, juntaPagamentos: juntaPagamentos, pagamentos: pagamentos, itensBaixa: itensBaixa, pagoAMais: pagoAMais, textoPrevisto: textoPrevisto, situacao: situacao, faixaMeta: faixaMeta, diasHabituais: diasHabituais, conferirDias: conferirDias, quinzenaDe: quinzenaDe, fmtH: fmtH, somaHoras: somaHoras, fimDoDia: fimDoDia, nomeAuto: nomeAuto, projetarMes: projetarMes, ausencia: ausencia, resumoTexto: resumoTexto, horas: horas, rotaHoras: rotaHoras, valRegra: valRegra, regrasAplicadas: regrasAplicadas, bonusAuto: bonusAuto, montarDia: montarDia };
});
