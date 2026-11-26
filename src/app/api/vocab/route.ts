import { NextResponse } from 'next/server';
import { loadJsonCached } from '@/lib/server/dataLoader';

export async function GET() {
  const words = loadJsonCached<unknown[]>('kaoyan1000Words.json');
  if (!words) {
    return NextResponse.json({ error: '考研词汇库文件未找到' }, { status: 404 });
  }
  return NextResponse.json({ words });
}
