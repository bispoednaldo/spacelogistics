-- Aditiva e idempotente. A API também cria sozinha na primeira requisição (VERSAO_ESQUEMA = 7).
-- Reverter: DROP TABLE IF EXISTS alerta_respostas; DROP TABLE IF EXISTS alerta_textos; DELETE FROM meta WHERE chave IN ('ia_uso','agenda');
CREATE TABLE IF NOT EXISTS alerta_respostas (usuario_id TEXT NOT NULL, chave TEXT NOT NULL, tipo TEXT NOT NULL, alvo TEXT NOT NULL,
     resp TEXT NOT NULL, motivo TEXT NOT NULL DEFAULT '', em TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (usuario_id, chave));
CREATE TABLE IF NOT EXISTS alerta_textos (usuario_id TEXT NOT NULL, chave TEXT NOT NULL, marca TEXT NOT NULL,
     contexto TEXT NOT NULL DEFAULT '', sugestao TEXT NOT NULL DEFAULT '', em TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (usuario_id, chave));
