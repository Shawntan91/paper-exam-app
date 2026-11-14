/**
 * 全站学习数据导出与导入恢复管理器
 * 完美支持跨设备、换电脑或清理浏览器缓存时的数据备份与一键还原
 */

import { getUploadedWallpaper, saveUploadedWallpaper } from "./backgroundStorage";
import { pruneStorageToFreeSpace, isQuotaExceededError } from "./storage";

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
}

/**
 * 获取当前浏览器本地存储的统计概况（试卷套数统一取自可见历史 recents 长度）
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
          const parsed = JSON.parse(val);
          if (Array.isArray(parsed)) examCount = parsed.length;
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
          key !== "paper_exam_current"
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

  // 记录恢复操作前的基线数量，用于精准计算增量新增
  let beforeRecentsCount = 0;
  let beforeMistakesCount = 0;
  let beforeVocabCount = 0;
  try {
    const rawR = localStorage.getItem("paper_exam_recents");
    if (rawR) beforeRecentsCount = JSON.parse(rawR).length;
    const rawM = localStorage.getItem("paper_mistake_bank");
    if (rawM) beforeMistakesCount = JSON.parse(rawM).length;
    const rawV = localStorage.getItem("paper_vocab_records_v1");
    if (rawV) beforeVocabCount = Object.keys(JSON.parse(rawV)).length;
  } catch {}

  // 恢复前先执行一轮主动瘦身，清理无用户答案的大体积静态试卷缓存，腾出空间
  pruneStorageToFreeSpace();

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
  let addedMistakes = 0;
  let addedVocab = 0;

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

    if (key.startsWith("paper_exam_") && key !== "paper_exam_recents") {
      examCount++;
      // 关键防爆仓：无用户作答或已交卷的静态题库试卷不写入 localStorage（开考时从后端实时拉取，省下数兆空间）
      let hasUserAnswers = false;
      let isSubmitted = false;
      try {
        const parsed = JSON.parse(val);
        hasUserAnswers = Object.keys(parsed?.answers || {}).length > 0;
        isSubmitted = parsed?.status === "submitted" || parsed?.status === "ready";
      } catch {}

      if (!hasUserAnswers || isSubmitted) {
        continue;
      }

      if (mode === "merge") {
        if (!localStorage.getItem(key)) {
          safeRestoreSet(key, val);
        }
      } else {
        safeRestoreSet(key, val);
      }
    } else if (key.startsWith("paper_result_")) {
      resultCount++;
      safeRestoreSet(key, val);
    } else if (key === "paper_exam_recents") {
      if (mode === "merge") {
        try {
          const impRecents: any[] = JSON.parse(val);
          const curRecents: any[] = JSON.parse(localStorage.getItem("paper_exam_recents") || "[]");
          const mergedList: any[] = [];
          const seenKey = new Set<string>();

          // 优先保留本地已存在的最新做题记录
          for (const item of curRecents) {
            if (!item || !item.id) continue;
            const tNorm = (item.title || "").trim();
            const dedupeTag = `${tNorm}_${item.status}_${item.score ?? "none"}`;
            if (!seenKey.has(dedupeTag) && !seenKey.has(item.id)) {
              seenKey.add(dedupeTag);
              seenKey.add(item.id);
              mergedList.push(item);
            }
          }

          // 增量合入备份中的记录，同试卷同状态同分数绝不产生重复卡片
          for (const item of impRecents) {
            if (!item || !item.id) continue;
            const tNorm = (item.title || "").trim();
            const dedupeTag = `${tNorm}_${item.status}_${item.score ?? "none"}`;
            if (!seenKey.has(dedupeTag) && !seenKey.has(item.id)) {
              seenKey.add(dedupeTag);
              seenKey.add(item.id);
              mergedList.push(item);
              addedExams++;
            }
          }

          safeRestoreSet("paper_exam_recents", JSON.stringify(mergedList));
        } catch {
          safeRestoreSet(key, val);
        }
      } else {
        safeRestoreSet(key, val);
      }
    } else {
      // 其他配置项（VIP凭证、背景设置、作答偏好）直接写入
      safeRestoreSet(key, val);
      if (key === "paper_exam_vip_status") stats.vipRestored = true;
      if (key === "paper_exam_bg_settings") stats.themeRestored = true;
    }
  }

  let finalRecentsCount = 0;
  try {
    const rRaw = localStorage.getItem("paper_exam_recents");
    if (rRaw) finalRecentsCount = JSON.parse(rRaw).length;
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

  stats.examCount = finalRecentsCount;
  stats.mistakeCount = finalMistakesCount;
  stats.vocabCount = finalVocabCount;
  stats.resultCount = resultCount;

  if (mode === "merge") {
    stats.newExamsAdded = addedExams;
    stats.newMistakesAdded = addedMistakes;
    stats.newVocabAdded = addedVocab;
  } else {
    // 覆盖后用备份的 recents 长度校验可见列表，校验不一致时报错提示
    const expectedRecentsCount = localStorageData["paper_exam_recents"]
      ? JSON.parse(localStorageData["paper_exam_recents"]).length
      : 0;
    if (finalRecentsCount !== expectedRecentsCount) {
      throw new Error(
        `全量覆盖校验失败：实际恢复可见试卷数 (${finalRecentsCount}) 与备份中的试卷数 (${expectedRecentsCount}) 不一致`
      );
    }
  }

  // 4. 恢复自定义壁纸至 IndexedDB
  if (wallpaperData) {
    try {
      await saveUploadedWallpaper(wallpaperData);
    } catch {}
  }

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
  try {
    const bgRaw = localStorage.getItem("paper_exam_bg_settings");
    if (bgRaw) {
      window.dispatchEvent(new CustomEvent("paper-exam-bg-changed", { detail: JSON.parse(bgRaw) }));
    }
  } catch {}

  return stats;
}
