import { Exam, ExamResult } from "../types/exam";
import { Question } from "../types/question";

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

export function isQuotaExceededError(err: any): boolean {
  return (
    err &&
    (err.code === 22 ||
      err.code === 1014 ||
      err.name === "QuotaExceededError" ||
      err.name === "NS_ERROR_DOM_QUOTA_REACHED")
  );
}

export function pruneStorageToFreeSpace(): void {
  if (typeof window === "undefined") return;
  try {
    const keysToRemove: string[] = [];
    const currentExamId = localStorage.getItem(KEYS.CURRENT_EXAM);

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;

      if (key.startsWith(KEYS.EXAM_PREFIX)) {
        const id = key.replace(KEYS.EXAM_PREFIX, "");
        if (id !== currentExamId) {
          try {
            const raw = localStorage.getItem(key);
            if (raw) {
              const exam = JSON.parse(raw);
              if (exam.status === "submitted") {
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
    }

    // Prune upload history if needed
    const historyRaw = localStorage.getItem(KEYS.UPLOAD_HISTORY);
    if (historyRaw) {
      try {
        const history = JSON.parse(historyRaw);
        if (Array.isArray(history) && history.length > 5) {
          localStorage.setItem(KEYS.UPLOAD_HISTORY, JSON.stringify(history.slice(0, 5)));
        }
      } catch {}
    }
  } catch (e) {
    console.warn("Storage prune failed", e);
  }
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

export function saveActiveExam(exam: Exam): void {
  if (typeof window === "undefined") return;
  memoryExamStore.set(exam.id, exam);
  try {
    const serialized = JSON.stringify(exam);
    try {
      sessionStorage.setItem(`${KEYS.EXAM_PREFIX}${exam.id}`, serialized);
      sessionStorage.setItem(KEYS.CURRENT_EXAM, exam.id);
    } catch {}
    safeSetLocalStorage(`${KEYS.EXAM_PREFIX}${exam.id}`, serialized);
    safeSetLocalStorage(KEYS.CURRENT_EXAM, exam.id);

    updateRecentExam({
      id: exam.id,
      title: exam.title,
      questionCount: exam.questions ? exam.questions.length : 0,
      updatedAt: Date.now(),
      status: exam.status,
      fileName: exam.originalFileName,
    });
  } catch (e) {
    console.error("Failed to save active exam", e);
  }
}

export function loadExam(id: string): Exam | null {
  if (typeof window === "undefined") return null;
  if (memoryExamStore.has(id)) {
    return memoryExamStore.get(id)!;
  }
  try {
    const raw = localStorage.getItem(`${KEYS.EXAM_PREFIX}${id}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      memoryExamStore.set(id, parsed);
      return parsed;
    }
  } catch (e) {
    console.error("Failed to load exam from localStorage", e);
  }
  try {
    const raw = sessionStorage.getItem(`${KEYS.EXAM_PREFIX}${id}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      memoryExamStore.set(id, parsed);
      return parsed;
    }
  } catch (e) {
    console.error("Failed to load exam from sessionStorage", e);
  }
  return null;
}

export function saveExamResult(result: ExamResult): void {
  if (typeof window === "undefined") return;
  memoryResultStore.set(result.examId, result);
  try {
    const serialized = JSON.stringify(result);
    try {
      sessionStorage.setItem(`${KEYS.RESULT_PREFIX}${result.examId}`, serialized);
    } catch {}
    safeSetLocalStorage(`${KEYS.RESULT_PREFIX}${result.examId}`, serialized);

    updateRecentExam({
      id: result.examId,
      title: result.title,
      questionCount: result.totalQuestions,
      updatedAt: Date.now(),
      status: "submitted",
      score: result.score,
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
      const { recordExamSubmission } = require("./studyTracker");
      recordExamSubmission(result);
    } catch (err) {
      console.error("Failed to sync to studyTracker", err);
    }
  } catch (e) {
    console.error("Failed to save exam result", e);
  }
}

export function loadExamResult(id: string): ExamResult | null {
  if (typeof window === "undefined") return null;
  if (memoryResultStore.has(id)) {
    return memoryResultStore.get(id)!;
  }
  try {
    const raw = localStorage.getItem(`${KEYS.RESULT_PREFIX}${id}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      memoryResultStore.set(id, parsed);
      return parsed;
    }
  } catch (e) {
    console.error("Failed to load exam result from localStorage", e);
  }
  try {
    const raw = sessionStorage.getItem(`${KEYS.RESULT_PREFIX}${id}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      memoryResultStore.set(id, parsed);
      return parsed;
    }
  } catch (e) {
    console.error("Failed to load exam result from sessionStorage", e);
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
}

/**
 * 查询指定试卷的综合状态（支持跨存储穿透查询已交卷、得分、正确率与答题中进度）
 */
export function getExamStatusSummary(examId: string): ExamStatusSummary {
  if (typeof window === "undefined") {
    return { status: "unattempted", label: "未作答" };
  }

  // 1. 查询已交卷成绩单（localStorage 与 sessionStorage）
  const candidateKeys = [
    `${KEYS.RESULT_PREFIX}${examId}`,
    `${KEYS.RESULT_PREFIX}ielts-${examId}`,
    `${KEYS.RESULT_PREFIX}${examId.replace(/^ielts-/, "")}`,
  ];

  for (const k of candidateKeys) {
    try {
      const raw = localStorage.getItem(k) || sessionStorage.getItem(k);
      if (raw) {
        const parsed: ExamResult = JSON.parse(raw);
        if (parsed && (parsed.score !== undefined || parsed.questionDetails?.length)) {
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
            submittedAt: parsed.timeSpentSeconds,
            label: `已考 ${score}分${acc !== undefined ? ` (${acc}%)` : ""}`,
          };
        }
      }
    } catch {}
  }

  // 2. 查询最近考试记录
  try {
    const recents = getRecentExams();
    const cleanId = examId.replace(/^ielts-/, "");
    const found = recents.find(
      (r) =>
        r.id === examId ||
        r.id === `ielts-${examId}` ||
        r.id === cleanId ||
        r.id.endsWith(cleanId)
    );
    if (found) {
      if (found.status === "submitted") {
        return {
          status: "submitted",
          score: found.score,
          totalQuestions: found.questionCount,
          label: found.score !== undefined ? `已考 ${found.score}分` : "已交卷",
        };
      }
      if (found.status === "in_progress") {
        return {
          status: "in_progress",
          totalQuestions: found.questionCount,
          label: "答题中",
        };
      }
    }
  } catch {}

  // 3. 查询进行中的活跃考试
  const activeKeys = [
    `${KEYS.EXAM_PREFIX}${examId}`,
    `${KEYS.EXAM_PREFIX}ielts-${examId}`,
    `${KEYS.EXAM_PREFIX}${examId.replace(/^ielts-/, "")}`,
  ];
  for (const k of activeKeys) {
    try {
      const raw = localStorage.getItem(k);
      if (raw) {
        const parsed: Exam = JSON.parse(raw);
        if (parsed && parsed.status === "in_progress") {
          const answered = Object.keys(parsed.answers || {}).length;
          const total = parsed.questions?.length || 0;
          return {
            status: "in_progress",
            answeredCount: answered,
            totalQuestions: total,
            label: answered > 0 ? `答题中 (${answered}/${total})` : "答题中",
          };
        }
      }
    } catch {}
  }

  return { status: "unattempted", label: "未作答" };
}

export function getRecentExams(): RecentExamItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEYS.RECENTS);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

export function deleteRecentExam(id: string): void {
  if (typeof window === "undefined") return;
  try {
    const recents = getRecentExams().filter((r) => r.id !== id);
    localStorage.setItem(KEYS.RECENTS, JSON.stringify(recents));
    localStorage.removeItem(`${KEYS.EXAM_PREFIX}${id}`);
    localStorage.removeItem(`${KEYS.RESULT_PREFIX}${id}`);
    if (localStorage.getItem(KEYS.CURRENT_EXAM) === id) {
      localStorage.removeItem(KEYS.CURRENT_EXAM);
    }
    deleteUploadHistoryItem(id);
  } catch (e) {
    console.error("Failed to delete recent exam", e);
  }
}

export function clearAllRecentExams(): void {
  if (typeof window === "undefined") return;
  try {
    const recents = getRecentExams();
    for (const r of recents) {
      localStorage.removeItem(`${KEYS.EXAM_PREFIX}${r.id}`);
      localStorage.removeItem(`${KEYS.RESULT_PREFIX}${r.id}`);
    }
    localStorage.removeItem(KEYS.RECENTS);
    localStorage.removeItem(KEYS.CURRENT_EXAM);
    clearUploadHistory();
  } catch (e) {
    console.error("Failed to clear all recent exams", e);
  }
}

function updateRecentExam(item: RecentExamItem): void {
  if (typeof window === "undefined") return;
  try {
    const recents = getRecentExams().filter((r) => r.id !== item.id);
    recents.unshift(item);
    safeSetLocalStorage(KEYS.RECENTS, JSON.stringify(recents.slice(0, 30)));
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
    const exam: Exam = {
      id: examData.id,
      title: examData.title,
      originalFileName: examData.title,
      questions: examData.questions,
      duration: 40 * 60,
      answers: {},
      markedQuestions: [],
      currentQuestion: 0,
      status: "ready",
      answerMode: examData.answerMode || "official",
    };
    memoryExamStore.set(exam.id, exam);
    safeSetLocalStorage(`${KEYS.EXAM_PREFIX}${exam.id}`, JSON.stringify(exam));
    updateRecentExam({
      id: exam.id,
      title: exam.title,
      questionCount: exam.questions.length,
      updatedAt: Date.now(),
      status: "ready",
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
    // 1. Process each exam individually so failures never abort remaining items
    for (const item of examsData) {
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
      // Keep in memory store
      memoryExamStore.set(item.id, exam);
      // Attempt to save to localStorage safely
      try {
        safeSetLocalStorage(`${KEYS.EXAM_PREFIX}${exam.id}`, JSON.stringify(exam));
      } catch {}
    }

    // 2. Always persist the full list of recents (e.g. 2012~2026 all 15 years)
    const currentRecents = getRecentExams();
    const newItems: RecentExamItem[] = examsData.map((item) => ({
      id: item.id,
      title: item.title,
      questionCount: item.questions.length,
      updatedAt: Date.now(),
      status: "ready",
      fileName: item.title,
    }));
    const merged = [
      ...newItems,
      ...currentRecents.filter((r) => !examsData.some((n) => n.id === r.id)),
    ];
    safeSetLocalStorage(KEYS.RECENTS, JSON.stringify(merged.slice(0, 30)));
  } catch (e) {
    console.error("Failed to import batch exams", e);
  }
}


