-- Tabela interna de versões + limites de plausibilidade no banco.
-- Segura e aditiva: só cria a tabela `meta` e gatilhos (SQLite não permite acrescentar CHECK a tabela existente).
-- Os gatilhos só olham linhas novas ou alteradas; dados antigos não são tocados nem revalidados.
-- Aplicar: npx wrangler d1 migrations apply spacelogistics --remote
CREATE TABLE IF NOT EXISTS meta (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);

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
