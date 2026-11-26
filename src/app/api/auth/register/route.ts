import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  allowRegister,
  createSession,
  getClientIp,
  hashPassword,
  isSecureRequest,
  registerAllowed,
  validateCode,
  validatePassword,
  validateUsername,
} from '@/lib/server/auth';

export const dynamic = 'force-dynamic';

/**
 * 注册：用户名 + 密码 + 卡密（必填）。
 * 没有卡密、卡密无效、卡密已用过，一律不能注册。
 * 卡密有效且未使用 -> 创建账号，卡密随即标记已使用并关联到该账号。
 * ALLOW_REGISTER=false 时，即使有卡密也不能注册。
 */
export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    if (!registerAllowed(ip)) {
      return NextResponse.json({ error: '注册请求过于频繁，请 10 分钟后再试' }, { status: 429 });
    }
    if (!allowRegister()) {
      return NextResponse.json({ error: '注册已关闭' }, { status: 403 });
    }
    const body = (await req.json()) as { username?: unknown; password?: unknown; code?: unknown };
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const nameErr = validateUsername(username);
    if (nameErr) return NextResponse.json({ error: nameErr }, { status: 400 });
    const passErr = validatePassword(password);
    if (passErr) return NextResponse.json({ error: passErr }, { status: 400 });
    if (!code) return NextResponse.json({ error: '注册需要卡密' }, { status: 400 });
    const codeErr = validateCode(code);
    if (codeErr) return NextResponse.json({ error: codeErr }, { status: 400 });

    const db = getDb();
    const createUser = db.transaction(() => {
      const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
      if (exists) throw new Error('用户名已被占用');
      const row = db.prepare('SELECT code, status FROM codes WHERE code = ?').get(code) as
        | { code: string; status: string }
        | undefined;
      if (!row) throw new Error('卡密不存在');
      if (row.status !== 'unused') throw new Error('卡密已被使用');
      const info = db
        .prepare('INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)')
        .run(username, hashPassword(password), Date.now());
      const userId = Number(info.lastInsertRowid);
      db.prepare('UPDATE codes SET status = ?, used_by = ?, used_at = ? WHERE code = ?').run(
        'used',
        userId,
        Date.now(),
        code,
      );
      return { userId };
    });

    let created: { userId: number };
    try {
      created = createUser();
    } catch (e) {
      const msg = e instanceof Error ? e.message : '注册失败';
      const status = msg === '用户名已被占用' ? 409 : 400;
      return NextResponse.json({ error: msg }, { status });
    }

    const token = createSession(created.userId);
    const res = NextResponse.json({ ok: true, user: { id: created.userId, username } });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      path: '/',
      maxAge: SESSION_MAX_AGE_SECONDS,
      sameSite: 'lax',
      secure: isSecureRequest(req),
    });
    return res;
  } catch {
    return NextResponse.json({ error: '注册失败，请稍后再试' }, { status: 500 });
  }
}
