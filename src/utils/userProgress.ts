/**
 * 用户全局做题记录与智能题目推荐引擎
 * 支持：考研数学、考研英语（23天双轨）、858材料学、考研政治
 * 核心机制：
 * 1. 错题强化掌握机制：连续答对3次（consecutiveCorrect >= 3）才判定为 MASTERED 并移出待强化错题库
 * 2. 优先级随机选题算法：Priority 1 (未做) -> Priority 2 (错题且连续正确<3) -> Priority 3 (已掌握/普通)
 * 3. 避免连续刷到近期题目 (recentQuestionIds)
 */

import { Question } from "@/types/question";
import { getMistakeBank } from "./mistakeBank";
import { safeSetLocalStorage } from "./storage";
import {
  FULL_MISTAKES_IDB_KEY,
  pushMistakeActionToServer,
  pushProgressToServer,
  setMemoryFullMistakes,
  slimMistakesListForLocalStorage,
} from "./serverRecords";
import { setIdbCache } from "./examIndexedDb";

export type QuestionStatus = "UNATTEMPTED" | "CORRECT" | "WRONG" | "MASTERED";

export interface UserQuestionProgress {
  userId: string;
  questionId: string;
  subject: string; // "考研数学" | "考研英语" | "858材料学" | "考研政治" | string
  setId: string;   // e.g. "math2027-set-01", "english-day-01"
  attemptCount: number;
  correctCount: number;
  wrongCount: number;
  lastAnswer: string;
  lastResult: boolean;
  lastAttemptAt: number;
  status: QuestionStatus;
  consecutiveCorrect: number; // 连续正确次数（核心指标）
}

const STORAGE_KEY_PROGRESS = "paper_user_question_progress";
const STORAGE_KEY_RECENT = "paper_user_recent_questions";
const DEFAULT_USER_ID = "default_user";

/**
 * 获取所有题目的进度字典
 */
export function getAllQuestionProgress(): Record<string, UserQuestionProgress> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PROGRESS);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch (e) {
    console.error("Failed to load user question progress", e);
    return {};
  }
}

/**
 * 保存进度字典
 */
function saveAllQuestionProgress(data: Record<string, UserQuestionProgress>): void {
  if (typeof window === "undefined") return;
  try {
    safeSetLocalStorage(STORAGE_KEY_PROGRESS, JSON.stringify(data));
    window.dispatchEvent(new Event("user-progress-changed"));
  } catch (e) {
    console.error("Failed to save user question progress", e);
  }
}

/**
 * 获取单道题目的进度
 */
export function getQuestionProgress(questionId: string): UserQuestionProgress | null {
  const all = getAllQuestionProgress();
  return all[questionId] || null;
}

/**
 * 记录单次答题行为并执行【错题强化判定】
 * 规则：
 * - 答错：consecutiveCorrect 重置为 0，status = "WRONG"，自动加入全局错题库
 * - 答对：consecutiveCorrect += 1。
 *   若 consecutiveCorrect >= 3，则 status = "MASTERED"，自动从待强化错题库移出！
 *   若原为错题但连续正确次数仍 < 3，则保持 status = "WRONG"，继续强化！
 */
export function recordQuestionAttempt(params: {
  questionId: string;
  isCorrect: boolean;
  answer: string;
  subject: string;
  setId: string;
  question?: Question;
  examTitle?: string;
  userId?: string;
  isTutorPractice?: boolean;
}): UserQuestionProgress {
  const {
    questionId,
    isCorrect,
    answer,
    subject,
    setId,
    question,
    examTitle = setId,
    userId = DEFAULT_USER_ID,
    isTutorPractice = false,
  } = params;

  const all = getAllQuestionProgress();
  let prev = all[questionId];

  if (!prev) {
    let initialConsecutive = 0;
    let initialStatus: QuestionStatus = "UNATTEMPTED";
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem("paper_mistake_bank");
        if (raw) {
          const list = JSON.parse(raw);
          const m = list.find(
            (item: any) =>
              item.id === `${setId}_${questionId}` ||
              item.question?.id === questionId
          );
          if (m) {
            initialConsecutive = m.consecutiveCorrect || 0;
            initialStatus = m.mastered ? "MASTERED" : "WRONG";
          }
        }
      } catch (e) {}
    }
    prev = {
      userId,
      questionId,
      subject,
      setId,
      attemptCount: 0,
      correctCount: 0,
      wrongCount: 0,
      lastAnswer: "",
      lastResult: false,
      lastAttemptAt: 0,
      status: initialStatus,
      consecutiveCorrect: initialConsecutive,
    };
  }

  const attemptCount = prev.attemptCount + 1;
  const correctCount = isCorrect ? prev.correctCount + 1 : prev.correctCount;
  const wrongCount = !isCorrect ? prev.wrongCount + 1 : prev.wrongCount;

  // 连对更新语义：答对即 +1；答错不扣减、不清零（沿用现有“连对”语义）
  let consecutiveCorrect = isCorrect ? prev.consecutiveCorrect + 1 : prev.consecutiveCorrect;
  let status: QuestionStatus = prev.status;

  if (!isCorrect) {
    status = "WRONG";
  } else {
    if (consecutiveCorrect >= 3) {
      status = "MASTERED"; // 连续正确3次，真正掌握！
    } else if (prev.status === "WRONG") {
      status = "WRONG"; // 仍在强化期
    } else {
      status = "CORRECT";
    }
  }

  const updated: UserQuestionProgress = {
    ...prev,
    userId,
    questionId,
    subject,
    setId,
    attemptCount,
    correctCount,
    wrongCount,
    lastAnswer: answer,
    lastResult: isCorrect,
    lastAttemptAt: Date.now(),
    status,
    consecutiveCorrect,
  };

  all[questionId] = updated;
  saveAllQuestionProgress(all);
  void pushProgressToServer([updated]);

  // 同步更新近期题目历史
  pushRecentQuestion(questionId);

  // 同步更新全局错题库 paper_mistake_bank
  if (typeof window !== "undefined") {
    syncMistakeBankWithProgress(updated, question, examTitle, { isTutorPractice });
  }

  return updated;
}

/**
 * 同步更新全局错题库 paper_mistake_bank
 */
function syncMistakeBankWithProgress(
  progress: UserQuestionProgress,
  question?: Question,
  examTitle?: string,
  options?: { isTutorPractice?: boolean }
) {
  try {
    const raw = localStorage.getItem("paper_mistake_bank");
    let list: any[] = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) list = [];

    const mistakeId = `${progress.setId}_${progress.questionId}`;
    const idx = list.findIndex(
      (m) => m.id === mistakeId || m.question?.id === progress.questionId
    );

    if (idx !== -1) {
      // 题目已在错题库：两处 AI 提问入口（顶栏与单题）共用相同的连对更新
      list[idx].consecutiveCorrect = progress.consecutiveCorrect;
      list[idx].lastReviewedAt = Date.now();

      if (progress.consecutiveCorrect >= 3) {
        list[idx].mastered = true;
      } else {
        list[idx].mastered = false;
      }

      // 绝不篡改错题记录里的“你的作答”：AI 对话是只读问答练习，严禁覆盖考试提交时的用户真实作答！
      if (!options?.isTutorPractice && (!list[idx].userAnswer || list[idx].userAnswer === "未作答")) {
        list[idx].userAnswer = progress.lastAnswer;
      }

      setMemoryFullMistakes(list);
      void setIdbCache(FULL_MISTAKES_IDB_KEY, list);
      safeSetLocalStorage(
        "paper_mistake_bank",
        JSON.stringify(slimMistakesListForLocalStorage(list))
      );
      window.dispatchEvent(new Event("mistake-bank-changed"));
      void pushMistakeActionToServer("upsert", { items: [list[idx]] });
    } else if (progress.status === "WRONG" && question && !options?.isTutorPractice) {
      const created = {
        id: mistakeId,
        examId: progress.setId,
        examTitle: examTitle || progress.setId,
        subject: progress.subject,
        question,
        userAnswer: progress.lastAnswer,
        correctAnswer: question.officialAnswer || "",
        recordedAt: Date.now(),
        mastered: false,
        consecutiveCorrect: progress.consecutiveCorrect,
        lastReviewedAt: Date.now(),
      };
      list.unshift(created);
      setMemoryFullMistakes(list);
      void setIdbCache(FULL_MISTAKES_IDB_KEY, list);
      safeSetLocalStorage(
        "paper_mistake_bank",
        JSON.stringify(slimMistakesListForLocalStorage(list))
      );
      window.dispatchEvent(new Event("mistake-bank-changed"));
      void pushMistakeActionToServer("upsert", { items: [created] });
    }
  } catch (e) {
    console.error("Failed to sync mistake bank with progress", e);
  }
}

/**
 * 获取近期做过的题目 ID 列表
 */
export function getRecentQuestionIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_RECENT);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

/**
 * 记录最新做过的题目
 */
export function pushRecentQuestion(questionId: string, maxHistory = 10): void {
  if (typeof window === "undefined") return;
  try {
    const list = getRecentQuestionIds().filter((id) => id !== questionId);
    list.unshift(questionId);
    if (list.length > maxHistory) list.splice(maxHistory);
    localStorage.setItem(STORAGE_KEY_RECENT, JSON.stringify(list));
  } catch (e) {
    console.error("Failed to record recent question", e);
  }
}

/**
 * 优先级智能随机选题算法
 * 优先级：
 * 1. Priority 1: 从未做过的题 (UNATTEMPTED)
 * 2. Priority 2: 做错过但尚未掌握的题 (WRONG 且 consecutiveCorrect < 3)
 * 3. Priority 3: 普通已掌握/已完成题目 (MASTERED / CORRECT)
 * 机制：自动排除 recentQuestionIds，避免连续刷出同一道题
 */
export function selectNextQuestion<T extends { id: string }>(
  pool: T[],
  options?: {
    subject?: string;
    setId?: string;
    excludeIds?: string[];
  }
): T | null {
  if (!pool || pool.length === 0) return null;
  if (pool.length === 1) return pool[0];

  const progressMap = getAllQuestionProgress();
  const recentIds = new Set(options?.excludeIds || getRecentQuestionIds());

  // 1. 分类为三组候选集
  const p1_unattempted: T[] = [];
  const p2_wrong_unmastered: T[] = [];
  const p3_others: T[] = [];

  for (const q of pool) {
    const p = progressMap[q.id];
    if (!p || p.attemptCount === 0 || p.status === "UNATTEMPTED") {
      p1_unattempted.push(q);
    } else if (p.status === "WRONG" && p.consecutiveCorrect < 3) {
      p2_wrong_unmastered.push(q);
    } else {
      p3_others.push(q);
    }
  }

  // 辅助函数：从候选列表中挑选，优先避免近期题目
  const pickRandomWithRecentExclusion = (candidates: T[]): T | null => {
    if (candidates.length === 0) return null;
    const nonRecent = candidates.filter((q) => !recentIds.has(q.id));
    const targetPool = nonRecent.length > 0 ? nonRecent : candidates;
    const randomIndex = Math.floor(Math.random() * targetPool.length);
    return targetPool[randomIndex];
  };

  // 优先 Priority 1
  let chosen = pickRandomWithRecentExclusion(p1_unattempted);
  if (chosen) return chosen;

  // 次优 Priority 2（强化错题）
  chosen = pickRandomWithRecentExclusion(p2_wrong_unmastered);
  if (chosen) return chosen;

  // 最后 Priority 3（已掌握/已做）
  return pickRandomWithRecentExclusion(p3_others) || pool[0];
}

/**
 * 计算题库/单元统计数据
 */
export function calculateSetProgressStats(questions: { id: string }[]) {
  const progressMap = getAllQuestionProgress();
  const total = questions.length;
  if (total === 0) {
    return {
      total: 0,
      completed: 0,
      unattempted: 0,
      wrongCount: 0,
      masteredCount: 0,
      accuracyRate: 0,
      progressRate: 0,
    };
  }

  let completed = 0;
  let unattempted = 0;
  let wrongCount = 0;
  let masteredCount = 0;
  let totalAttempts = 0;
  let totalCorrect = 0;

  for (const q of questions) {
    const p = progressMap[q.id];
    if (!p || p.attemptCount === 0 || p.status === "UNATTEMPTED") {
      unattempted++;
    } else {
      completed++;
      totalAttempts += p.attemptCount;
      totalCorrect += p.correctCount;
      if (p.status === "MASTERED" || p.consecutiveCorrect >= 3) {
        masteredCount++;
      } else if (p.status === "WRONG") {
        wrongCount++;
      }
    }
  }

  const accuracyRate = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;
  const progressRate = Math.round((completed / total) * 100);

  return {
    total,
    completed,
    unattempted,
    wrongCount,
    masteredCount,
    accuracyRate,
    progressRate,
  };
}
