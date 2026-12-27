-- Space Logistics · banco D1 (gerado de server/esquema.js)
-- Valores em colunas, uma tabela por assunto. A API cria/migra tudo sozinha na primeira requisição;
-- este arquivo serve de documentação e para criar o banco do zero (wrangler d1 execute spacelogistics --file=schema.sql).

CREATE TABLE IF NOT EXISTS usuarios (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, nome TEXT NOT NULL DEFAULT '',
  gestor INTEGER NOT NULL DEFAULT 0, motorista INTEGER NOT NULL DEFAULT 1,
  veic TEXT NOT NULL DEFAULT '', placa TEXT NOT NULL DEFAULT '', ativo INTEGER NOT NULL DEFAULT 1,
  criado TEXT NOT NULL DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS empresas (
  id TEXT PRIMARY KEY, nome TEXT NOT NULL, un REAL NOT NULL DEFAULT 0, fx REAL NOT NULL DEFAULT 0,
  meta_ganho REAL NOT NULL DEFAULT 0, meta_suc REAL NOT NULL DEFAULT 0, ordem INTEGER NOT NULL DEFAULT 0,
  pg1 INTEGER NOT NULL DEFAULT 0, pg2 INTEGER NOT NULL DEFAULT 0, -- dia do pagamento da 1ª e da 2ª quinzena (0 = não informado)
  pag TEXT NOT NULL DEFAULT ''); -- outra regra de pagamento, em JSON ('' = quinzenal)

CREATE TABLE IF NOT EXISTS empresa_regras (
  empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE CASCADE, ord INTEGER NOT NULL,
  nome TEXT NOT NULL DEFAULT '', dia INTEGER NOT NULL DEFAULT -1, min REAL NOT NULL DEFAULT 0,
  tipo TEXT NOT NULL DEFAULT 'fixo', val REAL NOT NULL DEFAULT 0, modo TEXT NOT NULL DEFAULT 'acum',
  ini TEXT NOT NULL DEFAULT '', fim TEXT NOT NULL DEFAULT '', PRIMARY KEY (empresa_id, ord));

CREATE TABLE IF NOT EXISTS usuario_empresas (
  usuario_id TEXT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  empresa_id TEXT NOT NULL REFERENCES empresas(id) ON DELETE CASCADE, PRIMARY KEY (usuario_id, empresa_id));

CREATE TABLE IF NOT EXISTS dias (
  usuario_id TEXT NOT NULL REFERENCES usuarios(id), data TEXT NOT NULL,
  ent REAL NOT NULL DEFAULT 0, fal REAL NOT NULL DEFAULT 0, par REAL NOT NULL DEFAULT 0,
  hr REAL NOT NULL DEFAULT 0, ini TEXT NOT NULL DEFAULT '', fim TEXT NOT NULL DEFAULT '',
  bex REAL NOT NULL DEFAULT 0, bon REAL NOT NULL DEFAULT 0, gan REAL NOT NULL DEFAULT 0, un REAL NOT NULL DEFAULT 0,
  atualizado TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (usuario_id, data));

CREATE INDEX IF NOT EXISTS idx_dias_data ON dias(data);

CREATE TABLE IF NOT EXISTS dia_rotas (
  usuario_id TEXT NOT NULL, data TEXT NOT NULL, ord INTEGER NOT NULL,
  nome TEXT NOT NULL DEFAULT '', emp_id TEXT NOT NULL DEFAULT '', emp_nome TEXT NOT NULL DEFAULT '',
  un REAL NOT NULL DEFAULT 0, fx REAL NOT NULL DEFAULT 0, ent REAL NOT NULL DEFAULT 0, fal REAL NOT NULL DEFAULT 0,
  par REAL NOT NULL DEFAULT 0, km REAL NOT NULL DEFAULT 0, bex REAL NOT NULL DEFAULT 0,
  ini TEXT NOT NULL DEFAULT '', fim TEXT NOT NULL DEFAULT '', hr REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (usuario_id, data, ord), FOREIGN KEY (usuario_id, data) REFERENCES dias(usuario_id, data) ON DELETE CASCADE);

CREATE INDEX IF NOT EXISTS idx_rotas_data ON dia_rotas(data);
CREATE INDEX IF NOT EXISTS idx_rotas_emp ON dia_rotas(emp_id, data);

CREATE TABLE IF NOT EXISTS dia_bonus (
  usuario_id TEXT NOT NULL, data TEXT NOT NULL, ord INTEGER NOT NULL, emp_id TEXT NOT NULL DEFAULT '', val REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (usuario_id, data, ord), FOREIGN KEY (usuario_id, data) REFERENCES dias(usuario_id, data) ON DELETE CASCADE);

CREATE TABLE IF NOT EXISTS auditoria (id INTEGER PRIMARY KEY AUTOINCREMENT, em TEXT NOT NULL DEFAULT (datetime('now')),
  por_id TEXT, por_nome TEXT, alvo_id TEXT, data TEXT, acao TEXT NOT NULL, resumo TEXT, antes TEXT, depois TEXT);

CREATE INDEX IF NOT EXISTS ix_aud_alvo ON auditoria(alvo_id, data);

CREATE INDEX IF NOT EXISTS ix_aud_em ON auditoria(em);

CREATE TABLE IF NOT EXISTS fechamentos (mes TEXT PRIMARY KEY, por_id TEXT, em TEXT NOT NULL DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS liberacoes (id TEXT PRIMARY KEY, mot_id TEXT NOT NULL, escopo TEXT NOT NULL, ini TEXT NOT NULL, fim TEXT NOT NULL,
  por_id TEXT, criada TEXT NOT NULL DEFAULT (datetime('now')), expira TEXT NOT NULL);

CREATE INDEX IF NOT EXISTS ix_lib_mot ON liberacoes(mot_id, ini, fim);

CREATE INDEX IF NOT EXISTS ix_lib_exp ON liberacoes(expira);

CREATE TABLE IF NOT EXISTS pedidos_liberacao (id TEXT PRIMARY KEY, mot_id TEXT NOT NULL, data TEXT NOT NULL, motivo TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'aberto', criado TEXT NOT NULL DEFAULT (datetime('now')), resolvido TEXT);

CREATE UNIQUE INDEX IF NOT EXISTS ix_ped_aberto ON pedidos_liberacao(mot_id, data) WHERE status='aberto';

CREATE INDEX IF NOT EXISTS ix_ped_status ON pedidos_liberacao(status, criado);

-- Chave/valor interno (versão do esquema aplicada e versão da config).
CREATE TABLE IF NOT EXISTS meta (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);

-- Meta pessoal do motorista (mes = líquido mensal em R$, pt = 'sem'|'mes', pv = pacotes).
CREATE TABLE IF NOT EXISTS metas_pessoais (usuario_id TEXT PRIMARY KEY, mes REAL NOT NULL DEFAULT 0, pt TEXT NOT NULL DEFAULT 'sem',
  pv INTEGER NOT NULL DEFAULT 0, atualizado TEXT NOT NULL DEFAULT (datetime('now')));

-- Quinzena paga ao motorista (q 1 = dias 1-15, q 2 = dia 16 ao fim).
CREATE TABLE IF NOT EXISTS pagamentos (usuario_id TEXT NOT NULL, mes TEXT NOT NULL, q INTEGER NOT NULL, valor REAL,
  pago_em TEXT NOT NULL DEFAULT (datetime('now')), por_id TEXT, PRIMARY KEY (usuario_id, mes, q));

CREATE INDEX IF NOT EXISTS ix_pag_mes ON pagamentos(mes);
-- baixa por empresa e período (cada empresa tem a sua regra); `pagamentos` guarda as baixas por quinzena inteira
CREATE TABLE IF NOT EXISTS pagamentos_empresa (
  usuario_id TEXT NOT NULL, empresa_id TEXT NOT NULL, ini TEXT NOT NULL, fim TEXT NOT NULL, valor REAL, bruto REAL,
  pago_em TEXT NOT NULL DEFAULT (datetime('now')), por_id TEXT, PRIMARY KEY (usuario_id, empresa_id, ini, fim));
CREATE INDEX IF NOT EXISTS ix_page_fim ON pagamentos_empresa(fim);

-- Gatilhos de limites (mesmos da migração 0003 e de server/esquema.js; só olham linhas novas ou alteradas).
CREATE TRIGGER IF NOT EXISTS trg_dias_limites_i BEFORE INSERT ON dias
WHEN NEW.ent < 0 OR NEW.fal < 0 OR NEW.par < 0 OR NEW.hr < 0 OR NEW.un < 0
BEGIN SELECT RAISE(ABORT, 'dias: valor negativo'); END;

CREATE TRIGGER IF NOT EXISTS trg_dias_limites_u BEFORE UPDATE ON dias
WHEN NEW.ent < 0 OR NEW.fal < 0 OR NEW.par < 0 OR NEW.hr < 0 OR NEW.un < 0
BEGIN SELECT RAISE(ABORT, 'dias: valor negativo'); END;

CREATE TRIGGER IF NOT EXISTS trg_rotas_limites_i BEFORE INSERT ON dia_rotas
WHEN NEW.un < 0 OR NEW.fx < 0 OR NEW.ent < 0 OR NEW.fal < 0 OR NEW.par < 0 OR NEW.km < 0 OR NEW.hr < 0
BEGIN SELECT RAISE(ABORT, 'dia_rotas: valor negativo'); END;

CREATE TRIGGER IF NOT EXISTS trg_rotas_limites_u BEFORE UPDATE ON dia_rotas
WHEN NEW.un < 0 OR NEW.fx < 0 OR NEW.ent < 0 OR NEW.fal < 0 OR NEW.par < 0 OR NEW.km < 0 OR NEW.hr < 0
BEGIN SELECT RAISE(ABORT, 'dia_rotas: valor negativo'); END;

CREATE TRIGGER IF NOT EXISTS trg_empresas_limites_i BEFORE INSERT ON empresas
WHEN NEW.un < 0 OR NEW.fx < 0 OR NEW.meta_ganho < 0 OR NEW.meta_suc < 0 OR NEW.meta_suc > 100
BEGIN SELECT RAISE(ABORT, 'empresas: valor fora do limite'); END;

CREATE TRIGGER IF NOT EXISTS trg_empresas_limites_u BEFORE UPDATE ON empresas
WHEN NEW.un < 0 OR NEW.fx < 0 OR NEW.meta_ganho < 0 OR NEW.meta_suc < 0 OR NEW.meta_suc > 100
BEGIN SELECT RAISE(ABORT, 'empresas: valor fora do limite'); END;

-- dia fora do padrão já conferido pelo gestor (vale para aquela versão do dia)
CREATE TABLE IF NOT EXISTS conferencias (usuario_id TEXT NOT NULL, data TEXT NOT NULL, versao TEXT NOT NULL, por_id TEXT,
     em TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (usuario_id, data));

-- aparelhos que recebem notificação (navegador ou app Android)
CREATE TABLE IF NOT EXISTS aparelhos (id TEXT PRIMARY KEY, usuario_id TEXT NOT NULL, tipo TEXT NOT NULL, destino TEXT NOT NULL,
     p256dh TEXT NOT NULL DEFAULT '', auth TEXT NOT NULL DEFAULT '', visto TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS ix_apar_usu ON aparelhos(usuario_id);

-- alertas: respostas do gestor e textos da IA
CREATE TABLE IF NOT EXISTS alerta_respostas (usuario_id TEXT NOT NULL, chave TEXT NOT NULL, tipo TEXT NOT NULL, alvo TEXT NOT NULL,
     resp TEXT NOT NULL, motivo TEXT NOT NULL DEFAULT '', em TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (usuario_id, chave));
CREATE TABLE IF NOT EXISTS alerta_textos (usuario_id TEXT NOT NULL, chave TEXT NOT NULL, marca TEXT NOT NULL,
     contexto TEXT NOT NULL DEFAULT '', sugestao TEXT NOT NULL DEFAULT '', em TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (usuario_id, chave));

-- mensagens do gestor para os motoristas
CREATE TABLE IF NOT EXISTS recados (lote TEXT NOT NULL, para_id TEXT NOT NULL, de_id TEXT NOT NULL, de_nome TEXT NOT NULL DEFAULT '',
     texto TEXT NOT NULL, em TEXT NOT NULL DEFAULT (datetime('now')), lido TEXT, PRIMARY KEY (lote, para_id));
CREATE INDEX IF NOT EXISTS ix_rec_para ON recados(para_id, em);
