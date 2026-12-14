import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/server/auth';
import { getUserBootstrapData } from '@/lib/server/recordsStore';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const user = getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: '未登录' }, { status: 401 });
  }

  const sinceRaw = new URL(req.url).searchParams.get('since');
  const since = sinceRaw ? Number(sinceRaw) : 0;

  try {
    const data = getUserBootstrapData(user.id, Number.isFinite(since) && since > 0 ? since : 0);
    return NextResponse.json({ ok: true, user, ...data });
  } catch (err) {
    console.error('Bootstrap records error:', err);
    return NextResponse.json({ error: '加载服务端做题记录失败' }, { status: 500 });
  }
}
