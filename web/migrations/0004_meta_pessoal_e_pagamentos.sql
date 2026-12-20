-- Meta pessoal do motorista no servidor e status "pago" por quinzena.
-- Aditiva e idempotente: só cria tabelas/índice novos; nada existente é tocado.
-- Aplicar: npx wrangler d1 migrations apply spacelogistics --remote
CREATE TABLE IF NOT EXISTS metas_pessoais (usuario_id TEXT PRIMARY KEY, mes REAL NOT NULL DEFAULT 0, pt TEXT NOT NULL DEFAULT 'sem',
  pv INTEGER NOT NULL DEFAULT 0, atualizado TEXT NOT NULL DEFAULT (datetime('now')));

CREATE TABLE IF NOT EXISTS pagamentos (usuario_id TEXT NOT NULL, mes TEXT NOT NULL, q INTEGER NOT NULL, valor REAL,
  pago_em TEXT NOT NULL DEFAULT (datetime('now')), por_id TEXT, PRIMARY KEY (usuario_id, mes, q));

CREATE INDEX IF NOT EXISTS ix_pag_mes ON pagamentos(mes);
