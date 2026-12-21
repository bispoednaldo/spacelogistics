// Simula a API do D1 usando o SQLite embutido do Node (apenas para testes locais)
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
export function novoD1(schemaPath) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(schemaPath, 'utf8'));
  const prep = (sql) => {
    let args = [];
    const o = {
      bind(...a) { args = a; return o; },
      async first() { return db.prepare(sql).get(...args) ?? null; },
      async all() { return { results: db.prepare(sql).all(...args) }; },
      async run() { db.prepare(sql).run(...args); return { success: true }; },
    };
    return o;
  };
  return { prepare: prep, batch: async (l) => {
    db.exec('BEGIN');
    try { const r = []; for (const x of l) r.push(await x.run()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
  }, _db: db };
}

// Os clientes sempre enviam ?v ao gravar um dia (o servidor recusa PUT sem versão em dia que já existe).
// Nos testes que não tratam de versão, este atalho acrescenta a versão atual do banco ao caminho.
export function comVersao(d1, metodo, caminho) {
  const m = metodo === 'PUT' && /^\/api\/dias\/([^/?]+)\/(\d{4}-\d{2}-\d{2})(?:\?de=(\d{4}-\d{2}-\d{2}))?$/.exec(caminho);
  if (!m) return caminho;
  const r = d1._db.prepare('SELECT atualizado a FROM dias WHERE usuario_id=? AND data=?').get(m[1], m[3] || m[2]);
  return caminho + (caminho.includes('?') ? '&' : '?') + 'v=' + encodeURIComponent(r ? r.a : '0');
}
