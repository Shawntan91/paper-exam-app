const NON_RECORD_EXAM_KEYS = new Set([
  'paper_exam_saved_options',
  'paper_exam_remember_options',
  'paper_exam_bg_settings',
  'paper_exam_home_tab',
  'paper_exam_english_subtab',
  'paper_exam_858_cat',
  'paper_exam_politics_subtab',
  'paper_exam_ns_migrated_v2',
  'paper_exam_ns_migrated_v3',
  'paper_exam_draft',
  'paper_exam_current',
]);

/** 属于服务端细粒度主表（exam_records / mistake_items / question_progress）管理的数据键，不走整包 KV 覆盖同步 */
export function isStructuredRecordKey(key: string): boolean {
  if (!key) return false;
  if (
    key === 'paper_exam_recents' ||
    key === 'paper_mistake_bank' ||
    key === 'paper_user_question_progress' ||
    key === 'paper_question_progress' ||
    key === 'paper_study_daily_records_v1'
  ) {
    return true;
  }
  if (key.startsWith('paper_result_')) return true;
  if (key.startsWith('paper_exam_') && !NON_RECORD_EXAM_KEYS.has(key)) return true;
  return false;
}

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
