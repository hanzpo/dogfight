import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { env } from "../env";
import { SqlStore } from "./sql";

export class SqliteStore extends SqlStore {
  constructor(path = env.databasePath) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    const db = new DatabaseSync(path);
    db.exec("PRAGMA journal_mode = WAL");
    migrateFromAgents(db);
    super({
      exec: (sql) => db.exec(sql),
      prepare: (sql) => db.prepare(sql),
      close: () => db.close(),
      atomic: (run) => {
        db.exec("BEGIN IMMEDIATE");
        try {
          const result = run();
          db.exec("COMMIT");
          return result;
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        }
      },
    });
  }
}

function migrateFromAgents(db: DatabaseSync): void {
  const names = (table: string): Set<string> => {
    try {
      return new Set(
        (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((row) => row.name),
      );
    } catch {
      return new Set();
    }
  };
  const tables = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>).map(
      (row) => row.name,
    ),
  );

  const participants = names("participants");
  if (participants.has("agent_id") && !participants.has("competitor_id")) {
    db.exec("DROP INDEX IF EXISTS participants_agent");
    db.exec("ALTER TABLE participants RENAME COLUMN agent_id TO competitor_id");
  }

  const matches = names("matches");
  if (matches.has("winner_agent") && !matches.has("winner")) {
    db.exec("ALTER TABLE matches RENAME COLUMN winner_agent TO winner");
  }
  if (matches.size && !matches.has("origin")) {
    db.exec("ALTER TABLE matches ADD COLUMN origin TEXT NOT NULL DEFAULT 'headless'");
  }
  if (matches.size && !matches.has("verified")) {
    db.exec("ALTER TABLE matches ADD COLUMN verified INTEGER NOT NULL DEFAULT 1");
  }
  if (matches.size && !matches.has("submitted_by")) {
    db.exec("ALTER TABLE matches ADD COLUMN submitted_by TEXT");
  }

  const competitors = names("competitors");
  if (competitors.size && !competitors.has("schema")) {
    db.exec("ALTER TABLE competitors ADD COLUMN schema TEXT NOT NULL DEFAULT 'tactical'");
  }

  if (!tables.has("agents")) return;

  db.exec(`
    CREATE TABLE IF NOT EXISTS competitors (
      id TEXT PRIMARY KEY, kind TEXT NOT NULL DEFAULT 'model', name TEXT NOT NULL,
      provider TEXT NOT NULL, model TEXT NOT NULL, policy_version TEXT NOT NULL,
      user_id TEXT, rating REAL NOT NULL DEFAULT 1500,
      provisional INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
    )`);
  db.exec(`
    INSERT OR IGNORE INTO competitors (id, kind, name, provider, model, policy_version, rating, created_at)
    SELECT id,
           CASE WHEN provider = 'scripted' THEN 'scripted' ELSE 'model' END,
           name, provider, model, policy_version, rating, created_at
      FROM agents`);
  db.exec("DROP TABLE agents");
}
