-- Aditiva. A API também acrescenta sozinha na primeira requisição (VERSAO_ESQUEMA = 9) e pula o que já existe.
-- ATENÇÃO: o SQLite não tem ADD COLUMN IF NOT EXISTS. Rodar à mão em banco já atualizado dá "duplicate column name", sem alterar nada.
-- Reverter: ALTER TABLE empresas DROP COLUMN pg1; ALTER TABLE empresas DROP COLUMN pg2;
ALTER TABLE empresas ADD COLUMN pg1 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE empresas ADD COLUMN pg2 INTEGER NOT NULL DEFAULT 0;
