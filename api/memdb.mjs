// База в памяти (или в файле) с интерфейсом D1 поверх встроенного в Node SQLite: для тестов и node api/dev.mjs.
// Нужен Node 22.13+ (node:sqlite).
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

export function memDB(file = ':memory:') {
  const db = new DatabaseSync(file);
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  const run = ({ sql, args }) => {
    const results = db.prepare(sql).all(...args).map((r) => ({ ...r }));
    const { n } = db.prepare('SELECT changes() AS n').get();
    return { results, meta: { changes: /^\s*SELECT/i.test(sql) ? 0 : Number(n) } };
  };
  const prepare = (sql, args = []) => {
    const q = { sql, args };
    q.bind = (...a) => prepare(sql, a);
    q.run = async () => run(q);
    q.all = q.run;
    q.first = async () => run(q).results[0] || null;
    return q;
  };
  return {
    prepare,
    batch: async (list) => {
      db.exec('BEGIN');
      try { const r = list.map(run); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    exec: (sql) => db.prepare(sql).all().map((r) => ({ ...r })), // только для тестов
  };
}
