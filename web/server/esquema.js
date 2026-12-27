// Esquema do banco (D1/SQLite). Uma tabela por assunto, valores em colunas (sem JSON).
// Banco novo: as tabelas abaixo são criadas sozinhas na primeira requisição.
// Banco antigo (dias com coluna `json`, empresas dentro de `config`): a API migra uma vez, sozinha, dentro de uma transação.
export const TABELAS = [
  `CREATE TABLE IF NOT EXISTS usuarios (
     id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, nome TEXT NOT NULL DEFAULT '',
     gestor INTEGER NOT NULL DEFAULT 0, motorista INTEGER NOT NULL DEFAULT 1,
     veic TEXT NOT NULL DEFAULT '', placa TEXT NOT NULL DEFAULT '', ativo INTEGER NOT NULL DEFAULT 1,
     criado TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS empresas (
     id TEXT PRIMARY KEY, nome TEXT NOT NULL, un REAL NOT NULL DEFAULT 0, fx REAL NOT NULL DEFAULT 0,
     meta_ganho REAL NOT NULL DEFAULT 0, meta_suc REAL NOT NULL DEFAULT 0, ordem INTEGER NOT NULL DEFAULT 0,
     pg1 INTEGER NOT NULL DEFAULT 0, pg2 INTEGER NOT NULL DEFAULT 0, pag TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS empresa_regras (
     empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE CASCADE, ord INTEGER NOT NULL,
     nome TEXT NOT NULL DEFAULT '', dia INTEGER NOT NULL DEFAULT -1, min REAL NOT NULL DEFAULT 0,
     tipo TEXT NOT NULL DEFAULT 'fixo', val REAL NOT NULL DEFAULT 0, modo TEXT NOT NULL DEFAULT 'acum',
     ini TEXT NOT NULL DEFAULT '', fim TEXT NOT NULL DEFAULT '', PRIMARY KEY (empresa_id, ord))`,
  `CREATE TABLE IF NOT EXISTS usuario_empresas (
     usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
     empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE CASCADE, PRIMARY KEY (usuario_id, empresa_id))`,
  `CREATE TABLE IF NOT EXISTS dias (
     usuario_id TEXT NOT NULL REFERENCES usuarios(id), data TEXT NOT NULL,
     ent REAL NOT NULL DEFAULT 0, fal REAL NOT NULL DEFAULT 0, par REAL NOT NULL DEFAULT 0,
     hr REAL NOT NULL DEFAULT 0, ini TEXT NOT NULL DEFAULT '', fim TEXT NOT NULL DEFAULT '',
     bex REAL NOT NULL DEFAULT 0, bon REAL NOT NULL DEFAULT 0, gan REAL NOT NULL DEFAULT 0, un REAL NOT NULL DEFAULT 0,
     atualizado TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (usuario_id, data))`,
  'CREATE INDEX IF NOT EXISTS idx_dias_data ON dias(data)',
  `CREATE TABLE IF NOT EXISTS dia_rotas (
     usuario_id TEXT NOT NULL, data TEXT NOT NULL, ord INTEGER NOT NULL,
     nome TEXT NOT NULL DEFAULT '', emp_id TEXT NOT NULL DEFAULT '', emp_nome TEXT NOT NULL DEFAULT '',
     un REAL NOT NULL DEFAULT 0, fx REAL NOT NULL DEFAULT 0, ent REAL NOT NULL DEFAULT 0, fal REAL NOT NULL DEFAULT 0,
     par REAL NOT NULL DEFAULT 0, km REAL NOT NULL DEFAULT 0, bex REAL NOT NULL DEFAULT 0,
     ini TEXT NOT NULL DEFAULT '', fim TEXT NOT NULL DEFAULT '', hr REAL NOT NULL DEFAULT 0,
     PRIMARY KEY (usuario_id, data, ord), FOREIGN KEY (usuario_id, data) REFERENCES dias(usuario_id, data) ON DELETE CASCADE)`,
  'CREATE INDEX IF NOT EXISTS idx_rotas_data ON dia_rotas(data)',
  // consultas por empresa (Empresas, relatórios filtrados): sem este índice varrem todas as rotas do período
  'CREATE INDEX IF NOT EXISTS idx_rotas_emp ON dia_rotas(emp_id, data)',
  `CREATE TABLE IF NOT EXISTS dia_bonus (
     usuario_id TEXT NOT NULL, data TEXT NOT NULL, ord INTEGER NOT NULL, emp_id TEXT NOT NULL DEFAULT '', val REAL NOT NULL DEFAULT 0,
     PRIMARY KEY (usuario_id, data, ord), FOREIGN KEY (usuario_id, data) REFERENCES dias(usuario_id, data) ON DELETE CASCADE)`,
  `CREATE TABLE IF NOT EXISTS auditoria (id INTEGER PRIMARY KEY AUTOINCREMENT, em TEXT NOT NULL DEFAULT (datetime('now')),
     por_id TEXT, por_nome TEXT, alvo_id TEXT, data TEXT, acao TEXT NOT NULL, resumo TEXT, antes TEXT, depois TEXT)`,
  'CREATE INDEX IF NOT EXISTS ix_aud_alvo ON auditoria(alvo_id, data)',
  'CREATE INDEX IF NOT EXISTS ix_aud_em ON auditoria(em)',
  `CREATE TABLE IF NOT EXISTS fechamentos (mes TEXT PRIMARY KEY, por_id TEXT, em TEXT NOT NULL DEFAULT (datetime('now')))`,
  `CREATE TABLE IF NOT EXISTS liberacoes (id TEXT PRIMARY KEY, mot_id TEXT NOT NULL, escopo TEXT NOT NULL, ini TEXT NOT NULL, fim TEXT NOT NULL,
     por_id TEXT, criada TEXT NOT NULL DEFAULT (datetime('now')), expira TEXT NOT NULL)`,
  'CREATE INDEX IF NOT EXISTS ix_lib_mot ON liberacoes(mot_id, ini, fim)',
  'CREATE INDEX IF NOT EXISTS ix_lib_exp ON liberacoes(expira)',
  // pedido do motorista para lançar/editar um dia retroativo ou de mês fechado; o gestor libera ou recusa
  `CREATE TABLE IF NOT EXISTS pedidos_liberacao (id TEXT PRIMARY KEY, mot_id TEXT NOT NULL, data TEXT NOT NULL, motivo TEXT NOT NULL DEFAULT '',
     status TEXT NOT NULL DEFAULT 'aberto', criado TEXT NOT NULL DEFAULT (datetime('now')), resolvido TEXT)`,
  "CREATE UNIQUE INDEX IF NOT EXISTS ix_ped_aberto ON pedidos_liberacao(mot_id, data) WHERE status='aberto'",
  'CREATE INDEX IF NOT EXISTS ix_ped_status ON pedidos_liberacao(status, criado)',
  // chave/valor interno: versão do esquema já aplicada (evita refazer DDL a cada requisição) e versão da config (If-Match)
  'CREATE TABLE IF NOT EXISTS meta (chave TEXT PRIMARY KEY, valor TEXT NOT NULL)',
  // meta pessoal do motorista (antes só no aparelho): mes = líquido mensal em R$, pt = período da meta de pacotes ('sem'|'mes'), pv = pacotes
  `CREATE TABLE IF NOT EXISTS metas_pessoais (usuario_id TEXT PRIMARY KEY, mes REAL NOT NULL DEFAULT 0, pt TEXT NOT NULL DEFAULT 'sem',
     pv INTEGER NOT NULL DEFAULT 0, atualizado TEXT NOT NULL DEFAULT (datetime('now')))`,
  // quinzena paga ao motorista (q 1 = dias 1-15, q 2 = dia 16 ao fim); valor = quanto foi pago (opcional)
  `CREATE TABLE IF NOT EXISTS pagamentos (usuario_id TEXT NOT NULL, mes TEXT NOT NULL, q INTEGER NOT NULL, valor REAL,
     pago_em TEXT NOT NULL DEFAULT (datetime('now')), por_id TEXT, PRIMARY KEY (usuario_id, mes, q))`,
  'CREATE INDEX IF NOT EXISTS ix_pag_mes ON pagamentos(mes)',
  // baixa por empresa e período (cada empresa tem a sua regra). A tabela acima guarda as baixas antigas, por quinzena inteira
  `CREATE TABLE IF NOT EXISTS pagamentos_empresa (usuario_id TEXT NOT NULL, empresa_id TEXT NOT NULL, ini TEXT NOT NULL, fim TEXT NOT NULL, valor REAL, bruto REAL,
     pago_em TEXT NOT NULL DEFAULT (datetime('now')), por_id TEXT, PRIMARY KEY (usuario_id, empresa_id, ini, fim))`,
  'CREATE INDEX IF NOT EXISTS ix_page_fim ON pagamentos_empresa(fim)',
  // dia fora do padrão que o gestor já conferiu; vale só para aquela versão do dia (se o dia mudar, volta a pedir conferência)
  `CREATE TABLE IF NOT EXISTS conferencias (usuario_id TEXT NOT NULL, data TEXT NOT NULL, versao TEXT NOT NULL, por_id TEXT,
     em TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (usuario_id, data))`,
  // alertas: o que cada gestor respondeu (com o motivo) e os textos escritos pela IA
  `CREATE TABLE IF NOT EXISTS alerta_respostas (usuario_id TEXT NOT NULL, chave TEXT NOT NULL, tipo TEXT NOT NULL, alvo TEXT NOT NULL,
     resp TEXT NOT NULL, motivo TEXT NOT NULL DEFAULT '', em TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (usuario_id, chave))`,
  `CREATE TABLE IF NOT EXISTS alerta_textos (usuario_id TEXT NOT NULL, chave TEXT NOT NULL, marca TEXT NOT NULL,
     contexto TEXT NOT NULL DEFAULT '', sugestao TEXT NOT NULL DEFAULT '', em TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (usuario_id, chave))`,
  // mensagens do gestor para os motoristas: uma linha por destinatário, com a hora da leitura
  `CREATE TABLE IF NOT EXISTS recados (lote TEXT NOT NULL, para_id TEXT NOT NULL, de_id TEXT NOT NULL, de_nome TEXT NOT NULL DEFAULT '',
     texto TEXT NOT NULL, em TEXT NOT NULL DEFAULT (datetime('now')), lido TEXT, PRIMARY KEY (lote, para_id))`,
  'CREATE INDEX IF NOT EXISTS ix_rec_para ON recados(para_id, em)',
  // aparelhos que recebem notificação: navegador (web) ou app Android (fcm)
  `CREATE TABLE IF NOT EXISTS aparelhos (id TEXT PRIMARY KEY, usuario_id TEXT NOT NULL, tipo TEXT NOT NULL, destino TEXT NOT NULL,
     p256dh TEXT NOT NULL DEFAULT '', auth TEXT NOT NULL DEFAULT '', visto TEXT NOT NULL DEFAULT (datetime('now')))`,
  'CREATE INDEX IF NOT EXISTS ix_apar_usu ON aparelhos(usuario_id)',
  // limites de plausibilidade no banco (mesmos da migração 0003): recusam valores negativos/absurdos em linhas NOVAS ou ALTERADAS;
  // dados antigos não são revalidados. Idempotentes (IF NOT EXISTS); SQLite não permite acrescentar CHECK a tabela existente.
  `CREATE TRIGGER IF NOT EXISTS trg_dias_limites_i BEFORE INSERT ON dias
   WHEN NEW.ent < 0 OR NEW.fal < 0 OR NEW.par < 0 OR NEW.hr < 0 OR NEW.un < 0
   BEGIN SELECT RAISE(ABORT, 'dias: valor negativo'); END`,
  `CREATE TRIGGER IF NOT EXISTS trg_dias_limites_u BEFORE UPDATE ON dias
   WHEN NEW.ent < 0 OR NEW.fal < 0 OR NEW.par < 0 OR NEW.hr < 0 OR NEW.un < 0
   BEGIN SELECT RAISE(ABORT, 'dias: valor negativo'); END`,
  `CREATE TRIGGER IF NOT EXISTS trg_rotas_limites_i BEFORE INSERT ON dia_rotas
   WHEN NEW.un < 0 OR NEW.fx < 0 OR NEW.ent < 0 OR NEW.fal < 0 OR NEW.par < 0 OR NEW.km < 0 OR NEW.hr < 0
   BEGIN SELECT RAISE(ABORT, 'dia_rotas: valor negativo'); END`,
  `CREATE TRIGGER IF NOT EXISTS trg_rotas_limites_u BEFORE UPDATE ON dia_rotas
   WHEN NEW.un < 0 OR NEW.fx < 0 OR NEW.ent < 0 OR NEW.fal < 0 OR NEW.par < 0 OR NEW.km < 0 OR NEW.hr < 0
   BEGIN SELECT RAISE(ABORT, 'dia_rotas: valor negativo'); END`,
  `CREATE TRIGGER IF NOT EXISTS trg_empresas_limites_i BEFORE INSERT ON empresas
   WHEN NEW.un < 0 OR NEW.fx < 0 OR NEW.meta_ganho < 0 OR NEW.meta_suc < 0 OR NEW.meta_suc > 100
   BEGIN SELECT RAISE(ABORT, 'empresas: valor fora do limite'); END`,
  `CREATE TRIGGER IF NOT EXISTS trg_empresas_limites_u BEFORE UPDATE ON empresas
   WHEN NEW.un < 0 OR NEW.fx < 0 OR NEW.meta_ganho < 0 OR NEW.meta_suc < 0 OR NEW.meta_suc > 100
   BEGIN SELECT RAISE(ABORT, 'empresas: valor fora do limite'); END`,
];
// sobe quando TABELAS/MIGRAR mudarem de forma que exija rodar o DDL de novo
// 4 = gatilhos de limites também em bancos criados pela API (v3 -> v4 só acrescenta os gatilhos, sem tocar nos dados)
// 5 = tabela conferencias (só acrescenta)
// 6 = tabela aparelhos (só acrescenta)
// 7 = tabelas alerta_respostas e alerta_textos (só acrescenta)
// 8 = tabela recados (só acrescenta)
// 9 = colunas pg1 e pg2 em empresas: dia do pagamento da 1ª e da 2ª quinzena, 0 = não informado (só acrescenta)
// 10 = coluna pag em empresas (regra de pagamento em JSON; '' = quinzenal, com pg1 e pg2) e tabela pagamentos_empresa (só acrescenta)
export const VERSAO_ESQUEMA = 10;
// colunas novas em tabelas que já existem: CREATE TABLE IF NOT EXISTS não as acrescenta
export const COLUNAS = [['empresas', 'pg1', 'INTEGER NOT NULL DEFAULT 0'], ['empresas', 'pg2', 'INTEGER NOT NULL DEFAULT 0'], ['empresas', 'pag', "TEXT NOT NULL DEFAULT ''"]];

const N = (c, p, d = 0) => `COALESCE(json_extract(${c},'${p}'),${d})`;
const T = (c, p) => `COALESCE(json_extract(${c},'${p}'),'')`;
// banco antigo -> novo (tudo em uma transação; o que era JSON vira colunas)
export const MIGRAR = [
  'CREATE TABLE dias_legado_json AS SELECT * FROM dias',
  'DROP INDEX IF EXISTS idx_dias_data',
  'DROP TABLE dias',
  ...TABELAS.filter((q) => /TABLE IF NOT EXISTS (empresas|empresa_regras|usuario_empresas|dias|dia_rotas|dia_bonus)\b|INDEX IF NOT EXISTS idx_(dias|rotas)_data/.test(q)),
  `INSERT OR IGNORE INTO empresas (id,nome,un,fx,meta_ganho,meta_suc,ordem)
     SELECT json_extract(e.value,'$.id'), ${T('e.value', '$.nome')}, ${N('e.value', '$.un')}, ${N('e.value', '$.fx')},
            ${N('e.value', '$.metaGanho')}, ${N('e.value', '$.metaSuc')}, CAST(e.key AS INTEGER)
     FROM config c, json_each(c.valor,'$.empresas') e WHERE c.chave='geral' AND json_extract(e.value,'$.id') IS NOT NULL`,
  `INSERT OR IGNORE INTO empresa_regras (empresa_id,ord,nome,dia,min,tipo,val,modo,ini,fim)
     SELECT json_extract(e.value,'$.id'), CAST(r.key AS INTEGER), ${T('r.value', '$.nome')}, ${N('r.value', '$.dia', -1)}, ${N('r.value', '$.min')},
            COALESCE(json_extract(r.value,'$.tipo'),'fixo'), ${N('r.value', '$.val')}, COALESCE(json_extract(r.value,'$.modo'),'acum'),
            ${T('r.value', '$.ini')}, ${T('r.value', '$.fim')}
     FROM config c, json_each(c.valor,'$.empresas') e, json_each(e.value,'$.regras') r
     WHERE c.chave='geral' AND EXISTS (SELECT 1 FROM empresas x WHERE x.id=json_extract(e.value,'$.id'))`,
  `INSERT OR IGNORE INTO usuario_empresas (usuario_id,empresa_id)
     SELECT u.id, j.value FROM usuarios u, json_each(CASE WHEN json_valid(u.emps) THEN u.emps ELSE '[]' END) j
     WHERE EXISTS (SELECT 1 FROM empresas x WHERE x.id=j.value)`,
  `INSERT OR IGNORE INTO dias (usuario_id,data,ent,fal,par,hr,ini,fim,bex,bon,gan,un,atualizado)
     SELECT usuario_id,data, ${N('json', '$.ent')}, ${N('json', '$.fal')}, ${N('json', '$.par')}, ${N('json', '$.hr')},
            ${T('json', '$.ini')}, ${T('json', '$.fim')}, ${N('json', '$.bex')}, ${N('json', '$.bon')}, ${N('json', '$.gan')}, ${N('json', '$.un')}, atualizado
     FROM dias_legado_json WHERE json_valid(json)`,
  `INSERT OR IGNORE INTO dia_rotas (usuario_id,data,ord,nome,emp_id,emp_nome,un,fx,ent,fal,par,km,bex,ini,fim,hr)
     SELECT d.usuario_id, d.data, CAST(r.key AS INTEGER), ${T('r.value', '$.nome')}, ${T('r.value', '$.emp')}, ${T('r.value', '$.en')},
            ${N('r.value', '$.un')}, ${N('r.value', '$.fx')}, ${N('r.value', '$.ent')}, ${N('r.value', '$.fal')}, ${N('r.value', '$.par')}, ${N('r.value', '$.km')},
            ${N('r.value', '$.bex')}, ${T('r.value', '$.ini')}, ${T('r.value', '$.fim')}, ${N('r.value', '$.hr')}
     FROM dias_legado_json d, json_each(d.json,'$.rotas') r WHERE json_valid(d.json)`,
  `INSERT OR IGNORE INTO dia_bonus (usuario_id,data,ord,emp_id,val)
     SELECT d.usuario_id, d.data, CAST(b.key AS INTEGER), ${T('b.value', '$.e')}, ${N('b.value', '$.v')}
     FROM dias_legado_json d, json_each(d.json,'$.bonL') b WHERE json_valid(d.json)`,
  'ALTER TABLE usuarios DROP COLUMN emps',
];
