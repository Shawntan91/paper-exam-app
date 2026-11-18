import { Question, QuestionType } from "../types/question";

export function normalizeMathFormulas(text: string): string {
  let res = text;

  res = res.replace(/lim\s*([a-zA-Z])\s*(?:→|->|\\to)\s*([0-9a-zA-Z\+\-\^\\]+)/gi, "\\lim_{$1 \\to $2}");
  res = res.replace(/([a-zA-Z])\s*(?:→|->)\s*([0-9a-zA-Z\+\-\^\\]+)/g, "$1 \\to $2");

  res = res.replace(/√\s*(\([^\)]+\)|[0-9a-zA-Z]+)/g, (_, inner) => {
    const clean = inner.startsWith("(") && inner.endsWith(")") ? inner.slice(1, -1) : inner;
    return `\\sqrt{${clean}}`;
  });

  res = res.replace(/∫\s*/g, "\\int ");
  res = res.replace(/∞/g, "\\infty");

  const greekMap: Record<string, string> = {
    "α": "\\alpha", "β": "\\beta", "γ": "\\gamma", "δ": "\\delta",
    "θ": "\\theta", "λ": "\\lambda", "μ": "\\mu", "π": "\\pi",
    "σ": "\\sigma", "ω": "\\omega", "Δ": "\\Delta"
  };
  for (const [char, latex] of Object.entries(greekMap)) {
    res = res.replaceAll(char, latex);
  }

  return res;
}

interface PassageInfo {
  id: string;
  title: string;
  content: string;
  startIdx: number;
}

/**
 * Robustly detects English reading passages and Cloze tests (Use of English, 完形填空, Passage 1, Text 1).
 */
function extractReadingPassages(text: string): PassageInfo[] {
  const passages: PassageInfo[] = [];

  const headerRegex = /(?:^|\n+)[ \t]*(?:#*\s*|【\s*|\[\s*)?(?:(?:(?:Section\s*[I一1]\s*)?(?:Use\s*of\s*English|英语知识运用|完形填空|完型填空|Cloze(?:\s*Test)?))|(?:(?:Passage|Text)\s*([A-Za-z0-9一二三四IVX]+))|(?:Reading\s*Comprehension\s*(?:(?:Passage|Text)\s*([A-Za-z0-9一二三四IVX]+))?)|(?:(?:Directions\s*:[^\n]*)?Questions\s*(\d+)\s*(?:to|[-~至到])\s*(\d+)(?:\s*are\s*based\s*on\s*the\s*following\s*reading\s*passage)?)|(?:Exercise\s*(\d+))|(?:Directions\s*:[^\n]*numbered\s*blanks?[^\n]*))/gi;

  const matches: { index: number; title: string }[] = [];
  let m: RegExpExecArray | null;

  while ((m = headerRegex.exec(text)) !== null) {
    const rawMatch = m[0];
    let cleanTitle = "Reading Passage";

    if (/(?:Use\s*of\s*English|英语知识运用|完形|Cloze)/i.test(rawMatch)) {
      cleanTitle = "Section I Use of English (完形填空)";
    } else if (m[1] || m[2]) {
      const titleVal = m[1] || m[2];
      cleanTitle = titleVal.startsWith("Passage") || titleVal.startsWith("Text")
        ? titleVal
        : `Passage ${titleVal}`;
    } else if (m[3] && m[4]) {
      cleanTitle = `Questions ${m[3]}-${m[4]}`;
    } else if (m[5]) {
      cleanTitle = `Exercise ${m[5]}`;
    }

    matches.push({
      index: m.index,
      title: cleanTitle,
    });
  }

  for (let i = 0; i < matches.length; i++) {
    const cur = matches[i];
    const next = matches[i + 1];
    const chunk = text.slice(cur.index, next ? next.index : undefined);

    // Look for where the first question starts in this chunk:
    // Requires question number followed by Option A to avoid false-matching in-passage [1] blanks
    const qMatch = /(?:^|\n+)\s*(?:(?:第\s*(\d{1,3})\s*题)|(?:Question\s*(\d{1,3}))|(?:Q(\d{1,3}))|(?:\(?（?\[?(\d{1,3})[\)\]）]?[、．\.:：\s]+))\s*(?:\[A\]|\(A\)|（A）|A[\)\.\:、．\-]|\bA\s+)/i.exec(chunk);

    let content = chunk;
    if (qMatch && qMatch.index > 30) {
      content = chunk.slice(0, qMatch.index);
    }

    content = content.trim();
    if (content.length > 50) {
      passages.push({
        id: `passage-${i + 1}`,
        title: cur.title,
        content,
        startIdx: cur.index,
      });
    }
  }

  return passages;
}

const QUESTION_PATTERNS = [
  "第\\s*(\\d{1,3})\\s*题",
  "Question\\s*(\\d{1,3})[\\.:\\s]",
  "Q(\\d{1,3})[\\.:\\s]",
  "\\(?（?\\[?(\\d{1,3})[\\)\\]）]?[、．\\.:：\\s]+",
  "（(\\d{1,3})）\\s*",
  "\\((\\d{1,3})\\)\\s*",
  "\\[(\\d{1,3})\\]\\s*",
  "(\\d{1,3})\\s+(?=[A-Za-z\\u4e00-\\u9fa5\"'“])"
];

const FULL_QUESTION_REGEX = new RegExp(
  "(?:^|\\n+)(?:" + QUESTION_PATTERNS.map((p) => `(?:${p})`).join("|") + ")",
  "g"
);

const OPT_DELIM = "(?:^|[\\n\\r]+|\\s+)";
const BRACKET_OR_PUNCT_KEY = "(?:(?:\\[([A-H])\\])|(?:\\(([A-H])\\))|(?:（([A-H])）)|(?:([A-H])[\\)\\.\\:、．\\-]))";
const NAKED_KEY = "(?:(?:^|[\\n\\r]+|\\s{2,})([A-H])\\s+)";

const FULL_OPTION_REGEX = new RegExp(
  "(?:" + OPT_DELIM + BRACKET_OR_PUNCT_KEY + "|" + NAKED_KEY + ")" +
  "\\s*([\\s\\S]*?)(?=(?:" + OPT_DELIM + BRACKET_OR_PUNCT_KEY + "|" + NAKED_KEY + ")|$)",
  "g"
);

const FIRST_OPT_REGEX = new RegExp(
  "(?:" + OPT_DELIM + "(?:\\[A\\]|\\(A\\)|（A）|A[\\)\\.\\:、．\\-]))|(?:(?:^|[\\n\\r]+|\\s{2,})A\\s+)"
);


export interface ParsedPointRules {
  singlePoints: number;
  multiPoints: number;
}

/**
 * Extracts single-choice and multiple-choice point values per question from paper headers/instructions.
 */
export function extractSectionPointsFromHeader(rawText: string): ParsedPointRules {
  let singlePoints = 1;
  let multiPoints = 2;

  const headChunk = rawText.slice(0, 4000);

  // Explicit single-choice section score rule, e.g. "单项选择题，每题2分" or "单选题（每小题1.5分）"
  const singleMatch =
    headChunk.match(/(?:单项选择(?:题)?|单选(?:题)?)[^。\n\r]{0,40}?每(?:小)?题\s*(\d+(?:\.\d+)?)\s*分/i) ||
    headChunk.match(/(?:^|\n)[^\n]{0,30}选择题[^\n]{0,40}?每(?:小)?题\s*(\d+(?:\.\d+)?)\s*分/i);
  if (singleMatch) {
    const val = parseFloat(singleMatch[1]);
    if (val > 0 && val <= 20) singlePoints = val;
  } else {
    const genericPerQ = headChunk.match(/每(?:小)?题\s*(\d+(?:\.\d+)?)\s*分/i);
    if (genericPerQ && !/(?:多项选择|多选题)/.test(headChunk.slice(0, (genericPerQ.index || 0) + 20))) {
      const val = parseFloat(genericPerQ[1]);
      if (val > 0 && val <= 20) singlePoints = val;
    } else {
      const totalInfer = headChunk.match(/共\s*(\d+)\s*(?:小)?题[^。\n\r]{0,20}?共\s*(\d+(?:\.\d+)?)\s*分/);
      if (totalInfer) {
        const cnt = parseInt(totalInfer[1], 10);
        const tot = parseFloat(totalInfer[2]);
        if (cnt > 0 && tot > 0 && tot % cnt === 0) {
          singlePoints = tot / cnt;
        }
      }
    }
  }

  const multiMatch = headChunk.match(/(?:多项选择(?:题)?|多选(?:题)?)[^。\n\r]{0,40}?每(?:小)?题\s*(\d+(?:\.\d+)?)\s*分/i);
  if (multiMatch) {
    const val = parseFloat(multiMatch[1]);
    if (val > 0 && val <= 20) multiPoints = val;
  }

  return { singlePoints, multiPoints };
}

/**
 * Extracts multiple choice questions from document text.
 * Highly resilient to English & Chinese exam formatting variations.
 */
export function extractMultipleChoiceQuestions(
  rawText: string,
  officialAnswerMap: Record<number, string> = {},
  pageMapping?: Record<number, number>
): Question[] {
  let text = rawText;
  const pointRules = extractSectionPointsFromHeader(rawText);

  // Detect multiple choice sections (多选题)
  const multiSectionRegex = /(?:[一二三四五六七八九\d]+[、\.\s]+(?:多项选择题|多选题|多项选择))([\s\S]*)/i;
  const multiSectionMatch = text.match(multiSectionRegex);
  const multiSectionStartIndex = multiSectionMatch && multiSectionMatch.index !== undefined ? multiSectionMatch.index : -1;

  // Extract English reading passages if any
  const passages = extractReadingPassages(text);

  FULL_QUESTION_REGEX.lastIndex = 0;
  const matches: { index: number; qNum: number; fullMatch: string }[] = [];
  let m: RegExpExecArray | null;

  while ((m = FULL_QUESTION_REGEX.exec(text)) !== null) {
    const numStr = m.slice(1).find((x) => x !== undefined);
    if (numStr) {
      const qNum = parseInt(numStr, 10);
      if (!isNaN(qNum) && qNum > 0 && qNum <= 400) {
        matches.push({
          index: m.index,
          qNum,
          fullMatch: m[0],
        });
      }
    }
  }

  const questions: Question[] = [];

  for (let i = 0; i < matches.length; i++) {
    const current = matches[i];
    const next = matches[i + 1];
    const block = text.slice(current.index, next ? next.index : undefined).trim();

    const isInsideMultiSection = multiSectionStartIndex !== -1 && current.index >= multiSectionStartIndex;
    const isIndividuallyMulti = /(?:（多选(?:题)?）|\(多选\)|\【多选题\】|至少有两个选项正确)/.test(block);
    // Politics exam specific: questions 17-33 are standard multiple-choice questions (2 points each)
    const isPoliticsMultiRange = (text.includes("政治") || text.includes("思想政治理论")) && current.qNum >= 17 && current.qNum <= 33;
    const inferredType: QuestionType = (isInsideMultiSection || isIndividuallyMulti || isPoliticsMultiRange) ? "multiple_choice" : "single_choice";

    let matchedPassage: PassageInfo | null = null;
    for (let pIdx = passages.length - 1; pIdx >= 0; pIdx--) {
      if (current.index >= passages[pIdx].startIdx) {
        matchedPassage = passages[pIdx];
        break;
      }
    }

    const parsedQuestion = parseQuestionBlock(
      block,
      current.qNum,
      officialAnswerMap,
      inferredType,
      matchedPassage,
      pageMapping,
      pointRules
    );

    if (parsedQuestion) {
      questions.push(parsedQuestion);
    }
  }

  // Fallback scanner if numbered split yielded 0 questions
  if (questions.length === 0) {
    console.warn("Standard question number split yielded 0 questions, running fallback option-cluster scanner...");
    return parseQuestionsByOptionClusters(text, officialAnswerMap, passages, pointRules);
  }

  return questions;
}

function parseQuestionBlock(
  block: string,
  expectedNumber: number,
  officialAnswerMap: Record<number, string>,
  inferredType: QuestionType,
  matchedPassage: PassageInfo | null,
  pageMapping?: Record<number, number>,
  pointRules: ParsedPointRules = { singlePoints: 1, multiPoints: 2 }
): Question | null {
  FIRST_OPT_REGEX.lastIndex = 0;
  const firstOptionMatch = FIRST_OPT_REGEX.exec(block);
  if (!firstOptionMatch) {
    return null;
  }

  let stem = block.slice(0, firstOptionMatch.index).trim();
  stem = stem.replace(/^(?:第\s*\d+\s*题|Question\s*\d+[:\.\s]*|Q\d+[:\.\s]*|[\(\[（]?\d+[\)\]）]?[、．\.:：\s]+)/i, "").trim();

  let finalType = inferredType;
  if (/(?:（多选(?:题)?）|\(多选\)|\【多选题\】)/.test(stem)) {
    finalType = "multiple_choice";
  }

  const isPassageCloze = !!matchedPassage && /(?:Use\s*of\s*English|英语知识运用|完形|Cloze)/i.test(matchedPassage.title);
  const isCloze = isPassageCloze || stem.length === 0 || /^\(?\d+\)?$/.test(stem);

  if (isCloze) {
    stem = `选出填入文中第 [${expectedNumber}] 处的最佳词汇`;
  }

  const optionsSlice = block.slice(firstOptionMatch.index);
  const options: { A: string; B: string; C: string; D: string; E?: string; F?: string; G?: string; H?: string } = {
    A: "",
    B: "",
    C: "",
    D: "",
  };

  FULL_OPTION_REGEX.lastIndex = 0;
  let optMatch: RegExpExecArray | null;
  while ((optMatch = FULL_OPTION_REGEX.exec(optionsSlice)) !== null) {
    const key = (optMatch[1] || optMatch[2] || optMatch[3] || optMatch[4] || optMatch[5])?.toUpperCase() as "A" | "B" | "C" | "D" | "E" | "F" | "G" | "H";
    const content = (optMatch[6] || "").trim().replace(/\n+/g, " ");
    if (key && (key in options || key === "E" || key === "F" || key === "G" || key === "H")) {
      options[key] = normalizeMathFormulas(content);
    }
  }

  const trailingSectionRegex = /(?:^|\s+)(?:(?:Part\s+(?:[IVX\d]+|[A-C]\b))|(?:Section\s+[A-Z\d]+)|(?:第[一二三四五六七八九\d]+[部分卷节章])|(?:[一二三四五六七八九\d]+[、．.\s]+(?:[ABabⅠⅡ]卷\s*)?(?:单项|多项)?(?:选择题|简答|填空|计算|论述|作文|翻译|写作|书面表达|非选择题|主观题|解答题|分析题|选做题|辨析题|材料分析题)))[\s\S]*/i;
  for (const optKey of ["H", "G", "F", "E", "D", "C", "B", "A"] as const) {
    if (options[optKey]) {
      options[optKey] = options[optKey]!.replace(trailingSectionRegex, "").trim();
      break;
    }
  }

  if (!options.A && !options.B) {
    return null;
  }

  let confidence = 0.96;
  let statusWarning: string | null = null;

  if (!options.C || !options.D) {
    confidence = 0.72;
    statusWarning = "⚠️ 可能存在选项识别错误，请补充缺失选项";
  }

  if (stem.length < 3 && !isCloze) {
    confidence = Math.min(confidence, 0.68);
    statusWarning = "⚠️ 该题可能存在识别错误，请检查题干";
  }

  const officialAns = officialAnswerMap[expectedNumber] || null;
  const hasExplicitMultiFlag =
    /(?:（多选(?:题)?）|\(多选\)|\【多选题\】|至少有两个选项正确)/.test(block);
  if (officialAns && officialAns.length > 1) {
    finalType = "multiple_choice";
  } else if (officialAns && /^[A-H]$/.test(officialAns) && !hasExplicitMultiFlag && inferredType !== "multiple_choice") {
    finalType = "single_choice";
  }

  const points = finalType === "multiple_choice" ? pointRules.multiPoints : pointRules.singlePoints;

  return {
    id: `q-${expectedNumber}-${Date.now().toString(36)}`,
    number: expectedNumber,
    type: finalType,
    points,
    content: normalizeMathFormulas(stem),
    options,
    image: null,
    sourcePage: pageMapping ? pageMapping[expectedNumber] || 1 : 1,
    ocrConfidence: isCloze ? 0.98 : Number(confidence.toFixed(2)),
    officialAnswer: officialAns,
    aiAnswer: null,
    aiConfidence: undefined,
    verifiedAnswer: null,
    explanation: undefined,
    statusWarning: isCloze ? null : statusWarning,
    passageId: matchedPassage ? matchedPassage.id : null,
    passageTitle: matchedPassage ? matchedPassage.title : null,
    passageContent: matchedPassage ? matchedPassage.content : null,
    isCloze,
    clozeBlankNumber: isCloze ? expectedNumber : undefined,
  };
}

/**
 * Fallback scanner when standard line-start question numbers are not found
 */
function parseQuestionsByOptionClusters(
  text: string,
  officialAnswerMap: Record<number, string>,
  passages: PassageInfo[],
  pointRules: ParsedPointRules = { singlePoints: 1, multiPoints: 2 }
): Question[] {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const questions: Question[] = [];
  let currentStem = "";
  let currentOptions: Record<string, string> = {};
  let currentQNum = 1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const optMatch = line.match(/^[\(\[（]?([A-H])[\)\]）]?[\.、．:：\s\-]\s*(.*)$/i);

    if (optMatch) {
      const key = optMatch[1].toUpperCase();
      // 若上一题刚在 D 处落库，紧接着出现 E-H 选项（如新题型 7 选 5），自动追加到上一题
      if (
        (key === "E" || key === "F" || key === "G" || key === "H") &&
        !currentStem &&
        Object.keys(currentOptions).length === 0 &&
        questions.length > 0
      ) {
        (questions[questions.length - 1].options as Record<string, string>)[key] = normalizeMathFormulas(
          optMatch[2]
        );
        continue;
      }
      currentOptions[key] = optMatch[2];

      if (key === "D" || (currentOptions.A && currentOptions.B && currentOptions.C)) {
        if (currentStem) {
          const numMatch = currentStem.match(/(?:^|\D)(\d{1,3})(?:[\.、\s\)\:]|$)/);
          const qNum = numMatch ? parseInt(numMatch[1], 10) : currentQNum;

          const isMulti = (officialAnswerMap[qNum] && officialAnswerMap[qNum].length > 1) || /(?:多选|至少有两个)/.test(currentStem);
          questions.push({
            id: `q-${qNum}-${Date.now().toString(36)}`,
            number: qNum,
            type: isMulti ? "multiple_choice" : "single_choice",
            points: isMulti ? pointRules.multiPoints : pointRules.singlePoints,
            content: normalizeMathFormulas(currentStem),
            options: {
              A: currentOptions.A || "",
              B: currentOptions.B || "",
              C: currentOptions.C || "",
              D: currentOptions.D || "",
            },
            image: null,
            sourcePage: 1,
            ocrConfidence: 0.88,
            officialAnswer: officialAnswerMap[qNum] || null,
            aiAnswer: null,
            statusWarning: !currentOptions.D ? "⚠️ 可能存在选项识别错误" : null,
            passageId: passages.length > 0 ? passages[0].id : null,
            passageTitle: passages.length > 0 ? passages[0].title : null,
            passageContent: passages.length > 0 ? passages[0].content : null,
          });

          currentQNum = qNum + 1;
          currentStem = "";
          currentOptions = {};
        }
      }
    } else {
      if (!currentOptions.A) {
        currentStem += (currentStem ? "\n" : "") + line;
      }
    }
  }

  return questions;
}
