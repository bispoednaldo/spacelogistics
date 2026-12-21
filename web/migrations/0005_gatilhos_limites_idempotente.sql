-- Gatilhos de limites (os mesmos da 0003), recriados de forma idempotente.
-- Serve a bancos que a API criou sozinha antes do esquema v4 (nunca passaram pela 0003). Aditiva: só cria o que falta,
-- não toca nos dados nem revalida linhas antigas. NÃO mexe na tabela `meta` (a versão do esquema é gravada só pela API).
-- Aplicar: npx wrangler d1 migrations apply spacelogistics --remote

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
