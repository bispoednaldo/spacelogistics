-- Aditiva e idempotente. A API também cria sozinha na primeira requisição (VERSAO_ESQUEMA = 5).
-- Reverter: DROP TABLE IF EXISTS conferencias;
CREATE TABLE IF NOT EXISTS conferencias (usuario_id TEXT NOT NULL, data TEXT NOT NULL, versao TEXT NOT NULL, por_id TEXT,
     em TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (usuario_id, data));
