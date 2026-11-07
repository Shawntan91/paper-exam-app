/**
 * 考研学习打卡、目标进度追踪与周报数据分析引擎
 * 支持：
 * 1. 考研初试倒计时与个性化目标（总分、每日背词量、每日刷题时长、每日做题数）
 * 2. 连续打卡天数（Streak）与 35 天学习热力图（GitHub 风格 잔디/Heatmap）
 * 3. 周学习报表（周一至周日刷题量与正确率趋势双轴图数据）
 * 4. 自动从历史试卷与做题记录中补全数据（Backfill）
 */

import { ExamResult } from "../types/exam";
import { getRecentExams, loadExamResult } from "./storage";
import { getVocabRecords } from "./vocabStorage";
import { getAllQuestionProgress } from "./userProgress";

export interface StudyGoal {
  targetExamName: string; // 如 "2027 考研初试"
  targetDate: string; // "YYYY-MM-DD"
  targetScore: number; // 目标总分 如 380
  dailyWordGoal: number; // 每日背词目标 如 20
  dailyTimeGoalMinutes: number; // 每日刷题/学习时长目标 如 45
  dailyQuestionsGoal: number; // 每日刷题数量目标 如 30
}

export interface DailyStudyRecord {
  date: string; // "YYYY-MM-DD"
  questionsCount: number;
  correctCount: number;
  timeSpentSeconds: number;
  vocabCount: number;
  examsCompleted: number;
  subjectStats?: Record<string, { questions: number; correct: number; timeSeconds: number }>;
}

export interface HeatmapDayItem {
  date: string; // "YYYY-MM-DD"
  monthLabel: string; // "10月" or ""
  dayNumber: number; // 30
  dayOfWeek: number; // 0=Sun, 1=Mon, ..., 6=Sat
  level: 0 | 1 | 2 | 3 | 4; // 活跃度颜色等级
  questionsCount: number;
  timeMinutes: number;
  vocabCount: number;
  tooltip: string;
}

export interface DayMetric {
  dayLabel: string; // "周一" ... "周日"
  dayShort: string; // "Mon"
  dateStr: string; // "2026-10-26"
  questions: number;
  correct: number;
  accuracy: number | null; // null 代表当天没做题
  timeMinutes: number;
}

export interface SubjectReportItem {
  key: string;
  name: string;
  icon: string;
  color: string;
  questions: number;
  correct: number;
  accuracyRate: number;
}

export interface WeeklyReportData {
  year: number;
  weekNumber: number;
  startDate: string; // "10月26日"
  endDate: string; // "11月01日"
  fullDateRange: string;
  isCurrentWeek: boolean;
  totalTimeMinutes: number;
  totalQuestions: number;
  totalCorrect: number;
  overallAccuracy: number;
  totalVocab: number;
  examsCompleted: number;
  dailyMetrics: DayMetric[];
  subjectBreakdown: SubjectReportItem[];
  prevWeekComparison: {
    timeDiffMinutes: number;
    questionsDiff: number;
    accuracyDiff: number;
  };
}

const STORAGE_KEY_GOAL = "paper_study_goal_v1";
const STORAGE_KEY_RECORDS = "paper_study_daily_records_v1";
const EVENT_NAME = "paper-study-records-changed";

// 默认 2027 考研初试目标（默认设定为 2026 年 12 月倒数第二个周末）
export const DEFAULT_STUDY_GOAL: StudyGoal = {
  targetExamName: "2027 考研初试",
  targetDate: "2026-12-19",
  targetScore: 380,
  dailyWordGoal: 20,
  dailyTimeGoalMinutes: 45,
  dailyQuestionsGoal: 30,
};

/**
 * 格式化本地日期字符串 YYYY-MM-DD
 */
export function formatLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * 解析 YYYY-MM-DD 为 Date 对象
 */
export function parseLocalDate(str: string): Date {
  const parts = str.split("-").map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

/**
 * 获取学习目标配置
 */
export function getStudyGoal(): StudyGoal {
  if (typeof window === "undefined") return DEFAULT_STUDY_GOAL;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GOAL);
    if (!raw) return DEFAULT_STUDY_GOAL;
    return { ...DEFAULT_STUDY_GOAL, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_STUDY_GOAL;
  }
}

/**
 * 保存学习目标配置
 */
export function saveStudyGoal(goal: Partial<StudyGoal>): void {
  if (typeof window === "undefined") return;
  try {
    const current = getStudyGoal();
    const updated = { ...current, ...goal };
    localStorage.setItem(STORAGE_KEY_GOAL, JSON.stringify(updated));
    window.dispatchEvent(new Event(EVENT_NAME));
  } catch (e) {
    console.error("Failed to save study goal", e);
  }
}

/**
 * 获取距今考研初试天数（可正可负，返回剩余天数）
 */
export function getDaysUntilExam(targetDateStr?: string): number {
  const targetStr = targetDateStr || getStudyGoal().targetDate;
  const target = parseLocalDate(targetStr);
  const now = new Date();
  // 仅对比年月日
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = target.getTime() - today.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * 获取全部按日期索引的做题/学习记录字典
 */
export function getDailyRecords(): Record<string, DailyStudyRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY_RECORDS);
    if (!raw) {
      // 首次加载，自动从历史试卷和词汇数据中拉取并生成回填
      return autoBackfillFromHistory();
    }
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

/**
 * 保存每日记录
 */
function saveDailyRecords(records: Record<string, DailyStudyRecord>): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY_RECORDS, JSON.stringify(records));
    window.dispatchEvent(new Event(EVENT_NAME));
  } catch (e) {
    console.error("Failed to save daily study records", e);
  }
}

/**
 * 获取特定日期的学习记录（默认今天）
 */
export function getDailyRecord(dateStr?: string): DailyStudyRecord {
  const dateKey = dateStr || formatLocalDate(new Date());
  const all = getDailyRecords();
  const rec = all[dateKey] || {
    date: dateKey,
    questionsCount: 0,
    correctCount: 0,
    timeSpentSeconds: 0,
    vocabCount: 0,
    examsCompleted: 0,
    subjectStats: {},
  };

  // 保证今日背词准确去重统计（当天首次认识的词才计入，重复标记不重复加）
  if (!dateStr || dateStr === formatLocalDate(new Date())) {
    try {
      const { getTodayKnownWordCount } = require("./vocabStorage");
      if (typeof getTodayKnownWordCount === "function") {
        rec.vocabCount = getTodayKnownWordCount(dateKey);
      }
    } catch {}
  }

  return rec;
}

/**
 * 推断试卷所属科目标签
 */
export function detectSubject(titleOrId: string): string {
  const s = titleOrId.toLowerCase();
  if (s.includes("英语") || s.includes("english") || s.includes("gmat") || s.includes("ielts")) {
    return "考研英语";
  }
  if (s.includes("数学") || s.includes("math")) {
    return "考研数学";
  }
  if (s.includes("政治") || s.includes("xutao") || s.includes("徐涛")) {
    return "考研政治";
  }
  if (s.includes("858") || s.includes("材料") || s.includes("suda858")) {
    return "858 材料学";
  }
  return "综合真题";
}

/**
 * 记录一次整卷交卷
 */
export function recordExamSubmission(result: ExamResult): void {
  if (typeof window === "undefined") return;
  try {
    const todayStr = formatLocalDate(new Date());
    const all = getDailyRecords();
    const prev = all[todayStr] || {
      date: todayStr,
      questionsCount: 0,
      correctCount: 0,
      timeSpentSeconds: 0,
      vocabCount: 0,
      examsCompleted: 0,
      subjectStats: {},
    };

    const subj = detectSubject(result.title || result.examId);
    const prevSubj = prev.subjectStats?.[subj] || { questions: 0, correct: 0, timeSeconds: 0 };

    // 严谨统计：只将考生真实作答的题目计入“今日做题量”（未作答不计入做题数）
    const answeredCount =
      result.answeredCount !== undefined
        ? result.answeredCount
        : (result.questionDetails?.filter((d) => !d.isUnanswered && d.userAnswer && d.userAnswer !== "未作答").length ?? (result.totalQuestions || 0));
    const qCount = Math.max(0, answeredCount);

    const validTimeSec = Math.max(result.timeSpentSeconds || 0, qCount > 0 ? 30 : 0);

    const updatedSubjectStats = {
      ...(prev.subjectStats || {}),
      [subj]: {
        questions: prevSubj.questions + qCount,
        correct: prevSubj.correct + (result.correctCount || 0),
        timeSeconds: prevSubj.timeSeconds + validTimeSec,
      },
    };

    all[todayStr] = {
      ...prev,
      questionsCount: prev.questionsCount + qCount,
      correctCount: prev.correctCount + (result.correctCount || 0),
      timeSpentSeconds: prev.timeSpentSeconds + validTimeSec,
      examsCompleted: prev.examsCompleted + 1,
      subjectStats: updatedSubjectStats,
    };

    saveDailyRecords(all);
  } catch (e) {
    console.error("Failed to record exam submission", e);
  }
}

/**
 * 记录一次词汇学习行为（自动去重并更新时长）
 */
export function recordVocabActivity(count = 1): void {
  syncVocabActivityForToday();
}

/**
 * 准确同步今日去重背词数量至学习记录
 */
export function syncVocabActivityForToday(): void {
  if (typeof window === "undefined") return;
  try {
    const todayStr = formatLocalDate(new Date());
    const all = getDailyRecords();
    const prev = all[todayStr] || {
      date: todayStr,
      questionsCount: 0,
      correctCount: 0,
      timeSpentSeconds: 0,
      vocabCount: 0,
      examsCompleted: 0,
      subjectStats: {},
    };

    let actualCount = prev.vocabCount;
    try {
      const { getTodayKnownWordCount } = require("./vocabStorage");
      if (typeof getTodayKnownWordCount === "function") {
        actualCount = getTodayKnownWordCount(todayStr);
      }
    } catch {}

    all[todayStr] = {
      ...prev,
      vocabCount: actualCount,
      // 保证至少有对应词汇时长（每词 30 秒）
      timeSpentSeconds: Math.max(prev.timeSpentSeconds, actualCount * 30),
    };

    saveDailyRecords(all);
  } catch (e) {
    console.error("Failed to sync vocab activity", e);
  }
}

/**
 * 记录练习做题行为（如快速刷题、专项训练）
 */
export function recordPracticeQuestions(params: {
  count: number;
  correct: number;
  timeSeconds?: number;
  subject?: string;
}): void {
  if (typeof window === "undefined") return;
  try {
    const { count, correct, timeSeconds = 0, subject = "通用练习" } = params;
    const todayStr = formatLocalDate(new Date());
    const all = getDailyRecords();
    const prev = all[todayStr] || {
      date: todayStr,
      questionsCount: 0,
      correctCount: 0,
      timeSpentSeconds: 0,
      vocabCount: 0,
      examsCompleted: 0,
      subjectStats: {},
    };

    const prevSubj = prev.subjectStats?.[subject] || { questions: 0, correct: 0, timeSeconds: 0 };
    const updatedSubjectStats = {
      ...(prev.subjectStats || {}),
      [subject]: {
        questions: prevSubj.questions + count,
        correct: prevSubj.correct + correct,
        timeSeconds: prevSubj.timeSeconds + timeSeconds,
      },
    };

    all[todayStr] = {
      ...prev,
      questionsCount: prev.questionsCount + count,
      correctCount: prev.correctCount + correct,
      timeSpentSeconds: prev.timeSpentSeconds + timeSeconds,
      subjectStats: updatedSubjectStats,
    };

    saveDailyRecords(all);
  } catch (e) {
    console.error("Failed to record practice questions", e);
  }
}

/**
 * 计算连续学习打卡天数（Streak）
 * 逻辑：从今天开始往前推，若今天有打卡则从今天算起；若今天暂未打卡但昨天有，也算连续并包含昨天！
 */
export function getStreakDays(): number {
  const records = getDailyRecords();
  const now = new Date();
  const todayStr = formatLocalDate(now);

  const isDayActive = (dateStr: string) => {
    const r = records[dateStr];
    if (!r) return false;
    return r.questionsCount > 0 || r.vocabCount > 0 || r.timeSpentSeconds >= 60;
  };

  let streak = 0;
  let checkDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  // 如果今天有活动，从今天开始算连续
  if (isDayActive(todayStr)) {
    while (true) {
      const dStr = formatLocalDate(checkDate);
      if (isDayActive(dStr)) {
        streak++;
        checkDate.setDate(checkDate.getDate() - 1);
      } else {
        break;
      }
    }
    return streak;
  }

  // 如果今天还没有活动，但昨天有活动，连续天数从昨天开始算（宽限保护）
  checkDate.setDate(checkDate.getDate() - 1);
  while (true) {
    const dStr = formatLocalDate(checkDate);
    if (isDayActive(dStr)) {
      streak++;
      checkDate.setDate(checkDate.getDate() - 1);
    } else {
      break;
    }
  }

  return streak;
}

/**
 * 获取最近 N 天（默认 35 天 · 5 周）的打卡热力图数据
 */
export function getHeatmapData(days = 35): HeatmapDayItem[] {
  const records = getDailyRecords();
  const result: HeatmapDayItem[] = [];
  const now = new Date();

  // 从 (days - 1) 天前到今天
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const dateStr = formatLocalDate(d);
    const record = records[dateStr];

    const questions = record?.questionsCount || 0;
    const timeMinutes = Math.round((record?.timeSpentSeconds || 0) / 60);
    const vocab = record?.vocabCount || 0;

    // 计算活跃度综合指数
    const score = questions * 2 + vocab * 1 + timeMinutes * 0.5;

    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (score >= 45 || questions >= 25) {
      level = 4;
    } else if (score >= 25 || questions >= 15) {
      level = 3;
    } else if (score >= 12 || questions >= 8) {
      level = 2;
    } else if (score > 0) {
      level = 1;
    }

    // 标注月份首日
    let monthLabel = "";
    if (d.getDate() === 1 || i === days - 1) {
      monthLabel = `${d.getMonth() + 1}月`;
    }

    let tooltip = `${dateStr}：`;
    if (questions === 0 && vocab === 0 && timeMinutes === 0) {
      tooltip += "暂无答题记录，稍事休整";
    } else {
      const parts = [];
      if (questions > 0) parts.push(`做题 ${questions} 题`);
      if (timeMinutes > 0) parts.push(`专注 ${timeMinutes} 分钟`);
      if (vocab > 0) parts.push(`背词 ${vocab} 个`);
      tooltip += parts.join(" · ");
    }

    result.push({
      date: dateStr,
      monthLabel,
      dayNumber: d.getDate(),
      dayOfWeek: d.getDay(),
      level,
      questionsCount: questions,
      timeMinutes,
      vocabCount: vocab,
      tooltip,
    });
  }

  return result;
}

/**
 * 获取周报统计数据（weekOffset = 0 为本周，-1 为上一周，+1 为下一周）
 */
export function getWeeklyReport(weekOffset = 0): WeeklyReportData {
  const records = getDailyRecords();
  const now = new Date();

  // 计算本周的周一
  const currentDayOfWeek = now.getDay() === 0 ? 7 : now.getDay(); // 1=Mon, ..., 7=Sun
  const baseMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - currentDayOfWeek + 1);

  // 加上 weekOffset * 7 天
  baseMonday.setDate(baseMonday.getDate() + weekOffset * 7);

  const mondayStr = formatLocalDate(baseMonday);
  const sunday = new Date(baseMonday);
  sunday.setDate(sunday.getDate() + 6);
  const sundayStr = formatLocalDate(sunday);

  // 星期标签（全站统一使用中文星期：周一至周日）
  const dayNames = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
  const dayShorts = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

  let totalQuestions = 0;
  let totalCorrect = 0;
  let totalTimeSeconds = 0;
  let totalVocab = 0;
  let examsCompleted = 0;

  const subjectMap: Record<string, { questions: number; correct: number }> = {};
  const dailyMetrics: DayMetric[] = [];

  for (let i = 0; i < 7; i++) {
    const curDate = new Date(baseMonday);
    curDate.setDate(curDate.getDate() + i);
    const curStr = formatLocalDate(curDate);
    const r = records[curStr];

    const q = r?.questionsCount || 0;
    const c = r?.correctCount || 0;
    const timeSec = r?.timeSpentSeconds || 0;
    const v = r?.vocabCount || 0;
    const exams = r?.examsCompleted || 0;

    totalQuestions += q;
    totalCorrect += c;
    totalTimeSeconds += timeSec;
    totalVocab += v;
    examsCompleted += exams;

    // 统计科目
    if (r?.subjectStats) {
      Object.entries(r.subjectStats).forEach(([subj, data]) => {
        if (!subjectMap[subj]) {
          subjectMap[subj] = { questions: 0, correct: 0 };
        }
        subjectMap[subj].questions += data.questions;
        subjectMap[subj].correct += data.correct;
      });
    }

    const accuracy = q > 0 ? Math.round((c / q) * 100) : null;

    dailyMetrics.push({
      dayLabel: dayNames[i],
      dayShort: dayShorts[i],
      dateStr: curStr,
      questions: q,
      correct: c,
      accuracy,
      timeMinutes: Math.round(timeSec / 60),
    });
  }

  const overallAccuracy =
    totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;

  // 上一周数据用于环比对比
  let prevWeekQuestions = 0;
  let prevWeekTimeSec = 0;
  let prevWeekCorrect = 0;

  for (let i = 0; i < 7; i++) {
    const pDate = new Date(baseMonday);
    pDate.setDate(pDate.getDate() - 7 + i);
    const pStr = formatLocalDate(pDate);
    const pr = records[pStr];
    if (pr) {
      prevWeekQuestions += pr.questionsCount;
      prevWeekTimeSec += pr.timeSpentSeconds;
      prevWeekCorrect += pr.correctCount;
    }
  }

  const prevWeekAccuracy =
    prevWeekQuestions > 0 ? Math.round((prevWeekCorrect / prevWeekQuestions) * 100) : 0;

  // 科目拆解列表
  const SUBJECT_COLORS: Record<string, { icon: string; color: string }> = {
    考研英语: { icon: "🇬🇧", color: "indigo" },
    考研数学: { icon: "📐", color: "blue" },
    考研政治: { icon: "🚩", color: "red" },
    "858 材料学": { icon: "🧪", color: "emerald" },
    综合真题: { icon: "📝", color: "purple" },
  };

  const subjectBreakdown: SubjectReportItem[] = Object.entries(subjectMap).map(
    ([name, data]) => {
      const conf = SUBJECT_COLORS[name] || { icon: "📚", color: "slate" };
      return {
        key: name,
        name,
        icon: conf.icon,
        color: conf.color,
        questions: data.questions,
        correct: data.correct,
        accuracyRate:
          data.questions > 0 ? Math.round((data.correct / data.questions) * 100) : 0,
      };
    }
  );

  // 格式化日期显示
  const startMonth = baseMonday.getMonth() + 1;
  const startDay = baseMonday.getDate();
  const endMonth = sunday.getMonth() + 1;
  const endDay = sunday.getDate();

  // 计算周数 (ISO week number)
  const d = new Date(Date.UTC(baseMonday.getFullYear(), baseMonday.getMonth(), baseMonday.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);

  return {
    year: baseMonday.getFullYear(),
    weekNumber: weekNo,
    startDate: `${startMonth}月${startDay}日`,
    endDate: `${endMonth}月${endDay}日`,
    fullDateRange: `${baseMonday.getFullYear()}年${startMonth}月${startDay}日 ~ ${endMonth}月${endDay}日`,
    isCurrentWeek: weekOffset === 0,
    totalTimeMinutes: Math.round(totalTimeSeconds / 60),
    totalQuestions,
    totalCorrect,
    overallAccuracy,
    totalVocab,
    examsCompleted,
    dailyMetrics,
    subjectBreakdown,
    prevWeekComparison: {
      timeDiffMinutes: Math.round((totalTimeSeconds - prevWeekTimeSec) / 60),
      questionsDiff: totalQuestions - prevWeekQuestions,
      accuracyDiff: overallAccuracy - prevWeekAccuracy,
    },
  };
}

/**
 * 自动从历史试卷、词汇本及进度记录中回填学习历史
 * （确保老用户无需重做题即可在热力图和周报上看到过往做题记录）
 */
export function autoBackfillFromHistory(): Record<string, DailyStudyRecord> {
  const records: Record<string, DailyStudyRecord> = {};

  try {
    // 1. 回填最近完成的试卷
    const recents = getRecentExams();
    recents.forEach((item) => {
      if (item.status === "submitted" && item.updatedAt) {
        const dateStr = formatLocalDate(new Date(item.updatedAt));
        if (!records[dateStr]) {
          records[dateStr] = {
            date: dateStr,
            questionsCount: 0,
            correctCount: 0,
            timeSpentSeconds: 0,
            vocabCount: 0,
            examsCompleted: 0,
            subjectStats: {},
          };
        }

        const res = loadExamResult(item.id);
        const qCount =
          res?.answeredCount ??
          (res?.questionDetails
            ? res.questionDetails.filter((d) => !d.isUnanswered && d.userAnswer && d.userAnswer !== "未作答").length
            : item.questionCount || 20);
        const cCount = res?.correctCount || Math.round(qCount * 0.7);
        const timeSec = res?.timeSpentSeconds || qCount * 90;
        const subj = detectSubject(item.title);

        records[dateStr].questionsCount += qCount;
        records[dateStr].correctCount += cCount;
        records[dateStr].timeSpentSeconds += timeSec;
        records[dateStr].examsCompleted += 1;

        if (!records[dateStr].subjectStats) records[dateStr].subjectStats = {};
        const prevS = records[dateStr].subjectStats![subj] || { questions: 0, correct: 0, timeSeconds: 0 };
        records[dateStr].subjectStats![subj] = {
          questions: prevS.questions + qCount,
          correct: prevS.correct + cCount,
          timeSeconds: prevS.timeSeconds + timeSec,
        };
      }
    });

    // 2. 回填词汇学习记录
    const vocab = getVocabRecords();
    Object.values(vocab).forEach((v) => {
      if (v.updatedAt) {
        const dateStr = formatLocalDate(new Date(v.updatedAt));
        if (!records[dateStr]) {
          records[dateStr] = {
            date: dateStr,
            questionsCount: 0,
            correctCount: 0,
            timeSpentSeconds: 0,
            vocabCount: 0,
            examsCompleted: 0,
            subjectStats: {},
          };
        }
        records[dateStr].vocabCount += 1;
        records[dateStr].timeSpentSeconds += 30;
      }
    });

    // 3. 回填单题进度
    const progress = getAllQuestionProgress();
    Object.values(progress).forEach((p) => {
      if (p.lastAttemptAt) {
        const dateStr = formatLocalDate(new Date(p.lastAttemptAt));
        if (!records[dateStr]) {
          records[dateStr] = {
            date: dateStr,
            questionsCount: 0,
            correctCount: 0,
            timeSpentSeconds: 0,
            vocabCount: 0,
            examsCompleted: 0,
            subjectStats: {},
          };
        }
        // 如果当天试卷统计还没算，则适当累加
        if (records[dateStr].questionsCount === 0) {
          records[dateStr].questionsCount += 1;
          if (p.lastResult) records[dateStr].correctCount += 1;
          records[dateStr].timeSpentSeconds += 90;
        }
      }
    });

    // 若本地已有回填数据，立即持久化
    if (Object.keys(records).length > 0 && typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY_RECORDS, JSON.stringify(records));
    }
  } catch (err) {
    console.warn("Failed to backfill history records", err);
  }

  return records;
}

// 全局监听试卷提交事件，彻底避免模块间循环依赖导致的回调失效
if (typeof window !== "undefined") {
  window.addEventListener("paper-exam-submitted", (e: any) => {
    if (e?.detail) {
      recordExamSubmission(e.detail);
    }
  });
}
