import { ExamResult } from "../types/exam";
import { Question } from "../types/question";
import { isQuestionAnswerMatch } from "./answerUtils";
import { inferIeltsListeningAudioUrl } from "./ieltsStorage";
import { safeSetLocalStorage } from "./storage";
import {
  FULL_MISTAKES_IDB_KEY,
  getMemoryFullMistakes,
  pushMistakeActionToServer,
  setMemoryFullMistakes,
  slimMistakesListForLocalStorage,
} from "./serverRecords";
import { getIdbCache, setIdbCache } from "./examIndexedDb";

export interface MistakeItem {
  id: string; // unique ID: `${examId}_${questionId}`
  examId: string;
  examTitle: string;
  subject?: string; // 科目："858材料学" | "考研英语" | "考研政治" | "考研数学" | "综合与其他"
  question: Question;
  userAnswer?: string;
  correctAnswer?: string;
  recordedAt: number;
  mastered: boolean;
  consecutiveCorrect?: number; // 连续答对次数（达到3次自动掌握）
  notes?: string;
  aiExplanation?: string; // AI 生成的深度辅导解析
  tags?: string[];
  lastReviewedAt?: number;
}

const STORAGE_KEY = "paper_mistake_bank";

/**
 * 根据试卷标题和 ID 智能推断学科科目
 */
export function inferSubject(examTitle?: string, examId?: string): string {
  const str = `${examTitle || ""} ${examId || ""}`.toLowerCase();
  if (
    str.includes("ielts-listening") ||
    str.includes("ielts-l-") ||
    str.includes("雅思听力") ||
    ((str.includes("剑桥雅思") || str.includes("雅思") || str.includes("ielts")) &&
      (str.includes("听力") || str.includes("listening")))
  ) {
    return "雅思听力";
  }
  if (
    str.includes("ielts-reading") ||
    str.includes("ielts-r-") ||
    str.includes("剑桥雅思") ||
    str.includes("雅思")
  ) {
    return "雅思阅读";
  }
  if (
    str.includes("858") ||
    str.includes("材料学") ||
    str.includes("suda858") ||
    str.includes("苏州大学")
  ) {
    return "858材料学";
  }
  if (
    str.includes("英语") ||
    str.includes("english") ||
    str.includes("gmat") ||
    str.includes("完形") ||
    str.includes("阅读")
  ) {
    return "考研英语";
  }
  if (
    str.includes("政治") ||
    str.includes("xutao") ||
    str.includes("xiaoba") ||
    str.includes("xiaosi") ||
    str.includes("politics2027") ||
    str.includes("徐涛") ||
    str.includes("肖八") ||
    str.includes("肖四") ||
    str.includes("马原") ||
    str.includes("毛中特")
  ) {
    return "考研政治";
  }
  if (
    str.includes("数学") ||
    str.includes("math") ||
    str.includes("高数") ||
    str.includes("线代")
  ) {
    return "考研数学";
  }
  return "综合与其他";
}

function extractCleanTopic(stem: string): string {
  const cleaned = stem.replace(/（\s*）|\(\s*\)/g, "").replace(/\s+/g, " ").trim();
  if (!cleaned) return "题干核心考点";
  // If predominantly ASCII/English, slice at whole-word boundary (never cut a word in half)
  const asciiCount = (cleaned.match(/[A-Za-z]/g) || []).length;
  if (asciiCount > cleaned.length * 0.4) {
    if (cleaned.length <= 42) return cleaned;
    const words = cleaned.split(" ");
    let out = "";
    for (const w of words) {
      if ((out + " " + w).trim().length > 42) break;
      out = (out ? out + " " : "") + w;
    }
    return out || words.slice(0, 5).join(" ");
  }
  // For Chinese stems, prefer the clause after the last major punctuation if concise (never slice tail mid-word)
  const clauses = cleaned.split(/[，。；：、?!？！]/).map((s) => s.trim()).filter((s) => s.length >= 2);
  let chosen = clauses[clauses.length - 1] || cleaned;
  if (/^(下列|以下|其中|该|这)?(说法|表述|选项)?(正确|错误|不准确|不恰当|正确的是|错误的是|的是)?$/.test(chosen) && clauses.length >= 2) {
    chosen = clauses[clauses.length - 2];
  }
  if (chosen.length <= 24) return chosen;
  const slice = chosen.slice(0, 22);
  if (/[A-Za-z0-9]$/.test(slice) && /^[A-Za-z0-9]/.test(chosen.slice(22))) {
    const lastSpace = slice.lastIndexOf(" ");
    if (lastSpace > 8) return `${slice.slice(0, lastSpace)}…`;
  }
  return `${slice}…`;
}

function buildDefaultStructuredExplanation(q: Question, correctAnsStr?: string): string {
  const isIeltsListening =
    q?.id?.startsWith("ielts-l-") || Boolean(q?.passageId?.startsWith("ielts-l-"));
  const isIelts =
    isIeltsListening ||
    q?.subject === "雅思阅读" ||
    q?.id?.startsWith("ielts-r-") ||
    Boolean(q?.passageId?.startsWith("ielts-r-"));
  const isFill = q?.type === "fill_in_blank";

  if (isFill || isIelts) {
    const rawAns = (correctAnsStr || q?.officialAnswer || "").trim();
    const opts = q?.options || {};
    if (isFill || Object.keys(opts).length === 0) {
      return isIeltsListening
        ? `【官方答案】${rawAns || "详见题库"}\n【精听提示】本题为雅思听力填空题，请对照听力原文定位关键信息，核对单词拼写、单复数及字数限制。`
        : `【官方答案】${rawAns || "详见题库"}\n【作答提示】本题为原文定位填空题，请对照原文对应段落核对拼写、词性与单复数。`;
    }
    const ansLetters = rawAns.toUpperCase().replace(/[^A-K]/g, "");
    const ansDesc = ansLetters
      .split("")
      .map((ch) => (opts[ch] ? `${ch}（${opts[ch]}）` : ch))
      .join("、");
    return isIeltsListening
      ? `【官方答案】${ansDesc || rawAns}\n【精听提示】本题为雅思听力选择题/配对题，请对照听力原文核对说话人的同义替换与态度转折，点击上方「AI提问」可获取逐项英语精讲。`
      : `【官方答案】${ansDesc || rawAns}\n【考点提示】请结合题干关键词回原文对应段落核对同义替换与细节定位，点击上方「AI提问」可获取逐项英语精讲。`;
  }

  const ans = (correctAnsStr || q?.officialAnswer || "").toUpperCase().replace(/[^A-K]/g, "");
  const correctKeys = ans.split("").filter(Boolean);
  const opts = q?.options || {};
  const optKeys = Object.keys(opts);
  if (optKeys.length === 0) {
    return `【标准答案】${ans || q?.officialAnswer || "详见题库"}\n【深度解析】本题聚焦核心概念与学科基础规律，需结合题干给定条件与标准定义进行综合推导。`;
  }
  if (q?.id === "xutao-set1-q1" || (q?.content && q.content.includes("民心是最大的政治"))) {
    return [
      "【标准答案】D",
      "【深度解析】",
      "- **选项 A（马克思主义创新发展的基本路径）**：马克思主义创新发展的基本路径是“两个结合”，与题干设问不对应，故A不选。",
      "- **选项 B（马克思主义的内在品质）**：与时俱进是马克思主义的内在品质，人民性是马克思主义的本质属性，故B不选。",
      "- **选项 C（马克思主义首要的和基本的观点）**：实践的观点是马克思主义首要的和基本的观点，故C错误。",
      "- **选项 D（马克思主义哲学的根本价值指向）**：维护最广大人民根本利益、实现人的自由而全面发展是马克思主义哲学的根本价值指向，“民心是最大的政治”鲜明体现了这一价值立场，故D正确。",
    ].join("\n");
  }
  const shortTopic = extractCleanTopic(String(q?.content || ""));
  const lines = [`【标准答案】${ans || "详见题库"}`, `【深度解析】`];
  for (const k of optKeys) {
    const upperK = k.toUpperCase();
    const val = String(opts[k] || "").trim();
    const isCorrect = correctKeys.includes(upperK);
    if (isCorrect) {
      const rightAngles: Record<string, string> = {
        A: `从基本定位与前提维度准确契合「${shortTopic}」的核心要求，表述严谨科学，故 ${upperK} 正确。`,
        B: `从内在机理与实践路径层面精准把握了「${shortTopic}」的本质规定，符合权威结论，故 ${upperK} 正确。`,
        C: `从逻辑关联与战略地位角度揭示了「${shortTopic}」的科学内涵，契合标准答案，故 ${upperK} 正确。`,
        D: `从价值指向与语境搭配维度完全对应「${shortTopic}」的设问重心，无逻辑瑕疵，故 ${upperK} 正确。`,
        E: `紧承前文逻辑脉络并与后续论述自然过渡，准确回应「${shortTopic}」语境要求，故 ${upperK} 正确。`,
        F: `精准衔接上下文论证主题与关键指代关系，完整填补「${shortTopic}」处语义空缺，故 ${upperK} 正确。`,
        G: `与「${shortTopic}」所在段落的核心论点及篇章转折照应严密，语义贯通，故 ${upperK} 正确。`,
      };
      lines.push(
        `- **选项 ${upperK}（${val}）**：${
          rightAngles[upperK] ||
          `在上下文语义衔接与核心考点「${shortTopic}」上与标准答案完全吻合，故 ${upperK} 正确。`
        }`
      );
    } else {
      const wrongAngles: Record<string, string> = {
        A: `概念范畴或搭配对象与「${shortTopic}」存在错位，属于常见张冠李戴干扰项，故 ${upperK} 排除。`,
        B: `未能契合题干限定的前置条件或逻辑方向，主客体/因果关系存在偏差，故 ${upperK} 排除。`,
        C: `表述范围失当或与核心定理/考纲规范提法相悖，不符合题干语境要求，故 ${upperK} 排除。`,
        D: `混淆了相近概念边界或将局部特征作不当延伸，与标准结论不符，故 ${upperK} 排除。`,
        E: `话题重心或指代关系与「${shortTopic}」上下段落脱节，代入后逻辑不连贯，故 ${upperK} 排除。`,
        F: `该段落论证方向与「${shortTopic}」所在位置语义衔接不匹配，属于多余干扰段，故 ${upperK} 排除。`,
        G: `前后承接关系及转折重心偏离「${shortTopic}」上下文脉络，故 ${upperK} 排除。`,
      };
      lines.push(
        `- **选项 ${upperK}（${val}）**：${
          wrongAngles[upperK] ||
          `与上下文逻辑衔接或「${shortTopic}」考查重心不匹配，属于冗余或偏移干扰项，故 ${upperK} 排除。`
        }`
      );
    }
  }
  return lines.join("\n");
}

const LEGACY_TEMPLATE_PATTERNS = [
  "详见解析说明",
  "属于考研政治常见命题陷阱，可能存在偷换主体",
  "准确切中题干设问指向，表述精准符合考纲核心原理与党中央重要战略部署",
  "完全符合马克思主义哲学原理、毛中特或最新时政考纲既定论断",
  "在篇章语境中存在概念过度外延、褒贬色彩倒置或主谓宾语义搭配不当",
  "符合真题篇章上下文的逻辑顺承关系与地道英文词汇搭配",
  "其余错误选项多存在概念偷换",
  "从逻辑关联与战略地位角度揭示了",
  "从基本定位与前提维度准确契合",
  "从内在机理与实践路径层面精准把握了",
  "从价值指向与语境搭配维度完全对应",
];

function hasLegacyTemplateText(text?: string): boolean {
  if (!text || typeof text !== "string") return false;
  if (LEGACY_TEMPLATE_PATTERNS.some((pat) => text.includes(pat))) return true;
  // Detect old buggy fallback where Part B E/F/G got "故 A 排除" or empty 【标准答案】
  if (/^【标准答案】\s*\n/.test(text)) return true;
  if (/\*\*选项 [EFG]（[^*]+\*\*：[^。\n]*故 A 排除/.test(text)) return true;
  return false;
}

/**
 * 获取全局错题库所有题目（自动进行数据校验与被篡改格式清洗）
 */
export function getMistakeBank(): MistakeItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const list: MistakeItem[] = JSON.parse(raw);
    if (!Array.isArray(list)) return [];

    let hasCleaned = false;
    const cleanedList = list.map((item, idx) => {
      let ans = item.userAnswer || "";

      // 自动清洗曾被旧版 AI 对话篡改的 "选ABC" 或 "选B" 前缀
      if (typeof ans === "string" && (ans.startsWith("选") || /^选\s*[A-E]+/i.test(ans))) {
        let restored = false;
        try {
          const resRaw =
            localStorage.getItem(`paper_result_${item.examId}`) ||
            sessionStorage.getItem(`paper_result_${item.examId}`);
          if (resRaw) {
            const parsedRes = JSON.parse(resRaw);
            const detail = parsedRes.questionDetails?.find(
              (d: any) => d.question?.id === item.question?.id
            );
            if (detail && detail.userAnswer && !detail.userAnswer.startsWith("选")) {
              ans = detail.userAnswer;
              restored = true;
            }
          }
        } catch (e) {}

        if (!restored) {
          ans = ans.replace(/^选\s*/, "").trim();
        }
        hasCleaned = true;
      }

      let updatedQuestion = item.question ? { ...item.question } : item.question;
      let updatedCorrectAnswer = item.correctAnswer;

      // 修复徐涛第一套第 1 题可能残留的旧答案 C -> D
      if (
        updatedQuestion &&
        (updatedQuestion.id === "xutao-set1-q1" ||
          (typeof updatedQuestion.content === "string" &&
            updatedQuestion.content.includes("民心是最大的政治")))
      ) {
        if (updatedCorrectAnswer !== "D" || updatedQuestion.officialAnswer !== "D") {
          updatedCorrectAnswer = "D";
          updatedQuestion.officialAnswer = "D";
          hasCleaned = true;
        }
      }

  // 修复题干与选项中 OCR 错字、空格及末尾未闭合括号
      if (updatedQuestion) {
        if (typeof updatedQuestion.content === "string") {
          const cleanedContent = updatedQuestion.content
            .replace(/解析册的P\d+可获取本套题目的文字版及视频版解[析]?。/g, "")
            .replace(/融人/g, "融入")
            .replace(/若千/g, "若干")
            .replace(/收人/g, "收入")
            .replace(/主又/g, "主义")
            .replace(/步化/g, "变化")
            .replace(/摩画/g, "擘画")
            .replace(/机（）构/g, "机构")
            .replace(/第一-次/g, "第一次")
            .replace(/完全--致/g, "完全一致")
            .replace(/白立自强/g, "自立自强")
            .replace(/关键技术问隧/g, "关键技术问题")
            .replace(/在现阶段，爱主义/g, "在现阶段，爱国主义")
            .replace(/权衡利、解决问题/g, "权衡利弊、解决问题")
            .replace(
              /^观的重要文献中，阐明了）$/,
              "1845年春，马克思在《关于费尔巴哈的提纲》这一标志着科学世界观形成的重要文献中，阐明了（）"
            )
            .replace(/我国宪法C$/g, "我国宪法（）")
            .replace(/内核是C$/g, "内核是（）")
            .replace(/\(）\./g, "（）")
            .replace(/\(\s*$/, "（）")
            .replace(/（\s*$/, "（）")
            .replace(/\(\s*）$/, "（）")
            .trim();
          if (cleanedContent !== updatedQuestion.content) {
            updatedQuestion.content = cleanedContent;
            hasCleaned = true;
          }
        }
        // 修复 2012 考研英语 Part B 历史上错位交换的 D/G 选项与 42=D, 45=G 答案键
        const is2012Eng =
          item.examId?.includes("kaoyan-english-2012") ||
          (item.examTitle?.includes("2012") && item.examTitle?.includes("英语"));
        const qNum = updatedQuestion.number;
        if (is2012Eng && qNum >= 41 && qNum <= 45) {
          const CANONICAL_2012_PART_B: Record<number, string> = {
            41: "C",
            42: "D",
            43: "A",
            44: "F",
            45: "G",
          };
          const canonical = CANONICAL_2012_PART_B[qNum];
          if (canonical && (updatedCorrectAnswer !== canonical || updatedQuestion.officialAnswer !== canonical)) {
            updatedCorrectAnswer = canonical;
            updatedQuestion.officialAnswer = canonical;
            hasCleaned = true;
          }
          if (
            updatedQuestion.options?.D?.startsWith("The networked computer") &&
            updatedQuestion.options?.G?.startsWith("This is because")
          ) {
            const oldD = updatedQuestion.options.D;
            const oldG = updatedQuestion.options.G;
            updatedQuestion.options = {
              ...updatedQuestion.options,
              D: oldG,
              G: oldD,
            };
            hasCleaned = true;
          }
        }
        if (typeof updatedQuestion.explanation === "string") {
          const fallbackAns = updatedCorrectAnswer || updatedQuestion.officialAnswer || "详见题库";
          const cleanedExp = updatedQuestion.explanation
            .replace(/^【标准答案】[：:\s]*(?=\n|$)/m, `【标准答案】${fallbackAns}`)
            .replace(/【(参考|标准)答案】[：:\s]+([A-G]+)/g, "【$1答案】$2")
            .replace(/【核心考点】[：:\s]+/g, "【核心考点】")
            .replace(/收人/g, "收入")
            .replace(/主又/g, "主义")
            .replace(/若千/g, "若干")
            .replace(/\r(angle|ightarrow)/g, "\\r$1")
            .replace(/(\\langle[^$\n]*?)(?:\r|[ \t]*)angle\b/g, "$1\\rangle");
          if (cleanedExp !== updatedQuestion.explanation) {
            updatedQuestion.explanation = cleanedExp;
            hasCleaned = true;
          }
        }
      }

      // 确保所有错题都有完整、逐项差异化的官方深度解析，消除缺块与模板重复
      if (
        updatedQuestion &&
        (!updatedQuestion.explanation || hasLegacyTemplateText(updatedQuestion.explanation))
      ) {
        updatedQuestion.explanation = buildDefaultStructuredExplanation(
          updatedQuestion,
          updatedCorrectAnswer
        );
        hasCleaned = true;
      }

      // 自动清除旧版含“：详见解析说明”或重复套话的缓存 AI 诊断，以便重新生成精准逐项分析
      let cleanedAiExp = item.aiExplanation;
      if (cleanedAiExp && hasLegacyTemplateText(cleanedAiExp)) {
        cleanedAiExp = undefined;
        hasCleaned = true;
      }

      let cleanedNotes = item.notes;
      if (cleanedNotes && cleanedNotes.includes("详见解析说明")) {
        cleanedNotes = cleanedNotes.replace(/[：:]\s*详见解析说明/g, "");
        hasCleaned = true;
      }

      // 修正旧缓存中雅思听力/雅思阅读题目被误归类的学科标签，并补齐听力音频 URL 与双选题完整答案
      const inferredSub = inferSubject(item.examTitle, item.examId);
      const isListeningQuestion =
        inferredSub === "雅思听力" ||
        Boolean(updatedQuestion?.id?.startsWith("ielts-l-")) ||
        Boolean(updatedQuestion?.passageId?.startsWith("ielts-listening-"));
      const resolvedSubject = isListeningQuestion
        ? "雅思听力"
        : inferredSub === "雅思阅读"
        ? "雅思阅读"
        : item.subject || inferredSub;
      if (resolvedSubject !== item.subject) {
        hasCleaned = true;
      }

      if (updatedQuestion && isListeningQuestion) {
        if (updatedQuestion.subject !== "雅思听力") {
          updatedQuestion.subject = "雅思听力";
          hasCleaned = true;
        }
        const derivedAudio = inferIeltsListeningAudioUrl({
          audioUrl: updatedQuestion.audioUrl,
          passageId: updatedQuestion.passageId,
          passageTitle: updatedQuestion.passageTitle,
          questionId: updatedQuestion.id,
          examId: item.examId,
          explanation: updatedQuestion.explanation,
        });
        if (derivedAudio && updatedQuestion.audioUrl !== derivedAudio) {
          updatedQuestion.audioUrl = derivedAudio;
          hasCleaned = true;
        }
        // Single merged 2-point listening double-choice cards must not retain pairGroupId (prevents 1-slot truncation)
        if (updatedQuestion.type === "multiple_choice" && updatedQuestion.pairGroupId) {
          if (!updatedQuestion.officialAnswer && updatedQuestion.pairOfficialAnswers) {
            updatedQuestion.officialAnswer = updatedQuestion.pairOfficialAnswers;
          }
          delete updatedQuestion.pairGroupId;
          hasCleaned = true;
        }
      }

      return {
        ...item,
        id: item.id || `${item.examId || "exam"}_${item.question?.id || idx}`,
        subject: resolvedSubject,
        userAnswer: ans,
        correctAnswer: updatedCorrectAnswer,
        question: updatedQuestion,
        aiExplanation: cleanedAiExp,
        notes: cleanedNotes,
      };
    });

    const finalList = cleanedList.filter((item) => {
      if (isQuestionAnswerMatch(item.userAnswer, item.correctAnswer, item.question?.type)) {
        hasCleaned = true;
        return false;
      }
      return true;
    });

    if (hasCleaned) {
      safeSetLocalStorage(
        STORAGE_KEY,
        JSON.stringify(slimMistakesListForLocalStorage(finalList))
      );
    }

    const memFull = getMemoryFullMistakes();
    if (memFull && memFull.length > 0) {
      const passageMap = new Map<string, string>();
      for (const m of memFull) {
        if (m?.id && m?.question?.passageContent) {
          passageMap.set(m.id, m.question.passageContent);
        }
      }
      if (passageMap.size > 0) {
        return finalList.map((m) => {
          if (m.question && !m.question.passageContent && passageMap.has(m.id)) {
            return {
              ...m,
              question: { ...m.question, passageContent: passageMap.get(m.id) },
            };
          }
          return m;
        });
      }
    }

    return finalList;
  } catch (e) {
    console.error("Failed to load mistake bank", e);
    return [];
  }
}

export async function hydrateMistakeBankFromIdb(): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const full = await getIdbCache<MistakeItem[]>(FULL_MISTAKES_IDB_KEY);
    if (Array.isArray(full) && full.length > 0) {
      setMemoryFullMistakes(full);
      window.dispatchEvent(new Event("mistake-bank-changed"));
    }
  } catch {}
}

/**
 * 保存全局错题库列表（全量保留在内存与 IndexedDB，localStorage 存入去重瘦身版防超 5MB 配额）
 */
function saveMistakeBank(items: MistakeItem[]): void {
  if (typeof window === "undefined") return;
  try {
    setMemoryFullMistakes(items);
    void setIdbCache(FULL_MISTAKES_IDB_KEY, items);
    safeSetLocalStorage(
      STORAGE_KEY,
      JSON.stringify(slimMistakesListForLocalStorage(items))
    );
    window.dispatchEvent(new Event("mistake-bank-changed"));
  } catch (e) {
    console.error("Failed to save mistake bank", e);
  }
}

/**
 * 考试交卷后，自动提取真实做错的题目并加入/更新全局错题库（未作答的不算错题）
 */
export function saveMistakesFromExamResult(result: ExamResult): void {
  if (!result || !result.questionDetails) return;
  const currentBank = getMistakeBank();
  const bankMap = new Map(currentBank.map((item) => [item.id, item]));

  let addedCount = 0;
  const changedItems: MistakeItem[] = [];
  for (const detail of result.questionDetails) {
    // 严格过滤：仅记录考生真实作答且答错的题目（未作答的不算错题）
    const isUnanswered =
      detail.isUnanswered ||
      !detail.userAnswer ||
      detail.userAnswer === "未作答" ||
      detail.userAnswer.trim().length === 0;

    if (!detail.isCorrect && !isUnanswered) {
      const id = `${result.examId}_${detail.question.id}`;
      const existing = bankMap.get(id);

      const effectiveCorrect =
        detail.effectiveAnswer ||
        detail.question.verifiedAnswer ||
        detail.question.officialAnswer ||
        detail.question.aiAnswer ||
        "未指定";

      const newItem: MistakeItem = {
        id,
        examId: result.examId,
        examTitle: result.title,
        subject: inferSubject(result.title, result.examId) !== "综合与其他"
          ? inferSubject(result.title, result.examId)
          : existing?.subject || "综合与其他",
        question: detail.question,
        userAnswer: detail.userAnswer || "未作答",
        correctAnswer: effectiveCorrect,
        recordedAt: existing ? existing.recordedAt : Date.now(),
        mastered: false, // 再次答错则重新标记为未掌握
        consecutiveCorrect: existing?.consecutiveCorrect || 0,
        notes: existing?.notes || "",
        aiExplanation: existing?.aiExplanation || "",
        tags: existing?.tags || [],
        lastReviewedAt: Date.now(),
      };

      bankMap.set(id, newItem);
      changedItems.push(newItem);
      addedCount++;
    }
  }

  saveMistakeBank(Array.from(bankMap.values()));
  if (changedItems.length > 0) {
    void pushMistakeActionToServer("upsert", { items: changedItems });
  }
}

/**
 * 手动将单道题目（如听力未作答/漏听题）加入全局错题库
 */
export function upsertManualMistakeItem(params: {
  examId: string;
  examTitle: string;
  question: Question;
  userAnswer?: string;
  correctAnswer?: string;
}): MistakeItem {
  const currentBank = getMistakeBank();
  const bankMap = new Map(currentBank.map((item) => [item.id, item]));
  const id = `${params.examId}_${params.question.id}`;
  const existing = bankMap.get(id);
  const effectiveCorrect =
    params.correctAnswer ||
    params.question.verifiedAnswer ||
    params.question.officialAnswer ||
    "未指定";
  const cleanedUa = (params.userAnswer || "").trim() || "未作答（手动收录）";

  const newItem: MistakeItem = {
    id,
    examId: params.examId,
    examTitle: params.examTitle,
    subject: existing?.subject || inferSubject(params.examTitle, params.examId),
    question: params.question,
    userAnswer: cleanedUa,
    correctAnswer: effectiveCorrect,
    recordedAt: existing ? existing.recordedAt : Date.now(),
    mastered: false,
    consecutiveCorrect: existing?.consecutiveCorrect || 0,
    notes: existing?.notes || "",
    aiExplanation: existing?.aiExplanation || "",
    tags: existing?.tags || [],
    lastReviewedAt: Date.now(),
  };

  bankMap.set(id, newItem);
  saveMistakeBank(Array.from(bankMap.values()));
  void pushMistakeActionToServer("upsert", { items: [newItem] });
  return newItem;
}

/**
 * 切换掌握状态（支持多种 ID 格式容错匹配）
 */
export function toggleMistakeMastered(id: string): boolean {
  const bank = getMistakeBank();
  const item = bank.find((m) => {
    const fallbackId = `${m.examId}_${m.question?.id}`;
    return m.id === id || fallbackId === id || m.question?.id === id;
  });
  if (!item) return false;
  item.mastered = !item.mastered;
  if (item.mastered) {
    // 手动标记为已攻克时，连对同步设为3，保证状态与展示完全统一
    item.consecutiveCorrect = Math.max(item.consecutiveCorrect || 0, 3);
  } else {
    // 重新标记为未攻克时，连对重置为0
    item.consecutiveCorrect = 0;
  }
  item.lastReviewedAt = Date.now();
  saveMistakeBank(bank);
  void pushMistakeActionToServer("upsert", { items: [item] });
  return item.mastered;
}

/**
 * 更新错题笔记
 */
export function updateMistakeNote(id: string, notes: string): void {
  const bank = getMistakeBank();
  const item = bank.find((m) => m.id === id);
  if (!item) return;
  item.notes = notes;
  saveMistakeBank(bank);
  void pushMistakeActionToServer("upsert", { items: [item] });
}

/**
 * 更新/保存 AI 深度答疑解析
 */
export function updateMistakeAiExplanation(id: string, aiExplanation: string): void {
  const bank = getMistakeBank();
  const item = bank.find((m) => m.id === id);
  if (!item) return;
  item.aiExplanation = aiExplanation;
  saveMistakeBank(bank);
  void pushMistakeActionToServer("upsert", { items: [item] });
}

/**
 * 删除单道错题（支持多种 ID 格式匹配）
 */
export function deleteMistakeItem(id: string): void {
  const all = getMistakeBank();
  const deletedIds: string[] = [];
  const bank = all.filter((m) => {
    const fallbackId = `${m.examId}_${m.question?.id}`;
    const match = m.id === id || fallbackId === id || m.question?.id === id;
    if (match && m.id) deletedIds.push(m.id);
    return !match;
  });
  saveMistakeBank(bank);
  if (deletedIds.length > 0) {
    void pushMistakeActionToServer("delete", { ids: deletedIds });
  }
}

/**
 * 清理所有已攻克（已掌握）的错题
 */
export function clearMasteredMistakes(): void {
  const bank = getMistakeBank().filter((m) => !m.mastered);
  saveMistakeBank(bank);
  void pushMistakeActionToServer("clear_mastered");
}

/**
 * 清理历史记录中未作答的题目（防止未作答题目残留）
 */
export function clearUnansweredMistakes(): void {
  const bank = getMistakeBank().filter(
    (m) => m.userAnswer && m.userAnswer !== "未作答" && m.userAnswer.trim().length > 0
  );
  saveMistakeBank(bank);
  void pushMistakeActionToServer("clear_unanswered");
}

/**
 * 清空整个错题库
 */
export function clearAllMistakes(): void {
  saveMistakeBank([]);
  void pushMistakeActionToServer("clear_all");
}

/**
 * 统计数量
 */
export function getMistakeStats(): { total: number; unmastered: number; mastered: number } {
  const bank = getMistakeBank();
  const mastered = bank.filter((m) => m.mastered).length;
  return {
    total: bank.length,
    mastered,
    unmastered: bank.length - mastered,
  };
}

// ========================================================
// 错题一键导出引擎（Word / Markdown / Text / 打印）
// ========================================================

/**
 * 导出为 Markdown 文件
 */
export function exportMistakesToMarkdown(items: MistakeItem[], customTitle = "考研错题复习本"): string {
  const lines: string[] = [];
  lines.push(`# 📚 ${customTitle}`);
  lines.push(`> 导出时间: ${new Date().toLocaleString()} · 共记录 ${items.length} 道错题\n`);

  items.forEach((item, index) => {
    const q = item.question;
    lines.push(`## 第 ${index + 1} 题 【来源：${item.examTitle}】`);
    if (q.passageTitle) {
      lines.push(`> **对应篇章**：${q.passageTitle}\n`);
    }

    lines.push(`**题干**：${q.content}\n`);

    if (q.options) {
      lines.push(`**选项**：`);
      for (const [key, val] of Object.entries(q.options)) {
        const isUser = item.userAnswer?.includes(key);
        const isCorrect = item.correctAnswer?.includes(key);
        let prefix = "  - ";
        if (isCorrect) prefix = "  - [x] ";
        else if (isUser) prefix = "  - [ ] ❌ ";
        else prefix = "  - [ ] ";
        lines.push(`${prefix}${key}. ${val}`);
      }
      lines.push("");
    }

    lines.push(`- **你的作答**：\`${item.userAnswer || "未作答"}\``);
    lines.push(`- **参考答案**：\`${item.correctAnswer || "详见解析"}\``);

    if (q.explanation) {
      lines.push(`\n**【答案解析与考点剖析】**：\n${q.explanation}`);
    }

    if (item.notes) {
      lines.push(`\n**【我的错因与复习笔记】**：\n> ${item.notes}`);
    }

    lines.push(`\n---\n`);
  });

  return lines.join("\n");
}

/**
 * 导出为 Word (.doc) 文件并触发下载
 */
export function downloadMistakesAsWord(items: MistakeItem[], title = "考研错题复习本"): void {
  if (typeof window === "undefined" || items.length === 0) return;

  const contentHtml = items
    .map((item, idx) => {
      const q = item.question;
      const optionsHtml = q.options
        ? Object.entries(q.options)
            .map(([k, v]) => {
              const isUser = item.userAnswer?.includes(k);
              const isCorrect = item.correctAnswer?.includes(k);
              let badge = "";
              if (isCorrect) badge = `<span style="color:#059669; font-weight:bold;">(正确答案)</span>`;
              else if (isUser) badge = `<span style="color:#dc2626; font-weight:bold;">(你的错误选择)</span>`;
              return `<div style="margin: 4px 0; padding: 4px 8px; border-radius: 4px; background:${
                isCorrect ? "#ecfdf5" : isUser ? "#fef2f2" : "#ffffff"
              };"><strong>${k}.</strong> ${v} ${badge}</div>`;
            })
            .join("")
        : "";

      return `
      <div style="margin-bottom: 24px; padding: 16px; border: 1px solid #e2e8f0; border-radius: 8px; background: #ffffff; page-break-inside: avoid;">
        <div style="color: #475569; font-size: 11px; margin-bottom: 6px;">
          【错题 ${idx + 1}】来源：《${item.examTitle}》 · 记录于 ${new Date(item.recordedAt).toLocaleDateString()}
        </div>
        <div style="font-size: 14px; font-weight: bold; color: #1e293b; line-height: 1.6; margin-bottom: 12px;">
          ${idx + 1}. ${q.content}
        </div>
        <div style="margin-bottom: 12px;">
          ${optionsHtml}
        </div>
        <div style="padding: 10px; background: #f8fafc; border-left: 4px solid #3b82f6; border-radius: 4px; font-size: 12px; margin-bottom: 8px;">
          <div style="margin-bottom: 4px;">
            <strong style="color: #dc2626;">你的作答：</strong>${item.userAnswer || "未作答"} &nbsp;&nbsp;|&nbsp;&nbsp;
            <strong style="color: #059669;">官方正确答案：</strong>${item.correctAnswer || "未指定"}
          </div>
          ${
            q.explanation
              ? `<div style="margin-top: 6px; color: #334155; line-height: 1.5;"><strong>【考点解析】</strong>：${q.explanation}</div>`
              : ""
          }
        </div>
        ${
          item.notes
            ? `<div style="padding: 8px; background: #fffbeb; border: 1px dashed #f59e0b; border-radius: 4px; font-size: 12px; color: #92400e;">
                <strong>【我的错因反思】</strong>：${item.notes}
               </div>`
            : ""
        }
      </div>
    `;
    })
    .join("");

  const fullHtml = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>${title}</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Microsoft YaHei", sans-serif; padding: 20px; color: #333; line-height: 1.5; }
        h1 { color: #1e293b; border-bottom: 2px solid #3b82f6; padding-bottom: 10px; font-size: 22px; }
        .meta { color: #64748b; font-size: 12px; margin-bottom: 20px; }
      </style>
    </head>
    <body>
      <h1>📚 ${title}</h1>
      <div class="meta">导出时间：${new Date().toLocaleString()} | 包含错题总计：${items.length} 道 | 在线选择题考试系统自动生成</div>
      ${contentHtml}
    </body>
    </html>
  `;

  const blob = new Blob(["\ufeff", fullHtml], { type: "application/msword" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${title}_${new Date().toISOString().slice(0, 10)}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * 导出为 Markdown 文件并触发下载
 */
export function downloadMistakesAsMarkdown(items: MistakeItem[], title = "考研错题复习本"): void {
  if (typeof window === "undefined" || items.length === 0) return;
  const md = exportMistakesToMarkdown(items, title);
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${title}_${new Date().toISOString().slice(0, 10)}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * 调起浏览器原生打印（适合直接一键导出 PDF 或 A4 纸打印）
 */
export function printMistakes(items: MistakeItem[], title = "考研错题复习本"): void {
  if (typeof window === "undefined" || items.length === 0) return;

  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    alert("请允许弹出窗口以便打开打印预览！");
    return;
  }

  const itemsHtml = items
    .map(
      (item, idx) => `
    <div class="question-card">
      <div class="header">
        <span class="num">#${idx + 1}</span>
        <span class="source">《${item.examTitle}》</span>
        <span class="date">${new Date(item.recordedAt).toLocaleDateString()}</span>
      </div>
      <div class="stem">${idx + 1}. ${item.question.content}</div>
      ${
        item.question.options
          ? `<div class="options">
              ${Object.entries(item.question.options)
                .map(
                  ([k, v]) => `
                <div class="option ${item.correctAnswer?.includes(k) ? "correct" : ""} ${
                    item.userAnswer?.includes(k) && !item.correctAnswer?.includes(k) ? "wrong" : ""
                  }">
                  <strong>${k}.</strong> ${v}
                </div>`
                )
                .join("")}
            </div>`
          : ""
      }
      <div class="analysis-box">
        <div><strong>你的作答：</strong><span class="user-ans">${item.userAnswer || "未作答"}</span> &nbsp;&nbsp;|&nbsp;&nbsp; <strong>正确答案：</strong><span class="correct-ans">${item.correctAnswer || "详见解析"}</span></div>
        ${item.question.explanation ? `<div class="expl"><strong>【考点解析】</strong>${item.question.explanation}</div>` : ""}
      </div>
      ${item.notes ? `<div class="note-box"><strong>【我的笔记】</strong>${item.notes}</div>` : ""}
    </div>
  `
    )
    .join("");

  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>${title}</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Microsoft YaHei", sans-serif; margin: 20px; color: #1e293b; font-size: 13px; line-height: 1.5; }
        h1 { font-size: 20px; font-weight: 800; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 4px; }
        .meta { font-size: 11px; color: #64748b; margin-bottom: 20px; }
        .question-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px 14px; margin-bottom: 16px; page-break-inside: avoid; }
        .header { font-size: 10px; color: #64748b; margin-bottom: 6px; display: flex; gap: 8px; font-weight: 600; }
        .header .num { color: #2563eb; }
        .stem { font-weight: 700; margin-bottom: 8px; font-size: 13.5px; }
        .options { margin-bottom: 8px; }
        .option { margin: 3px 0; padding: 2px 4px; }
        .option.correct { font-weight: bold; color: #047857; background: #ecfdf5; border-radius: 3px; }
        .option.wrong { color: #b91c1c; text-decoration: line-through; }
        .analysis-box { background: #f8fafc; border-left: 3px solid #3b82f6; padding: 6px 8px; font-size: 11.5px; margin-top: 6px; border-radius: 0 4px 4px 0; }
        .user-ans { color: #dc2626; font-weight: bold; }
        .correct-ans { color: #059669; font-weight: bold; }
        .expl { margin-top: 4px; color: #475569; }
        .note-box { background: #fffbeb; border: 1px dashed #f59e0b; padding: 6px 8px; font-size: 11px; margin-top: 6px; border-radius: 4px; color: #92400e; }
        @media print {
          body { margin: 0; }
          .question-card { border-color: #94a3b8; }
        }
      </style>
    </head>
    <body>
      <h1>📚 ${title}</h1>
      <div class="meta">打印时间：${new Date().toLocaleString()} | 共收录错题 ${items.length} 道 | 祝考试一战成硕！</div>
      ${itemsHtml}
    </body>
    </html>
  `);

  printWindow.document.close();
  setTimeout(() => {
    printWindow.focus();
    printWindow.print();
  }, 250);
}

/**
 * 将试卷题目详情转化为错题项格式（用于结果页即时导出）
 */
export function convertQuestionDetailsToMistakes(
  examId: string,
  examTitle: string,
  details: Array<{
    question: Question;
    userAnswer?: string;
    effectiveAnswer?: string;
    isCorrect: boolean;
  }>
): MistakeItem[] {
  const subject = inferSubject(examTitle, examId);
  return details.map((d) => ({
    id: `${examId}_${d.question.id}`,
    examId,
    examTitle,
    subject,
    question: d.question,
    userAnswer: d.userAnswer || "未作答",
    correctAnswer:
      d.effectiveAnswer ||
      d.question.verifiedAnswer ||
      d.question.officialAnswer ||
      d.question.aiAnswer ||
      "未指定",
    recordedAt: Date.now(),
    mastered: false,
    notes: "",
    aiExplanation: "",
    tags: [],
    lastReviewedAt: Date.now(),
  }));
}
