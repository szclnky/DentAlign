import "server-only";
import { migrate } from "./migrate";
import { seed } from "./seed";

export interface Queryable {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}
export interface Db extends Queryable {
  tx<T>(fn: (q: Queryable) => Promise<T>): Promise<T>;
}

export async function connectPostgres(url: string): Promise<Db & { end(): Promise<void> }> {
  const { Pool } = await import("pg");
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  const ca = process.env.DATABASE_CA_CERT?.replace(/\\n/g, "\n");
  const pool = new Pool({
    connectionString: url,
    max: 3, // Serverless functions each hold a pool, and free databases allow few connections.
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
    // Always encrypted. The server is also verified when its CA certificate is provided.
    ssl: local ? undefined : ca ? { ca } : { rejectUnauthorized: false },
  });
  pool.on("error", (e) => console.error("Database pool error:", e.message));
  return {
    query: async <T>(sql: string, params: unknown[] = []) => (await pool.query(sql, params)).rows as T[],
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const out = await fn({
          query: async <T>(sql: string, params: unknown[] = []) => (await client.query(sql, params)).rows as T[],
        });
        await client.query("commit");
        return out;
      } catch (e) {
        await client.query("rollback").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
    end: () => pool.end(),
  };
}

/** PostgreSQL compiled to run inside Node. Used for development and tests only. */
export async function connectLocal(dir?: string): Promise<Db & { exec(sql: string): Promise<unknown> }> {
  const [{ PGlite }, { btree_gist }, { vector }] = await Promise.all([
    import("@electric-sql/pglite"),
    import("@electric-sql/pglite/contrib/btree_gist"),
    import("@electric-sql/pglite-pgvector"),
  ]);
  const pg = await PGlite.create({ dataDir: dir, extensions: { btree_gist, vector } });
  return {
    query: async <T>(sql: string, params: unknown[] = []) => (await pg.query<T>(sql, params)).rows,
    tx: (fn) =>
      pg.transaction((t) =>
        fn({ query: async <T>(sql: string, params: unknown[] = []) => (await t.query<T>(sql, params)).rows }),
      ) as never,
    exec: (sql) => pg.exec(sql),
  };
}

export const usingLocalDb = () =>
  !process.env.DATABASE_URL && (process.env.NODE_ENV !== "production" || process.env.DENTALIGN_LOCAL_DB === "1");

async function open(): Promise<Db> {
  if (process.env.DATABASE_URL) return connectPostgres(process.env.DATABASE_URL);
  if (!usingLocalDb()) throw new Error("DATABASE_URL is not set.");
  const { mkdirSync } = await import("node:fs");
  const dir = process.env.DENTALIGN_DATA_DIR || "./.data/pglite";
  mkdirSync(dir, { recursive: true });
  const db = await connectLocal(dir);
  await migrate(db);
  await seed(db, { demoUsers: true });
  return db;
}

// Kept on globalThis so hot reloads in development reuse one connection.
const store = globalThis as unknown as { __dentalignDb?: Promise<Db> };
export function getDb(): Promise<Db> {
  store.__dentalignDb ??= open().catch((e) => {
    store.__dentalignDb = undefined;
    throw e;
  });
  return store.__dentalignDb;
}
