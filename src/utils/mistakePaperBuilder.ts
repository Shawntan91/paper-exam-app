import { ExamSubject } from "@/types/exam";
import { Question } from "@/types/question";
import {
  POLITICS_FIVE_DIMENSIONS,
  PoliticsDimension,
  classifyPoliticsDimensionByNumber,
  extractCanonicalPoliticsQuestionNumber,
} from "./examDiagnosis";
import { classifyExamSubject } from "./examSubject";
import { MistakeItem, inferSubject } from "./mistakeBank";
import { shuffleArray } from "./questionShuffle";
import { getRecentExams, loadExam, loadExamResult } from "./storage";

export type MistakePaperStrategy = "weakest" | "latest" | "random";
export type PoliticsSlotMatchKind = "exact" | "dimension" | "type";

export const POLITICS_FULL_SINGLE_COUNT = 16;
export const POLITICS_FULL_MULTI_COUNT = 17;
export const POLITICS_FULL_TOTAL_COUNT =
  POLITICS_FULL_SINGLE_COUNT + POLITICS_FULL_MULTI_COUNT;
export const POLITICS_FULL_TOTAL_POINTS =
  POLITICS_FULL_SINGLE_COUNT * 1 + POLITICS_FULL_MULTI_COUNT * 2;
export const POLITICS_FULL_DEFAULT_DURATION_MIN = 45;

export interface PickedPoliticsMistake {
  mistake: MistakeItem;
  targetSlot: number; // Canonical target slot 1..33
  matchKind: PoliticsSlotMatchKind;
  dimension: PoliticsDimension;
  points: number;
}

export interface PoliticsFullPaperPlan {
  items: PickedPoliticsMistake[];
  singleCount: number;
  multiCount: number;
  totalQuestions: number;
  totalPoints: number;
  isCompleteFullPaper: boolean;
  exactMatchCount: number;
  dimensionFallbackCount: number;
  typeFallbackCount: number;
  dimensionCounts: Record<PoliticsDimension, number>;
  poolSingleCount: number;
  poolMultiCount: number;
}

/**
 * Order mistake candidates according to the selected review priority strategy.
 */
export function rankMistakesByStrategy(
  pool: MistakeItem[],
  strategy: MistakePaperStrategy
): MistakeItem[] {
  if (strategy === "random") {
    return shuffleArray(pool);
  }
  if (strategy === "latest") {
    return [...pool].sort((a, b) => (b.recordedAt || 0) - (a.recordedAt || 0));
  }
  return [...pool].sort((a, b) => {
    const ccDiff = (a.consecutiveCorrect || 0) - (b.consecutiveCorrect || 0);
    if (ccDiff !== 0) return ccDiff;
    return (a.lastReviewedAt || 0) - (b.lastReviewedAt || 0);
  });
}

function getValidCanonicalPoliticsSlot(question: Question): number | null {
  const isMulti = question.type === "multiple_choice";
  const candidate = extractCanonicalPoliticsQuestionNumber(
    question.number,
    question.originalNumber,
    question.id
  );
  if (!Number.isInteger(candidate)) return null;
  if (!isMulti && candidate >= 1 && candidate <= POLITICS_FULL_SINGLE_COUNT) {
    return candidate;
  }
  if (
    isMulti &&
    candidate >= POLITICS_FULL_SINGLE_COUNT + 1 &&
    candidate <= POLITICS_FULL_TOTAL_COUNT
  ) {
    return candidate;
  }
  return null;
}

function getMistakeUniqueKeys(item: MistakeItem): {
  mistakeKey: string;
  questionKey: string;
} {
  const mistakeKey = item.id || `${item.examId}_${item.question?.id || ""}`;
  const questionKey = item.question?.id || mistakeKey;
  return { mistakeKey, questionKey };
}

/**
 * Assemble a full 33-question / 50-point Kaoyan Politics paper from mistake candidates:
 * - Slots 1..16: single_choice (1 point each)
 * - Slots 17..33: multiple_choice (2 points each)
 *
 * Priority per slot:
 * 1. Exact canonical slot match (1..33, matching question type)
 * 2. Same discipline module (马原/毛中特与新思想/近代史纲要/思修法基/时政) & same type
 * 3. Any remaining same-type question so 16 single + 17 multiple are met whenever available
 */
export function buildPoliticsFullPaperPlan(
  pool: MistakeItem[],
  strategy: MistakePaperStrategy
): PoliticsFullPaperPlan {
  const rankedRaw = rankMistakesByStrategy(pool, strategy);

  // Deduplicate candidate pool by mistake id and underlying question id
  const seenCandidateIds = new Set<string>();
  const seenQuestionIds = new Set<string>();
  const candidates: Array<{
    item: MistakeItem;
    isMulti: boolean;
    canonicalSlot: number | null;
    dimension: PoliticsDimension | null;
  }> = [];

  let poolSingleCount = 0;
  let poolMultiCount = 0;

  for (const item of rankedRaw) {
    if (!item?.question || item.question.type === "fill_in_blank") continue;
    const { mistakeKey, questionKey } = getMistakeUniqueKeys(item);
    if (seenCandidateIds.has(mistakeKey) || seenQuestionIds.has(questionKey)) {
      continue;
    }
    seenCandidateIds.add(mistakeKey);
    seenQuestionIds.add(questionKey);

    const isMulti = item.question.type === "multiple_choice";
    if (isMulti) poolMultiCount++;
    else poolSingleCount++;

    const canonicalSlot = getValidCanonicalPoliticsSlot(item.question);
    const dimension =
      canonicalSlot !== null
        ? classifyPoliticsDimensionByNumber(canonicalSlot)
        : null;

    candidates.push({
      item,
      isMulti,
      canonicalSlot,
      dimension,
    });
  }

  const slotAssignments = new Map<number, PickedPoliticsMistake>();
  const usedMistakeKeys = new Set<string>();

  const markAssigned = (
    slot: number,
    entry: (typeof candidates)[number],
    matchKind: PoliticsSlotMatchKind
  ) => {
    const { mistakeKey } = getMistakeUniqueKeys(entry.item);
    usedMistakeKeys.add(mistakeKey);
    const slotDim = classifyPoliticsDimensionByNumber(slot);
    slotAssignments.set(slot, {
      mistake: entry.item,
      targetSlot: slot,
      matchKind,
      dimension: entry.dimension || slotDim,
      points: slot > POLITICS_FULL_SINGLE_COUNT ? 2 : 1,
    });
  };

  const isUnused = (entry: (typeof candidates)[number]) =>
    !usedMistakeKeys.has(getMistakeUniqueKeys(entry.item).mistakeKey);

  // Pass 1: Exact canonical question slot (1..33)
  for (let slot = 1; slot <= POLITICS_FULL_TOTAL_COUNT; slot++) {
    const match = candidates.find(
      (c) => isUnused(c) && c.canonicalSlot === slot
    );
    if (match) {
      markAssigned(slot, match, "exact");
    }
  }

  // Pass 2: Same politics discipline & matching type
  for (let slot = 1; slot <= POLITICS_FULL_TOTAL_COUNT; slot++) {
    if (slotAssignments.has(slot)) continue;
    const needMulti = slot > POLITICS_FULL_SINGLE_COUNT;
    const targetDim = classifyPoliticsDimensionByNumber(slot);
    const match = candidates.find(
      (c) => isUnused(c) && c.isMulti === needMulti && c.dimension === targetDim
    );
    if (match) {
      markAssigned(slot, match, "dimension");
    }
  }

  // Pass 3: Cross-module same-type fill so we satisfy 16 singles + 17 multis whenever pool permits
  for (let slot = 1; slot <= POLITICS_FULL_TOTAL_COUNT; slot++) {
    if (slotAssignments.has(slot)) continue;
    const needMulti = slot > POLITICS_FULL_SINGLE_COUNT;
    const match = candidates.find(
      (c) => isUnused(c) && c.isMulti === needMulti
    );
    if (match) {
      markAssigned(slot, match, "type");
    }
  }

  const singleItems: PickedPoliticsMistake[] = [];
  for (let slot = 1; slot <= POLITICS_FULL_SINGLE_COUNT; slot++) {
    const picked = slotAssignments.get(slot);
    if (picked) singleItems.push(picked);
  }

  const multiItems: PickedPoliticsMistake[] = [];
  for (
    let slot = POLITICS_FULL_SINGLE_COUNT + 1;
    slot <= POLITICS_FULL_TOTAL_COUNT;
    slot++
  ) {
    const picked = slotAssignments.get(slot);
    if (picked) multiItems.push(picked);
  }

  const items = [...singleItems, ...multiItems];
  const dimensionCounts: Record<PoliticsDimension, number> = {
    马原: 0,
    毛中特与新思想: 0,
    近代史纲要: 0,
    思修法基: 0,
    时政: 0,
  };
  for (const dim of POLITICS_FIVE_DIMENSIONS) {
    dimensionCounts[dim] = 0;
  }

  let exactMatchCount = 0;
  let dimensionFallbackCount = 0;
  let typeFallbackCount = 0;
  let totalPoints = 0;

  for (const item of items) {
    if (item.matchKind === "exact") exactMatchCount++;
    else if (item.matchKind === "dimension") dimensionFallbackCount++;
    else typeFallbackCount++;
    dimensionCounts[item.dimension] =
      (dimensionCounts[item.dimension] || 0) + 1;
    totalPoints += item.points;
  }

  return {
    items,
    singleCount: singleItems.length,
    multiCount: multiItems.length,
    totalQuestions: items.length,
    totalPoints,
    isCompleteFullPaper:
      singleItems.length === POLITICS_FULL_SINGLE_COUNT &&
      multiItems.length === POLITICS_FULL_MULTI_COUNT,
    exactMatchCount,
    dimensionFallbackCount,
    typeFallbackCount,
    dimensionCounts,
    poolSingleCount,
    poolMultiCount,
  };
}

export interface ComposedPaperSummary {
  examId: string;
  subject: ExamSubject;
  subjectLabel: string;
  title: string;
  status: "ready" | "in_progress" | "submitted";
  score?: number;
  totalPoints: number;
  questionCount: number;
  answeredCount: number;
  durationMinutes: number;
  updatedAt: number;
  questionIds: string[];
}

export interface ComposedMistakeHistory {
  papers: ComposedPaperSummary[];
  usedQuestionIds: Set<string>;
}

function getQuestionDefaultPoints(q: Question): number {
  if (typeof q.points === "number" && !Number.isNaN(q.points)) return q.points;
  if (q.isCloze) return 0.5;
  if (q.type === "fill_in_blank") return 5;
  if (q.type === "multiple_choice") return 2;
  return 1;
}

function getSubjectDisplayLabel(subject: ExamSubject, title: string, examId: string): string {
  const inferred = inferSubject(title, examId);
  if (inferred !== "综合与其他") return inferred;
  if (subject === "xutao") return "考研政治";
  if (subject === "suda858") return "858材料学";
  if (subject === "math") return "考研数学";
  if (subject === "ielts") return "雅思阅读";
  if (subject === "english1" || subject === "english2" || subject === "gmat") return "考研英语";
  return "综合与其他";
}

/**
 * Filter out mistakes whose underlying question ID already appears in previously composed papers.
 */
export function filterOutComposedMistakes(
  pool: MistakeItem[],
  usedQuestionIds: Set<string>
): { remaining: MistakeItem[]; excludedCount: number } {
  if (!usedQuestionIds || usedQuestionIds.size === 0) {
    return { remaining: pool, excludedCount: 0 };
  }
  const remaining: MistakeItem[] = [];
  let excludedCount = 0;
  for (const item of pool) {
    const qId = item.question?.id;
    if (qId && usedQuestionIds.has(qId)) {
      excludedCount++;
      continue;
    }
    remaining.push(item);
  }
  return { remaining, excludedCount };
}

/**
 * Inspect existing mistake-composed exams (`retest-*`) from recents/localStorage
 * so consecutive paper builds automatically exclude already-used questions across devices.
 */
export function collectComposedMistakeHistory(): ComposedMistakeHistory {
  const papers: ComposedPaperSummary[] = [];
  const usedQuestionIds = new Set<string>();
  if (typeof window === "undefined") {
    return { papers, usedQuestionIds };
  }

  const candidateIds = new Map<
    string,
    { title?: string; subject?: ExamSubject; status?: string; score?: number; updatedAt?: number }
  >();

  try {
    for (const r of getRecentExams()) {
      if (r?.id && r.id.startsWith("retest-")) {
        candidateIds.set(r.id, {
          title: r.title,
          subject: r.subject,
          status: r.status,
          score: r.score,
          updatedAt: r.updatedAt,
        });
      }
    }
  } catch {}

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (k.startsWith("paper_exam_retest-")) {
        const eid = k.slice("paper_exam_".length);
        if (eid && !candidateIds.has(eid)) {
          candidateIds.set(eid, {});
        }
      } else if (k.startsWith("paper_result_")) {
        const idx = k.indexOf("retest-");
        if (idx > 0) {
          const eid = k.slice(idx);
          if (eid && !candidateIds.has(eid)) {
            candidateIds.set(eid, {});
          }
        }
      }
    }
  } catch {}

  for (const [examId, meta] of Array.from(candidateIds.entries())) {
    const exam = loadExam(examId);
    const result = loadExamResult(examId);

    const qIdsSet = new Set<string>();
    if (exam?.questions && exam.questions.length > 0) {
      for (const q of exam.questions) {
        if (q?.id) qIdsSet.add(q.id);
      }
    } else if (exam?.questionIds && exam.questionIds.length > 0) {
      for (const qid of exam.questionIds) {
        if (qid) qIdsSet.add(qid);
      }
    } else if (result?.questionDetails && result.questionDetails.length > 0) {
      for (const d of result.questionDetails) {
        if (d?.question?.id) qIdsSet.add(d.question.id);
      }
    }

    if (qIdsSet.size === 0) continue;

    const questionIds = Array.from(qIdsSet);
    for (const qid of questionIds) {
      usedQuestionIds.add(qid);
    }

    const title = exam?.title || result?.title || meta.title || examId;
    const subject =
      exam?.subject ||
      result?.subject ||
      meta.subject ||
      classifyExamSubject(examId, title);
    const subjectLabel = getSubjectDisplayLabel(subject, title, examId);
    const rawStatus = result
      ? "submitted"
      : exam?.status || meta.status || "ready";
    const status: "ready" | "in_progress" | "submitted" =
      rawStatus === "submitted"
        ? "submitted"
        : rawStatus === "in_progress"
        ? "in_progress"
        : "ready";

    const questionCount =
      exam?.questions?.length ||
      result?.totalQuestions ||
      result?.questionDetails?.length ||
      questionIds.length;
    const totalPoints =
      typeof result?.totalScore === "number"
        ? Math.round(result.totalScore * 10) / 10
        : exam?.questions?.length
        ? Math.round(
            exam.questions.reduce((sum, q) => sum + getQuestionDefaultPoints(q), 0) * 10
          ) / 10
        : questionCount;
    const answeredCount =
      typeof result?.answeredCount === "number"
        ? result.answeredCount
        : exam?.answers
        ? Object.values(exam.answers).filter((v) => String(v || "").trim().length > 0).length
        : 0;
    const score =
      typeof result?.score === "number"
        ? result.score
        : typeof meta.score === "number"
        ? meta.score
        : undefined;
    const durationMinutes =
      exam?.settings?.durationMinutes ||
      (exam?.duration ? Math.max(1, Math.round(exam.duration / 60)) : Math.max(10, questionCount * 2));
    const updatedAt =
      result?.submittedAt ||
      exam?.submittedAt ||
      exam?.startTime ||
      meta.updatedAt ||
      Date.now();

    papers.push({
      examId,
      subject,
      subjectLabel,
      title,
      status,
      score,
      totalPoints,
      questionCount,
      answeredCount,
      durationMinutes,
      updatedAt,
      questionIds,
    });
  }

  papers.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

  return { papers, usedQuestionIds };
}
