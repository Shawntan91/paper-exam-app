import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/server/auth';
import { upsertQuestionProgressItems } from '@/lib/server/recordsStore';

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

  const items = body?.items;
  if (!Array.isArray(items)) {
    return NextResponse.json({ error: 'items 必须为数组' }, { status: 400 });
  }

  try {
    const out = upsertQuestionProgressItems(user.id, items);
    return NextResponse.json(out);
  } catch (err) {
    console.error('Progress upsert error:', err);
    return NextResponse.json({ error: '保存做题进度失败' }, { status: 500 });
  }
}
