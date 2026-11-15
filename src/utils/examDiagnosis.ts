export interface DimensionStat {
  total: number;
  correct: number;
  wrong?: number;
  score?: number;
  maxScore?: number;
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
