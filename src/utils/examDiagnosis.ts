export interface DimensionStat {
  total: number;
  correct: number;
  wrong?: number;
  score?: number;
  maxScore?: number;
}

export type PoliticsDimension =
  | "马原"
  | "毛中特与新思想"
  | "近代史纲要"
  | "思修法基"
  | "时政";

export const POLITICS_FIVE_DIMENSIONS: PoliticsDimension[] = [
  "马原",
  "毛中特与新思想",
  "近代史纲要",
  "思修法基",
  "时政",
];

export const POLITICS_DIMENSION_RANGES: Record<PoliticsDimension, string> = {
  马原: "单选 1–4 · 多选 17–21",
  毛中特与新思想: "单选 5–9 · 多选 22–26",
  近代史纲要: "单选 10–13 · 多选 27–29",
  思修法基: "单选 14 · 多选 30–31",
  时政: "单选 15–16 · 多选 32–33",
};

/**
 * 按考研政治 33 道客观题标准题序划分五大板块（5 维图）：
 * 马原（1–4, 17–21）、毛中特与新思想（5–9, 22–26）、近代史纲要（10–13, 27–29）、
 * 思修法基（14, 30–31）、时政（15–16, 32–33）。
 */
export function classifyPoliticsDimensionByNumber(
  questionNumber: number
): PoliticsDimension {
  if (
    (questionNumber >= 1 && questionNumber <= 4) ||
    (questionNumber >= 17 && questionNumber <= 21)
  ) {
    return "马原";
  }
  if (
    (questionNumber >= 5 && questionNumber <= 9) ||
    (questionNumber >= 22 && questionNumber <= 26)
  ) {
    return "毛中特与新思想";
  }
  if (
    (questionNumber >= 10 && questionNumber <= 13) ||
    (questionNumber >= 27 && questionNumber <= 29)
  ) {
    return "近代史纲要";
  }
  if (
    questionNumber === 14 ||
    (questionNumber >= 30 && questionNumber <= 31)
  ) {
    return "思修法基";
  }
  return "时政";
}

export function extractCanonicalPoliticsQuestionNumber(
  questionNumber: number,
  originalNumber?: number,
  questionId?: string
): number {
  if (originalNumber && originalNumber >= 1 && originalNumber <= 33) {
    return originalNumber;
  }
  const idNumMatch = questionId?.match(/(?:^|[-_])q(\d+)$/i);
  if (idNumMatch) {
    const parsed = parseInt(idNumMatch[1], 10);
    if (parsed >= 1 && parsed <= 33) return parsed;
  }
  return questionNumber;
}

export interface StrongestDimensionResult {
  hasAdvantage: boolean;
  dimensionName?: string;
  correct: number;
  total: number;
  pct: number;
  maxPctAmongAll: number;
  message: string;
}

/**
 * 全站统一“优势板块”判定：
 * 必须同时满足答对题数 >= 1 且掌握度 >= 60% 才可称为优势板块；
 * 否则统一返回“本次尚无得分优势板块”。
 */
export function evaluateStrongestDimension(
  dimList: Array<[string, DimensionStat]>
): StrongestDimensionResult {
  if (!dimList || dimList.length === 0) {
    return {
      hasAdvantage: false,
      correct: 0,
      total: 0,
      pct: 0,
      maxPctAmongAll: 0,
      message:
        "本次尚无得分优势板块（各维度答对题数均为 0），建议先从错题与未作答题逐项夯实基础概念后再计时模拟。",
    };
  }

  let bestName: string | undefined;
  let bestStat: DimensionStat | undefined;
  let bestPct = -1;
  let totalCorrectAcrossAll = 0;

  for (const [name, stat] of dimList) {
    totalCorrectAcrossAll += stat.correct;
    const pct = stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : 0;
    if (
      pct > bestPct ||
      (pct === bestPct && bestStat && stat.correct > bestStat.correct)
    ) {
      bestPct = pct;
      bestName = name;
      bestStat = stat;
    }
  }

  const maxPct = Math.max(0, bestPct);
  if (bestName && bestStat && bestStat.correct >= 1 && maxPct >= 60) {
    return {
      hasAdvantage: true,
      dimensionName: bestName,
      correct: bestStat.correct,
      total: bestStat.total,
      pct: maxPct,
      maxPctAmongAll: maxPct,
      message: `「${bestName}」掌握度最优（${bestStat.correct}/${bestStat.total}，${maxPct}%），保持现有做题手感即可。`,
    };
  }

  if (totalCorrectAcrossAll === 0) {
    return {
      hasAdvantage: false,
      correct: 0,
      total: bestStat?.total || 0,
      pct: 0,
      maxPctAmongAll: 0,
      message:
        "本次尚无得分优势板块（各维度答对题数均为 0），建议先从错题与未作答题逐项夯实基础概念后再计时模拟。",
    };
  }

  return {
    hasAdvantage: false,
    correct: bestStat?.correct || 0,
    total: bestStat?.total || 0,
    pct: maxPct,
    maxPctAmongAll: maxPct,
    message: `本次尚无得分优势板块（各维度最高掌握度仅 ${maxPct}%，尚未达到 60% 优势阈值），建议先围绕基础错题逐个突破后再计时模拟。`,
  };
}
