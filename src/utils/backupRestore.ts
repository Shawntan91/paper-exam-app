/**
 * 全站学习数据导出与导入恢复管理器
 * 完美支持跨设备、换电脑或清理浏览器缓存时的数据备份与一键还原
 */

import { getUploadedWallpaper, saveUploadedWallpaper } from "./backgroundStorage";
import { pruneStorageToFreeSpace, isQuotaExceededError } from "./storage";
import {
  classifyExamSubject,
  getResultStorageKey,
  inferExamSource,
  isBuiltinExamId,
  isLegacyIncomplete2012EnglishOne,
  stripResultPrefixAndNamespace,
} from "./examSubject";

function isBuiltinStaticExamKey(key: string): boolean {
  return isBuiltinExamId(key);
}

function isLegacy2012EnglishThirtyQKey(keyOrId: string, parsed?: any): boolean {
  return isLegacyIncomplete2012EnglishOne(keyOrId, parsed);
}

function getRecentDedupeKey(item: any): string {
  const rawId = String(item?.id || "").trim();
  const cid = isLegacyIncomplete2012EnglishOne(rawId, item) ? "kaoyan-english-2012" : rawId;
  const subject = item?.subject || classifyExamSubject(cid, item?.title);
  const canonicalBase = cid.replace(/-retake-.*$/, "");
  // 严格按「科目 + 规范试卷 ID」去重；绝不按标题归并不同 ID 试卷（彻底修复 H1 合并丢卷）
  return `${subject}__${canonicalBase}`;
}

export function estimateBackupSizeBytes(payload: BackupDataPayload | Record<string, string>): number {
  try {
    return new TextEncoder().encode(JSON.stringify(payload)).length;
  } catch {
    return JSON.stringify(payload).length * 2;
  }
}

export function normalizeAndDedupeRecents(list: any[]): any[] {
  if (!Array.isArray(list)) return [];
  const statusRank: Record<string, number> = { submitted: 3, in_progress: 2, ready: 1, draft: 0 };
  const map = new Map<string, any>();
  const seenIds = new Set<string>();

  for (const rawItem of list) {
    if (!rawItem || !rawItem.id) continue;
    const isLegacy2012 = isLegacy2012EnglishThirtyQKey(String(rawItem.id), rawItem);
    const item = isLegacy2012
      ? { ...rawItem, id: "kaoyan-english-2012", questionCount: Math.max(45, Number(rawItem.questionCount || 0)) }
      : rawItem;
    const key = getRecentDedupeKey(item);
    const prev = map.get(key);
    if (!prev) {
      if (!seenIds.has(item.id)) {
        map.set(key, item);
        seenIds.add(item.id);
      }
    } else {
      const prevIsCanonical = prev.id === "kaoyan-english-2012" && Number(prev.questionCount || 0) >= 45;
      const curIsCanonical = item.id === "kaoyan-english-2012" && Number(item.questionCount || 0) >= 45;
      const prevRank = statusRank[prev.status] ?? 0;
      const curRank = statusRank[item.status] ?? 0;
      const shouldReplace =
        (curIsCanonical && !prevIsCanonical && curRank >= prevRank) ||
        (curRank > prevRank) ||
        (curRank === prevRank &&
          Number(item.questionCount || 0) > Number(prev.questionCount || 0)) ||
        (curRank === prevRank &&
          Number(item.questionCount || 0) === Number(prev.questionCount || 0) &&
          (item.updatedAt || 0) > (prev.updatedAt || 0));
      if (shouldReplace) {
        seenIds.delete(prev.id);
        map.set(key, item);
        seenIds.add(item.id);
      }
    }
  }
  return Array.from(map.values());
}

export function countBackupSummary(
  lsData: Record<string, string>,
  fallback?: { examCount?: number; resultCount?: number; mistakeCount?: number; vocabCount?: number }
) {
  let examCount = fallback?.examCount || 0;
  let resultCount = fallback?.resultCount || 0;
  let mistakeCount = fallback?.mistakeCount || 0;
  let vocabCount = fallback?.vocabCount || 0;

  try {
    if (lsData["paper_exam_recents"]) {
      const r = normalizeAndDedupeRecents(JSON.parse(lsData["paper_exam_recents"]));
      examCount = r.length;
    }
    const rKeys = Object.keys(lsData).filter((k) => k.startsWith("paper_result_"));
    if (rKeys.length > 0 || lsData["paper_exam_recents"]) {
      resultCount = rKeys.length;
    }
    if (lsData["paper_mistake_bank"]) {
      const m = JSON.parse(lsData["paper_mistake_bank"]);
      if (Array.isArray(m)) {
        const mIds = new Set(m.map((x: any) => x?.id).filter(Boolean));
        mistakeCount = mIds.size || m.length;
      }
    }
    if (lsData["paper_vocab_records_v1"]) {
      const v = JSON.parse(lsData["paper_vocab_records_v1"]);
      if (v && typeof v === "object") vocabCount = Object.keys(v).length;
    }
  } catch {}

  return { examCount, resultCount, mistakeCount, vocabCount };
}

export interface BackupMergePreview {
  totalExamsInBackup: number;
  newExams: number;
  existingExams: number;
  conflictExams: number;
  newMistakes: number;
  existingMistakes: number;
  newVocab: number;
  existingVocab: number;
}

/**
 * 在执行增量合并前，预览“新增 / 已存在 / 冲突”条目统计
 */
export function previewBackupMerge(lsData: Record<string, string>): BackupMergePreview {
  const preview: BackupMergePreview = {
    totalExamsInBackup: 0,
    newExams: 0,
    existingExams: 0,
    conflictExams: 0,
    newMistakes: 0,
    existingMistakes: 0,
    newVocab: 0,
    existingVocab: 0,
  };
  if (typeof window === "undefined") return preview;

  try {
    const impRecents = lsData["paper_exam_recents"]
      ? normalizeAndDedupeRecents(JSON.parse(lsData["paper_exam_recents"]))
      : [];
    preview.totalExamsInBackup = impRecents.length;
    const curRecents = normalizeAndDedupeRecents(
      JSON.parse(localStorage.getItem("paper_exam_recents") || "[]")
    );
    const byId = new Map<string, any>();
    const byKey = new Map<string, any>();
    for (const c of curRecents) {
      byId.set(c.id, c);
      byKey.set(getRecentDedupeKey(c), c);
    }
    for (const imp of impRecents) {
      const localMatch = byId.get(imp.id) || byKey.get(getRecentDedupeKey(imp));
      if (!localMatch) {
        preview.newExams++;
      } else {
        const sameStatus = localMatch.status === imp.status;
        const sameScore = (localMatch.score ?? null) === (imp.score ?? null);
        const sameQCount = (localMatch.questionCount ?? 0) === (imp.questionCount ?? 0);
        if (sameStatus && sameScore && sameQCount) {
          preview.existingExams++;
        } else {
          preview.conflictExams++;
        }
      }
    }
  } catch {}

  try {
    const impMistakes = lsData["paper_mistake_bank"] ? JSON.parse(lsData["paper_mistake_bank"]) : [];
    const curMistakes = JSON.parse(localStorage.getItem("paper_mistake_bank") || "[]");
    const curIds = new Set(Array.isArray(curMistakes) ? curMistakes.map((m: any) => m?.id).filter(Boolean) : []);
    if (Array.isArray(impMistakes)) {
      const seen = new Set<string>();
      for (const m of impMistakes) {
        if (!m?.id || seen.has(m.id)) continue;
        seen.add(m.id);
        if (curIds.has(m.id)) preview.existingMistakes++;
        else preview.newMistakes++;
      }
    }
  } catch {}

  try {
    const impVocab = lsData["paper_vocab_records_v1"] ? JSON.parse(lsData["paper_vocab_records_v1"]) : {};
    const curVocab = JSON.parse(localStorage.getItem("paper_vocab_records_v1") || "{}");
    const curSet = new Set(curVocab && typeof curVocab === "object" ? Object.keys(curVocab) : []);
    if (impVocab && typeof impVocab === "object") {
      for (const k of Object.keys(impVocab)) {
        if (curSet.has(k)) preview.existingVocab++;
        else preview.newVocab++;
      }
    }
  } catch {}

  return preview;
}

export interface BackupMetadata {
  version: string;
  app: string;
  exportedAt: number;
  exportedAtFormatted: string;
  summary: {
    examCount: number;
    resultCount: number;
    mistakeCount: number;
    vocabCount: number;
    hasVip: boolean;
  };
}

export interface BackupDataPayload {
  meta: BackupMetadata;
  localStorageData: Record<string, string>;
  wallpaperData?: string | null;
}

export interface RestoreStats {
  examCount: number;
  resultCount: number;
  mistakeCount: number;
  vocabCount: number;
  vipRestored: boolean;
  themeRestored: boolean;
  mode: "merge" | "replace";
  newExamsAdded: number;
  newMistakesAdded: number;
  newVocabAdded: number;
  existingExamsSkipped?: number;
  existingMistakesUpdated?: number;
  existingVocabUpdated?: number;
}

/**
 * 获取当前浏览器本地存储的统计概况（试卷套数统一取自去重后的可见历史 recents 长度）
 */
export function getLocalDataStats() {
  if (typeof window === "undefined") {
    return { examCount: 0, resultCount: 0, mistakeCount: 0, vocabCount: 0, sizeKb: 0 };
  }

  let examCount = 0;
  let resultCount = 0;
  let mistakeCount = 0;
  let vocabCount = 0;
  let totalChars = 0;

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      const val = localStorage.getItem(key) || "";
      totalChars += key.length + val.length;

      if (key === "paper_exam_recents") {
        try {
          const parsed = normalizeAndDedupeRecents(JSON.parse(val));
          examCount = parsed.length;
        } catch {}
      } else if (key.startsWith("paper_result_")) {
        resultCount++;
      } else if (key === "paper_mistake_bank") {
        try {
          const parsed = JSON.parse(val);
          if (Array.isArray(parsed)) mistakeCount = parsed.length;
        } catch {}
      } else if (key === "paper_vocab_records_v1") {
        try {
          const parsed = JSON.parse(val);
          if (parsed && typeof parsed === "object") vocabCount = Object.keys(parsed).length;
        } catch {}
      }
    }
  } catch (e) {
    console.error("Failed to calculate storage stats", e);
  }

  return {
    examCount,
    resultCount,
    mistakeCount,
    vocabCount,
    sizeKb: Math.round((totalChars * 2) / 1024),
  };
}

/**
 * 打包并生成当前全部学习数据 JSON 对象
 */
export async function createBackupPayload(): Promise<BackupDataPayload> {
  const localStorageData: Record<string, string> = {};

  if (typeof window !== "undefined") {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith("paper_") || key.startsWith("ielts_"))) {
        // 关键瘦身优化：对于无作答记录或已提交的静态内置试卷，无需塞入备份包（避免体积膨胀挤爆 Safari 5MB 限制）
        if (
          key.startsWith("paper_exam_") &&
          key !== "paper_exam_recents" &&
          key !== "paper_exam_draft" &&
          key !== "paper_exam_current" &&
          key !== "paper_exam_saved_options" &&
          key !== "paper_exam_remember_options" &&
          key !== "paper_exam_vip_status" &&
          key !== "paper_exam_bg_settings" &&
          isBuiltinStaticExamKey(key)
        ) {
          try {
            const raw = localStorage.getItem(key);
            if (raw) {
              const parsed = JSON.parse(raw);
              const answerCount = Object.keys(parsed?.answers || {}).length;
              if (parsed?.status === "submitted" || parsed?.status === "ready" || answerCount === 0) {
                continue;
              }
            }
          } catch {}
        }

        const val = localStorage.getItem(key);
        if (val !== null) {
          localStorageData[key] = val;
        }
      }
    }
  }

  let wallpaperData: string | null = null;
  try {
    wallpaperData = await getUploadedWallpaper();
  } catch {}

  const stats = getLocalDataStats();
  const vipRaw = localStorageData["paper_exam_vip_status"];
  let hasVip = false;
  if (vipRaw) {
    try {
      hasVip = Boolean(JSON.parse(vipRaw).isVip);
    } catch {}
  }

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const formatted = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
    now.getHours()
  )}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

  const payload: BackupDataPayload = {
    meta: {
      version: "1.0",
      app: "paper-exam-app",
      exportedAt: Date.now(),
      exportedAtFormatted: formatted,
      summary: {
        examCount: stats.examCount,
        resultCount: stats.resultCount,
        mistakeCount: stats.mistakeCount,
        vocabCount: stats.vocabCount,
        hasVip,
      },
    },
    localStorageData,
    wallpaperData,
  };

  return payload;
}

/**
 * 导出并触发浏览器下载备份 .json 文件
 */
export async function exportBackupToFile(): Promise<string> {
  const payload = await createBackupPayload();
  const jsonStr = JSON.stringify(payload, null, 2);

  const blob = new Blob([jsonStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const dateStr = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(
    now.getHours()
  )}${pad(now.getMinutes())}`;
  const filename = `paper_exam_backup_${dateStr}.json`;

  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  return filename;
}

/**
 * 从 JSON 文本解析并恢复数据
 * @param jsonText 备份文件内容
 * @param mode 'merge'（增量合并，保留已有做题记录）或 'replace'（清空覆写）
 */
export async function restoreFromBackup(
  jsonText: string,
  mode: "merge" | "replace" = "merge"
): Promise<RestoreStats> {
  if (typeof window === "undefined") {
    throw new Error("Window environment required");
  }

  let payload: BackupDataPayload;
  try {
    payload = JSON.parse(jsonText);
  } catch {
    throw new Error("文件格式错误，不是有效的 JSON 备份文件");
  }

  if (!payload || !payload.meta || !payload.localStorageData) {
    throw new Error("备份数据结构不完整，缺少必要的 meta 或 localStorageData");
  }

  const { localStorageData, wallpaperData } = payload;

  // 记录恢复操作前的基线数量与快照（用于增量新增计算与合并失败回滚保护）
  let beforeRecentsCount = 0;
  let beforeMistakesCount = 0;
  let beforeVocabCount = 0;
  const mergeRollbackSnapshot: Record<string, string | null> = {};
  try {
    const rawR = localStorage.getItem("paper_exam_recents");
    mergeRollbackSnapshot["paper_exam_recents"] = rawR;
    if (rawR) beforeRecentsCount = normalizeAndDedupeRecents(JSON.parse(rawR)).length;
    const rawM = localStorage.getItem("paper_mistake_bank");
    mergeRollbackSnapshot["paper_mistake_bank"] = rawM;
    if (rawM) beforeMistakesCount = JSON.parse(rawM).length;
    const rawV = localStorage.getItem("paper_vocab_records_v1");
    mergeRollbackSnapshot["paper_vocab_records_v1"] = rawV;
    if (rawV) beforeVocabCount = Object.keys(JSON.parse(rawV)).length;
  } catch {}

  // 仅在“覆盖恢复”模式下预先清理未作答缓存；增量合并模式绝不主动删除本机已有试卷
  if (mode === "replace") {
    pruneStorageToFreeSpace();
  }

  const safeRestoreSet = (key: string, val: string): boolean => {
    if (typeof window === "undefined") return false;
    try {
      localStorage.setItem(key, val);
      return true;
    } catch (err: any) {
      if (isQuotaExceededError(err)) {
        pruneStorageToFreeSpace();
        try {
          localStorage.setItem(key, val);
          return true;
        } catch (retryErr) {
          console.warn(`[Restore] Storage quota reached for ${key}, preserving core data`, retryErr);
          return false;
        }
      }
      return false;
    }
  };

  const stats: RestoreStats = {
    examCount: 0,
    resultCount: 0,
    mistakeCount: 0,
    vocabCount: 0,
    vipRestored: false,
    themeRestored: false,
    mode,
    newExamsAdded: 0,
    newMistakesAdded: 0,
    newVocabAdded: 0,
  };

  if (mode === "replace") {
    // 1. 清理内存缓存
    try {
      const { clearAllMemoryStores } = require("./storage");
      if (typeof clearAllMemoryStores === "function") {
        clearAllMemoryStores();
      }
    } catch {}

    // 2. 仅清理本项目的缓存，避免误删其他网站同域项
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith("paper_") || k.startsWith("ielts_"))) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      localStorage.removeItem(k);
    }
    // 3. 彻底清理 sessionStorage（包括进行中的 999 分钟或草稿会话），确保全量覆盖名副其实
    try {
      sessionStorage.clear();
    } catch {}
  }

  let addedExams = 0;
  let existingExamsSkipped = 0;
  let addedMistakes = 0;
  let existingMistakesUpdated = 0;
  let addedVocab = 0;
  let existingVocabUpdated = 0;

  // 1. 处理错题本合并
  if (localStorageData["paper_mistake_bank"]) {
    try {
      const importedMistakes = JSON.parse(localStorageData["paper_mistake_bank"]);
      if (Array.isArray(importedMistakes)) {
        if (mode === "merge") {
          const currentRaw = localStorage.getItem("paper_mistake_bank");
          const currentMistakes = currentRaw ? JSON.parse(currentRaw) : [];
          const mistakeMap = new Map<string, any>();
          for (const m of currentMistakes) {
            if (m.id) mistakeMap.set(m.id, m);
          }
          for (const m of importedMistakes) {
            if (m.id) {
              // 优先保留掌握度更高或最新的状态
              if (!mistakeMap.has(m.id)) {
                mistakeMap.set(m.id, m);
                addedMistakes++;
              } else {
                existingMistakesUpdated++;
                const existing = mistakeMap.get(m.id);
                mistakeMap.set(m.id, {
                  ...existing,
                  ...m,
                  mastered: existing.mastered || m.mastered,
                  consecutiveCorrect: Math.max(existing.consecutiveCorrect || 0, m.consecutiveCorrect || 0),
                });
              }
            }
          }
          const merged = Array.from(mistakeMap.values());
          safeRestoreSet("paper_mistake_bank", JSON.stringify(merged));
          stats.mistakeCount = merged.length;
        } else {
          safeRestoreSet("paper_mistake_bank", localStorageData["paper_mistake_bank"]);
          stats.mistakeCount = importedMistakes.length;
        }
      }
    } catch (e) {
      console.warn("Failed to merge mistake bank", e);
    }
  }

  // 2. 处理高频词背诵进度合并
  if (localStorageData["paper_vocab_records_v1"]) {
    try {
      const importedVocab = JSON.parse(localStorageData["paper_vocab_records_v1"]);
      if (importedVocab && typeof importedVocab === "object") {
        if (mode === "merge") {
          const currentRaw = localStorage.getItem("paper_vocab_records_v1");
          const currentVocab = currentRaw ? JSON.parse(currentRaw) : {};
          for (const word of Object.keys(importedVocab)) {
            const imp = importedVocab[word];
            const cur = currentVocab[word];
            if (!cur) {
              currentVocab[word] = imp;
              addedVocab++;
            } else {
              existingVocabUpdated++;
              // 保留掌握度更高状态与 SM-2 进度
              currentVocab[word] = {
                status: imp.status === "mastered" || cur.status === "mastered" ? "mastered" : imp.status,
                ease: Math.max(cur.ease || 2.5, imp.ease || 2.5),
                interval: Math.max(cur.interval || 0, imp.interval || 0),
                reps: Math.max(cur.reps || 0, imp.reps || 0),
                nextReview: imp.nextReview || cur.nextReview || null,
                firstKnownDate: cur.firstKnownDate || imp.firstKnownDate || null,
                lastReviewed: imp.lastReviewed || cur.lastReviewed || null,
                updatedAt: Math.max(cur.updatedAt || 0, imp.updatedAt || 0),
                reviewCount: Math.max(cur.reviewCount || 0, imp.reviewCount || 0),
              };
            }
          }
          safeRestoreSet("paper_vocab_records_v1", JSON.stringify(currentVocab));
          stats.vocabCount = Object.keys(currentVocab).length;
        } else {
          safeRestoreSet("paper_vocab_records_v1", localStorageData["paper_vocab_records_v1"]);
          stats.vocabCount = Object.keys(importedVocab).length;
        }
      }
    } catch (e) {
      console.warn("Failed to merge vocab records", e);
    }
  }

  // 3. 处理历史考试与成绩单
  let examCount = 0;
  let resultCount = 0;
  for (const [key, val] of Object.entries(localStorageData)) {
    if (key === "paper_mistake_bank" || key === "paper_vocab_records_v1") continue;

    if (
      key.startsWith("paper_exam_") &&
      key !== "paper_exam_recents" &&
      key !== "paper_exam_saved_options" &&
      key !== "paper_exam_remember_options" &&
      key !== "paper_exam_vip_status" &&
      key !== "paper_exam_bg_settings"
    ) {
      examCount++;
      // 仅对静态内置题库的大体积未作答/已提交会话进行瘦身；用户自定义上传试卷与作答偏好完整保留
      let shouldSkipStatic = false;
      if (isBuiltinStaticExamKey(key)) {
        try {
          const parsed = JSON.parse(val);
          const hasUserAnswers = Object.keys(parsed?.answers || {}).length > 0;
          const isSubmitted = parsed?.status === "submitted" || parsed?.status === "ready";
          if (!hasUserAnswers || isSubmitted) {
            shouldSkipStatic = true;
          }
        } catch {}
      }

      if (shouldSkipStatic) {
        continue;
      }

      if (mode === "merge") {
        // 清理/跳过旧 30 题 2012 英语（一）残余快照，防止与规范 45 题版本闪烁
        let impExamParsed: any = null;
        try {
          impExamParsed = JSON.parse(val);
        } catch {}
        if (isLegacy2012EnglishThirtyQKey(key, impExamParsed)) {
          continue;
        }
        if (!localStorage.getItem(key)) {
          safeRestoreSet(key, val);
        }
      } else {
        let impExamParsed: any = null;
        try {
          impExamParsed = JSON.parse(val);
        } catch {}
        if (!isLegacy2012EnglishThirtyQKey(key, impExamParsed)) {
          safeRestoreSet(key, val);
        }
      }
    } else if (key.startsWith("paper_result_")) {
      let impResParsed: any = null;
      try {
        impResParsed = JSON.parse(val);
      } catch {}
      // 严禁把旧版 <45 题 2012 英语快照覆盖/混入当前规范 45 题版本
      if (isLegacy2012EnglishThirtyQKey(key, impResParsed)) {
        const hasCanonical2012 =
          Boolean(localStorage.getItem("paper_result_english1_kaoyan-english-2012")) ||
          Boolean(localStorage.getItem("paper_result_kaoyan-english-2012")) ||
          Boolean(localStorageData["paper_result_english1_kaoyan-english-2012"]) ||
          Boolean(localStorageData["paper_result_kaoyan-english-2012"]);
        if (hasCanonical2012 || mode === "merge") {
          continue;
        }
      }
      resultCount++;
      const resSubj =
        impResParsed?.subject ||
        classifyExamSubject(impResParsed?.examId, impResParsed?.title, key);
      const rawResId =
        impResParsed?.examId || stripResultPrefixAndNamespace(key);
      const nsResultKey = getResultStorageKey(resSubj, rawResId);
      const legacyUnNsKey = `paper_result_${rawResId}`;

      if (mode === "merge") {
        // 本地优先策略：先检查本机命名空间键与旧键；本机已有有效记录则绝不覆盖
        const curRaw = localStorage.getItem(nsResultKey) || localStorage.getItem(legacyUnNsKey);
        if (!curRaw) {
          const outVal = impResParsed
            ? JSON.stringify({
                ...impResParsed,
                subject: resSubj,
                source: inferExamSource(rawResId, impResParsed.source),
              })
            : val;
          safeRestoreSet(nsResultKey, outVal);
        } else {
          try {
            const curParsed = JSON.parse(curRaw);
            // 仅当本机是旧版 <45 题残余快照且备份为完整规范版时才升级补齐，其他冲突一律本机优先
            if (isLegacy2012EnglishThirtyQKey(key, curParsed) && !isLegacy2012EnglishThirtyQKey(key, impResParsed)) {
              safeRestoreSet(nsResultKey, val);
            }
          } catch {}
        }
      } else {
        safeRestoreSet(nsResultKey, val);
      }
    } else if (key === "paper_exam_recents") {
      try {
        const impRecents = normalizeAndDedupeRecents(JSON.parse(val));
        if (mode === "merge") {
          const curRaw = localStorage.getItem("paper_exam_recents") || "[]";
          const curRecents = normalizeAndDedupeRecents(JSON.parse(curRaw));
          const mergedMap = new Map<string, any>();

          for (const item of curRecents) {
            mergedMap.set(getRecentDedupeKey(item), item);
          }

          for (const item of impRecents) {
            const dKey = getRecentDedupeKey(item);
            const existing = mergedMap.get(dKey);
            if (!existing) {
              mergedMap.set(dKey, item);
              addedExams++;
            } else {
              existingExamsSkipped++;
              // 增量合并严格坚持“本地优先”：只有本机是旧版残缺 2012 (<45题) 时才用备份规范版补全
              if (
                isLegacy2012EnglishThirtyQKey(existing.id, existing) &&
                !isLegacy2012EnglishThirtyQKey(item.id, item)
              ) {
                mergedMap.set(dKey, { ...existing, ...item });
              }
            }
          }

          safeRestoreSet("paper_exam_recents", JSON.stringify(Array.from(mergedMap.values())));
        } else {
          safeRestoreSet("paper_exam_recents", JSON.stringify(impRecents));
        }
      } catch {
        if (mode === "replace" || !localStorage.getItem(key)) {
          safeRestoreSet(key, val);
        }
      }
    } else if (key === "paper_upload_history" || key === "paper_exam_upload_history") {
      if (mode === "merge") {
        try {
          const curRaw = localStorage.getItem(key);
          const curList = curRaw ? JSON.parse(curRaw) : [];
          const impList = JSON.parse(val);
          if (Array.isArray(curList) && Array.isArray(impList)) {
            const byKey = new Map<string, any>();
            for (const item of curList) {
              if (!item) continue;
              byKey.set(String(item.id || `${item.title || ""}_${item.questionCount || ""}`), item);
            }
            for (const item of impList) {
              if (!item) continue;
              const k = String(item.id || `${item.title || ""}_${item.questionCount || ""}`);
              if (!byKey.has(k)) {
                byKey.set(k, item);
              }
            }
            safeRestoreSet(key, JSON.stringify(Array.from(byKey.values())));
          }
        } catch {
          if (!localStorage.getItem(key)) safeRestoreSet(key, val);
        }
      } else {
        safeRestoreSet(key, val);
      }
    } else {
      // 增量合并模式：严禁覆盖当前外观主题/壁纸、学习打卡汇总、草稿、作答偏好及已激活 VIP
      if (mode === "merge") {
        if (
          key === "paper_exam_bg_settings" ||
          key === "paper_exam_draft" ||
          key === "paper_exam_current" ||
          key === "paper_exam_saved_options" ||
          key === "paper_study_daily_records_v1" ||
          key === "paper_study_goal_v1"
        ) {
          if (key !== "paper_exam_bg_settings" && !localStorage.getItem(key)) {
            safeRestoreSet(key, val);
          }
        } else if (key === "paper_exam_vip_status") {
          if (!localStorage.getItem(key)) {
            safeRestoreSet(key, val);
            stats.vipRestored = true;
          }
        } else if (!localStorage.getItem(key)) {
          safeRestoreSet(key, val);
        }
      } else {
        // 覆盖模式：配置项（VIP凭证、背景设置、作答偏好）直接写入
        safeRestoreSet(key, val);
        if (key === "paper_exam_vip_status") stats.vipRestored = true;
        if (key === "paper_exam_bg_settings") stats.themeRestored = true;
      }
    }
  }

  let finalRecentsCount = 0;
  try {
    const rRaw = localStorage.getItem("paper_exam_recents");
    if (rRaw) finalRecentsCount = normalizeAndDedupeRecents(JSON.parse(rRaw)).length;
  } catch {}

  let finalMistakesCount = 0;
  try {
    const mRaw = localStorage.getItem("paper_mistake_bank");
    if (mRaw) finalMistakesCount = JSON.parse(mRaw).length;
  } catch {}

  let finalVocabCount = 0;
  try {
    const vRaw = localStorage.getItem("paper_vocab_records_v1");
    if (vRaw) finalVocabCount = Object.keys(JSON.parse(vRaw)).length;
  } catch {}

  // 统计当前最终有效成绩单数量
  let finalResultCount = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith("paper_result_")) finalResultCount++;
  }

  stats.examCount = finalRecentsCount;
  stats.mistakeCount = finalMistakesCount;
  stats.vocabCount = finalVocabCount;
  stats.resultCount = mode === "merge" ? finalResultCount : resultCount;

  if (mode === "merge") {
    if (
      finalRecentsCount < beforeRecentsCount ||
      finalMistakesCount < beforeMistakesCount ||
      finalVocabCount < beforeVocabCount
    ) {
      // 安全回滚：增量合并严禁减少本机已有记录
      try {
        for (const [snapK, snapV] of Object.entries(mergeRollbackSnapshot)) {
          if (snapV === null) {
            localStorage.removeItem(snapK);
          } else {
            localStorage.setItem(snapK, snapV);
          }
        }
      } catch {}
      throw new Error(
        `增量合并校验失败并已自动回滚：本机记录不得减少（试卷 ${beforeRecentsCount}→${finalRecentsCount}，错题 ${beforeMistakesCount}→${finalMistakesCount}，词汇 ${beforeVocabCount}→${finalVocabCount}）`
      );
    }
    stats.newExamsAdded = addedExams;
    stats.newMistakesAdded = addedMistakes;
    stats.newVocabAdded = addedVocab;
    stats.existingExamsSkipped = existingExamsSkipped;
    stats.existingMistakesUpdated = existingMistakesUpdated;
    stats.existingVocabUpdated = existingVocabUpdated;
  } else {
    const expectedRecentsCount = localStorageData["paper_exam_recents"]
      ? normalizeAndDedupeRecents(JSON.parse(localStorageData["paper_exam_recents"])).length
      : 0;
    if (finalRecentsCount !== expectedRecentsCount) {
      throw new Error(
        `全量覆盖校验失败：实际恢复可见试卷数 (${finalRecentsCount}) 与备份中的试卷数 (${expectedRecentsCount}) 不一致`
      );
    }
  }

  // 4. 恢复自定义壁纸至 IndexedDB（仅在覆盖模式或增量合并且本机无自定义壁纸时执行）
  if (wallpaperData) {
    try {
      if (mode === "replace") {
        await saveUploadedWallpaper(wallpaperData);
      }
    } catch {}
  }

  // 清理内存缓存以确保成绩单/试卷状态读取最新合并结果
  try {
    const { clearAllMemoryStores } = require("./storage");
    if (typeof clearAllMemoryStores === "function") {
      clearAllMemoryStores();
    }
  } catch {}

  // 5. 立即重新校准今日学习统计与周报数据，避免导入后出现数字漂移
  try {
    const { recalibrateStudyStats } = require("./studyTracker");
    if (typeof recalibrateStudyStats === "function") {
      recalibrateStudyStats();
    }
  } catch {}

  // 6. 触发全局通知刷新视图
  window.dispatchEvent(new Event("vip-status-changed"));
  window.dispatchEvent(new Event("mistake-bank-changed"));
  window.dispatchEvent(new Event("vocab-records-changed"));
  window.dispatchEvent(new CustomEvent("paper-recent-exams-changed", { detail: { restored: true } }));
  if (mode === "replace" || stats.themeRestored) {
    try {
      const bgRaw = localStorage.getItem("paper_exam_bg_settings");
      if (bgRaw) {
        window.dispatchEvent(new CustomEvent("paper-exam-bg-changed", { detail: JSON.parse(bgRaw) }));
      }
    } catch {}
  }

  return stats;
}
