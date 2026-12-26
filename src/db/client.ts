import fs from "fs";
import path from "path";
import { PGlite } from "@electric-sql/pglite";
import { Pool } from "pg";

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface DbClient {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<T>>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

class PGliteAdapter implements DbClient {
  constructor(private readonly db: PGlite) {}

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    const res = await this.db.query<T>(sql, params);
    return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
  }

  async exec(sql: string): Promise<void> {
    await this.db.exec(sql);
  }

  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      const txClient: DbClient = {
        query: async <R = Record<string, unknown>>(sql: string, params: unknown[] = []) => {
          const res = await tx.query<R>(sql, params);
          return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
        },
        exec: async (sql: string) => {
          await tx.exec(sql);
        },
        transaction: async <R>(inner: (t: DbClient) => Promise<R>) => inner(txClient),
        close: async () => {},
      };
      return fn(txClient);
    });
  }

  async close(): Promise<void> {
    await this.db.close();
  }
}

class PgPoolAdapter implements DbClient {
  constructor(private readonly pool: Pool) {}

  async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<QueryResult<T>> {
    const res = await this.pool.query(sql, params);
    return { rows: res.rows as T[], rowCount: res.rowCount ?? res.rows.length };
  }

  async exec(sql: string): Promise<void> {
    await this.pool.query(sql);
  }

  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const txClient: DbClient = {
        query: async <R = Record<string, unknown>>(sql: string, params: unknown[] = []) => {
          const res = await client.query(sql, params);
          return { rows: res.rows as R[], rowCount: res.rowCount ?? res.rows.length };
        },
        exec: async (sql: string) => {
          await client.query(sql);
        },
        transaction: async <R>(inner: (t: DbClient) => Promise<R>) => inner(txClient),
        close: async () => {},
      };
      const result = await fn(txClient);
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export async function createDbClient(options?: { dataDir?: string; databaseUrl?: string }): Promise<DbClient> {
  const databaseUrl = options?.databaseUrl ?? process.env.DATABASE_URL;
  if (databaseUrl) {
    const pool = new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 10_000 });
    // Without a listener, one dropped idle connection stops the whole server. The pool opens a new one itself.
    pool.on("error", (err) => console.error(JSON.stringify({ level: "error", service: "db", timestamp: new Date().toISOString(), message: err.message })));
    return new PgPoolAdapter(pool);
  }
  if (process.env.IPM_ENV === "production") {
    throw new Error(
      "DATABASE_URL_REQUIRED_IN_PRODUCTION: External PostgreSQL is required when IPM_ENV=production."
    );
  }
  const dataDir = options?.dataDir ?? path.join(process.cwd(), ".pglite", "ipm");
  if (dataDir !== "memory://") {
    fs.mkdirSync(path.dirname(dataDir), { recursive: true });
  }
  const pglite = new PGlite(dataDir);
  await pglite.waitReady;
  return new PGliteAdapter(pglite);
}

// Kept on globalThis because Next.js can load this file more than once, and the local database allows only one connection.
const shared = globalThis as typeof globalThis & { ipmDb?: Promise<DbClient> };

export async function getDb(): Promise<DbClient> {
  if (!shared.ipmDb) {
    shared.ipmDb = (async () => {
      const db = await createDbClient();
      await runMigrations(db);
      return db;
    })();
    // A database that was down on the first request must not stay "down" until someone restarts the site.
    shared.ipmDb.catch(() => (shared.ipmDb = undefined));
  }
  return shared.ipmDb;
}

export async function runMigrations(
  db: DbClient,
  migrationsDir = path.join(process.cwd(), "db", "migrations")
): Promise<string[]> {
  if (!fs.existsSync(migrationsDir)) {
    return [];
  }
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  await db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const appliedRes = await db.query<{ version: string }>("SELECT version FROM schema_migrations");
  const applied = new Set(appliedRes.rows.map((r) => r.version));
  const newlyApplied: string[] = [];

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    await db.transaction(async (tx) => {
      // Two copies of the site can start together. One applies the update; the other waits and then skips it.
      await tx.query("SELECT pg_advisory_xact_lock(hashtext('ipm_migrations'))");
      if ((await tx.query("SELECT 1 FROM schema_migrations WHERE version = $1", [file])).rows.length) return;
      await tx.exec(sql);
      await tx.query("INSERT INTO schema_migrations (version) VALUES ($1)", [file]);
    });
    newlyApplied.push(file);
  }

  return newlyApplied;
}
