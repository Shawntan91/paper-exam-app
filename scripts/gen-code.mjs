// 生成注册卡密：node scripts/gen-code.mjs [数量]
// 卡密为 16 位随机字母+数字，写入 data/app.db 的 codes 表（status=unused）。
// 输出：每行一张新卡密（stdout），汇总信息走 stderr，方便直接复制清单。
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

function genCode() {
  let out = '';
  for (let i = 0; i < 16; i++) out += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return out;
}

function main() {
  const count = Math.min(Math.max(parseInt(process.argv[2] || '1', 10) || 1, 1), 100);
  const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const dir = path.join(appRoot, 'data');
  fs.mkdirSync(dir, { recursive: true });
  const db = new Database(path.join(dir, 'app.db'));
  db.pragma('journal_mode = WAL');
  db.exec(
    `CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS codes (
      code TEXT PRIMARY KEY,
      status TEXT NOT NULL DEFAULT 'unused',
      used_by INTEGER REFERENCES users(id),
      used_at INTEGER,
      created_at INTEGER NOT NULL
    );`,
  );
  const insert = db.prepare('INSERT INTO codes (code, status, created_at) VALUES (?, ?, ?)');
  const made = [];
  let guard = 0;
  while (made.length < count && guard < count * 20) {
    guard += 1;
    const code = genCode();
    try {
      insert.run(code, 'unused', Date.now());
      made.push(code);
    } catch {
      // 极小概率撞码：重试
    }
  }
  for (const code of made) console.log(code);
  console.error(`generated ${made.length} code(s) into data/app.db`);
}

main();
