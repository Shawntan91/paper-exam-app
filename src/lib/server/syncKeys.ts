/** 与客户端 cloudSync.ts 中的白名单一致。服务端再校验一次， crafted 请求也无法走私被禁的键。 */
export function isSyncableKey(key: string): boolean {
  if (typeof key !== 'string' || key.length === 0 || key.length > 128) return false;
  if (key.startsWith('paper_sync_')) return false;
  if (key === 'paper_exam_ai_config') return false;
  if (key === 'paper_exam_vip_status') return false;
  if (key.startsWith('paper_')) return true;
  if (key === 'ielts_pref_fontsize' || key === 'ielts_pref_theme') return true;
  return false;
}
