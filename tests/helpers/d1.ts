// 测试用 D1：用 Node 自带的 node:sqlite 跑真 SQL（内存库），接口按 Cloudflare D1 的 prepare / bind / first / all / run / batch。
// batch 与 D1 一样在一个事务里执行，任一条失败整体回滚。
// @ts-expect-error 仓库不装 @types/node（见 vite.config.ts），node:sqlite 无类型
import { DatabaseSync } from 'node:sqlite';

type Row = Record<string, any>;

export interface FakeStmt {
  bind(...args: unknown[]): FakeStmt;
  first(): Promise<Row | null>;
  all(): Promise<{ results: Row[] }>;
  run(): Promise<{ meta: { changes: number } }>;
}

export function fakeD1(schema: string) {
  const db = new DatabaseSync(':memory:');
  db.exec(schema);
  let queries = 0;
  const plain = (r: Row | undefined) => (r ? { ...r } : null);
  const make = (sql: string, args: unknown[] = []): FakeStmt & { exec(): { meta: { changes: number } } } => ({
    bind: (...a: unknown[]) => make(sql, a),
    async first() {
      queries++;
      return plain(db.prepare(sql).get(...args));
    },
    async all() {
      queries++;
      return { results: db.prepare(sql).all(...args).map((r: Row) => ({ ...r })) };
    },
    async run() {
      queries++;
      return this.exec();
    },
    exec() {
      const r = db.prepare(sql).run(...args);
      return { meta: { changes: Number(r.changes) } };
    },
  });
  return {
    raw: db,
    get queries() {
      return queries;
    },
    prepare: (sql: string) => make(sql),
    async batch(stmts: { exec(): { meta: { changes: number } } }[]) {
      queries++;
      db.exec('BEGIN');
      try {
        const out = stmts.map((s) => s.exec());
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    all: (sql: string, ...args: unknown[]): Row[] => db.prepare(sql).all(...args),
  };
}
