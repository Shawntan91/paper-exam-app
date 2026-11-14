export interface AnswerDetectionResult {
  hasOfficialAnswers: boolean;
  answers: Record<number, string>; // e.g. "A" or "ACD"
  cleanedText: string;
  rawSection?: string;
}

/**
 * Normalizes multi-letter answers alphabetically: "CA" -> "AC"
 */
export function normalizeAnswer(ans: string): string {
  const letters = ans.toUpperCase().replace(/[^A-H]/g, "").split("");
  const unique = Array.from(new Set(letters)).sort();
  return unique.join("");
}

/**
 * Helper to parse answers from text corpus
 */
export function parseAnswerTokens(searchCorpus: string): Record<number, string> {
  const result: Record<number, string> = {};

  // Pattern 1: Grouped space-separated answers like "1-5: ABC BCD AD CD AB" or "1~5 A B C D A"
  const groupRangeRegex = /(\d{1,3})\s*[-~至到]\s*(\d{1,3})[\s:：]+([A-H\s,，\t]{3,})/gi;
  let rangeMatch;
  while ((rangeMatch = groupRangeRegex.exec(searchCorpus)) !== null) {
    const startNum = parseInt(rangeMatch[1], 10);
    const endNum = parseInt(rangeMatch[2], 10);
    const tokens = rangeMatch[3].trim().split(/[\s,，\t]+/).map(t => normalizeAnswer(t)).filter(Boolean);
    if (tokens.length === endNum - startNum + 1) {
      for (let i = 0; i < tokens.length; i++) {
        result[startNum + i] = tokens[i];
      }
    }
  }

  // Pattern 2: "1. ACD  2. BC" or "1、AB  2、C" or "(1) BCD" or "1: ACD" or "1.A"
  const singlePairRegex = /(?:^|[^\d])(?:\(?（?(\d{1,3})\)?）?[\.、．:：\s]*)([A-H]{1,4})(?=[^\w]|$)/gim;
  let pairMatch;
  while ((pairMatch = singlePairRegex.exec(searchCorpus)) !== null) {
    const num = parseInt(pairMatch[1], 10);
    const rawAns = pairMatch[2];
    const norm = normalizeAnswer(rawAns);
    if (num > 0 && num <= 300 && norm.length >= 1) {
      if (!result[num]) {
        result[num] = norm;
      }
    }
  }

  // Pattern 3: Simple consecutive tokens like "1A 2BCD 3C 4AB"
  const tokenRegex = /\b(\d{1,3})([A-H]{1,4})\b/gi;
  let tokenMatch;
  while ((tokenMatch = tokenRegex.exec(searchCorpus)) !== null) {
    const num = parseInt(tokenMatch[1], 10);
    const norm = normalizeAnswer(tokenMatch[2]);
    if (num > 0 && num <= 300 && !result[num]) {
      result[num] = norm;
    }
  }

  return result;
}

/**
 * Detects answer keys from document text, supporting both single-choice and multi-choice.
 * Carefully avoids slicing text if the keyword appears inside reading passages or directions.
 */
export function detectAndExtractAnswers(
  text: string,
  isDedicatedAnswerSheet: boolean = false
): AnswerDetectionResult {
  let cleanedText = text;
  let rawSection = "";
  let answers: Record<number, string> = {};

  if (!isDedicatedAnswerSheet) {
    const headerRegex = /(?:^|\n+)[ \t]*(?:#*\s*|【\s*|\[\s*)?(?:参考答案|标准答案|选择题答案|参考答案及解析|试卷答案|试题答案|答案与解析|Answer\s*Keys?|Answers)(?:\s*及解析|\s*说明)?(?:\s*】|\s*\]|\s*[:：]|\s*\n|$)/i;
    const match = headerRegex.exec(text);

    if (match && match.index !== undefined) {
      const candidateSection = text.slice(match.index);
      const candidateAnswers = parseAnswerTokens(candidateSection);
      if (Object.keys(candidateAnswers).length > 0) {
        rawSection = candidateSection;
        cleanedText = text.slice(0, match.index);
        answers = candidateAnswers;
      }
    }

    // If no explicit header matched with answers, only scan pure answer-key lines
    // to avoid false positives on formula/option tokens inside question bodies (e.g. "6 ... CF", "25 ... EF").
    if (Object.keys(answers).length === 0) {
      const candidateLines = text
        .split(/\r?\n/)
        .filter((line) => {
          const trimmed = line.trim();
          if (!trimmed) return false;
          // Exclude option lines or normal question stems with Chinese prose
          if (/^[\(\[（]?[A-H][\]\)）]?[\.、．:：\s]/.test(trimmed)) return false;
          if (/[\u4e00-\u9fa5]{4,}/.test(trimmed) && !/答案|参考/.test(trimmed)) return false;
          return /^(?:\s*(?:\d{1,3}\s*[-~至到]\s*\d{1,3}[\s:：]+[A-H\s,，\t]{2,}|\d{1,3}[\.、．:：\)\s]+[A-H]{1,4}\s*(?:[\s,;，；\t]|$))){1,}$/i.test(
            trimmed
          );
        })
        .join("\n");
      if (candidateLines && candidateLines.split("\n").length >= 3) {
        answers = parseAnswerTokens(candidateLines);
      }
    }
  } else {
    rawSection = text;
    answers = parseAnswerTokens(text);
  }

  const answerCount = Object.keys(answers).length;
  const hasOfficialAnswers = isDedicatedAnswerSheet
    ? answerCount > 0
    : answerCount >= 1 && (rawSection.length > 0 || answerCount >= 3);

  return {
    hasOfficialAnswers,
    answers,
    cleanedText,
    rawSection: rawSection || undefined,
  };
}

