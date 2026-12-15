import { Question } from "@/types/question";
import {
  POLITICS_FIVE_DIMENSIONS,
  PoliticsDimension,
  classifyPoliticsDimensionByNumber,
  extractCanonicalPoliticsQuestionNumber,
} from "./examDiagnosis";
import { MistakeItem } from "./mistakeBank";
import { shuffleArray } from "./questionShuffle";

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
