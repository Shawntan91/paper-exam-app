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

    CREATE TABLE IF NOT EXISTS exam_records (
      user_id INTEGER NOT NULL REFERENCES users(id),
      exam_id TEXT NOT NULL,
      subject TEXT,
      source TEXT,
      title TEXT,
      status TEXT NOT NULL DEFAULT 'ready',
      score REAL,
      question_count INTEGER NOT NULL DEFAULT 0,
      answered_count INTEGER NOT NULL DEFAULT 0,
      exam_json TEXT,
      result_json TEXT,
      updated_at INTEGER NOT NULL,
      submitted_at INTEGER,
      device_id TEXT,
      deleted INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, exam_id)
    );
    CREATE INDEX IF NOT EXISTS idx_exam_records_user_updated ON exam_records(user_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS mistake_items (
      user_id INTEGER NOT NULL REFERENCES users(id),
      mistake_id TEXT NOT NULL,
      exam_id TEXT NOT NULL,
      exam_title TEXT,
      subject TEXT,
      mastered INTEGER NOT NULL DEFAULT 0,
      consecutive_correct INTEGER NOT NULL DEFAULT 0,
      user_answer TEXT,
      correct_answer TEXT,
      recorded_at INTEGER NOT NULL,
      last_reviewed_at INTEGER,
      item_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL,
      deleted INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (user_id, mistake_id)
    );
    CREATE INDEX IF NOT EXISTS idx_mistake_items_user_updated ON mistake_items(user_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS question_progress (
      user_id INTEGER NOT NULL REFERENCES users(id),
      question_id TEXT NOT NULL,
      subject TEXT,
      set_id TEXT,
      attempt_count INTEGER NOT NULL DEFAULT 0,
      correct_count INTEGER NOT NULL DEFAULT 0,
      wrong_count INTEGER NOT NULL DEFAULT 0,
      last_answer TEXT,
      last_result INTEGER NOT NULL DEFAULT 0,
      last_attempt_at INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'UNATTEMPTED',
      consecutive_correct INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, question_id)
    );
    CREATE INDEX IF NOT EXISTS idx_qprogress_user_updated ON question_progress(user_id, updated_at DESC);

    CREATE TABLE IF NOT EXISTS user_migrations (
      user_id INTEGER NOT NULL REFERENCES users(id),
      migration_name TEXT NOT NULL,
      completed_at INTEGER NOT NULL,
      PRIMARY KEY (user_id, migration_name)
    );
  `);
  // Non-destructive migration for tombstone deletion sync on existing databases
  const kvCols = db.prepare("PRAGMA table_info('kv')").all() as { name: string }[];
  if (!kvCols.some((c) => c.name === 'deleted')) {
    db.exec('ALTER TABLE kv ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0');
  }
  return db;
}
