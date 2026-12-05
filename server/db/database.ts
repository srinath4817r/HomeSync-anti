import Database from "better-sqlite3";
import { Pool, PoolClient, types as pgTypes } from "@neondatabase/serverless";
import { AsyncLocalStorage } from "async_hooks";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

dotenv.config();

// Parse PostgreSQL int8/bigint (OID 20) as JS integers so COUNT(*) returns numbers consistently
pgTypes.setTypeParser(20, (val: string) => parseInt(val, 10));

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isVercel = Boolean(process.env.VERCEL);

function getPostgresConnectionString(): string | null {
  return (
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    process.env.NEON_DATABASE_URL?.trim() ||
    null
  );
}

export function isPostgresEnabled(): boolean {
  return Boolean(getPostgresConnectionString());
}

export function isPersistentStorageActive(): boolean {
  if (isPostgresEnabled()) return true;
  // Local filesystem SQLite persists across restarts; Vercel /tmp SQLite is ephemeral
  return !isVercel;
}

const pgContext = new AsyncLocalStorage<PoolClient>();
let _pgPool: Pool | null = null;
let _pgInitPromise: Promise<void> | null = null;

function getPgPool(): Pool {
  if (!_pgPool) {
    const connStr = getPostgresConnectionString();
    if (!connStr) {
      throw new Error("PostgreSQL connection string is not configured.");
    }
    _pgPool = new Pool({ connectionString: connStr });
  }
  return _pgPool;
}

async function ensurePgSchema(): Promise<void> {
  if (_pgInitPromise) return _pgInitPromise;
  _pgInitPromise = (async () => {
    const schemaCandidates = [
      path.resolve(__dirname, "schema.pg.sql"),
      path.resolve(process.cwd(), "server/db/schema.pg.sql"),
    ];
    const schemaPath = schemaCandidates.find((p) => fs.existsSync(p));
    if (!schemaPath) {
      throw new Error("PostgreSQL schema file (schema.pg.sql) not found.");
    }
    const schemaSql = fs.readFileSync(schemaPath, "utf-8");
    const pool = getPgPool();
    await pool.query(schemaSql);
  })().catch((err) => {
    _pgInitPromise = null;
    throw err;
  });
  return _pgInitPromise;
}

// Local / fallback SQLite instance (lazy initialized only when Postgres is not active)
let _sqliteDb: Database.Database | null = null;
let _sqliteTxChain: Promise<any> = Promise.resolve();

function getSqliteDb(): Database.Database {
  if (_sqliteDb) return _sqliteDb;
  const envDbPath = process.env.DB_FILE_PATH;
  const dbPath =
    isVercel && (!envDbPath || !envDbPath.startsWith("/tmp"))
      ? "/tmp/homesync.db"
      : envDbPath || "./data/homesync.db";
  const dbDir = path.dirname(dbPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  _sqliteDb = new Database(dbPath);
  _sqliteDb.pragma("journal_mode = WAL");
  _sqliteDb.pragma("foreign_keys = ON");

  const schemaCandidates = [
    path.resolve(__dirname, "schema.sql"),
    path.resolve(process.cwd(), "server/db/schema.sql"),
  ];
  const schemaPath = schemaCandidates.find((p) => fs.existsSync(p));
  if (schemaPath) {
    const schema = fs.readFileSync(schemaPath, "utf-8");
    _sqliteDb.exec(schema);
  }
  return _sqliteDb;
}

/**
 * Converts SQLite '?' placeholders outside single-quoted string literals to PostgreSQL $1, $2...
 * Also normalizes INSERT OR IGNORE and optionally appends RETURNING id for auto-increment inserts.
 */
function translateSqlForPg(rawSql: string, appendReturningId = false): string {
  let sql = rawSql.trim();
  const hadIgnore = /^\s*INSERT\s+OR\s+IGNORE\s+INTO\s+/i.test(sql);
  if (hadIgnore) {
    sql = sql.replace(/^\s*INSERT\s+OR\s+IGNORE\s+INTO\s+/i, "INSERT INTO ");
  }

  let out = "";
  let inString = false;
  let paramIdx = 1;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      out += ch;
      if (inString && sql[i + 1] === "'") {
        out += "'";
        i++;
      } else {
        inString = !inString;
      }
      continue;
    }
    if (ch === "?" && !inString) {
      out += `$${paramIdx++}`;
    } else {
      out += ch;
    }
  }

  if (hadIgnore && !/\bON\s+CONFLICT\b/i.test(out)) {
    out += " ON CONFLICT DO NOTHING";
  }

  if (appendReturningId) {
    const insertMatch = out.match(/^\s*INSERT\s+INTO\s+([a-zA-Z0-9_]+)/i);
    if (
      insertMatch &&
      insertMatch[1].toLowerCase() !== "sessions" &&
      !/\bRETURNING\b/i.test(out) &&
      !/\bON\s+CONFLICT\s+DO\s+NOTHING\b/i.test(out)
    ) {
      out = out.replace(/;\s*$/, "") + " RETURNING id";
    }
  }

  return out;
}

export interface RunResult {
  lastInsertRowid: number;
  changes: number;
}

export interface PreparedStatement {
  get<T = any>(...params: any[]): Promise<T | undefined>;
  all<T = any>(...params: any[]): Promise<T[]>;
  run(...params: any[]): Promise<RunResult>;
}

export const db = {
  prepare(sql: string): PreparedStatement {
    return {
      async get<T = any>(...params: any[]): Promise<T | undefined> {
        if (isPostgresEnabled()) {
          await ensurePgSchema();
          const pgSql = translateSqlForPg(sql, false);
          const client = pgContext.getStore();
          const res = client ? await client.query(pgSql, params) : await getPgPool().query(pgSql, params);
          return (res.rows[0] as T) ?? undefined;
        }
        return getSqliteDb().prepare(sql).get(...params) as T | undefined;
      },

      async all<T = any>(...params: any[]): Promise<T[]> {
        if (isPostgresEnabled()) {
          await ensurePgSchema();
          const pgSql = translateSqlForPg(sql, false);
          const client = pgContext.getStore();
          const res = client ? await client.query(pgSql, params) : await getPgPool().query(pgSql, params);
          return res.rows as T[];
        }
        return getSqliteDb().prepare(sql).all(...params) as T[];
      },

      async run(...params: any[]): Promise<RunResult> {
        if (isPostgresEnabled()) {
          await ensurePgSchema();
          const pgSql = translateSqlForPg(sql, true);
          const client = pgContext.getStore();
          const res = client ? await client.query(pgSql, params) : await getPgPool().query(pgSql, params);
          const insertedId = res.rows?.[0]?.id;
          return {
            lastInsertRowid: insertedId !== undefined ? Number(insertedId) : 0,
            changes: res.rowCount ?? 0,
          };
        }
        const info = getSqliteDb().prepare(sql).run(...params);
        return {
          lastInsertRowid: Number(info.lastInsertRowid || 0),
          changes: Number(info.changes || 0),
        };
      },
    };
  },

  async exec(sql: string): Promise<void> {
    if (isPostgresEnabled()) {
      await ensurePgSchema();
      const client = pgContext.getStore();
      if (client) {
        await client.query(sql);
      } else {
        await getPgPool().query(sql);
      }
      return;
    }
    getSqliteDb().exec(sql);
  },

  transaction<T>(fn: () => Promise<T>): () => Promise<T> {
    return async () => {
      if (isPostgresEnabled()) {
        await ensurePgSchema();
        const existingClient = pgContext.getStore();
        if (existingClient) {
          return fn();
        }
        const client = await getPgPool().connect();
        try {
          await client.query("BEGIN");
          const result = await pgContext.run(client, fn);
          await client.query("COMMIT");
          return result;
        } catch (err) {
          await client.query("ROLLBACK").catch(() => {});
          throw err;
        } finally {
          client.release();
        }
      }

      // Serialize async SQLite transactions via lightweight queue
      const runSerialized = async () => {
        const sqlite = getSqliteDb();
        sqlite.exec("BEGIN IMMEDIATE");
        try {
          const result = await fn();
          sqlite.exec("COMMIT");
          return result;
        } catch (err) {
          try {
            sqlite.exec("ROLLBACK");
          } catch {}
          throw err;
        }
      };

      const next = _sqliteTxChain.then(runSerialized, runSerialized);
      _sqliteTxChain = next.catch(() => {});
      return next;
    };
  },
};

export async function logAudit(
  familyId: number | null,
  actorUserId: number | null,
  action: string,
  resourceType: string,
  resourceId: number | null,
  details: Record<string, any> | null,
  ipAddress: string | null = null
): Promise<void> {
  try {
    await db
      .prepare(`
        INSERT INTO audit_events (family_id, actor_user_id, action, resource_type, resource_id, details, ip_address)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        familyId,
        actorUserId,
        action,
        resourceType,
        resourceId,
        details ? JSON.stringify(details) : null,
        ipAddress
      );
  } catch (err) {
    console.warn("[Audit] Failed to record audit event:", err);
  }
}

export default db;
