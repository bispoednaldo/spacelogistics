-- Aditiva e idempotente. A API também cria sozinha na primeira requisição (VERSAO_ESQUEMA = 6).
-- Reverter: DROP TABLE IF EXISTS aparelhos; DELETE FROM meta WHERE chave='vapid';
CREATE TABLE IF NOT EXISTS aparelhos (id TEXT PRIMARY KEY, usuario_id TEXT NOT NULL, tipo TEXT NOT NULL, destino TEXT NOT NULL,
     p256dh TEXT NOT NULL DEFAULT '', auth TEXT NOT NULL DEFAULT '', visto TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX IF NOT EXISTS ix_apar_usu ON aparelhos(usuario_id);
