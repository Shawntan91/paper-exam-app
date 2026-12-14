import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/server/auth';
import { applyMistakeAction } from '@/lib/server/recordsStore';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const user = getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: '未登录' }, { status: 401 });
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: '无效的 JSON 请求体' }, { status: 400 });
  }

  const action = body?.action;
  if (
    action !== 'upsert' &&
    action !== 'delete' &&
    action !== 'clear_mastered' &&
    action !== 'clear_unanswered' &&
    action !== 'clear_all'
  ) {
    return NextResponse.json({ error: '无效的操作类型' }, { status: 400 });
  }

  try {
    const out = applyMistakeAction(user.id, action, {
      items: Array.isArray(body.items) ? body.items : undefined,
      ids: Array.isArray(body.ids) ? body.ids : undefined,
    });
    return NextResponse.json(out);
  } catch (err) {
    console.error('Mistake action error:', err);
    return NextResponse.json({ error: '更新错题记录失败' }, { status: 500 });
  }
}
