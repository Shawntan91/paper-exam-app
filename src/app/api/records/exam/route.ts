import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/server/auth';
import {
  deleteExamRecord,
  getSingleExamRecord,
  upsertExamRecord,
} from '@/lib/server/recordsStore';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const user = getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: '未登录' }, { status: 401 });
  }

  const id = new URL(req.url).searchParams.get('id')?.trim();
  if (!id) {
    return NextResponse.json({ error: '缺少 id 参数' }, { status: 400 });
  }

  try {
    const record = getSingleExamRecord(user.id, id);
    if (!record) {
      return NextResponse.json({ error: '未找到服务端记录' }, { status: 404 });
    }
    return NextResponse.json({ ok: true, record });
  } catch (err) {
    console.error('Get single exam record error:', err);
    return NextResponse.json({ error: '读取试卷记录失败' }, { status: 500 });
  }
}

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

  if (!body || (!body.exam && !body.result)) {
    return NextResponse.json({ error: '缺少 exam 或 result 数据' }, { status: 400 });
  }

  try {
    const out = upsertExamRecord(user.id, {
      exam: body.exam,
      result: body.result,
      deviceId: typeof body.deviceId === 'string' ? body.deviceId : undefined,
      forceReset: Boolean(body.forceReset),
      updatedAt: typeof body.updatedAt === 'number' ? body.updatedAt : undefined,
    });
    return NextResponse.json(out);
  } catch (err: any) {
    console.error('Upsert exam record error:', err);
    return NextResponse.json(
      { error: err?.message || '保存试卷记录到服务器失败' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const user = getSessionUser(req);
  if (!user) {
    return NextResponse.json({ error: '未登录' }, { status: 401 });
  }

  const url = new URL(req.url);
  const clearAll = url.searchParams.get('all') === 'true';
  const id = url.searchParams.get('id')?.trim();

  if (!clearAll && !id) {
    return NextResponse.json({ error: '缺少 id 或 all=true 参数' }, { status: 400 });
  }

  try {
    deleteExamRecord(user.id, clearAll ? 'ALL' : (id as string));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Delete exam record error:', err);
    return NextResponse.json({ error: '删除服务端记录失败' }, { status: 500 });
  }
}
