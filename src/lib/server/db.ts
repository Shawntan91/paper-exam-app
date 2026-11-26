import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

let db: Database.Database | null = null;

/**
 * SQLite singleton. DB file lives at <app-root>/data/app.db (NOT in git).
 * WAL mode so concurrent reads/writes from route handlers don't block each other.
 *
 * Tables:
 *  users    - 账号（注册必须凭有效未使用的卡密，无临时账号）。
 *  sessions - 登录会话 token（HTTP-only cookie 下发）。
 *  kv       - 按 (user_id, key) 隔离的同步数据，后写胜出。
 *  codes    - 注册卡密。status: unused/used；used_by 关联使用者账号 id。
 */
export function getDb(): Database.Database {
  if (db) return db;
  const dir = path.join(process.cwd(), 'data');
  fs.mkdirSync(dir, { recursive: true });
  db = new Database(path.join(dir, 'app.db'));
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS kv (
      user_id INTEGER NOT NULL REFERENCES users(id),
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      device_id TEXT,
      PRIMARY KEY (user_id, key)
    );
    CREATE TABLE IF NOT EXISTS codes (
      code TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'unused',
      used_by INTEGER REFERENCES users(id),
      used_at INTEGER,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_kv_user_updated ON kv(user_id, updated_at);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_codes_status ON codes(status);
  `);
  // Non-destructive migration for tombstone deletion sync on existing databases
  const kvCols = db.prepare("PRAGMA table_info('kv')").all() as { name: string }[];
  if (!kvCols.some((c) => c.name === 'deleted')) {
    db.exec('ALTER TABLE kv ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0');
  }
  return db;
}
