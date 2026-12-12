import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function openDatabase(filename) {
  const sqlite = new DatabaseSync(filename);
  sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
  if (sqlite.prepare('PRAGMA user_version').get().user_version < 1) {
    sqlite.exec('BEGIN');
    try {
      sqlite.exec(readFileSync(new URL('../../drizzle/0000_plans.sql',import.meta.url),'utf8'));
      sqlite.exec('PRAGMA user_version=1; COMMIT;');
    } catch (e) { sqlite.exec('ROLLBACK'); throw e; }
  }
  if (sqlite.prepare('PRAGMA user_version').get().user_version < 2) {
    sqlite.exec('BEGIN');
    try {
      sqlite.exec(readFileSync(new URL('../../drizzle/0001_plan_locations.sql',import.meta.url),'utf8'));
      sqlite.exec('PRAGMA user_version=2; COMMIT;');
    } catch (e) { sqlite.exec('ROLLBACK'); throw e; }
  }
  if (sqlite.prepare('PRAGMA user_version').get().user_version < 3) {
    sqlite.exec('BEGIN');
    try {
      sqlite.exec(readFileSync(new URL('../../drizzle/0002_plan_sources.sql',import.meta.url),'utf8'));
      sqlite.exec('PRAGMA user_version=3; COMMIT;');
    } catch (e) { sqlite.exec('ROLLBACK'); throw e; }
  }
  if (sqlite.prepare('PRAGMA user_version').get().user_version < 4) {
    sqlite.exec('BEGIN');
    try {
      sqlite.exec(readFileSync(new URL('../../drizzle/0003_book_authors.sql',import.meta.url),'utf8'));
      sqlite.exec('PRAGMA user_version=4; COMMIT;');
    } catch (e) { sqlite.exec('ROLLBACK'); throw e; }
  }
  const prepare = sql => {
    let values = [];
    return {
      bind(...args) { values = args; return this; },
      all() { return { results: sqlite.prepare(sql).all(...values) }; },
      run() { const r = sqlite.prepare(sql).run(...values);return { meta: { changes: Number(r.changes) } }; },
    };
  };
  return {
    prepare,
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try { const result=[];for(const statement of statements) result.push(statement.run());sqlite.exec('COMMIT');return result; }
      catch(e) { sqlite.exec('ROLLBACK');throw e; }
    },
    close() { sqlite.close(); },
  };
}
