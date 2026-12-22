-- Aditiva e idempotente. A API também cria sozinha na primeira requisição (VERSAO_ESQUEMA = 8).
-- Reverter: DROP TABLE IF EXISTS recados;
CREATE TABLE IF NOT EXISTS recados (lote TEXT NOT NULL, para_id TEXT NOT NULL, de_id TEXT NOT NULL, de_nome TEXT NOT NULL DEFAULT '',
     texto TEXT NOT NULL, em TEXT NOT NULL DEFAULT (datetime('now')), lido TEXT, PRIMARY KEY (lote, para_id));
CREATE INDEX IF NOT EXISTS ix_rec_para ON recados(para_id, em);
