"use client";

import React, { useState, useMemo } from "react";
import { QuestionDetailResult } from "@/types/exam";
import { OptionKey } from "@/types/question";
import MathText from "@/utils/katexRenderer";
import {
  inferIeltsListeningAudioUrl,
  isIeltsListeningPassage,
  loadIeltsHighlights,
  parsePassageParagraphs,
} from "@/utils/ieltsStorage";
import { loadStoredAiConfig } from "@/types/aiConfig";
import { CheckCircle2, XCircle, AlertCircle, Bot, Sparkles, BookOpen, ChevronDown, ChevronUp, Loader2, ChevronRight, Headphones } from "lucide-react";

interface QuestionResultItemProps {
  detail: QuestionDetailResult;
  index: number;
  answerMode: "official" | "ai" | "practice";
  examId?: string;
  examTitle?: string;
  onOpenTutor?: (question: any) => void;
}

export const QuestionResultItem: React.FC<QuestionResultItemProps> = ({
  detail,
  index,
  answerMode,
  examId,
  examTitle,
  onOpenTutor,
}) => {
  const { question, userAnswer = "", effectiveAnswer = "", isCorrect, isUnanswered } = detail;
  const ALL_OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K"];
  const optionKeys: OptionKey[] = ALL_OPTION_KEYS.filter((k) => {
    const val = question.options[k];
    return val !== undefined && val !== null && val.trim() !== "";
  });
  const isAiMode = answerMode === "ai";
  const isMulti = question.type === "multiple_choice";
  const isFillBlank = question.type === "fill_in_blank";
  const [showPassage, setShowPassage] = useState(false);
  const [expandQuote, setExpandQuote] = useState(false);

  // AI 错因诊断状态
  const [diagnosing, setDiagnosing] = useState(false);
  const [aiDiagnosis, setAiDiagnosis] = useState<string | null>(null);
  const [showDiagnosis, setShowDiagnosis] = useState(true);
  const [diagnosisError, setDiagnosisError] = useState<string | null>(null);

  const userLetters = isFillBlank ? [] : userAnswer.split("");
  const cleanStandardAnswer = useMemo(() => {
    const rawAns = (effectiveAnswer || question.verifiedAnswer || question.officialAnswer || "").trim();
    if (isFillBlank) {
      return rawAns || "见题目设定";
    }
    const stripped = rawAns.replace(/^[【\[]?.*?[】\]]?[：:\s]*/, "").replace(/^[：:\s]+/, "");
    const match = stripped.match(/^[A-K]+/i);
    return match ? match[0].toUpperCase() : stripped || "见题目设定";
  }, [effectiveAnswer, question, isFillBlank]);

  const parsedPassage = useMemo(
    () =>
      question.passageContent
        ? parsePassageParagraphs(
            question.passageContent,
            question.passageTitle,
            question.passageId,
            Boolean(question.isCloze)
          )
        : null,
    [question.passageContent, question.passageTitle, question.passageId, question.isCloze]
  );

  const listeningAudioUrl = useMemo(
    () =>
      inferIeltsListeningAudioUrl({
        audioUrl: question.audioUrl,
        passageId: question.passageId,
        passageTitle: question.passageTitle,
        questionId: question.id,
        examId,
        explanation: question.explanation,
      }),
    [question.audioUrl, question.passageId, question.passageTitle, question.id, examId, question.explanation]
  );
  const isListeningQuestion = isIeltsListeningPassage(
    question.passageId,
    question.passageTitle,
    listeningAudioUrl
  );

  const targetLetters = (!isFillBlank && cleanStandardAnswer !== "见题目设定" ? cleanStandardAnswer : "").split("");

  const localBlankContext = useMemo(() => {
    const passage = question.passageContent;
    if (!passage || !question.number) return null;
    const isShortStem =
      question.isCloze ||
      question.content.trim().length < 40 ||
      /Blank\s*\d+|填入第\s*\d+\s*空|^\s*\[\s*\d+\s*\]/i.test(question.content);
    if (!isShortStem) return null;

    const num = question.number;
    const patterns = [
      new RegExp(`\\[\\s*${num}\\s*\\]`),
      new RegExp(`_{2,}\\s*${num}\\s*_{2,}`),
      new RegExp(`\\(\\s*${num}\\s*\\)`),
      new RegExp(`__${num}__`),
    ];
    for (const pat of patterns) {
      const m = passage.match(pat);
      if (m && typeof m.index === "number") {
        const idx = m.index;
        // 向前回溯到完整句子边界，避免在长句中截断单词导致 "n the court" 这类半截词
        const rawSentStart = Math.max(
          passage.lastIndexOf("\n", Math.max(0, idx - 1)) + 1,
          passage.lastIndexOf(". ", Math.max(0, idx - 1)) + 2,
          passage.lastIndexOf("! ", Math.max(0, idx - 1)) + 2,
          passage.lastIndexOf("? ", Math.max(0, idx - 1)) + 2
        );
        let start = rawSentStart >= 0 ? rawSentStart : 0;
        if (idx - start > 260) {
          const nextSpace = passage.indexOf(" ", idx - 220);
          start = nextSpace !== -1 && nextSpace < idx ? nextSpace + 1 : Math.max(0, idx - 220);
        }
        let end = passage.indexOf(".", idx + m[0].length);
        if (end === -1 || end - idx > 220) {
          const endSpace = passage.indexOf(" ", Math.min(passage.length, idx + m[0].length + 120));
          end = endSpace !== -1 ? endSpace : Math.min(passage.length, idx + m[0].length + 140);
        } else {
          end += 1;
        }
        end = Math.max(end, Math.min(passage.length, idx + m[0].length + 24));
        const snippet = passage.slice(start, end).replace(/\s+/g, " ").trim();
        if (snippet.length > 12) return snippet;
      }
    }
    return null;
  }, [question.passageContent, question.number, question.isCloze, question.content]);

  const passageEvidence = useMemo(() => {
    if (!question.passageContent) return null;
    const subjTag = `${examId || ""} ${examTitle || ""} ${(question as any).subject || ""}`.toLowerCase();
    if (
      subjTag.includes("suda858") ||
      subjTag.includes("858") ||
      subjTag.includes("xutao") ||
      subjTag.includes("政治")
    ) {
      return null;
    }
    const stopWords = new Set([
      "the", "and", "that", "this", "with", "from", "have", "what", "which",
      "according", "paragraph", "author", "text", "following", "true", "best",
      "most", "likely", "often", "can", "are", "was", "were", "for", "into",
      "they", "their", "them", "been", "more", "some", "only", "also", "very",
      "when", "where", "there", "these", "those", "about", "choose", "letters",
      "questions", "part", "restaurant", "name", "location",
    ]);
    // Strip Restaurant 1/2/3 card prefix & metadata lines so section titles don't drown out answer keywords
    const stemClean = String(question.content || "")
      .replace(/^Restaurant\s*\d+(?:\s*\([^)]*\))?\s*[—\-:]\s*/i, "")
      .replace(/\[Questions\s+\d+[–\-]\d+[^\]]*\]/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    const correctOptionText = !isFillBlank
      ? targetLetters.map((k) => question.options[k] || "").join(" ")
      : "";
    const allOptionsText = Object.values(question.options || {}).join(" ");
    const expHintText = String(question.explanation || "")
      .replace(/【所属部分】[^\n]*/g, "")
      .replace(/【精听提示】[^\n]*/g, "");

    const answerTokens = (isFillBlank ? cleanStandardAnswer : correctOptionText)
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 3 && !stopWords.has(w));
    const stemTokens = stemClean
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !stopWords.has(w));
    const queryWords = `${allOptionsText} ${expHintText}`
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !stopWords.has(w));
    const paragraphs = question.passageContent
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);

    // For IELTS section-matching / heading-matching questions, restrict search pool strictly to the TRUE target section A–I!
    let sectionSearchPool: string | null = null;
    let targetSectionLetter: string | null = null;
    if (parsedPassage?.hasExplicitSections) {
      if (
        (question.questionType?.includes("段落信息匹配") ||
          /Which (?:section|paragraph) contains/i.test(stemClean)) &&
        /^[A-I]$/.test(cleanStandardAnswer)
      ) {
        targetSectionLetter = cleanStandardAnswer;
      } else {
        const secM = stemClean.match(/(?:Section\s*\/\s*Paragraph|Section|Paragraph)\s+([A-I])\b/i);
        if (secM) targetSectionLetter = secM[1].toUpperCase();
      }
      if (targetSectionLetter) {
        const matchedParas = parsedPassage.paragraphs
          .filter((p) => p.sectionOf === targetSectionLetter)
          .map((p) => p.text);
        if (matchedParas.length > 0) {
          sectionSearchPool = matchedParas.join(" ");
        }
      }
    }

    const paraMatch = `${stemClean} ${expHintText}`.match(
      /(?:paragraph|para\.?)\s*(\d+)|第\s*([一二三四五六七八九\d]+)\s*段/i
    );
    const cnNum: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
    let targetParaIdx = -1;
    if (paraMatch) {
      const rawP = paraMatch[1] || paraMatch[2];
      targetParaIdx = cnNum[rawP] ? cnNum[rawP] - 1 : Math.max(0, parseInt(rawP, 10) - 1);
    }
    const searchPool =
      sectionSearchPool ||
      (targetParaIdx >= 0 && paragraphs[targetParaIdx]
        ? paragraphs[targetParaIdx]
        : question.passageContent);
    // Keep speaker turns separate when splitting sentences so opening lines don't merge with dialogue
    const sentences = searchPool
      .replace(/^Part\s+\d+\s*\n+/i, "")
      .split(/\n+|(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 16);
    let bestScore = 0;
    let bestSent = "";
    const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    for (const sent of sentences) {
      const lowerSent = sent.toLowerCase();
      let score = 0;
      for (const aw of answerTokens) {
        if (new RegExp(`\\b${escapeRe(aw)}s?\\b`, "i").test(lowerSent)) {
          score += isFillBlank ? 8 : 4;
        } else if (lowerSent.includes(aw)) {
          score += isFillBlank ? 5 : 2;
        }
      }
      for (const sw of stemTokens) {
        if (lowerSent.includes(sw)) score += 2;
      }
      for (const w of queryWords) {
        if (lowerSent.includes(w)) score += 0.5;
      }
      if (score > bestScore) {
        bestScore = score;
        bestSent = sent;
      }
    }
    // If strictly locked to a verified IELTS Section (A–I) and paraphrased wording yielded score=0,
    // use the opening sentence of that true section rather than returning empty or citing another section.
    if (!bestSent && sectionSearchPool && sentences.length > 0) {
      bestSent = sentences[0];
    }
    if (bestSent && sectionSearchPool && targetSectionLetter) {
      return `【第 ${targetSectionLetter} 段】${bestSent}`;
    }
    return bestSent || "";
  }, [question, examId, examTitle, parsedPassage, cleanStandardAnswer]);

  const tailoredFallbackExplanation = useMemo(() => {
    if (question.explanation && question.explanation.trim().length > 0) {
      return { text: "", canExpand: false };
    }
    const stemClean = String(question.content || "")
      .replace(/（\s*）|\(\s*\)|_{2,}/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const targetTexts = targetLetters
      .map((k) => {
        const val = question.options[k];
        return val ? `${k}（${val}）` : k;
      })
      .join("、");
    const wrongUserTexts = !isCorrect && !isUnanswered && userAnswer
      ? userLetters
          .filter((k) => !targetLetters.includes(k))
          .map((k) => {
            const val = question.options[k];
            return val ? `${k}（${val}）` : k;
          })
          .join("、")
      : "";

    const subjTag = `${examId || ""} ${examTitle || ""} ${(question as any).subject || ""}`.toLowerCase();
    const is858Subject =
      subjTag.includes("suda858") ||
      subjTag.includes("858") ||
      subjTag.includes("材料科学") ||
      subjTag.includes("材料学");
    const isPoliticsSubject =
      subjTag.includes("xutao") ||
      subjTag.includes("政治") ||
      subjTag.includes("马原") ||
      subjTag.includes("毛中特");

    let domainHint = "";
    if (is858Subject) {
      if (/晶体|点阵|晶胞|密排|滑移|布拉菲|配位|晶向|晶面/.test(stemClean)) {
        domainHint = "结合晶体学几何规律（空间点阵、密排面/方向及配位数约束）核对结构对应关系。";
      } else if (/位错|空位|缺陷|晶界|固溶|强化|塑性|滑移系/.test(stemClean)) {
        domainHint = "从点缺陷热力学平衡、位错应力场与强化障碍机理的因果关系入手辨析。";
      } else if (/相图|相律|共晶|包晶|过冷|形核|自由能|杠杆|铁碳|奥氏体/.test(stemClean)) {
        domainHint = "运用恒压相律 $f=C-P+1$、自由能判据及二元相图杠杆定律定量核验。";
      } else if (/电负性|键|杂化|极性|范德华|氢键|玻璃/.test(stemClean)) {
        domainHint = "依据原子轨道杂化、Pauling 电负性差值与化学键方向性/饱和性规律判定。";
      } else if (/扩散|菲克|Fick|激活能|阿伦尼乌斯/.test(stemClean)) {
        domainHint = "根据菲克第一/第二定律及扩散系数与温度、激活能的指数依赖关系判断。";
      }
    } else if (isPoliticsSubject) {
      domainHint = "紧扣考纲核心政治论断与辩证逻辑定位，注意区分根本前提、核心原则与具体政策举措，排除绝对化或范畴错位选项。";
    }

    // 针对阅读/英语题干：从本题自身 passageContent 中检索匹配度最高的原文定位句（禁止跨题复用模板句）
    let evidenceSentence = "";
    let searchedPassage = false;
    if (question.passageContent && !is858Subject && !isPoliticsSubject) {
      searchedPassage = true;
      const stopWords = new Set([
        "the", "and", "that", "this", "with", "from", "have", "what", "which",
        "according", "paragraph", "author", "text", "following", "true", "best",
        "most", "likely", "often", "can", "are", "was", "were", "for", "into",
      ]);
      const allOptionsText = Object.values(question.options || {}).join(" ");
      const queryWords = `${stemClean} ${targetTexts} ${allOptionsText}`
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 4 && !stopWords.has(w));
      const paragraphs = question.passageContent
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean);
      const paraMatch = stemClean.match(/(?:paragraph|para\.?)\s*(\d+)|第\s*([一二三四五六七八九\d]+)\s*段/i);
      const cnNum: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
      let targetParaIdx = -1;
      if (paraMatch) {
        const rawP = paraMatch[1] || paraMatch[2];
        targetParaIdx = cnNum[rawP] ? cnNum[rawP] - 1 : Math.max(0, parseInt(rawP, 10) - 1);
      }
      const searchPool =
        targetParaIdx >= 0 && paragraphs[targetParaIdx]
          ? paragraphs[targetParaIdx]
          : question.passageContent;
      const sentences = searchPool
        .replace(/\n+/g, " ")
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 20);
      let bestScore = 0;
      for (const sent of sentences) {
        const lowerSent = sent.toLowerCase();
        let score = 0;
        for (const w of queryWords) {
          if (lowerSent.includes(w)) score += 1;
        }
        if (score > bestScore) {
          bestScore = score;
          evidenceSentence = sent;
        }
      }
    }

    const ansClause = targetTexts
      ? `本题考查「${stemClean}」，正选为 **${targetTexts}**。`
      : `本题考查「${stemClean}」。`;
    const evidenceClause = evidenceSentence
      ? ` 原文定位句：“${evidenceSentence}”。`
      : searchedPassage
      ? " （暂未在原文中自动匹配到高置信度定位句，可点击上方「展开英文原文」对照阅读。）"
      : domainHint
      ? ` ${domainHint}`
      : "";
    const errClause = wrongUserTexts
      ? ` 你错选的 **${wrongUserTexts}** 与正确选项 **${targetTexts || cleanStandardAnswer}** 的语义指向不符。`
      : "";
    return {
      text: `${ansClause}${evidenceClause}${errClause}`.trim(),
      canExpand: false,
    };
  }, [question, targetLetters, userLetters, isCorrect, isUnanswered, userAnswer, examId, examTitle, expandQuote, cleanStandardAnswer]);

  // Load highlights if examId is provided
  const highlights = React.useMemo(() => {
    return examId ? loadIeltsHighlights(examId) : [];
  }, [examId]);

  const renderHighlightedPassage = (content: string, pId?: string | null) => {
    const pHighlights = highlights.filter((h) => !pId || h.passageId === pId);
    if (pHighlights.length === 0) {
      return content;
    }

    const sortedHighlights = [...pHighlights].sort((a, b) => b.text.length - a.text.length);
    const regexParts = sortedHighlights.map((h) => h.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const searchRegex = new RegExp(`(${regexParts.join("|")})`, "g");
    const tokens = content.split(searchRegex);

    return tokens.map((token, i) => {
      const match = sortedHighlights.find((h) => h.text === token);
      if (!match) return <React.Fragment key={i}>{token}</React.Fragment>;

      return (
        <mark
          key={i}
          className={`px-1 py-0.5 rounded-sm mx-0.5 ${
            match.color === "blue" ? "bg-sky-200 text-sky-900 font-medium" : "bg-amber-200 text-amber-900 font-medium"
          }`}
          title={match.note ? `便签笔记: ${match.note}` : "考生作答时高亮标注"}
        >
          {token}
          {match.note && <span className="text-[10px] ml-1">📝({match.note})</span>}
        </mark>
      );
    });
  };

  const handleAiDiagnose = async () => {
    if (isUnanswered || !userAnswer || userAnswer === "未作答") return;
    if (aiDiagnosis) {
      setShowDiagnosis(!showDiagnosis);
      return;
    }
    setDiagnosing(true);
    setDiagnosisError(null);

    try {
      const userConfig = loadStoredAiConfig();
      const res = await fetch("/api/ai-explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question,
          examId,
          examTitle: examTitle || "考试真题",
          subject: (question as any).subject || "",
          userAnswer: userAnswer || "未作答",
          correctAnswer: effectiveAnswer,
          userPrompt: `请特别分析考生选择 ${userAnswer} 的心理成因与出题者的干扰陷阱，并给出针对性提分建议。`,
          userConfig: userConfig.apiKey ? userConfig : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "获取 AI 诊断失败");
      setAiDiagnosis(data.explanation);
      setShowDiagnosis(true);
    } catch (err: any) {
      setDiagnosisError(err.message || "AI 诊断暂时不可用，请稍后重试");
    } finally {
      setDiagnosing(false);
    }
  };

  return (
    <div
      id={`question-${question.number}`}
      className={`scroll-mt-24 bg-white rounded-2xl border p-6 shadow-sm transition-all duration-300 ${
        isCorrect
          ? "border-emerald-200"
          : isUnanswered
          ? "border-amber-200"
          : "border-red-200"
      }`}
    >
      {/* Passage / Listening Transcript & Audio reference if any */}
      {(question.passageContent || listeningAudioUrl) && (
        <div className="mb-4 bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 font-bold text-slate-700">
              {isListeningQuestion ? (
                <Headphones className="w-3.5 h-3.5 text-amber-600" />
              ) : (
                <BookOpen className="w-3.5 h-3.5 text-red-600" />
              )}
              <span>
                {isListeningQuestion ? "听力对应部分：" : "真题篇章对应原文："}
                {question.passageTitle || (isListeningQuestion ? "雅思听力音频与原文" : "篇章阅读")}
              </span>
              {highlights.length > 0 && (
                <span className="text-[10px] px-1.5 py-0.2 bg-amber-100 text-amber-800 rounded-full font-normal">
                  含做题高亮
                </span>
              )}
            </div>
            {question.passageContent && (
              <button
                type="button"
                onClick={() => setShowPassage(!showPassage)}
                className="text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1 cursor-pointer"
              >
                <span>
                  {showPassage
                    ? "收起原文"
                    : isListeningQuestion
                    ? "展开听力原文"
                    : "展开原文与做题标记"}
                </span>
                {showPassage ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            )}
          </div>
          {listeningAudioUrl && (
            <audio
              controls
              preload="none"
              src={listeningAudioUrl}
              className="w-full h-9 rounded-lg"
            />
          )}
          {showPassage && parsedPassage && (
            <div className="mt-3 pt-3 border-t border-slate-200 font-serif leading-relaxed text-slate-800 max-h-80 overflow-y-auto pr-2 bg-slate-50/80 p-4 rounded-2xl border border-slate-200 space-y-3.5 shadow-inner">
              {parsedPassage.paragraphs.map((para, idx) => {
                const badge = para.sectionLabel || para.autoLabel;
                return (
                  <div key={idx} className="flex items-start gap-2.5">
                    {badge ? (
                      <span
                        className={`inline-flex items-center justify-center min-w-[26px] px-1.5 py-0.5 font-sans font-bold text-xs rounded border flex-shrink-0 select-none mt-0.5 shadow-2xs ${
                          para.sectionLabel
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : "bg-indigo-50 text-indigo-700 border-indigo-200"
                        }`}
                      >
                        {para.sectionLabel ? para.sectionLabel : `[${badge}]`}
                      </span>
                    ) : parsedPassage.hasExplicitSections ? (
                      <span className="min-w-[26px] flex-shrink-0" aria-hidden="true" />
                    ) : null}
                    <div className="flex-1 text-justify leading-relaxed text-sm">
                      {renderHighlightedPassage(para.text, question.passageId)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-4 mb-4 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <span className="w-8 h-8 rounded-lg bg-slate-100 font-bold text-sm text-slate-800 flex items-center justify-center">
            {question.number}
          </span>
          <span
            className={`text-xs px-2 py-0.5 rounded font-medium ${
              question.isCloze
                ? "bg-amber-100 text-amber-800 border border-amber-300 font-bold"
                : isFillBlank
                ? "bg-cyan-100 text-cyan-800 border border-cyan-200 font-bold"
                : isMulti
                ? "bg-purple-100 text-purple-800"
                : "bg-blue-100 text-blue-800"
            }`}
          >
            {question.isCloze
              ? "完形填空 (0.5分)"
              : isFillBlank
              ? `填空题 (${question.points ?? 5}分)`
              : isMulti
              ? `多项选择题 (${question.points ?? 2}分)`
              : question.points !== undefined && question.points !== 1
              ? `单项选择题 (${question.points}分)`
              : "单项选择题"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isCorrect ? (
            <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>回答正确</span>
              <span className="text-emerald-800 bg-emerald-100/80 px-1.5 py-0.2 rounded font-mono text-[11px]">
                +{detail.pointsEarned ?? (isMulti ? 2 : 1)}分
              </span>
            </span>
          ) : detail.isPartial || (detail.pointsEarned !== undefined && detail.pointsEarned > 0) ? (
            <span className="flex items-center gap-1.5 text-xs font-bold text-amber-800 bg-amber-50 px-3 py-1 rounded-full border border-amber-300">
              <AlertCircle className="w-4 h-4 text-amber-600" />
              <span>
                {userLetters.some((c) => !targetLetters.includes(c))
                  ? "部分选对 (得部分分)"
                  : "多选漏选 (得部分分)"}
              </span>
              <span className="text-amber-900 bg-amber-100 px-1.5 py-0.2 rounded font-mono text-[11px]">
                +{detail.pointsEarned}分
              </span>
            </span>
          ) : isUnanswered ? (
            <span className="flex items-center gap-1.5 text-xs font-bold text-amber-700 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
              <AlertCircle className="w-4 h-4 text-amber-600" />
              <span>未作答 (0分)</span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-xs font-bold text-red-700 bg-red-50 px-3 py-1 rounded-full border border-red-200">
              <XCircle className="w-4 h-4 text-red-600" />
              <span>回答错误 (0分)</span>
            </span>
          )}
        </div>
      </div>

      {/* Stem */}
      {localBlankContext && (
        <div className="mb-2.5 px-3 py-2 rounded-xl bg-sky-50/70 border border-sky-200/80 text-xs text-slate-700 leading-relaxed">
          <span className="font-bold text-sky-800 mr-1.5">原文局部语境：</span>
          <span>{localBlankContext}</span>
        </div>
      )}
      <div className="text-base text-slate-900 leading-relaxed mb-4">
        <MathText content={question.content} />
      </div>

      {/* Image if present */}
      {question.image && (
        <div className="my-3 p-2 bg-slate-50 border border-slate-200 rounded-xl inline-block max-w-full">
          <img
            src={question.image}
            alt={`第 ${question.number} 题插图`}
            className="max-h-52 max-w-full rounded object-contain"
          />
        </div>
      )}

      {/* Options (Choice questions only) */}
      {!isFillBlank && (() => {
        const resOptMaxLen = optionKeys.reduce(
          (mx, k) => Math.max(mx, (question.options[k] || "").trim().length),
          0
        );
        const resCompactTriple = optionKeys.length === 3 && resOptMaxLen <= 16;
        const resCompactGrid = !resCompactTriple && optionKeys.length >= 6 && resOptMaxLen <= 22;
        const resGridCls = resCompactTriple
          ? "grid grid-cols-1 sm:grid-cols-3 auto-rows-fr gap-2.5 mb-5"
          : resCompactGrid
          ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 auto-rows-fr gap-2.5 mb-5"
          : "grid grid-cols-1 auto-rows-fr gap-2.5 mb-5";
        const resItemHeightCls = resCompactTriple || resCompactGrid
          ? "min-h-[48px] h-full items-center"
          : resOptMaxLen > 52
          ? "min-h-[58px] h-full items-center"
          : "min-h-[50px] h-full items-center";

        return (
        <div className={resGridCls}>
          {optionKeys.map((key) => {
            const optText = question.options[key];
            if (!optText && key !== "A" && key !== "B") return null;

            const isUserChoice = userLetters.includes(key);
            const isTargetAns = targetLetters.includes(key);

            let badgeClass = "border-slate-200 bg-slate-50 text-slate-700";
            if (isTargetAns && isUserChoice) {
              badgeClass = "border-emerald-300 bg-emerald-50/70 text-emerald-900 font-semibold";
            } else if (isTargetAns && !isUserChoice) {
              badgeClass = "border-emerald-300 bg-emerald-50/40 text-emerald-800";
            } else if (isUserChoice && !isTargetAns) {
              badgeClass = "border-red-300 bg-red-50/70 text-red-900";
            }

            return (
              <div
                key={key}
                className={`flex gap-3 p-3 rounded-xl border text-sm transition ${resItemHeightCls} ${badgeClass}`}
              >
                <div
                  className={`w-6 h-6 flex items-center justify-center font-bold text-xs flex-shrink-0 ${
                    isMulti ? "rounded-md" : "rounded-full"
                  } ${
                    isTargetAns
                      ? "bg-emerald-600 text-white"
                      : isUserChoice && !isTargetAns
                      ? "bg-red-600 text-white"
                      : "bg-white border border-slate-300 text-slate-700"
                  }`}
                >
                  {key}
                </div>
                <div className="flex-1 min-w-0 leading-relaxed">
                  <MathText content={optText} />
                </div>
                {isUserChoice && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-200 text-slate-700 shrink-0 whitespace-nowrap">
                    你的选择
                  </span>
                )}
              </div>
            );
          })}
        </div>
        );
      })()}

      {/* Answer Comparison Box */}
      <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-4 flex-wrap">
            <div>
              <span className="text-slate-500">你的作答：</span>
              {isFillBlank && userAnswer ? (
                <span
                  className={`font-bold text-sm inline-block ${
                    isCorrect ? "text-emerald-600" : "text-red-600"
                  }`}
                >
                  <MathText
                    content={
                      userAnswer.includes("$")
                        ? userAnswer
                        : /[\\^_{}]/.test(userAnswer)
                        ? `$${userAnswer}$`
                        : userAnswer
                    }
                  />
                </span>
              ) : (
                <span
                  className={`font-bold text-sm tracking-wider ${
                    isCorrect ? "text-emerald-600" : isUnanswered ? "text-slate-400" : "text-red-600"
                  }`}
                >
                  {userAnswer || "未答"}
                </span>
              )}
            </div>

            <div>
              <span className="text-slate-500">
                {isAiMode ? "AI 参考答案：" : "官方标准答案："}
              </span>
              {isFillBlank ? (
                <span className="font-bold text-sm text-blue-600 inline-block">
                  <MathText content={cleanStandardAnswer} />
                </span>
              ) : (
                <span className="font-bold text-sm text-blue-600 tracking-wider">
                  {cleanStandardAnswer}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAiMode && question.aiConfidence !== undefined && (
              <div className="flex items-center gap-1 text-[11px] text-slate-500">
                <Bot className="w-3.5 h-3.5 text-blue-600" />
                <span>
                  AI置信度:{" "}
                  <strong className="text-slate-700">
                    {Math.round(question.aiConfidence * 100)}%
                  </strong>
                </span>
              </div>
            )}

            {/* AI 错因诊断触发按钮 (仅在真实作答且答错时展示，未作答题目不展示) */}
            {!isCorrect && !isUnanswered && Boolean(userAnswer && userAnswer !== "未作答") && (
              <button
                type="button"
                onClick={handleAiDiagnose}
                disabled={diagnosing}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white rounded-lg text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
              >
                {diagnosing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>AI 诊断中...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span>
                      {aiDiagnosis
                        ? showDiagnosis
                          ? "收起错因诊断"
                          : "查看错因诊断"
                        : "✨ AI 诊断我的错选原因"}
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* AI 错因诊断内容卡片 */}
        {aiDiagnosis && showDiagnosis && (
          <div className="p-4 bg-gradient-to-br from-indigo-50/90 via-white to-purple-50/60 rounded-xl border border-indigo-200 text-slate-800 animate-in fade-in duration-200 space-y-2">
            <div className="flex items-center justify-between border-b border-indigo-100 pb-2">
              <div className="flex items-center gap-1.5 font-bold text-indigo-900 text-xs">
                <Sparkles className="w-4 h-4 text-purple-600" />
                <span>AI 私教专属错因剖析与避坑指南</span>
              </div>
              <button
                type="button"
                onClick={() => setShowDiagnosis(false)}
                className="text-[11px] text-slate-400 hover:text-slate-600 transition cursor-pointer"
              >
                收起
              </button>
            </div>
            <div className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">
              <MathText content={aiDiagnosis} />
            </div>

            {onOpenTutor && (
              <div className="pt-2 border-t border-indigo-100 flex items-center justify-between">
                <span className="text-[11px] text-indigo-700 font-medium">对知识点有疑问？可随时追问：</span>
                <button
                  type="button"
                  onClick={() => onOpenTutor(question)}
                  className="inline-flex items-center gap-1 px-3 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition cursor-pointer shadow-xs"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>与 AI 导师实时对话追问</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}

        {diagnosisError && (
          <div className="p-2.5 bg-red-50 rounded-lg border border-red-200 text-xs text-red-600 flex items-center gap-2">
            <AlertCircle className="w-4 h-4" />
            <span>{diagnosisError}</span>
          </div>
        )}

        {/* Explanation */}
        <div className="pt-2 border-t border-slate-200">
          {(() => {
            const hasOfficialExp = Boolean(question.explanation && question.explanation.trim().length > 0);
            const officialRaw = (question.explanation || "").trim();
            const passageLower = (question.passageContent || "").toLowerCase();
            const quoteMatches = [
              ...Array.from(officialRaw.matchAll(/[“"']([A-Za-z][^“"']{18,})[”"']/g)).map((m) => m[1]),
              ...Array.from(officialRaw.matchAll(/`([A-Za-z][^`]{18,})`/g)).map((m) => m[1]),
            ];
            const matchedPassageQuote = passageLower
              ? quoteMatches.find((span) => passageLower.includes(span.trim().toLowerCase()))?.trim()
              : undefined;
            const resolvedEvidence =
              hasOfficialExp && passageEvidence !== null
                ? matchedPassageQuote
                  ? `**原文定位参考：**“${matchedPassageQuote}”`
                  : passageEvidence
                  ? `**原文定位参考：**“${passageEvidence}”`
                  : "**原文定位参考：**（暂未在原文中自动匹配到高置信度定位句，可点击上方「展开英文原文」对照阅读）"
                : "";
            const rawMainText = hasOfficialExp ? officialRaw : tailoredFallbackExplanation.text;
            const expLimit = 280;
            const isLongExp = rawMainText.length > expLimit;
            const displayExp =
              isLongExp && !expandQuote
                ? `${rawMainText.slice(0, expLimit).replace(/\s+\S*$/, "")}…`
                : rawMainText;

            return hasOfficialExp ? (
              <>
                <span className="font-semibold text-slate-700">题目官方解析：</span>
                <div className="text-slate-600 mt-1 leading-relaxed space-y-1.5">
                  <MathText content={displayExp} />
                  {isLongExp && (
                    <button
                      type="button"
                      onClick={() => setExpandQuote((v) => !v)}
                      className="inline-flex items-center text-[11px] font-semibold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                    >
                      {expandQuote ? "收起完整解析" : "展开完整解析"}
                    </button>
                  )}
                  {resolvedEvidence && (
                    <div className="pt-1.5 mt-1 border-t border-slate-200/70 text-slate-600">
                      <MathText content={resolvedEvidence} />
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-200/80 text-xs space-y-2 mt-1">
                <div className="flex items-center gap-1.5 font-bold text-slate-800">
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-600"></span>
                  <span>官方参考答案：{cleanStandardAnswer}</span>
                </div>
                <div className="text-slate-600 leading-relaxed space-y-1.5">
                  <MathText content={displayExp} />
                  {isLongExp && (
                    <button
                      type="button"
                      onClick={() => setExpandQuote((v) => !v)}
                      className="inline-flex items-center text-[11px] font-semibold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer"
                    >
                      {expandQuote ? "收起完整引用" : "展开完整引用"}
                    </button>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
};

export default QuestionResultItem;
