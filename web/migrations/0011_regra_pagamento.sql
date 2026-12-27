-- Aditiva. A API também faz isto sozinha na primeira requisição (VERSAO_ESQUEMA = 10) e pula o que já existe.
-- ATENÇÃO: como na 0010, rodar à mão em banco já atualizado dá "duplicate column name" (ver web/README.md).
-- Reverter: ALTER TABLE empresas DROP COLUMN pag; DROP TABLE pagamentos_empresa;
CREATE TABLE IF NOT EXISTS pagamentos_empresa (
  usuario_id TEXT NOT NULL, empresa_id TEXT NOT NULL, ini TEXT NOT NULL, fim TEXT NOT NULL, valor REAL, bruto REAL,
  pago_em TEXT NOT NULL DEFAULT (datetime('now')), por_id TEXT, PRIMARY KEY (usuario_id, empresa_id, ini, fim));
CREATE INDEX IF NOT EXISTS ix_page_fim ON pagamentos_empresa(fim);
ALTER TABLE empresas ADD COLUMN pag TEXT NOT NULL DEFAULT '';
