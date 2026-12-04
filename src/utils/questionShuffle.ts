import { OptionKey, Question } from "@/types/question";
import { canonicalChoiceAnswer } from "@/utils/answerUtils";

const ALL_OPT_KEYS: OptionKey[] = ["A", "B", "C", "D", "E", "F", "G", "H"];

/**
 * Fisher-Yates shuffle returning a new array without mutating the input.
 */
export function shuffleArray<T>(items: T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Shuffle choice options on a question and remap its answer keys consistently.
 */
export function shuffleQuestionOptionsAndRemap(q: Question): Question {
  if (q.type === "fill_in_blank" || !q.options) return q;

  const presentEntries = ALL_OPT_KEYS
    .filter((k) => q.options[k] !== undefined && q.options[k] !== null && q.options[k]!.trim() !== "")
    .map((k) => ({ origKey: k, text: q.options[k]! }));

  if (presentEntries.length <= 1) return q;

  const permuted = shuffleArray(presentEntries);
  const targetKeys = presentEntries.map((e) => e.origKey);
  const newOptions: Question["options"] = {};
  const origToNew: Record<string, OptionKey> = {};

  permuted.forEach((entry, idx) => {
    const newKey = targetKeys[idx];
    newOptions[newKey] = entry.text;
    origToNew[entry.origKey] = newKey;
  });

  const remapAnswerStr = (ans?: string | null): string | null | undefined => {
    if (!ans) return ans;
    const canon = canonicalChoiceAnswer(ans);
    if (!canon) return ans;
    return canon
      .split("")
      .map((ch) => origToNew[ch] || ch)
      .sort()
      .join("");
  };

  return {
    ...q,
    options: newOptions,
    officialAnswer: remapAnswerStr(q.officialAnswer),
    verifiedAnswer: remapAnswerStr(q.verifiedAnswer),
    aiAnswer: remapAnswerStr(q.aiAnswer),
    optionsShuffled: true,
  };
}
