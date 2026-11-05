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
  resultExamId?: string;
}

/**
 * 查询指定试卷的综合状态（支持跨存储全域穿透查询已交卷、得分、正确率与答题中进度）
 */
export function getExamStatusSummary(examId: string): ExamStatusSummary {
  if (typeof window === "undefined") {
    return { status: "unattempted", label: "未作答" };
  }

  const cleanId = examId.replace(/^ielts-/, "");

  // 1. 精确与常见衍生 Key 查询已交卷成绩单（localStorage 与 sessionStorage）
  const candidateKeys = [
    `${KEYS.RESULT_PREFIX}${examId}`,
    `${KEYS.RESULT_PREFIX}ielts-${examId}`,
    `${KEYS.RESULT_PREFIX}${cleanId}`,
    `${KEYS.RESULT_PREFIX}exam-${cleanId}`,
    `${KEYS.RESULT_PREFIX}${cleanId.replace(/^exam-/, "")}`,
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
            submittedAt: parsed.submittedAt,
            label: `已考 ${score}分${acc !== undefined ? ` (${acc}%)` : ""}`,
            resultExamId: parsed.examId || k.replace(KEYS.RESULT_PREFIX, ""),
          };
        }
      }
    } catch {}
  }

  // 2. 内存结果缓存查询
  if (memoryResultStore.has(examId) || memoryResultStore.has(cleanId)) {
    const res = memoryResultStore.get(examId) || memoryResultStore.get(cleanId);
    if (res) {
      const score = res.score ?? 0;
      const acc = res.accuracyRate ?? res.answeredAccuracyRate;
      return {
        status: "submitted",
        score,
        totalScore: res.totalScore ?? 100,
        accuracyRate: acc,
        scoreRate: res.scoreRate,
        answeredCount: res.answeredCount,
        totalQuestions: res.totalQuestions,
        timeSpentSeconds: res.timeSpentSeconds,
        submittedAt: res.submittedAt,
        label: `已考 ${score}分${acc !== undefined ? ` (${acc}%)` : ""}`,
        resultExamId: res.examId,
      };
    }
  }

  // 3. 全局扫描 localStorage 中的 paper_result_* 键
  // 兼容用户曾以随机 ID、雅思前缀或不同名称提交过的该套试卷
  try {
    const yearMatch = examId.match(/(\d{4})/);
    const year = yearMatch ? yearMatch[1] : null;

    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(KEYS.RESULT_PREFIX)) continue;

      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const parsed: ExamResult = JSON.parse(raw);
        if (!parsed) continue;

        const pExamId = (parsed.examId || "").toLowerCase();
        const pTitle = (parsed.title || "").toLowerCase();
        const targetClean = cleanId.toLowerCase();

        let isMatch = false;

        // 严格区分考研英语一与考研英语二，防止跨科目串号覆盖
        const isTargetE2 =
          targetClean.includes("english2") ||
          targetClean.includes("英语二") ||
          targetClean.includes("英二") ||
          /(?:^|[^a-z0-9])english[-_]2(?:[^0-9]|$)/i.test(targetClean);
        const isTargetE1 =
          !isTargetE2 &&
          (targetClean.includes("kaoyan-english") ||
            targetClean.includes("english1") ||
            targetClean.includes("英语一") ||
            targetClean.includes("英一"));

        const isRecordE2 =
          pExamId.includes("english2") ||
          pTitle.includes("英语二") ||
          pTitle.includes("英二") ||
          key.includes("english2") ||
          /(?:^|[^a-z0-9])english[-_]2(?:[^0-9]|$)/i.test(pExamId);
        const isRecordE1 =
          !isRecordE2 &&
          (pExamId.includes("kaoyan-english") ||
            pExamId.includes("english1") ||
            pTitle.includes("英语一") ||
            pTitle.includes("英一") ||
            pTitle.includes("英语（一）") ||
            pTitle.includes("英语(一)") ||
            key.includes("kaoyan-english"));

        // A. ID 精确匹配（严禁英语一与英语二混淆）
        if (isTargetE1 && isRecordE2) {
          // 绝对不能匹配
        } else if (isTargetE2 && isRecordE1) {
          // 绝对不能匹配
        } else if (
          (pExamId && (pExamId === targetClean || pExamId === `ielts-${targetClean}` || targetClean === pExamId.replace(/^ielts-/, ""))) ||
          key.toLowerCase() === `${KEYS.RESULT_PREFIX}${targetClean}`.toLowerCase() ||
          key.toLowerCase() === `${KEYS.RESULT_PREFIX}ielts-${targetClean}`.toLowerCase()
        ) {
          isMatch = true;
        }

        // B. 考研英语历年真题（如 kaoyan-english-2012）与英语二互刷（english2-*）
        if (!isMatch && year && (targetClean.includes("english") || isTargetE1 || isTargetE2)) {
          if (isTargetE1 && !isRecordE2) {
            // 英语一：年份严格匹配，且不能是纯完型/纯阅读等外来专项
            const isRecordSpecialModule =
              (pExamId.includes("cloze") || pExamId.includes("reading")) &&
              !pExamId.includes("kaoyan-english");
            if (
              !isRecordSpecialModule &&
              (pExamId.includes(year) || pTitle.includes(year) || key.includes(year)) &&
              (pTitle.includes("英语") || pExamId.includes("english") || key.includes("english"))
            ) {
              isMatch = true;
            }
          } else if (isTargetE2 && isRecordE2) {
            // 英语二：年份匹配且题型模块严格一致（完形 vs 阅读 vs 全卷）
            const targetIsCloze = targetClean.includes("cloze");
            const targetIsReading = targetClean.includes("reading");
            const targetIsFull = targetClean.includes("full");

            const recordIsCloze =
              pExamId.includes("cloze") || pTitle.includes("完型") || pTitle.includes("完形");
            const recordIsReading =
              (pExamId.includes("reading") || pTitle.includes("阅读")) &&
              !pTitle.includes("综合") &&
              !pTitle.includes("套卷");
            const recordIsFull =
              pExamId.includes("full") || pTitle.includes("综合") || pTitle.includes("套卷");

            let moduleMatch = false;
            if (targetIsCloze && recordIsCloze) moduleMatch = true;
            else if (targetIsReading && recordIsReading) moduleMatch = true;
            else if (targetIsFull && recordIsFull) moduleMatch = true;
            else if (!targetIsCloze && !targetIsReading && !targetIsFull) moduleMatch = true;

            if (
              moduleMatch &&
              (pExamId.includes(year) || pTitle.includes(year) || key.includes(year))
            ) {
              isMatch = true;
            }
          }
        }

        // C. 苏州大学858材料学（预测卷与真题）
        if (!isMatch && targetClean.includes("suda858")) {
          if (targetClean.includes("sprint-")) {
            const sprintNum = targetClean.split("sprint-")[1];
            const chineseNum = ["", "一", "二", "三", "四", "五", "六"][parseInt(sprintNum, 10)] || "";
            if (
              pExamId.includes(`sprint-${sprintNum}`) ||
              key.includes(`sprint-${sprintNum}`) ||
              (pTitle.includes("冲刺") && (pTitle.includes(chineseNum) || pTitle.includes(sprintNum)))
            ) {
              isMatch = true;
            }
          } else if (targetClean.includes("real-")) {
            const realYear = targetClean.split("real-")[1];
            if (pExamId.includes(realYear) || pTitle.includes(realYear) || key.includes(realYear)) {
              isMatch = true;
            }
          } else if (targetClean.includes("mock-depth") && (pExamId.includes("mock-depth") || pTitle.includes("深度"))) {
            isMatch = true;
          } else if (targetClean.includes("mock-2027") && (pExamId.includes("mock-2027") || pTitle.includes("四大源头"))) {
            isMatch = true;
          }
        }

        // D. 考研数学模拟题（如 math2027-set-1）
        if (!isMatch && targetClean.includes("math")) {
          const matchSet = targetClean.match(/set-(\d+)/);
          if (matchSet) {
            const sNum = matchSet[1];
            if (
              pExamId.includes(`set-${sNum}`) ||
              key.includes(`set-${sNum}`) ||
              pTitle.includes(`第 ${sNum} 套`) ||
              pTitle.includes(`第${sNum}套`) ||
              pTitle.includes(`SET-${sNum.padStart(2, "0")}`)
            ) {
              isMatch = true;
            }
          }
        }

        // E. 徐涛政治模拟题（如 xutao-set-1）
        if (!isMatch && targetClean.includes("xutao")) {
          const matchSet = targetClean.match(/set-(\d+)/);
          if (matchSet) {
            const sNum = matchSet[1];
            const chineseNums = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
            const cNum = chineseNums[parseInt(sNum, 10)] || "";
            if (
              pExamId.includes(`set-${sNum}`) ||
              key.includes(`set-${sNum}`) ||
              (pTitle.includes("徐涛") && (pTitle.includes(`第${cNum}套`) || pTitle.includes(`第 ${sNum} 套`) || pTitle.includes(`第${sNum}套`)))
            ) {
              isMatch = true;
            }
          }
        }

        // F. GMAT 双轨训练（如 gmat-day-1, gmat-day-19, english-day-19, gmat-ielts-19-*）
        if (!isMatch && (targetClean.includes("gmat") || targetClean.includes("english-day"))) {
          const matchDay = targetClean.match(/(?:day|ielts)[-_]?(\d+)/i) || targetClean.match(/(\d+)/);
          if (matchDay) {
            const targetDay = parseInt(matchDay[1], 10);
            const dNum = targetDay.toString();
            const padNum = dNum.padStart(2, "0");

            const isGmatRecord =
              pExamId.includes("gmat") ||
              pExamId.includes("english-day") ||
              pTitle.includes("gmat") ||
              pTitle.includes("双轨") ||
              key.includes("gmat") ||
              key.includes("english-day");

            if (isGmatRecord) {
              const dayPatterns = [
                /(?:ielts|day|english-day)[-_]0*(\d+)\b/i,
                /day\s*0*(\d+)\b/i,
                /第\s*0*(\d+)\s*[份天套]/i,
              ];

              for (const pat of dayPatterns) {
                const mId = pExamId.match(pat);
                if (mId && parseInt(mId[1], 10) === targetDay) {
                  isMatch = true;
                  break;
                }
                const mKey = key.toLowerCase().match(pat);
                if (mKey && parseInt(mKey[1], 10) === targetDay) {
                  isMatch = true;
                  break;
                }
                const mTitle = pTitle.match(pat);
                if (mTitle && parseInt(mTitle[1], 10) === targetDay) {
                  isMatch = true;
                  break;
                }
              }
            }
          }
        }

        if (isMatch && (parsed.score !== undefined || parsed.questionDetails?.length)) {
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
            resultExamId: parsed.examId || key.replace(KEYS.RESULT_PREFIX, ""),
          };
        }
      } catch {}
    }
  } catch {}

  // 4. 查询最近考试记录列表
  try {
    const raw = localStorage.getItem(KEYS.RECENTS);
    if (raw) {
      const recents: RecentExamItem[] = JSON.parse(raw);
      const found = recents.find((r) => {
        if (!r.id) return false;
        if (r.id === examId || r.id === `ielts-${examId}` || r.id === cleanId) return true;
        // 严格区分英语一与英语二，严禁相互串染
        if (
          cleanId.includes("kaoyan-english") &&
          (r.id.includes("english2") || r.title?.includes("英语二") || r.title?.includes("英二"))
        ) {
          return false;
        }
        if (
          cleanId.includes("english2") &&
          (r.id.includes("kaoyan-english") || r.title?.includes("英语一") || r.title?.includes("英一"))
        ) {
          return false;
        }
        // GMAT 智能穿透匹配（兼容 gmat-day-19 与 gmat-ielts-19-xxx, english-day-19 等）
        if (cleanId.includes("gmat") || cleanId.includes("english-day")) {
          const matchTarget = cleanId.match(/(?:day|ielts)[-_]?(\d+)/i) || cleanId.match(/(\d+)/);
          if (matchTarget) {
            const tDay = parseInt(matchTarget[1], 10);
            const rIdLower = (r.id || "").toLowerCase();
            const rTitleLower = (r.title || "").toLowerCase();
            const isGmat =
              rIdLower.includes("gmat") ||
              rIdLower.includes("english-day") ||
              rTitleLower.includes("gmat") ||
              rTitleLower.includes("双轨");
            if (isGmat) {
              const matchRec =
                rIdLower.match(/(?:day|ielts)[-_]?(\d+)/i) ||
                rTitleLower.match(/day\s*(\d+)/i) ||
                rTitleLower.match(/第\s*(\d+)\s*[份天]/);
              if (matchRec && parseInt(matchRec[1], 10) === tDay) {
                return true;
              }
            }
          }
        }

        return r.id.endsWith(cleanId);
      });
      if (found) {
        if (found.status === "submitted") {
          return {
            status: "submitted",
            score: found.score,
            totalQuestions: found.questionCount,
            label: found.score !== undefined ? `已考 ${found.score}分` : "已交卷",
            resultExamId: found.id,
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
    }
  } catch {}

  // 5. 查询进行中的活跃考试（paper_exam_*）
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

  // 6. GMAT 每日单题刷题进度兜底（paper_question_progress）
  if (cleanId.includes("gmat") || cleanId.includes("english-day")) {
    const matchDay = cleanId.match(/(?:day|ielts)[-_]?(\d+)/i) || cleanId.match(/(\d+)/);
    if (matchDay) {
      try {
        const targetDay = parseInt(matchDay[1], 10);
        const dNum = targetDay.toString();
        const padNum = dNum.padStart(2, "0");
        const rawProg = localStorage.getItem("paper_question_progress");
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

  return { status: "unattempted", label: "未作答" };
}

export function getRecentExams(): RecentExamItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEYS.RECENTS);
    let items: RecentExamItem[] = raw ? JSON.parse(raw) : [];
    // 自动自愈与纠偏：如果列表中的项处于 ready 或 draft，但实际上用户曾提交过成绩单，自动提升为 submitted
    let mutated = false;
    items = items.map((item) => {
      if (item.status === "ready" || item.status === "draft") {
        const summary = getExamStatusSummary(item.id);
        if (summary.status === "submitted") {
          mutated = true;
          return {
            ...item,
            status: "submitted" as const,
            score: summary.score,
          };
        } else if (summary.status === "in_progress") {
          mutated = true;
          return {
            ...item,
            status: "in_progress" as const,
          };
        }
      }
      return item;
    });
    if (mutated) {
      safeSetLocalStorage(KEYS.RECENTS, JSON.stringify(items));
    }
    return items;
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

    safeSetLocalStorage(KEYS.RECENTS, JSON.stringify(merged.slice(0, 50)));
  } catch (e) {
    console.error("Failed to import batch exams", e);
  }
}


