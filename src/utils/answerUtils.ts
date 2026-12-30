/**
 * Shared answer canonicalization, fill-in-the-blank normalization,
 * and subject-specific grading helpers.
 */

export function isPoliticsExamIdOrTitle(id?: string, title?: string, subject?: string): boolean {
  if (subject === "xutao") return true;
  return /xiaoba|xiaosi|xutao|politics2027|政治|肖八|肖四|徐涛|腿姐/i.test(`${id || ""} ${title || ""}`);
}

export function canonicalChoiceAnswer(ans?: string | null): string {
  if (!ans) return "";
  return ans
    .toUpperCase()
    .replace(/[^A-K]/g, "")
    .split("")
    .sort()
    .join("");
}

export function estimateIeltsReadingBand(score: number): string {
  if (score >= 39) return "9.0";
  if (score >= 37) return "8.5";
  if (score >= 35) return "8.0";
  if (score >= 33) return "7.5";
  if (score >= 30) return "7.0";
  if (score >= 27) return "6.5";
  if (score >= 23) return "6.0";
  if (score >= 19) return "5.5";
  if (score >= 15) return "5.0";
  if (score >= 13) return "4.5";
  if (score >= 10) return "4.0";
  if (score >= 8) return "3.5";
  if (score >= 6) return "3.0";
  if (score >= 4) return "2.5";
  return "<2.5";
}

export function estimateIeltsListeningBand(score: number): string {
  if (score >= 39) return "9.0";
  if (score >= 37) return "8.5";
  if (score >= 35) return "8.0";
  if (score >= 32) return "7.5";
  if (score >= 30) return "7.0";
  if (score >= 26) return "6.5";
  if (score >= 23) return "6.0";
  if (score >= 18) return "5.5";
  if (score >= 16) return "5.0";
  if (score >= 13) return "4.5";
  if (score >= 10) return "4.0";
  if (score >= 8) return "3.5";
  if (score >= 6) return "3.0";
  if (score >= 4) return "2.5";
  return "<2.5";
}

export interface PairedSlotGrade {
  userAnswer?: string;
  effectiveAnswer: string;
  isCorrect: boolean;
  isUnanswered: boolean;
  pointsEarned: number;
  maxPoints: number;
}

/**
 * Unordered IELTS pair grading (e.g. Questions 23-24: Choose TWO letters, A-E).
 * Each slot is worth 1 point; picking 1 right + 1 wrong awards 1/2 points regardless of order.
 */
export function gradePairedChoiceGroup(
  slotIds: string[],
  rawAnswers: Record<string, string | undefined>,
  pairOfficialAnswers: string,
  maxSelections = 2
): Record<string, PairedSlotGrade> {
  const targetLetters = Array.from(
    new Set(canonicalChoiceAnswer(pairOfficialAnswers).split("").filter(Boolean))
  );
  const pickedSet = new Set<string>();
  for (const sid of slotIds) {
    const val = canonicalChoiceAnswer(rawAnswers[sid]);
    for (const ch of val.split("")) {
      if (ch && pickedSet.size < maxSelections) pickedSet.add(ch);
    }
  }
  const picked = Array.from(pickedSet).sort();
  const matched = picked.filter((c) => targetLetters.includes(c));
  const wrong = picked.filter((c) => !targetLetters.includes(c));
  const missing = targetLetters.filter((c) => !matched.includes(c));

  const out: Record<string, PairedSlotGrade> = {};
  slotIds.forEach((sid, idx) => {
    if (idx < matched.length) {
      out[sid] = {
        userAnswer: matched[idx],
        effectiveAnswer: matched[idx],
        isCorrect: true,
        isUnanswered: false,
        pointsEarned: 1,
        maxPoints: 1,
      };
    } else if (idx - matched.length < wrong.length) {
      const wIdx = idx - matched.length;
      out[sid] = {
        userAnswer: wrong[wIdx],
        effectiveAnswer: missing[wIdx] || targetLetters[idx] || targetLetters.join(""),
        isCorrect: false,
        isUnanswered: false,
        pointsEarned: 0,
        maxPoints: 1,
      };
    } else {
      const mIdx = idx - matched.length;
      out[sid] = {
        userAnswer: undefined,
        effectiveAnswer: missing[mIdx] || targetLetters[idx] || targetLetters.join(""),
        isCorrect: false,
        isUnanswered: true,
        pointsEarned: 0,
        maxPoints: 1,
      };
    }
  });
  return out;
}

/**
 * Normalize fill-in-the-blank math/text answers so equivalent notations compare cleanly:
 * - Strips wrapping `$`, `$$`, `\(...\)`, `\[...\]`
 * - Converts full-width punctuation to ASCII
 * - Normalizes `\dfrac` / `\tfrac` -> `\frac`, removes `\left`/`\right` & whitespace
 * - Simplifies simple flat `\frac{a}{b}` -> `a/b` so `1/2` and `\frac{1}{2}` match
 */
export function normalizeFillBlankAnswer(ans?: string | null): string {
  if (!ans) return "";
  let s = ans.trim();
  // Strip outer and inline $ math delimiters
  s = s.replace(/\$\$/g, "").replace(/\$/g, "").trim();
  s = s.replace(/^\\\(|\\\)$/g, "").replace(/^\\\[|\\\]$/g, "").trim();
  // Full-width punctuation -> ASCII
  const fwMap: Record<string, string> = {
    "，": ",",
    "；": ";",
    "、": ",",
    "：": ":",
    "（": "(",
    "）": ")",
    "［": "[",
    "］": "]",
    "＝": "=",
    "＋": "+",
    "－": "-",
    "−": "-",
    "／": "/",
    "π": "\\pi",
    "∞": "\\infty",
  };
  s = s.replace(/[，；、：（）［］＝＋－−／π∞]/g, (ch) => fwMap[ch] || ch);
  s = s
    .replace(/\\(?:d|t)frac(?![a-zA-Z])/g, "\\frac")
    .replace(/\\(?:left|right)(?![a-zA-Z])/g, "")
    .replace(/\\mathrm\{([^}]*)\}/g, "$1")
    .replace(/\s+/g, "");
  // Expand single-char shorthand like \sqrt3 -> \sqrt{3}
  s = s.replace(/\\sqrt([0-9])/g, "\\sqrt{$1}");
  // Simplify \frac{a}{b}, \frac13, \frac\pi{16}, \frac{x}2 -> a/b
  const tok = "(?:\\{[^{}]+\\}|\\\\[a-zA-Z]+|[0-9a-zA-Z])";
  const fracRe = new RegExp(`\\\\frac(?![a-zA-Z])(${tok})(${tok})`, "g");
  s = s.replace(fracRe, (_, num: string, den: string) => {
    const clean = (x: string) => (x.startsWith("{") && x.endsWith("}") ? x.slice(1, -1) : x);
    return `${clean(num)}/${clean(den)}`;
  });
  return s.toLowerCase();
}

export function isFillBlankAnswerMatch(userAns?: string | null, targetAns?: string | null): boolean {
  const normUser = normalizeFillBlankAnswer(userAns);
  if (!normUser) return false;
  const rawTarget = (targetAns || "").trim();
  if (!rawTarget) return false;

  // Support alternative answers annotated with `或` / `or` / ` / ` (spaced slash for IELTS variants like "labour / labor")
  const rawAlts = rawTarget
    .split(/\s*(?:或|\bor\b)\s*|\s+\/\s+/i)
    .map((part) => part.trim())
    .filter(Boolean);

  const candidates = new Set<string>();
  candidates.add(normalizeFillBlankAnswer(rawTarget));
  for (const part of rawAlts) {
    // Full text without parentheses (e.g. "(food) consumption" -> "foodconsumption")
    candidates.add(normalizeFillBlankAnswer(part.replace(/[()]/g, "")));
    // Text with optional parenthetical segments stripped (e.g. "(food) consumption" -> "consumption")
    const strippedOpt = part.replace(/\([^)]*\)/g, "").trim();
    if (strippedOpt) candidates.add(normalizeFillBlankAnswer(strippedOpt));
    // Handle IELTS singular/plural shortcut like "railway(s)" / "plant(s)"
    candidates.add(normalizeFillBlankAnswer(part));
    // Ignore hyphens/apostrophes variant for IELTS words like "car (-) sharing" / "orang-utan"
    const noHyphen = part.replace(/[()]/g, "").replace(/[-–']/g, "");
    if (noHyphen) candidates.add(normalizeFillBlankAnswer(noHyphen));
  }

  const userNoHyphen = normUser.replace(/[-–']/g, "");
  return candidates.has(normUser) || (Boolean(userNoHyphen) && candidates.has(userNoHyphen));
}

export function isQuestionAnswerMatch(
  userAns?: string | null,
  targetAns?: string | null,
  questionType?: string
): boolean {
  if (!userAns || !targetAns) return false;
  if (questionType === "fill_in_blank") {
    return isFillBlankAnswerMatch(userAns, targetAns);
  }
  const u = canonicalChoiceAnswer(userAns);
  const c = canonicalChoiceAnswer(targetAns);
  return u.length > 0 && c.length > 0 && u === c;
}
