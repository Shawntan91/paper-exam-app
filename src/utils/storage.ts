import { Exam, ExamResult, ExamSource, ExamSubject } from "../types/exam";
import { Question } from "../types/question";
import {
  classifyExamSubject,
  getBuiltinExamApiUrl,
  getResultStorageKey,
  inferExamSource,
  isBuiltinExamId,
  isLegacyIncomplete2012EnglishOne,
  stripResultPrefixAndNamespace,
} from "./examSubject";
import {
  deleteUploadedExamContent,
  getUploadedExamContent,
  saveUploadedExamContent,
} from "./examIndexedDb";
import {
  deleteExamOnServer,
  pushExamToServer,
  slimMistakesListForLocalStorage,
} from "./serverRecords";

const KEYS = {
  DRAFT: "paper_exam_draft",
  CURRENT_EXAM: "paper_exam_current",
  EXAM_PREFIX: "paper_exam_",
  RESULT_PREFIX: "paper_result_",
  RECENTS: "paper_exam_recents",
  SAVED_OPTIONS: "paper_exam_saved_options",
  REMEMBER_OPTIONS_TOGGLE: "paper_exam_remember_options",
  UPLOAD_HISTORY: "paper_upload_history",
};

export interface RecentExamItem {
  id: string;
  subject?: ExamSubject;
  source?: ExamSource;
  title: string;
  questionCount: number;
  updatedAt: number;
  status: "draft" | "ready" | "in_progress" | "submitted";
  score?: number;
  fileName?: string;
}

export interface UserExamOptions {
  selectedCountOption: string;
  customCount: number;
  selectedDurationOption: number;
  customDuration: number;
  allowPrev: boolean;
  allowMark: boolean;
  autoSubmit: boolean;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  answerMode: "official" | "ai" | "practice";
  rememberAnswers?: boolean;
}

export interface UploadHistoryItem {
  id: string;
  fileName: string;
  title: string;
  questionCount: number;
  uploadedAt: number;
  answerMode?: string;
  parserMode?: string;
}

// Memory caches to prevent data loss even if localStorage quota is exceeded or disabled
const memoryExamStore = new Map<string, Exam>();
const memoryDraftStore: { draft: Partial<Exam> | null } = { draft: null };
const memoryResultStore = new Map<string, ExamResult>();

export function clearAllMemoryStores(): void {
  memoryExamStore.clear();
  memoryDraftStore.draft = null;
  memoryResultStore.clear();
}

export function isQuotaExceededError(err: any): boolean {
  return (
    err &&
    (err.code === 22 ||
      err.code === 1014 ||
      err.name === "QuotaExceededError" ||
      err.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
      (typeof err.message === "string" && err.message.toLowerCase().includes("quota")))
  );
}

function stripBulkFieldsForBuiltinResult(result: ExamResult): ExamResult {
  const subject = result.subject || classifyExamSubject(result.examId, result.title);
  const source = inferExamSource(result.examId, result.source);
  if (source !== "builtin" || !Array.isArray(result.questionDetails)) {
    return { ...result, subject, source };
  }
  return {
    ...result,
    subject,
    source,
    questionDetails: result.questionDetails.map((d) => ({
      ...d,
      question: {
        ...d.question,
        passageContent: undefined,
        explanation: undefined,
      },
    })),
  };
}

export function pruneStorageToFreeSpace(): number {
  if (typeof window === "undefined") return 0;
  let freedCount = 0;
  try {
    const keysToRemove: string[] = [];
    const currentExamId = localStorage.getItem(KEYS.CURRENT_EXAM);

    // 第一阶段：只清理可从 /api/* 重新拉取的“内置静态卷”已交卷/未作答缓存，严禁删除用户上传试卷
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;

      if (key.startsWith(KEYS.EXAM_PREFIX)) {
        const id = key.replace(KEYS.EXAM_PREFIX, "");
        if (id !== currentExamId && isBuiltinExamId(id)) {
          try {
            const raw = localStorage.getItem(key);
            if (raw) {
              const exam = JSON.parse(raw);
              if (exam?.source === "uploaded") continue;
              const answerCount = Object.keys(exam.answers || {}).length;
              if (
                exam.status === "submitted" ||
                exam.status === "ready" ||
                answerCount === 0 ||
                !exam.answers
              ) {
                keysToRemove.push(key);
              }
            }
          } catch {
            keysToRemove.push(key);
          }
        }
      }
    }

    for (const k of keysToRemove) {
      localStorage.removeItem(k);
      freedCount++;
    }

    // 第二阶段：若仍存在大体积内置成绩单，原地瘦身（去除可重建的长文 passageContent 与 explanation），保留全部作答与分数
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(KEYS.RESULT_PREFIX)) continue;
      const raw = localStorage.getItem(key);
      if (!raw || raw.length < 40000) continue;
      try {
        const parsed: ExamResult = JSON.parse(raw);
        if (inferExamSource(parsed.examId || stripResultPrefixAndNamespace(key), parsed.source) === "builtin") {
          const slimmed = stripBulkFieldsForBuiltinResult(parsed);
          const slimStr = JSON.stringify(slimmed);
          if (slimStr.length < raw.length) {
            localStorage.setItem(key, slimStr);
            freedCount++;
          }
        }
      } catch {}
    }

    // 第三阶段：若仍空间紧张，对错题库中的内置题重复阅读原文（passageContent）瘦身（全量已保留在 IndexedDB 与服务端）
    const mistakeRaw = localStorage.getItem("paper_mistake_bank");
    if (mistakeRaw && mistakeRaw.length > 200000) {
      try {
        const parsedMistakes = JSON.parse(mistakeRaw);
        if (Array.isArray(parsedMistakes)) {
          const slimStr = JSON.stringify(slimMistakesListForLocalStorage(parsedMistakes));
          if (slimStr.length < mistakeRaw.length) {
            localStorage.setItem("paper_mistake_bank", slimStr);
            freedCount++;
          }
        }
      } catch {}
    }

    // 清理多余的上传历史
    const historyRaw = localStorage.getItem(KEYS.UPLOAD_HISTORY);
    if (historyRaw) {
      try {
        const history = JSON.parse(historyRaw);
        if (Array.isArray(history) && history.length > 8) {
          localStorage.setItem(KEYS.UPLOAD_HISTORY, JSON.stringify(history.slice(0, 8)));
        }
      } catch {}
    }
  } catch (e) {
    console.warn("Storage prune failed", e);
  }
  return freedCount;
}

export function safeSetLocalStorage(key: string, value: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err: any) {
    if (isQuotaExceededError(err)) {
      pruneStorageToFreeSpace();
      try {
        localStorage.setItem(key, value);
        return true;
      } catch (retryErr) {
        console.warn(`localStorage quota exceeded for key ${key}; preserving in sessionStorage and memory`, retryErr);
        return false;
      }
    }
    return false;
  }
}

export function saveDraftExam(exam: Partial<Exam>): void {
  if (typeof window === "undefined") return;
  memoryDraftStore.draft = exam;
  try {
    const serialized = JSON.stringify(exam);
    try {
      sessionStorage.setItem(KEYS.DRAFT, serialized);
    } catch {}
    safeSetLocalStorage(KEYS.DRAFT, serialized);

    if (exam.title && exam.questions) {
      addUploadHistoryItem({
        id: exam.id || `draft-${Date.now()}`,
        fileName: exam.originalFileName || exam.title,
        title: exam.title,
        questionCount: exam.questions.length,
        uploadedAt: Date.now(),
        answerMode: exam.answerMode,
        parserMode: exam.parserMode,
      });
    }
  } catch (e) {
    console.error("Failed to save draft exam to localStorage", e);
  }
}

export function deleteDraftExam(): void {
  if (typeof window === "undefined") return;
  memoryDraftStore.draft = null;
  try {
    localStorage.removeItem(KEYS.DRAFT);
  } catch {}
  try {
    sessionStorage.removeItem(KEYS.DRAFT);
  } catch {}
}

export function loadDraftExam(): Partial<Exam> | null {
  if (typeof window === "undefined") return null;
  if (memoryDraftStore.draft) {
    return memoryDraftStore.draft;
  }
  try {
    const raw = localStorage.getItem(KEYS.DRAFT);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.error("Failed to load draft exam from localStorage", e);
  }
  try {
    const raw = sessionStorage.getItem(KEYS.DRAFT);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.error("Failed to load draft exam from sessionStorage", e);
  }
  return null;
}

export function saveActiveExam(
  exam: Exam,
  options?: { skipServerSync?: boolean; forceReset?: boolean }
): void {
  if (typeof window === "undefined") return;
  const subject = exam.subject || classifyExamSubject(exam.id, exam.title);
  const source = inferExamSource(exam.id, exam.source);
  const normalizedExam: Exam = { ...exam, subject, source };

  memoryExamStore.set(normalizedExam.id, normalizedExam);
  try {
    const fullSerialized = JSON.stringify(normalizedExam);
    try {
      sessionStorage.setItem(`${KEYS.EXAM_PREFIX}${normalizedExam.id}`, fullSerialized);
      sessionStorage.setItem(KEYS.CURRENT_EXAM, normalizedExam.id);
    } catch {}

    const slimLocalPayload: Exam = {
      ...normalizedExam,
      questions: [],
      masterQuestions: undefined,
      questionIds:
        normalizedExam.questionIds && normalizedExam.questionIds.length > 0
          ? normalizedExam.questionIds
          : normalizedExam.questions?.map((q) => q.id),
      originalTotalQuestions:
        normalizedExam.originalTotalQuestions || normalizedExam.questions?.length || 0,
      questionsInIndexedDb: source === "uploaded",
    };

    if (source === "uploaded") {
      // 用户上传试卷的大体积题目正文优先写入 IndexedDB，防止 Safari 5MB 配额溢出
      if (normalizedExam.questions && normalizedExam.questions.length > 0) {
        void saveUploadedExamContent(
          normalizedExam.id,
          normalizedExam.questions,
          normalizedExam.masterQuestions
        );
      }
      // 若体量较小（<=120KB）仍顺带保留在 localStorage，超大时仅存索引与作答进度
      const targetStr =
        fullSerialized.length <= 120 * 1024 ? fullSerialized : JSON.stringify(slimLocalPayload);
      if (!safeSetLocalStorage(`${KEYS.EXAM_PREFIX}${normalizedExam.id}`, targetStr)) {
        safeSetLocalStorage(
          `${KEYS.EXAM_PREFIX}${normalizedExam.id}`,
          JSON.stringify(slimLocalPayload)
        );
      }
    } else {
      // 内置静态卷在 localStorage 只存轻量作答进度与题目 ID 清单（~1-3KB）
      safeSetLocalStorage(
        `${KEYS.EXAM_PREFIX}${normalizedExam.id}`,
        JSON.stringify(slimLocalPayload)
      );
    }
    safeSetLocalStorage(KEYS.CURRENT_EXAM, normalizedExam.id);

    updateRecentExam({
      id: normalizedExam.id,
      subject,
      source,
      title: normalizedExam.title,
      questionCount:
        normalizedExam.questions?.length ||
        normalizedExam.originalTotalQuestions ||
        normalizedExam.questionIds?.length ||
        0,
      updatedAt: Date.now(),
      status: normalizedExam.status,
      fileName: normalizedExam.originalFileName,
    });

    if (!options?.skipServerSync) {
      void pushExamToServer({
        exam: normalizedExam,
        forceReset: options?.forceReset,
      });
    }
  } catch (e) {
    console.error("Failed to save active exam", e);
  }
}

export async function loadExamAsync(id: string): Promise<Exam | null> {
  const syncExam = loadExam(id);
  if (!syncExam) return null;
  if (Array.isArray(syncExam.questions) && syncExam.questions.length > 0) {
    return syncExam;
  }

  const source = inferExamSource(syncExam.id, syncExam.source);
  if (source === "uploaded") {
    const idbData = await getUploadedExamContent(syncExam.id);
    if (idbData && Array.isArray(idbData.questions) && idbData.questions.length > 0) {
      const hydrated: Exam = {
        ...syncExam,
        questions: idbData.questions,
        masterQuestions: idbData.masterQuestions || syncExam.masterQuestions,
      };
      memoryExamStore.set(syncExam.id, hydrated);
      return hydrated;
    }
  } else {
    const apiUrl = getBuiltinExamApiUrl(syncExam.id);
    if (apiUrl) {
      try {
        const res = await fetch(apiUrl);
        if (res.ok) {
          const data = await res.json();
          let allQs: any[] = Array.isArray(data.questions) ? data.questions : [];
          if (syncExam.questionIds && syncExam.questionIds.length > 0) {
            const qMap = new Map(allQs.map((q) => [q.id, q]));
            const filtered = syncExam.questionIds
              .map((qid) => qMap.get(qid))
              .filter(Boolean);
            if (filtered.length > 0) allQs = filtered;
          }
          if (allQs.length > 0) {
            const hydrated: Exam = { ...syncExam, questions: allQs };
            memoryExamStore.set(syncExam.id, hydrated);
            return hydrated;
          }
        }
      } catch {}
    }
  }
  return syncExam;
}

export function loadExam(id: string): Exam | null {
  if (typeof window === "undefined") return null;
  const resolvedId = id === "exam-mw0rratp-4i0a" ? "kaoyan-english-2012" : id;
  const isStale2012ThirtyQ = (ex: Exam | null | undefined): boolean => {
    if (!ex) return false;
    const is2012En1 =
      (ex.id === "kaoyan-english-2012" ||
        ex.id === "exam-mw0rratp-4i0a" ||
        (typeof ex.title === "string" && ex.title.includes("2012") && ex.title.includes("英语") && !ex.title.includes("英语二"))) &&
      !ex.id.includes("-retake-");
    return is2012En1 && Array.isArray(ex.questions) && ex.questions.length < 45 && !ex.settings?.questionCount;
  };
  if (memoryExamStore.has(resolvedId)) {
    const mem = memoryExamStore.get(resolvedId)!;
    if (!isStale2012ThirtyQ(mem)) return mem;
    memoryExamStore.delete(resolvedId);
  }
  try {
    const raw = localStorage.getItem(`${KEYS.EXAM_PREFIX}${resolvedId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (!isStale2012ThirtyQ(parsed)) {
        memoryExamStore.set(resolvedId, parsed);
        return parsed;
      }
    }
  } catch (e) {
    console.error("Failed to load exam from localStorage", e);
  }
  try {
    const raw = sessionStorage.getItem(`${KEYS.EXAM_PREFIX}${resolvedId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (!isStale2012ThirtyQ(parsed)) {
        memoryExamStore.set(resolvedId, parsed);
        return parsed;
      }
    }
  } catch (e) {
    console.error("Failed to load exam from sessionStorage", e);
  }
  return null;
}

export function updateStoredExamResultSilent(result: ExamResult): void {
  if (typeof window === "undefined") return;
  const subject = result.subject || classifyExamSubject(result.examId, result.title);
  const source = inferExamSource(result.examId, result.source);
  const enriched: ExamResult = { ...result, subject, source };

  memoryResultStore.set(enriched.examId, enriched);
  const namespacedKey = getResultStorageKey(subject, enriched.examId);
  const legacyKey = `${KEYS.RESULT_PREFIX}${enriched.examId}`;

  try {
    const fullSerialized = JSON.stringify(enriched);
    const localSerialized =
      source === "builtin"
        ? JSON.stringify(stripBulkFieldsForBuiltinResult(enriched))
        : fullSerialized;
    try {
      sessionStorage.setItem(namespacedKey, fullSerialized);
    } catch {}
    safeSetLocalStorage(namespacedKey, localSerialized);
    // 清理旧的无命名空间重复键以节省 Safari 存储配额
    if (legacyKey !== namespacedKey && localStorage.getItem(legacyKey)) {
      localStorage.removeItem(legacyKey);
    }

    // Sync score & totalQuestions back into KEYS.RECENTS strictly within same subject & canonical id
    const recentsRaw = localStorage.getItem(KEYS.RECENTS);
    if (recentsRaw) {
      const recents: RecentExamItem[] = JSON.parse(recentsRaw);
      let recMutated = false;
      const cleanId = enriched.examId.replace(/^ielts-/, "").replace(/-retake-.*$/, "");
      const nextRecents = recents.map((item) => {
        const itemSubj = item.subject || classifyExamSubject(item.id, item.title);
        if (itemSubj !== subject) return item;
        const itemClean = (item.id || "").replace(/^ielts-/, "").replace(/-retake-.*$/, "");
        const sameTitleInSubject = Boolean(
          item.title && enriched.title && item.title.trim() === enriched.title.trim()
        );
        if (item.id === enriched.examId || itemClean === cleanId || sameTitleInSubject) {
          if (item.score !== enriched.score || item.questionCount !== enriched.totalQuestions || item.status !== "submitted") {
            recMutated = true;
            return {
              ...item,
              subject,
              source,
              status: "submitted" as const,
              score: enriched.score,
              questionCount: enriched.totalQuestions || item.questionCount,
            };
          }
        }
        return item;
      });
      if (recMutated) {
        safeSetLocalStorage(KEYS.RECENTS, JSON.stringify(nextRecents));
      }
    }
    void pushExamToServer({ result: enriched });
  } catch (e) {
    console.error("Failed to silently update stored exam result", e);
  }
}

export function saveExamResult(
  result: ExamResult,
  options?: { skipServerSync?: boolean }
): void {
  if (typeof window === "undefined") return;
  const subject = result.subject || classifyExamSubject(result.examId, result.title);
  const source = inferExamSource(result.examId, result.source);
  const enriched: ExamResult = { ...result, subject, source };

  memoryResultStore.set(enriched.examId, enriched);
  const targetKey = getResultStorageKey(subject, enriched.examId);
  const legacyKey = `${KEYS.RESULT_PREFIX}${enriched.examId}`;

  try {
    const fullSerialized = JSON.stringify(enriched);
    const localSerialized =
      source === "builtin"
        ? JSON.stringify(stripBulkFieldsForBuiltinResult(enriched))
        : fullSerialized;
    try {
      sessionStorage.setItem(targetKey, fullSerialized);
    } catch {}
    safeSetLocalStorage(targetKey, localSerialized);
    if (legacyKey !== targetKey && localStorage.getItem(legacyKey)) {
      localStorage.removeItem(legacyKey);
    }

    // 清理同一试卷在重考前可能遗留的不同 ID 旧成绩单（同科目且同规范主键，绝不按标题误删其他试卷，且绝不删除 recents 仍在引用的其他 ID）
    const activeRecentIds = new Set<string>();
    try {
      const recRaw = localStorage.getItem(KEYS.RECENTS);
      if (recRaw) {
        const recList: RecentExamItem[] = JSON.parse(recRaw);
        for (const r of recList) {
          if (r?.id && r.id !== enriched.examId) {
            activeRecentIds.add(r.id);
          }
        }
      }
    } catch {}

    const cleanTargetBase = enriched.examId.replace(/^ielts-/, "").replace(/-retake-.*$/, "");
    const cleanDuplicateResults = (storage: Storage) => {
      const toRemove: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k && k.startsWith(KEYS.RESULT_PREFIX) && k !== targetKey) {
          try {
            const raw = storage.getItem(k);
            if (raw) {
              const parsed: ExamResult = JSON.parse(raw);
              const parsedId = parsed.examId || stripResultPrefixAndNamespace(k);
              // 白名单保护：若 recents 仍在引用该独立 ID，任何清理逻辑不得删除
              if (parsedId && parsedId !== enriched.examId && activeRecentIds.has(parsedId)) {
                continue;
              }
              const parsedSubj = parsed.subject || classifyExamSubject(parsed.examId, parsed.title, k);
              if (parsedSubj !== subject) continue;
              const parsedBase = parsedId
                .replace(/^ielts-/, "")
                .replace(/-retake-.*$/, "");
              const samePaper =
                parsedBase === cleanTargetBase ||
                (source === "builtin" && doesResultMatchTarget(enriched.examId, parsed, k));
              if (samePaper) {
                toRemove.push(k);
                if (parsed.examId && parsed.examId !== enriched.examId) {
                  memoryResultStore.delete(parsed.examId);
                }
              }
            }
          } catch {}
        }
      }
      toRemove.forEach((k) => storage.removeItem(k));
    };
    cleanDuplicateResults(localStorage);
    try {
      cleanDuplicateResults(sessionStorage);
    } catch {}

    updateRecentExam({
      id: enriched.examId,
      subject,
      source,
      title: enriched.title,
      questionCount: enriched.totalQuestions,
      updatedAt: Date.now(),
      status: "submitted",
      score: enriched.score,
    });
    // 自动将错题同步入全局错题库
    try {
      const { saveMistakesFromExamResult } = require("./mistakeBank");
      saveMistakesFromExamResult(result);
    } catch (err) {
      console.error("Failed to sync to mistake bank", err);
    }
    // 自动同步至学习打卡与周报追踪
    try {
      const tracker = require("./studyTracker");
      if (tracker && typeof tracker.recordExamSubmission === "function") {
        tracker.recordExamSubmission(result);
      }
    } catch (err) {
      console.warn("Failed to sync to studyTracker directly", err);
    }
    if (!options?.skipServerSync) {
      void pushExamToServer({ result: enriched });
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("paper-exam-submitted", { detail: result }));
    }
  } catch (e) {
    console.error("Failed to save exam result", e);
  }
}

export type ExamSubjectCategory =
  | "english1"
  | "english2"
  | "ielts"
  | "gmat"
  | "suda858"
  | "math"
  | "xutao"
  | "xiaoba"
  | "xiaosi"
  | "other";

/**
 * 兼容旧版调用方的一次性/兜底科目识别器，内部统一委派给 classifyExamSubject
 */
export function detectSubjectCategory(
  id?: string,
  title?: string,
  storageKey?: string
): ExamSubjectCategory {
  const s = classifyExamSubject(id, title, storageKey);
  return s === "custom" ? "other" : s;
}

/**
 * 严格判定某条存储的 ExamResult 是否属于目标 examId（先校验科目命名空间，再校验 ID/年份，杜绝任何跨科撞车）
 */
function doesResultMatchTarget(
  examId: string,
  parsed: ExamResult,
  storageKey?: string
): boolean {
  if (!parsed || (parsed.score === undefined && !parsed.questionDetails?.length)) {
    return false;
  }

  const targetSubject = classifyExamSubject(examId);
  const recordSubject = parsed.subject || classifyExamSubject(parsed.examId, parsed.title, storageKey);

  const cleanTarget = examId.replace(/^ielts-/, "").toLowerCase();
  const pExamId = (parsed.examId || "").replace(/^ielts-/, "").toLowerCase();
  const pTitle = (parsed.title || "").toLowerCase();
  const cleanKey = stripResultPrefixAndNamespace(storageKey || "")
    .replace(/^ielts-/, "")
    .toLowerCase();

  const isExactIdMatch =
    (pExamId && (pExamId === cleanTarget || pExamId === `exam-${cleanTarget}` || cleanTarget === pExamId.replace(/^exam-/, ""))) ||
    (cleanKey && (cleanKey === cleanTarget || cleanKey === `exam-${cleanTarget}` || cleanTarget === cleanKey.replace(/^exam-/, "")));

  // 对无科目前缀的旧版裸生成 ID（如 exam-mw6bua9a-ka79）：若 ID 精确相等，允许跨出 "custom" 命名空间命中已迁移的记录
  const isBareLegacyId =
    targetSubject === "custom" && !/^(?:custom|retest)-custom-/i.test(examId);
  if (isBareLegacyId && isExactIdMatch) {
    return true;
  }

  // 第 0 道防线（绝对命名空间隔离）：科目不一致直接拦截，连同精确 ID 碰撞也不得绕过
  if (targetSubject !== recordSubject) {
    return false;
  }

  // 1. 同一科目命名空间下的精准 ID 匹配
  if (isExactIdMatch) {
    return true;
  }

  // 自定义/上传卷严禁按年份/模糊规则跨 ID 互认
  if (targetSubject === "custom" || inferExamSource(examId) === "uploaded") {
    return false;
  }

  const targetCat = targetSubject;

  // B. 考研英语（一）历年真题（如 kaoyan-english-2012），严防模块卷（如 kaoyan-english-2012-cloze）误配全套卷
  if (targetCat === "english1") {
    const isTargetModule =
      cleanTarget.includes("cloze") || cleanTarget.includes("reading") || cleanTarget.includes("sample");
    const isRecordModule =
      pExamId.includes("cloze") || pExamId.includes("reading") || pExamId.includes("sample") ||
      cleanKey.includes("cloze") || cleanKey.includes("reading") || cleanKey.includes("sample");
    if (isTargetModule !== isRecordModule) {
      return false;
    }
    const yearMatch = cleanTarget.match(/(20\d{2})/);
    if (yearMatch) {
      const year = yearMatch[1];
      const yearRegex = new RegExp(`(?:^|[^0-9])${year}(?:[^0-9]|$)`);
      if (yearRegex.test(pExamId) || yearRegex.test(pTitle) || yearRegex.test(cleanKey)) {
        return true;
      }
    }
    return false;
  }

  // C. 考研英语（二）专项与套卷（如 english2-cloze-2010, english2-reading-2018, english2-full-2020）
  if (targetCat === "english2") {
    const yearMatch = cleanTarget.match(/(20\d{2})/);
    if (yearMatch) {
      const year = yearMatch[1];
      const yearRegex = new RegExp(`(?:^|[^0-9])${year}(?:[^0-9]|$)`);

      const targetIsCloze = cleanTarget.includes("cloze");
      const targetIsReading = cleanTarget.includes("reading");
      const targetIsFull = cleanTarget.includes("full");

      const recordIsCloze =
        pExamId.includes("cloze") ||
        cleanKey.includes("cloze") ||
        pTitle.includes("完型") ||
        pTitle.includes("完形");
      const recordIsReading =
        (pExamId.includes("reading") || cleanKey.includes("reading") || pTitle.includes("阅读")) &&
        !pTitle.includes("综合") &&
        !pTitle.includes("套卷") &&
        !pTitle.includes("全套");
      const recordIsFull =
        pExamId.includes("full") ||
        cleanKey.includes("full") ||
        pTitle.includes("综合") ||
        pTitle.includes("套卷") ||
        pTitle.includes("全套");

      let moduleMatch = false;
      if (targetIsCloze && recordIsCloze) moduleMatch = true;
      else if (targetIsReading && recordIsReading) moduleMatch = true;
      else if (targetIsFull && recordIsFull) moduleMatch = true;
      else if (!targetIsCloze && !targetIsReading && !targetIsFull) moduleMatch = true;

      if (
        moduleMatch &&
        (yearRegex.test(pExamId) || yearRegex.test(pTitle) || yearRegex.test(cleanKey))
      ) {
        return true;
      }
    }
    return false;
  }

  // D. 苏州大学 858 材料学（预测卷、历年真题、百题模拟）
  if (targetCat === "suda858") {
    if (cleanTarget.includes("sprint-")) {
      const mSprint = cleanTarget.match(/sprint[-_]?0*(\d+)/i);
      if (mSprint) {
        const sNum = parseInt(mSprint[1], 10);
        const chineseNum = ["", "一", "二", "三", "四", "五", "六"][sNum] || "";
        const sprintRegex = new RegExp(`sprint[-_]?0*${sNum}(?:[^0-9]|$)`, "i");
        const isRealRecord = pExamId.includes("real-") || cleanKey.includes("real-");
        if (!isRealRecord) {
          if (
            sprintRegex.test(pExamId) ||
            sprintRegex.test(cleanKey) ||
            (pTitle.includes("冲刺") &&
              ((chineseNum && (pTitle.includes(`（${chineseNum}）`) || pTitle.includes(`(${chineseNum})`))) ||
                new RegExp(`(?:^|[^0-9])0*${sNum}(?:[^0-9]|$)`).test(pTitle)))
          ) {
            return true;
          }
        }
      }
      return false;
    }

    if (cleanTarget.includes("real-")) {
      const mReal = cleanTarget.match(/real[-_]?(\d{4})/i);
      if (mReal) {
        const realYear = mReal[1];
        const yearRegex = new RegExp(`(?:^|[^0-9])${realYear}(?:[^0-9]|$)`);
        const isNotRealPaper =
          pExamId.includes("sprint-") ||
          cleanKey.includes("sprint-") ||
          pTitle.includes("冲刺") ||
          pExamId.includes("mock-") ||
          cleanKey.includes("mock-") ||
          pExamId.includes("muse-") ||
          cleanKey.includes("muse-") ||
          pExamId.includes("sim1-") ||
          cleanKey.includes("sim1-") ||
          pTitle.includes("仿真") ||
          pTitle.includes("muse") ||
          pTitle.includes("预测");
        if (
          !isNotRealPaper &&
          (yearRegex.test(pExamId) || yearRegex.test(pTitle) || yearRegex.test(cleanKey))
        ) {
          return true;
        }
      }
      return false;
    }

    if (cleanTarget.includes("muse-a")) {
      return pExamId.includes("muse-a") || cleanKey.includes("muse-a") || (pTitle.includes("muse") && pTitle.includes("a卷"));
    }
    if (cleanTarget.includes("muse-b")) {
      return pExamId.includes("muse-b") || cleanKey.includes("muse-b") || (pTitle.includes("muse") && pTitle.includes("b卷"));
    }
    if (cleanTarget.includes("sim1-a")) {
      return pExamId.includes("sim1-a") || cleanKey.includes("sim1-a") || (pTitle.includes("仿真") && pTitle.includes("a卷"));
    }
    if (cleanTarget.includes("sim1-b")) {
      return pExamId.includes("sim1-b") || cleanKey.includes("sim1-b") || (pTitle.includes("仿真") && pTitle.includes("b卷"));
    }

    if (cleanTarget.includes("mock-depth")) {
      return (
        pExamId.includes("mock-depth") ||
        cleanKey.includes("mock-depth") ||
        pTitle.includes("深度解析")
      );
    }

    if (cleanTarget.includes("mock-2027")) {
      return (
        pExamId.includes("mock-2027") ||
        cleanKey.includes("mock-2027") ||
        pTitle.includes("四源综合") ||
        pTitle.includes("四大源头")
      );
    }

    return false;
  }

  // E. 考研数学 2027 特训卷（如 math2027-set-1 / math2027-set-01）
  if (targetCat === "math") {
    const matchSet = cleanTarget.match(/set[-_]?0*(\d+)\b/i);
    if (matchSet) {
      const sNum = parseInt(matchSet[1], 10);
      const chineseNums = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
      const cNum = chineseNums[sNum] || "";
      const setRegex = new RegExp(`set[-_]?0*${sNum}(?:[^0-9]|$)`, "i");
      if (
        setRegex.test(pExamId) ||
        setRegex.test(cleanKey) ||
        (cNum && pTitle.includes(`第${cNum}套`)) ||
        new RegExp(`第\\s*0*${sNum}\\s*套`).test(pTitle)
      ) {
        return true;
      }
    }
    return false;
  }

  // F. 考研政治内置模拟卷（严防 27肖八 / 27政治预测卷 / 26徐涛 同套号互相串号）
  if (targetCat === "xutao") {
    const detectPoliticsSeries = (
      idStr: string,
      keyStr: string,
      titleStr: string
    ): "xiaosi" | "xiaoba" | "politics2027" | "xutao" | "unknown" => {
      const combinedId = `${idStr} ${keyStr}`;
      if (
        combinedId.includes("xiaosi") ||
        titleStr.includes("肖四") ||
        titleStr.includes("终极预测")
      ) {
        return "xiaosi";
      }
      if (
        combinedId.includes("xiaoba") ||
        titleStr.includes("肖秀荣") ||
        titleStr.includes("肖八")
      ) {
        return "xiaoba";
      }
      if (
        combinedId.includes("politics2027") ||
        (titleStr.includes("预测卷") &&
          !titleStr.includes("徐涛") &&
          !titleStr.includes("肖秀荣"))
      ) {
        return "politics2027";
      }
      if (combinedId.includes("xutao") || titleStr.includes("徐涛")) {
        return "xutao";
      }
      return "unknown";
    };

    const targetSeries = detectPoliticsSeries(cleanTarget, "", "");
    const recordSeries = detectPoliticsSeries(pExamId, cleanKey, pTitle);

    if (targetSeries !== "unknown" && recordSeries !== targetSeries) {
      return false;
    }

    const matchSet = cleanTarget.match(/set[-_]?0*(\d+)\b/i);
    if (matchSet) {
      const sNum = parseInt(matchSet[1], 10);
      const chineseNums = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
      const cNum = chineseNums[sNum] || "";
      const setRegex = new RegExp(`set[-_]?0*${sNum}(?:[^0-9]|$)`, "i");
      if (
        setRegex.test(pExamId) ||
        setRegex.test(cleanKey) ||
        (cNum &&
          (pTitle.includes(`第${cNum}套`) ||
            pTitle.includes(`（${cNum}）`) ||
            pTitle.includes(`(${cNum})`))) ||
        new RegExp(`第\\s*0*${sNum}\\s*套`).test(pTitle)
      ) {
        return true;
      }
    }
    return false;
  }

  // G. GMAT 23天双轨集训（如 gmat-day-19, english-day-19, gmat-ielts-19-*）
  if (targetCat === "gmat") {
    const matchDay =
      cleanTarget.match(/(?:day|ielts)[-_]?0*(\d+)\b/i) || cleanTarget.match(/0*(\d+)/);
    if (matchDay) {
      const targetDay = parseInt(matchDay[1], 10);
      const dayPatterns = [
        /(?:ielts|day|english-day)[-_]0*(\d+)\b/i,
        /day\s*0*(\d+)\b/i,
        /第\s*0*(\d+)\s*[份天套]/i,
      ];
      for (const pat of dayPatterns) {
        const mId = pExamId.match(pat);
        if (mId && parseInt(mId[1], 10) === targetDay) return true;
        const mKey = cleanKey.match(pat);
        if (mKey && parseInt(mKey[1], 10) === targetDay) return true;
        const mTitle = pTitle.match(pat);
        if (mTitle && parseInt(mTitle[1], 10) === targetDay) return true;
      }
    }
    return false;
  }

  return false;
}

/**
 * 查找经过学科隔离与题号校验的真实已交卷成绩单
 */
export function findVerifiedExamResult(
  examId: string
): { result: ExamResult; resultExamId: string } | null {
  if (typeof window === "undefined" || !examId) return null;

  const targetSubject = classifyExamSubject(examId);
  const cleanId = examId.replace(/^ielts-/, "");
  const candidateKeys = [
    getResultStorageKey(targetSubject, examId),
    getResultStorageKey(targetSubject, cleanId),
    `${KEYS.RESULT_PREFIX}${examId}`,
    `${KEYS.RESULT_PREFIX}ielts-${examId}`,
    `${KEYS.RESULT_PREFIX}${cleanId}`,
    `${KEYS.RESULT_PREFIX}exam-${cleanId}`,
    `${KEYS.RESULT_PREFIX}${cleanId.replace(/^exam-/, "")}`,
  ];

  let bestMatch: { result: ExamResult; resultExamId: string } | null = null;

  const updateBest = (rawRes: ExamResult, idKey: string) => {
    if (!rawRes) return;
    const res = sanitizeAndRepairExamResult(rawRes);
    if (
      !bestMatch ||
      (res.submittedAt || 0) >= (bestMatch.result.submittedAt || 0)
    ) {
      bestMatch = {
        result: res,
        resultExamId: idKey,
      };
    }
  };

  // 1. 精确候选 Key 检查（通过学科防火墙校验，优先记录最新成绩）
  for (const k of candidateKeys) {
    try {
      const raw = localStorage.getItem(k) || sessionStorage.getItem(k);
      if (raw) {
        const parsed: ExamResult = JSON.parse(raw);
        if (doesResultMatchTarget(examId, parsed, k)) {
          updateBest(parsed, stripResultPrefixAndNamespace(k));
        }
      }
    } catch {}
  }

  // 2. 内存缓存检查
  if (memoryResultStore.has(examId) || memoryResultStore.has(cleanId)) {
    const res = memoryResultStore.get(examId) || memoryResultStore.get(cleanId);
    if (res && doesResultMatchTarget(examId, res, res.examId)) {
      updateBest(res, res.examId || examId);
    }
  }

  // 3. 全局扫描 localStorage 中的 paper_result_* 键（若存在多次重考，取最新提交的一份）
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(KEYS.RESULT_PREFIX)) continue;

      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed: ExamResult = JSON.parse(raw);
        if (doesResultMatchTarget(examId, parsed, key)) {
          const candidateId = stripResultPrefixAndNamespace(key);
          updateBest(parsed, candidateId);
        }
      } catch {}
    }
  } catch {}

  return bestMatch;
}

function getCanonicalKaoyanEnglishSectionTitle(num: number): string {
  if (num >= 1 && num <= 20) return "Section I Use of English (考研英语完形填空)";
  if (num >= 21 && num <= 25) return "Section II Reading Comprehension Part A · Text 1";
  if (num >= 26 && num <= 30) return "Section II Reading Comprehension Part A · Text 2";
  if (num >= 31 && num <= 35) return "Section II Reading Comprehension Part A · Text 3";
  if (num >= 36 && num <= 40) return "Section II Reading Comprehension Part A · Text 4";
  return "Section II Part B 新题型专项（客观选择题）";
}

function sanitizeAndRepairExamResult(res: ExamResult): ExamResult {
  if (!res || !Array.isArray(res.questionDetails)) return res;
  let mutated = false;
  let recalculatedByOfficial = Boolean((res as any).recalculatedByOfficialAnswer);

  const isKaoyanEng2012 =
    (res.examId && res.examId.includes("2012") && (res.examId.includes("english") || res.examId.includes("eng-"))) ||
    (typeof res.title === "string" && res.title.includes("2012") && res.title.includes("英语") && !res.title.includes("英语二"));
  const isKaoyanEng =
    isKaoyanEng2012 ||
    ((res.examId?.includes("kaoyan-english-") || (typeof res.title === "string" && res.title.includes("考研英语（一）"))) &&
      !res.examId?.includes("english2"));

  // 1. Deduplicate questionDetails by question.number (preferring answered item)
  const dedupMap = new Map<number, (typeof res.questionDetails)[number]>();
  for (const d of res.questionDetails) {
    const num = d?.question?.number;
    if (!num) continue;
    const prev = dedupMap.get(num);
    if (!prev) {
      dedupMap.set(num, d);
    } else {
      mutated = true;
      const prevHasAns = Boolean(prev.userAnswer && prev.userAnswer !== "未作答");
      const curHasAns = Boolean(d.userAnswer && d.userAnswer !== "未作答");
      if (!prevHasAns && curHasAns) {
        dedupMap.set(num, d);
      }
    }
  }
  const sourceDetails =
    dedupMap.size > 0 && dedupMap.size < res.questionDetails.length
      ? Array.from(dedupMap.values()).sort((a, b) => (a.question?.number || 0) - (b.question?.number || 0))
      : res.questionDetails;

  const partBKeys2012: Record<number, string> = {
    41: "C",
    42: "D",
    43: "A",
    44: "F",
    45: "G",
  };

  const nextDetails = sourceDetails.map((d) => {
    let q = d.question ? { ...d.question } : d.question;
    let nextDetail = { ...d };

    if (q && isKaoyanEng) {
      const canonicalTitle = getCanonicalKaoyanEnglishSectionTitle(q.number);
      if (q.passageTitle !== canonicalTitle) {
        q.passageTitle = canonicalTitle;
        mutated = true;
      }
    }

    if (q && isKaoyanEng2012 && q.number >= 41 && q.number <= 45) {
      // Repair swapped D/G options if old cache had G in D's slot
      if (
        q.options &&
        typeof q.options.D === "string" &&
        typeof q.options.G === "string" &&
        q.options.D.trim().startsWith("The networked computer offers") &&
        q.options.G.trim().startsWith("This is because")
      ) {
        q = {
          ...q,
          options: {
            ...q.options,
            D: q.options.G,
            G: q.options.D,
          },
        };
        mutated = true;
      }
      const targetAns = partBKeys2012[q.number];
      if (targetAns && (q.officialAnswer !== targetAns || nextDetail.effectiveAnswer !== targetAns)) {
        const userAns = (nextDetail.userAnswer || "").trim().toUpperCase();
        const isUnans = !userAns || userAns === "未作答";
        const nowCorrect = !isUnans && res.answerMode !== "practice" && userAns === targetAns;
        const maxPt = nextDetail.maxPoints || q.points || 2;
        q = { ...q, officialAnswer: targetAns };
        nextDetail = {
          ...nextDetail,
          effectiveAnswer: targetAns,
          isCorrect: nowCorrect,
          isUnanswered: isUnans,
          maxPoints: maxPt,
          pointsEarned: nowCorrect ? maxPt : 0,
        };
        mutated = true;
        recalculatedByOfficial = true;
      }
    }

    if (
      q &&
      (q.id === "xutao-set1-q1" ||
        (typeof q.content === "string" && q.content.includes("民心是最大的政治")))
    ) {
      if (nextDetail.effectiveAnswer !== "D" || q.officialAnswer !== "D") {
        mutated = true;
        recalculatedByOfficial = true;
        const userAns = (nextDetail.userAnswer || "").trim().toUpperCase();
        const isUnans = !userAns || userAns === "未作答";
        const nowCorrect = !isUnans && res.answerMode !== "practice" && userAns === "D";
        const maxPt = nextDetail.maxPoints || q.points || 1;
        q = { ...q, officialAnswer: "D" };
        nextDetail = {
          ...nextDetail,
          effectiveAnswer: "D",
          isCorrect: nowCorrect,
          isUnanswered: isUnans,
          maxPoints: maxPt,
          pointsEarned: nowCorrect ? maxPt : 0,
        };
      }
    }

    if (q !== d.question) {
      nextDetail.question = q;
    }
    return nextDetail;
  });

  if (!mutated) return res;

  const newScore = Math.round(nextDetails.reduce((s, d) => s + (d.pointsEarned || 0), 0) * 10) / 10;
  const newTotalScore = Math.round(nextDetails.reduce((s, d) => s + (d.maxPoints || d.question?.points || 1), 0) * 10) / 10;
  const newCorrect = nextDetails.filter((d) => d.isCorrect).length;
  const newUnanswered = nextDetails.filter((d) => d.isUnanswered).length;
  const newAnswered = nextDetails.length - newUnanswered;
  const newWrong = nextDetails.filter((d) => !d.isCorrect && !d.isUnanswered).length;
  const totalQ = nextDetails.length || res.totalQuestions || 1;

  return {
    ...res,
    totalQuestions: totalQ,
    answeredCount: newAnswered,
    correctCount: newCorrect,
    wrongCount: newWrong,
    unansweredCount: newUnanswered,
    score: newScore,
    totalScore: newTotalScore || res.totalScore,
    scoreRate: newTotalScore > 0 ? Math.round((newScore / newTotalScore) * 100) : res.scoreRate,
    accuracyRate: newAnswered > 0 ? Math.round((newCorrect / newAnswered) * 100) : 0,
    questionDetails: nextDetails,
    ...(recalculatedByOfficial ? { recalculatedByOfficialAnswer: true } : {}),
  } as ExamResult;
}

/**
 * 保护用户数据安全：严禁任何自动静默删除用户历史成绩单的行为
 */
export function purgeOrphanedResults(): void {
  // 安全起见，完全停用静默删除逻辑，保障用户作答与成绩单资产永不丢失
  return;
}

export function loadExamResult(id: string): ExamResult | null {
  if (typeof window === "undefined") return null;
  runLegacyStorageMigration();
  purgeOrphanedResults();
  if (memoryResultStore.has(id)) {
    const mem = sanitizeAndRepairExamResult(memoryResultStore.get(id)!);
    memoryResultStore.set(id, mem);
    return mem;
  }
  const subj = classifyExamSubject(id);
  const allNamespaces: ExamSubject[] = Array.from(
    new Set<ExamSubject>([subj, "suda858", "english1", "english2", "ielts", "math", "xutao", "gmat", "custom"])
  );
  const candidateKeys = [
    ...allNamespaces.map((ns) => getResultStorageKey(ns, id)),
    `${KEYS.RESULT_PREFIX}${id}`,
  ];
  for (const ck of candidateKeys) {
    try {
      const raw = localStorage.getItem(ck);
      if (raw) {
        const parsed = sanitizeAndRepairExamResult(JSON.parse(raw));
        if (doesResultMatchTarget(id, parsed, ck)) {
          memoryResultStore.set(id, parsed);
          return parsed;
        }
      }
    } catch (e) {
      console.error("Failed to load exam result from localStorage", e);
    }
    try {
      const raw = sessionStorage.getItem(ck);
      if (raw) {
        const parsed = sanitizeAndRepairExamResult(JSON.parse(raw));
        if (doesResultMatchTarget(id, parsed, ck)) {
          memoryResultStore.set(id, parsed);
          return parsed;
        }
      }
    } catch (e) {
      console.error("Failed to load exam result from sessionStorage", e);
    }
  }
  // 穿透查询经过严格学科校验的成绩单（例如通过 gmat-day-19 或 math2027-set-1 访问）
  const verified = findVerifiedExamResult(id);
  if (verified) {
    return sanitizeAndRepairExamResult(verified.result);
  }
  return null;
}

export interface ExamStatusSummary {
  status: "submitted" | "in_progress" | "unattempted";
  score?: number;
  totalScore?: number;
  accuracyRate?: number;
  scoreRate?: number;
  answeredCount?: number;
  totalQuestions?: number;
  timeSpentSeconds?: number;
  submittedAt?: number;
  label: string;
  resultExamId?: string;
}

/**
 * 查询指定试卷的综合状态（支持跨存储全域穿透查询已交卷、得分、正确率与答题中进度，带严格学科隔离）
 */
export function getExamStatusSummary(examId: string): ExamStatusSummary {
  if (typeof window === "undefined") {
    return { status: "unattempted", label: "未作答" };
  }

  const cleanId = examId.replace(/^ielts-/, "");
  const targetCat = detectSubjectCategory(examId);

  // 1. 查询进行中的活跃考试（paper_exam_*），若正在作答，优先级高于旧的交卷记录
  let activeExamInProgress: ExamStatusSummary | null = null;
  let activeStartTime = 0;
  const activeKeys = [
    `${KEYS.EXAM_PREFIX}${examId}`,
    `${KEYS.EXAM_PREFIX}ielts-${examId}`,
    `${KEYS.EXAM_PREFIX}${cleanId}`,
  ];
  for (const k of activeKeys) {
    try {
      const raw = localStorage.getItem(k);
      if (raw) {
        const parsed: Exam = JSON.parse(raw);
        if (parsed && parsed.status === "in_progress") {
          const recCat = detectSubjectCategory(parsed.id, parsed.title, k);
          if (targetCat === "other" || recCat === targetCat) {
            const answered = Object.keys(parsed.answers || {}).length;
            const total = parsed.questions?.length || 0;
            activeStartTime = parsed.startTime || 0;
            activeExamInProgress = {
              status: "in_progress",
              answeredCount: answered,
              totalQuestions: total,
              label: answered > 0 ? `答题中 (${answered}/${total})` : "答题中",
            };
            break;
          }
        }
      }
    } catch {}
  }

  // 2. 查询经过严格学科校验的真实成绩单（localStorage / sessionStorage / memory）
  const verified = findVerifiedExamResult(examId);
  const submittedAt = verified?.result.submittedAt || 0;

  // 若当前正在作答（新会话开考时刻晚于上次交卷时刻），优先呈现“答题中”
  if (activeExamInProgress && (!verified || activeStartTime >= submittedAt)) {
    return activeExamInProgress;
  }

  if (verified) {
    const parsed = verified.result;
    const score = parsed.score ?? 0;
    const totalScore = parsed.totalScore ?? 100;
    const acc = parsed.accuracyRate ?? parsed.answeredAccuracyRate;
    return {
      status: "submitted",
      score,
      totalScore,
      accuracyRate: acc,
      scoreRate: parsed.scoreRate,
      answeredCount: parsed.answeredCount,
      totalQuestions: parsed.totalQuestions,
      timeSpentSeconds: parsed.timeSpentSeconds,
      submittedAt: parsed.submittedAt,
      label: `已考 ${score}分${acc !== undefined ? ` (${acc}%)` : ""}`,
      resultExamId: verified.resultExamId,
    };
  }

  if (activeExamInProgress) {
    return activeExamInProgress;
  }

  // 4. GMAT 每日单题刷题进度兜底（paper_question_progress）
  if (targetCat === "gmat") {
    const matchDay = cleanId.match(/(?:day|ielts)[-_]?(\d+)/i) || cleanId.match(/(\d+)/);
    if (matchDay) {
      try {
        const targetDay = parseInt(matchDay[1], 10);
        const dNum = targetDay.toString();
        const padNum = dNum.padStart(2, "0");
        const rawProg =
          localStorage.getItem("paper_user_question_progress") ||
          localStorage.getItem("paper_question_progress");
        if (rawProg) {
          const progressMap = JSON.parse(rawProg);
          if (progressMap && typeof progressMap === "object") {
            const prefix1 = `english-day-${dNum}-`;
            const prefix2 = `english-day-${padNum}-`;
            let answered = 0;
            let correct = 0;
            for (const [qid, p] of Object.entries<any>(progressMap)) {
              if (
                (qid.startsWith(prefix1) ||
                  qid.startsWith(prefix2) ||
                  p?.setId === `english-day-${dNum}` ||
                  p?.setId === `english-day-${padNum}`) &&
                p &&
                p.attemptCount > 0
              ) {
                answered++;
                if (p.correctCount > 0 || p.lastResult) correct++;
              }
            }

            if (answered > 0) {
              const totalQ = 8;
              const acc = Math.round((correct / answered) * 100);
              if (answered >= totalQ) {
                return {
                  status: "submitted",
                  score: Math.round((correct / totalQ) * 20 * 10) / 10,
                  totalScore: 20,
                  accuracyRate: acc,
                  answeredCount: answered,
                  totalQuestions: totalQ,
                  label: `已练完 8题 (${acc}%)`,
                  resultExamId: `practice/english/${targetDay}`,
                };
              } else {
                return {
                  status: "in_progress",
                  answeredCount: answered,
                  totalQuestions: totalQ,
                  label: `练题中 (${answered}/8)`,
                  resultExamId: `practice/english/${targetDay}`,
                };
              }
            }
          }
        }
      } catch {}
    }
  }



  // 6. 查询最近考试记录列表（仅当学科严格匹配时参考 in_progress，内置题库绝不盲信无成绩单的 submitted 状态）
  try {
    const raw = localStorage.getItem(KEYS.RECENTS);
    if (raw) {
      const recents: RecentExamItem[] = JSON.parse(raw);
      const found = recents.find((r) => {
        if (!r.id) return false;
        const rCat = detectSubjectCategory(r.id, r.title);
        if (targetCat !== "other" && rCat !== targetCat) return false;
        if (targetCat === "other" && rCat !== "other") return false;
        return r.id === examId || r.id === `ielts-${examId}` || r.id === cleanId;
      });
      if (found) {
        if (found.status === "in_progress") {
          return {
            status: "in_progress",
            totalQuestions: found.questionCount,
            label: "答题中",
          };
        }
        // 对于用户自定义上传的非内置科目试卷，若 recent 中记录了 submitted 则兜底显示
        if (targetCat === "other" && found.status === "submitted") {
          return {
            status: "submitted",
            score: found.score,
            totalQuestions: found.questionCount,
            label: found.score !== undefined ? `已考 ${found.score}分` : "已交卷",
            resultExamId: found.id,
          };
        }
      }
    }
  } catch {}

  return { status: "unattempted", label: "未作答" };
}

function canonicalizeBuiltinExamId(id: string, title?: string): string {
  if (!id) return id;
  if (id === "exam-mw0rratp-4i0a") return "kaoyan-english-2012";
  if (isLegacyIncomplete2012EnglishOne(id, { title })) {
    return "kaoyan-english-2012";
  }
  return id;
}

function getRecentGroupKey(item: RecentExamItem): string {
  const cid = canonicalizeBuiltinExamId(item.id, item.title);
  const subject = item.subject || classifyExamSubject(cid, item.title);
  const canonicalBase = cid.replace(/-retake-.*$/, "");
  // 严格以「科目 + 规范试卷 ID」作为唯一主键；标题仅作展示，彻底消除同标题不同 ID 互吃（H1）
  return `${subject}__${canonicalBase}`;
}

export function runLegacyStorageMigration(): void {
  if (typeof window === "undefined") return;
  const MIGRATION_FLAG = "paper_exam_ns_migrated_v3";
  try {
    if (localStorage.getItem(MIGRATION_FLAG) === "1") return;
    localStorage.removeItem("paper_exam_ns_migrated_v2");
    const allKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k) allKeys.push(k);
    }

    for (const k of allKeys) {
      if (k.startsWith(KEYS.RESULT_PREFIX)) {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        try {
          const parsed: ExamResult = JSON.parse(raw);
          const subj = parsed.subject || classifyExamSubject(parsed.examId, parsed.title, k);
          const src = inferExamSource(parsed.examId || stripResultPrefixAndNamespace(k), parsed.source);

          // 1) 一次性迁移任何旧版 <45 题 2012 英语一快照 -> 规范 45 题 kaoyan-english-2012
          if (isLegacyIncomplete2012EnglishOne(k, parsed)) {
            const canonKey = getResultStorageKey("english1", "kaoyan-english-2012");
            const canonRaw =
              localStorage.getItem(canonKey) ||
              localStorage.getItem(`${KEYS.RESULT_PREFIX}kaoyan-english-2012`);
            if (!canonRaw) {
              const migrated = stripBulkFieldsForBuiltinResult({
                ...parsed,
                examId: "kaoyan-english-2012",
                subject: "english1",
                source: "builtin",
              });
              safeSetLocalStorage(canonKey, JSON.stringify(migrated));
            }
            localStorage.removeItem(k);
            try {
              sessionStorage.removeItem(k);
            } catch {}
            memoryResultStore.delete(parsed.examId);
            continue;
          }

          // 2) 为老成绩单补齐 subject / source，并迁移到 paper_result_<subject>_<id> 命名空间
          const rawId = parsed.examId || stripResultPrefixAndNamespace(k);
          const nsKey = getResultStorageKey(subj, rawId);
          const enriched =
            src === "builtin"
              ? stripBulkFieldsForBuiltinResult({ ...parsed, examId: rawId, subject: subj, source: src })
              : { ...parsed, examId: rawId, subject: subj, source: src };
          if (k !== nsKey && !localStorage.getItem(nsKey)) {
            safeSetLocalStorage(nsKey, JSON.stringify(enriched));
            localStorage.removeItem(k);
          } else if (!parsed.subject || !parsed.source) {
            safeSetLocalStorage(k, JSON.stringify(enriched));
          }
        } catch {}
      } else if (
        k.startsWith(KEYS.EXAM_PREFIX) &&
        k !== KEYS.DRAFT &&
        k !== KEYS.CURRENT_EXAM &&
        k !== KEYS.RECENTS &&
        k !== KEYS.SAVED_OPTIONS &&
        k !== KEYS.REMEMBER_OPTIONS_TOGGLE &&
        k !== "paper_exam_vip_status" &&
        k !== "paper_exam_bg_settings"
      ) {
        const raw = localStorage.getItem(k);
        if (!raw) continue;
        try {
          const parsed: Exam = JSON.parse(raw);
          if (isLegacyIncomplete2012EnglishOne(k, parsed)) {
            localStorage.removeItem(k);
            try {
              sessionStorage.removeItem(k);
            } catch {}
            if (parsed?.id) memoryExamStore.delete(parsed.id);
          }
        } catch {}
      }
    }

    // 3) 迁移并同步 paper_exam_recents：将旧版 2012 快照 ID 转为规范 ID，并用规范成绩单回填真实分数与题数
    try {
      const recRaw = localStorage.getItem(KEYS.RECENTS);
      if (recRaw) {
        const parsedRecents: RecentExamItem[] = JSON.parse(recRaw);
        if (Array.isArray(parsedRecents)) {
          let recChanged = false;
          const nextRecents = parsedRecents.map((item) => {
            if (!item || !item.id) return item;
            let nextId = canonicalizeBuiltinExamId(item.id, item.title);
            if (isLegacyIncomplete2012EnglishOne(item.id, item)) {
              nextId = "kaoyan-english-2012";
            }
            const nextSubj = item.subject || classifyExamSubject(nextId, item.title);
            const nextSrc = inferExamSource(nextId, item.source);
            let nextScore = item.score;
            let nextQCount = item.questionCount;

            if (item.status === "submitted") {
              const canonNsKey = getResultStorageKey(nextSubj, nextId);
              const canonRaw =
                localStorage.getItem(canonNsKey) ||
                localStorage.getItem(`${KEYS.RESULT_PREFIX}${nextId}`);
              if (canonRaw) {
                try {
                  const resObj = sanitizeAndRepairExamResult(JSON.parse(canonRaw));
                  if (resObj.score !== undefined) nextScore = resObj.score;
                  if (resObj.totalQuestions) nextQCount = resObj.totalQuestions;
                } catch {}
              }
            }

            if (
              nextId !== item.id ||
              nextSubj !== item.subject ||
              nextSrc !== item.source ||
              nextScore !== item.score ||
              nextQCount !== item.questionCount
            ) {
              recChanged = true;
            }
            return {
              ...item,
              id: nextId,
              subject: nextSubj,
              source: nextSrc,
              score: nextScore,
              questionCount: nextQCount,
            };
          });
          if (recChanged) {
            safeSetLocalStorage(KEYS.RECENTS, JSON.stringify(nextRecents));
          }
        }
      }
    } catch {}

    // 4) 清除旧版周统计缓存快照，确保下次读取时按迁移后的规范成绩单重新聚合
    try {
      localStorage.removeItem("paper_study_daily_records_v1");
    } catch {}

    localStorage.setItem(MIGRATION_FLAG, "1");
  } catch {}
}

export function getRecentExams(): RecentExamItem[] {
  if (typeof window === "undefined") return [];
  try {
    runLegacyStorageMigration();
    purgeOrphanedResults();
    const raw = localStorage.getItem(KEYS.RECENTS);
    let items: RecentExamItem[] = raw ? JSON.parse(raw) : [];

    // 兜底找回曾因旧版 30 条上限被挤出列表的成绩单与活跃作答记录
    try {
      const knownIds = new Set(items.map((r) => canonicalizeBuiltinExamId(r?.id, r?.title)).filter(Boolean));
      const recovered: RecentExamItem[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k) continue;
        if (k.startsWith(KEYS.RESULT_PREFIX)) {
          const rawRes = localStorage.getItem(k);
          if (!rawRes) continue;
          try {
            const parsed: ExamResult = JSON.parse(rawRes);
            const eid = canonicalizeBuiltinExamId(
              parsed.examId || stripResultPrefixAndNamespace(k),
              parsed.title
            );
            if (!eid || knownIds.has(eid) || isLegacyIncomplete2012EnglishOne(k, parsed)) continue;
            knownIds.add(eid);
            recovered.push({
              id: eid,
              subject: parsed.subject || classifyExamSubject(eid, parsed.title, k),
              source: inferExamSource(eid, parsed.source),
              title: parsed.title || eid,
              questionCount: parsed.totalQuestions || parsed.questionDetails?.length || 0,
              updatedAt: parsed.submittedAt || Date.now(),
              status: "submitted",
              score: parsed.score,
            });
          } catch {}
        } else if (
          k.startsWith(KEYS.EXAM_PREFIX) &&
          k !== KEYS.DRAFT &&
          k !== KEYS.CURRENT_EXAM &&
          k !== KEYS.RECENTS &&
          k !== KEYS.SAVED_OPTIONS &&
          k !== KEYS.REMEMBER_OPTIONS_TOGGLE &&
          k !== "paper_exam_vip_status" &&
          k !== "paper_exam_bg_settings" &&
          k !== "paper_exam_home_tab" &&
          k !== "paper_exam_english_subtab" &&
          k !== "paper_exam_858_cat" &&
          k !== "paper_exam_politics_subtab" &&
          !k.startsWith("paper_exam_ns_migrated")
        ) {
          const rawEx = localStorage.getItem(k);
          if (!rawEx) continue;
          try {
            const parsed: Exam = JSON.parse(rawEx);
            const eid = canonicalizeBuiltinExamId(parsed.id || k.slice(KEYS.EXAM_PREFIX.length), parsed.title);
            if (!eid || knownIds.has(eid) || isLegacyIncomplete2012EnglishOne(k, parsed)) continue;
            const ansCnt = parsed.answers ? Object.keys(parsed.answers).length : 0;
            if (parsed.status === "submitted" || (parsed.status === "in_progress" && ansCnt > 0)) {
              knownIds.add(eid);
              recovered.push({
                id: eid,
                subject: parsed.subject || classifyExamSubject(eid, parsed.title, k),
                source: inferExamSource(eid, parsed.source),
                title: parsed.title || eid,
                questionCount:
                  parsed.questions?.length ||
                  parsed.originalTotalQuestions ||
                  parsed.questionIds?.length ||
                  0,
                updatedAt: parsed.submittedAt || parsed.startTime || Date.now(),
                status: parsed.status,
              });
            }
          } catch {}
        }
      }
      if (recovered.length > 0) {
        items = [...items, ...recovered];
      }
    } catch {}

    // 自动自愈与纠偏：
    // 1) 如果早期版本因跨科目串号把未考的内置试卷误标为 submitted，自动将其还原为 ready 并清除错误分数；
    // 2) 如果列表中的项处于 ready、draft 或 in_progress，但实际上存在真实成绩单，自动提升/恢复为 submitted。
    let mutated = false;
    items = items.map((rawItem) => {
      const canonicalItemId = canonicalizeBuiltinExamId(rawItem.id, rawItem.title);
      const item =
        canonicalItemId !== rawItem.id
          ? { ...rawItem, id: canonicalItemId }
          : rawItem;
      if (canonicalItemId !== rawItem.id) mutated = true;
      const summary = getExamStatusSummary(item.id);

      if (item.status === "submitted") {
        if (
          summary.status === "submitted" &&
          ((summary.score !== undefined && item.score !== summary.score) ||
            (summary.totalQuestions && item.questionCount !== summary.totalQuestions))
        ) {
          mutated = true;
          return {
            ...item,
            score: summary.score !== undefined ? summary.score : item.score,
            questionCount: summary.totalQuestions || item.questionCount,
          };
        }
      } else if (item.status === "ready" || item.status === "draft") {
        // 仅对准备中或草稿状态的项进行自动校准；处于 in_progress 的活跃考试严禁转为 submitted
        if (summary.status === "submitted") {
          mutated = true;
          return {
            ...item,
            id: summary.resultExamId || item.id,
            status: "submitted" as const,
            score: summary.score,
            questionCount: summary.totalQuestions || item.questionCount,
          };
        } else if (summary.status === "in_progress") {
          mutated = true;
          return {
            ...item,
            status: "in_progress" as const,
            questionCount: summary.totalQuestions || item.questionCount,
          };
        }
      }
      return item;
    });
    if (mutated) {
      safeSetLocalStorage(KEYS.RECENTS, JSON.stringify(items));
    }

    // 终极严格去重：相同 ID 或同科目同标题的试卷记录只保留最新且题数/得分完整的一条，绝不在页面多渲染卡片
    const dedupMap = new Map<string, RecentExamItem>();
    const seenIds = new Set<string>();
    const statusRank: Record<string, number> = { submitted: 3, in_progress: 2, ready: 1, draft: 0 };

    for (const item of items) {
      if (!item || !item.id) continue;
      const catTitleKey = getRecentGroupKey(item);
      const prev = dedupMap.get(catTitleKey);

      if (!prev && !seenIds.has(item.id)) {
        dedupMap.set(catTitleKey, item);
        seenIds.add(item.id);
      } else if (prev) {
        const prevRank = statusRank[prev.status] ?? 0;
        const curRank = statusRank[item.status] ?? 0;
        const shouldPreferCur =
          (curRank > prevRank) ||
          (curRank === prevRank && (item.questionCount || 0) > (prev.questionCount || 0)) ||
          (curRank === prevRank && (item.questionCount || 0) === (prev.questionCount || 0) && (item.updatedAt || 0) > (prev.updatedAt || 0));
        if (shouldPreferCur) {
          seenIds.delete(prev.id);
          dedupMap.set(catTitleKey, item);
          seenIds.add(item.id);
        }
      }
    }

    const deduped = Array.from(dedupMap.values());
    if (deduped.length !== items.length) {
      safeSetLocalStorage(KEYS.RECENTS, JSON.stringify(deduped));
    }

    return deduped;
  } catch (e) {
    return [];
  }
}

export function deleteRecentExam(id: string): void {
  if (typeof window === "undefined") return;
  try {
    const existingList = getRecentExams();
    const targetItem = existingList.find((r) => r.id === id);
    const targetSubj = targetItem?.subject || classifyExamSubject(id, targetItem?.title);
    const targetBaseId = canonicalizeBuiltinExamId(id, targetItem?.title).replace(/-retake-.*$/, "");

    const recents = existingList.filter((r) => {
      if (r.id === id) return false;
      const rSubj = r.subject || classifyExamSubject(r.id, r.title);
      if (rSubj !== targetSubj) return true;
      const rBaseId = canonicalizeBuiltinExamId(r.id, r.title).replace(/-retake-.*$/, "");
      return rBaseId !== targetBaseId;
    });
    safeSetLocalStorage(KEYS.RECENTS, JSON.stringify(recents));

    void deleteUploadedExamContent(id);

    const cleanId = id.replace(/^ielts-/, "");
    const keysToDelete = [
      id,
      cleanId,
      `${targetSubj}_${id}`,
      `${targetSubj}_${cleanId}`,
      `ielts-${id}`,
      `ielts-${cleanId}`,
      `exam-${cleanId}`,
      cleanId.replace(/^exam-/, ""),
    ];

    for (const k of keysToDelete) {
      localStorage.removeItem(`${KEYS.EXAM_PREFIX}${k}`);
      localStorage.removeItem(`${KEYS.RESULT_PREFIX}${k}`);
      try {
        sessionStorage.removeItem(`${KEYS.EXAM_PREFIX}${k}`);
        sessionStorage.removeItem(`${KEYS.RESULT_PREFIX}${k}`);
      } catch {}
      memoryResultStore.delete(k);
      memoryExamStore.delete(k);
    }

    // 严密清理：仅清除同科目命名空间下的同源试卷与重考成绩单，绝不按标题误删同标题其他试卷
    const scanAndPurge = (storage: Storage) => {
      const keysToRemove: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (!k) continue;
        if (k.startsWith(KEYS.RESULT_PREFIX)) {
          try {
            const raw = storage.getItem(k);
            if (raw) {
              const parsed: ExamResult = JSON.parse(raw);
              const pSubj = parsed.subject || classifyExamSubject(parsed.examId, parsed.title, k);
              if (pSubj !== targetSubj) continue;
              const matchedByTarget = doesResultMatchTarget(id, parsed, k);
              if (
                parsed.examId === id ||
                parsed.examId === cleanId ||
                parsed.examId === `ielts-${cleanId}` ||
                k === getResultStorageKey(targetSubj, id) ||
                k === `${KEYS.RESULT_PREFIX}${id}` ||
                k === `${KEYS.RESULT_PREFIX}${cleanId}` ||
                matchedByTarget
              ) {
                keysToRemove.push(k);
                if (parsed.examId) memoryResultStore.delete(parsed.examId);
              }
            }
          } catch {}
        } else if (k.startsWith(KEYS.EXAM_PREFIX)) {
          try {
            const raw = storage.getItem(k);
            if (raw) {
              const parsed: Exam = JSON.parse(raw);
              const pSubj = parsed.subject || classifyExamSubject(parsed.id, parsed.title, k);
              if (pSubj !== targetSubj) continue;
              const pBaseId = canonicalizeBuiltinExamId(parsed.id, parsed.title).replace(/-retake-.*$/, "");
              if (parsed.id === id || parsed.id === cleanId || pBaseId === targetBaseId) {
                keysToRemove.push(k);
                if (parsed.id) memoryExamStore.delete(parsed.id);
              }
            }
          } catch {}
        }
      }
      keysToRemove.forEach((k) => {
        if (k.startsWith(KEYS.RESULT_PREFIX)) {
          memoryResultStore.delete(k.slice(KEYS.RESULT_PREFIX.length));
        } else if (k.startsWith(KEYS.EXAM_PREFIX)) {
          memoryExamStore.delete(k.slice(KEYS.EXAM_PREFIX.length));
        }
        storage.removeItem(k);
      });
    };

    scanAndPurge(localStorage);
    try {
      scanAndPurge(sessionStorage);
    } catch {}
    purgeOrphanedResults();

    if (localStorage.getItem(KEYS.CURRENT_EXAM) === id || localStorage.getItem(KEYS.CURRENT_EXAM) === cleanId) {
      localStorage.removeItem(KEYS.CURRENT_EXAM);
    }
    deleteUploadHistoryItem(id);
    deleteUploadHistoryItem(cleanId);
    void deleteExamOnServer(id);
    window.dispatchEvent(new CustomEvent("paper-recent-exams-changed", { detail: { id, deleted: true } }));
  } catch (e) {
    console.error("Failed to delete recent exam", e);
  }
}

export function clearAllRecentExams(): void {
  if (typeof window === "undefined") return;
  try {
    const purgeAllPrefixes = (storage: Storage) => {
      const toRemove: string[] = [];
      for (let i = 0; i < storage.length; i++) {
        const k = storage.key(i);
        if (k && (k.startsWith(KEYS.EXAM_PREFIX) || k.startsWith(KEYS.RESULT_PREFIX))) {
          toRemove.push(k);
        }
      }
      toRemove.forEach((k) => storage.removeItem(k));
    };

    purgeAllPrefixes(localStorage);
    try {
      purgeAllPrefixes(sessionStorage);
    } catch {}

    memoryResultStore.clear();
    memoryExamStore.clear();
    localStorage.removeItem(KEYS.RECENTS);
    localStorage.removeItem(KEYS.CURRENT_EXAM);
    clearUploadHistory();
    void deleteExamOnServer("ALL");
    window.dispatchEvent(new CustomEvent("paper-recent-exams-changed", { detail: { cleared: true } }));
  } catch (e) {
    console.error("Failed to clear all recent exams", e);
  }
}

function updateRecentExam(item: RecentExamItem): void {
  if (typeof window === "undefined") return;
  try {
    const itemSubject = item.subject || classifyExamSubject(item.id, item.title);
    const itemSource = inferExamSource(item.id, item.source);
    const itemBaseId = canonicalizeBuiltinExamId(item.id, item.title).replace(/-retake-.*$/, "");
    const enrichedItem: RecentExamItem = {
      ...item,
      subject: itemSubject,
      source: itemSource,
    };
    const currentRecents = getRecentExams();

    // 关键保护：仅当同科目且同规范 ID 的试卷已交卷时阻止非交卷态覆盖，绝不按标题误伤其他 ID 试卷
    if (enrichedItem.status !== "submitted") {
      const existingSubmitted = currentRecents.find((r) => {
        if (r.status !== "submitted") return false;
        const rSubj = r.subject || classifyExamSubject(r.id, r.title);
        if (rSubj !== itemSubject) return false;
        const rBaseId = canonicalizeBuiltinExamId(r.id, r.title).replace(/-retake-.*$/, "");
        return r.id === enrichedItem.id || rBaseId === itemBaseId;
      });
      if (existingSubmitted) {
        return;
      }
    }

    const recents = currentRecents.filter((r) => {
      if (r.id === enrichedItem.id) return false;
      const rSubj = r.subject || classifyExamSubject(r.id, r.title);
      if (rSubj !== itemSubject) return true;
      const rBaseId = canonicalizeBuiltinExamId(r.id, r.title).replace(/-retake-.*$/, "");
      return rBaseId !== itemBaseId;
    });
    recents.unshift(enrichedItem);
    safeSetLocalStorage(KEYS.RECENTS, JSON.stringify(recents.slice(0, 500)));
    // 派发全局事件通知首页及其他视图同步更新
    window.dispatchEvent(new CustomEvent("paper-recent-exams-changed", { detail: enrichedItem }));
  } catch (e) {
    console.error("Failed to update recent exam item", e);
  }
}

// ----------------------------------------------------
// User Exam Settings Options Memory ("记忆我选项")
// ----------------------------------------------------

export const DEFAULT_USER_EXAM_OPTIONS: UserExamOptions = {
  selectedCountOption: "all",
  customCount: 10,
  selectedDurationOption: 60,
  customDuration: 45,
  allowPrev: true,
  allowMark: true,
  autoSubmit: true,
  shuffleQuestions: false,
  shuffleOptions: false,
  answerMode: "official",
  rememberAnswers: true,
};

export function saveUserExamOptions(options: Partial<UserExamOptions>): void {
  if (typeof window === "undefined") return;
  try {
    const current = loadUserExamOptions() || DEFAULT_USER_EXAM_OPTIONS;
    const updated = { ...current, ...options };
    localStorage.setItem(KEYS.SAVED_OPTIONS, JSON.stringify(updated));
  } catch (e) {
    console.error("Failed to save user exam options", e);
  }
}

export function loadUserExamOptions(): UserExamOptions | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(KEYS.SAVED_OPTIONS);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    console.error("Failed to load user exam options", e);
    return null;
  }
}

export function setRememberOptionsEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEYS.REMEMBER_OPTIONS_TOGGLE, JSON.stringify(enabled));
  } catch (e) {
    console.error("Failed to set remember options enabled", e);
  }
}

export function isRememberOptionsEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = localStorage.getItem(KEYS.REMEMBER_OPTIONS_TOGGLE);
    return raw !== null ? JSON.parse(raw) : true;
  } catch (e) {
    return true;
  }
}

// ----------------------------------------------------
// Upload History Records ("删除上传记录")
// ----------------------------------------------------

export function getUploadHistory(): UploadHistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEYS.UPLOAD_HISTORY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

export function addUploadHistoryItem(item: UploadHistoryItem): void {
  if (typeof window === "undefined") return;
  try {
    const history = getUploadHistory().filter(
      (h) => h.id !== item.id && h.title !== item.title
    );
    history.unshift(item);
    localStorage.setItem(KEYS.UPLOAD_HISTORY, JSON.stringify(history.slice(0, 20)));
  } catch (e) {
    console.error("Failed to add upload history item", e);
  }
}

export function deleteUploadHistoryItem(id: string): void {
  if (typeof window === "undefined") return;
  try {
    const history = getUploadHistory().filter((h) => h.id !== id);
    localStorage.setItem(KEYS.UPLOAD_HISTORY, JSON.stringify(history));
  } catch (e) {
    console.error("Failed to delete upload history item", e);
  }
}

export function clearUploadHistory(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(KEYS.UPLOAD_HISTORY);
  } catch (e) {
    console.error("Failed to clear upload history", e);
  }
}

// ----------------------------------------------------
// Built-in Exam Import to Recents / Exam Store
// ----------------------------------------------------

export function importExamToRecents(examData: {
  id: string;
  title: string;
  questions: Question[];
  answerMode?: "official" | "ai" | "practice";
}): void {
  if (typeof window === "undefined") return;
  try {
    const summary = getExamStatusSummary(examData.id);
    const isSubmitted = summary.status === "submitted";
    const isInProgress = !isSubmitted && summary.status === "in_progress";

    const exam: Exam = {
      id: examData.id,
      title: examData.title,
      originalFileName: examData.title,
      questions: examData.questions,
      duration: 40 * 60,
      answers: {},
      markedQuestions: [],
      currentQuestion: 0,
      status: isSubmitted ? "submitted" : isInProgress ? "in_progress" : "ready",
      answerMode: examData.answerMode || "official",
    };
    memoryExamStore.set(exam.id, exam);
    
    // Only set blank exam if no active/submitted exam is in localStorage
    const existingRaw = localStorage.getItem(`${KEYS.EXAM_PREFIX}${exam.id}`);
    if (!existingRaw) {
      safeSetLocalStorage(`${KEYS.EXAM_PREFIX}${exam.id}`, JSON.stringify(exam));
    }

    updateRecentExam({
      id: exam.id,
      title: exam.title,
      questionCount: exam.questions.length,
      updatedAt: Date.now(),
      status: isSubmitted ? "submitted" : isInProgress ? "in_progress" : "ready",
      score: isSubmitted ? summary.score : undefined,
      fileName: exam.originalFileName,
    });
  } catch (e) {
    console.error("Failed to import exam to recents", e);
  }
}

export function importBatchExamsToRecents(
  examsData: Array<{ id: string; title: string; questions: Question[] }>
): void {
  if (typeof window === "undefined") return;
  try {
    const currentRecents = getRecentExams();
    const existingMap = new Map<string, RecentExamItem>();
    for (const r of currentRecents) {
      existingMap.set(r.id, r);
    }

    const merged: RecentExamItem[] = [];

    for (const item of examsData) {
      const summary = getExamStatusSummary(item.id);
      const existing = existingMap.get(item.id);

      const isSubmitted = existing?.status === "submitted" || summary.status === "submitted";
      const isInProgress = !isSubmitted && (existing?.status === "in_progress" || summary.status === "in_progress");

      if (isSubmitted) {
        merged.push({
          id: item.id,
          title: item.title,
          questionCount: item.questions.length,
          updatedAt: existing?.updatedAt || Date.now(),
          status: "submitted",
          score: existing?.score ?? summary.score,
          fileName: item.title,
        });
      } else if (isInProgress) {
        merged.push({
          id: item.id,
          title: item.title,
          questionCount: item.questions.length,
          updatedAt: existing?.updatedAt || Date.now(),
          status: "in_progress",
          fileName: item.title,
        });
      } else {
        merged.push({
          id: item.id,
          title: item.title,
          questionCount: item.questions.length,
          updatedAt: Date.now(),
          status: "ready",
          fileName: item.title,
        });

        // 仅在本地尚无试卷副本时写入待开考模板，避免冲刷作答记录
        try {
          const raw = localStorage.getItem(`${KEYS.EXAM_PREFIX}${item.id}`);
          if (!raw) {
            const exam: Exam = {
              id: item.id,
              title: item.title,
              originalFileName: item.title,
              questions: item.questions,
              duration: 40 * 60,
              answers: {},
              markedQuestions: [],
              currentQuestion: 0,
              status: "ready",
              answerMode: "official",
            };
            memoryExamStore.set(item.id, exam);
            safeSetLocalStorage(`${KEYS.EXAM_PREFIX}${exam.id}`, JSON.stringify(exam));
          }
        } catch {}
      }

      existingMap.delete(item.id);
    }

    // 保留用户上传或作答的其他试卷（如苏大858、自定义上传卷等）
    for (const remaining of existingMap.values()) {
      merged.push(remaining);
    }

    safeSetLocalStorage(KEYS.RECENTS, JSON.stringify(merged.slice(0, 500)));
  } catch (e) {
    console.error("Failed to import batch exams", e);
  }
}


