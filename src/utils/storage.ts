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

export function saveDraftExam(exam: Partial<Exam>): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEYS.DRAFT, JSON.stringify(exam));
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
  try {
    localStorage.removeItem(KEYS.DRAFT);
  } catch (e) {
    console.error("Failed to delete draft exam", e);
  }
}

export function loadDraftExam(): Partial<Exam> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(KEYS.DRAFT);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    console.error("Failed to load draft exam", e);
    return null;
  }
}

export function saveActiveExam(exam: Exam): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`${KEYS.EXAM_PREFIX}${exam.id}`, JSON.stringify(exam));
    localStorage.setItem(KEYS.CURRENT_EXAM, exam.id);
    updateRecentExam({
      id: exam.id,
      title: exam.title,
      questionCount: exam.questions.length,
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
  try {
    const raw = localStorage.getItem(`${KEYS.EXAM_PREFIX}${id}`);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    console.error("Failed to load exam", e);
    return null;
  }
}

export function saveExamResult(result: ExamResult): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`${KEYS.RESULT_PREFIX}${result.examId}`, JSON.stringify(result));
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
  } catch (e) {
    console.error("Failed to save exam result", e);
  }
}

export function loadExamResult(id: string): ExamResult | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(`${KEYS.RESULT_PREFIX}${id}`);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    console.error("Failed to load exam result", e);
    return null;
  }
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
    localStorage.setItem(KEYS.RECENTS, JSON.stringify(recents.slice(0, 15)));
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
    localStorage.setItem(`${KEYS.EXAM_PREFIX}${exam.id}`, JSON.stringify(exam));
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
      localStorage.setItem(`${KEYS.EXAM_PREFIX}${exam.id}`, JSON.stringify(exam));
    }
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
    localStorage.setItem(KEYS.RECENTS, JSON.stringify(merged.slice(0, 30)));
  } catch (e) {
    console.error("Failed to import batch exams", e);
  }
}

