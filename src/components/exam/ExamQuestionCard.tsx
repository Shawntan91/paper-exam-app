"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Question, OptionKey } from "@/types/question";
import MathText from "@/utils/katexRenderer";
import { parsePassageParagraphs } from "@/utils/ieltsStorage";
import { ChevronLeft, ChevronRight, Flag, Check, BookOpen, ChevronDown, ChevronUp } from "lucide-react";

interface ExamQuestionCardProps {
  question: Question;
  selectedAnswer?: string; // e.g. "A" or "ACD"
  isMarked: boolean;
  onSelectAnswer: (ans: string) => void;
  onToggleMark: () => void;
  onPrev: () => void;
  onNext: () => void;
  isFirst: boolean;
  isLast: boolean;
  allowPrev?: boolean;
  allowMark?: boolean;
}

export const ExamQuestionCard: React.FC<ExamQuestionCardProps> = ({
  question,
  selectedAnswer = "",
  isMarked,
  onSelectAnswer,
  onToggleMark,
  onPrev,
  onNext,
  isFirst,
  isLast,
  allowPrev = true,
  allowMark = true,
}) => {
  const ALL_OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K"];
  const optionKeys: OptionKey[] = ALL_OPTION_KEYS.filter((k) => {
    const val = question.options[k];
    return val !== undefined && val !== null && val.trim() !== "";
  });
  const isMulti = question.type === "multiple_choice";
  const isFillBlank = question.type === "fill_in_blank";
  const isIeltsTextFill =
    isFillBlank &&
    (question.subject === "雅思阅读" ||
      question.id?.startsWith("ielts-") ||
      Boolean(question.passageId?.startsWith("ielts-")));
  const maxSelections =
    question.maxSelections ||
    question.pairNumbers?.length ||
    (isMulti && /choose\s+two/i.test(question.content) ? 2 : undefined);
  const [expandPassage, setExpandPassage] = useState(true);
  const [limitHint, setLimitHint] = useState<string | null>(null);

  useEffect(() => {
    setLimitHint(null);
  }, [question.id]);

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

  // Selected array for multi-choice: e.g. ["A", "C"]
  const selectedArray = selectedAnswer ? selectedAnswer.split("").filter(Boolean) : [];

  const handleOptionClick = (key: OptionKey) => {
    if (!isMulti) {
      // Single choice
      onSelectAnswer(key);
    } else {
      // Multiple choice: toggle with maxSelections cap
      let nextArray: string[];
      if (selectedArray.includes(key)) {
        nextArray = selectedArray.filter((k) => k !== key);
        setLimitHint(null);
      } else {
        if (maxSelections && selectedArray.length >= maxSelections) {
          setLimitHint(`本题最多只能选择 ${maxSelections} 项，请先取消一个已选项。`);
          return;
        }
        nextArray = [...selectedArray, key].sort();
        setLimitHint(null);
      }
      onSelectAnswer(nextArray.join(""));
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 md:p-8 shadow-sm flex flex-col justify-between min-h-[420px] sm:min-h-[500px]">
      <div>
        {/* English Reading Passage section if present */}
        {question.passageContent && (
          <div className="mb-4 sm:mb-6 bg-slate-50 border border-slate-200 rounded-2xl p-3.5 sm:p-5">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <BookOpen className="w-4 h-4 text-blue-600" />
                <span>{question.passageTitle || "Reading Comprehension Passage"}</span>
              </div>
              <button
                type="button"
                onClick={() => setExpandPassage(!expandPassage)}
                className="text-xs text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1"
              >
                <span>{expandPassage ? "收起文章" : "展开文章"}</span>
                {expandPassage ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>

            {expandPassage && parsedPassage && (
              <div className="mt-3 pt-3 border-t border-slate-200 text-xs sm:text-sm text-slate-800 font-serif leading-relaxed max-h-72 sm:max-h-96 overflow-y-auto pr-1 sm:pr-2 bg-white/80 p-3.5 sm:p-5 rounded-2xl border border-slate-200 shadow-inner space-y-3 sm:space-y-4">
                {parsedPassage.paragraphs.map((para, idx) => {
                  const badge = para.sectionLabel || para.autoLabel;
                  return (
                    <div key={idx} className="flex items-start gap-2 sm:gap-2.5">
                      {badge ? (
                        <span className={`inline-flex items-center justify-center min-w-[26px] px-1.5 py-0.5 font-sans font-bold text-[10px] sm:text-xs rounded border flex-shrink-0 select-none mt-0.5 shadow-2xs ${para.sectionLabel ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-blue-50 text-blue-700 border-blue-200"}`}>
                          {para.sectionLabel ? para.sectionLabel : `[${badge}]`}
                        </span>
                      ) : parsedPassage.hasExplicitSections ? (
                        <span className="min-w-[26px] flex-shrink-0" aria-hidden="true" />
                      ) : null}
                      <p className="flex-1 text-justify leading-relaxed">
                        {para.text}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Header with question number, type tag and mark button */}
        <div className="flex items-center justify-between mb-4 sm:mb-6 pb-3 sm:pb-4 border-b border-slate-100 gap-2 flex-wrap sm:flex-nowrap">
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <span className="px-2.5 sm:px-3 py-1 bg-blue-50 text-blue-700 font-bold rounded-lg text-xs sm:text-sm">
              第 {question.number} 题
            </span>

            {question.isCloze ? (
              <span className="px-2.5 py-0.5 bg-amber-100 text-amber-800 border border-amber-300 rounded-full text-[11px] sm:text-xs font-bold flex items-center gap-1">
                <span>📝 完形填空 · 第 {question.clozeBlankNumber || question.number} 空</span>
                <span className="text-[10px] font-normal text-amber-700">({question.points !== undefined ? question.points : 0.5}分)</span>
              </span>
            ) : isFillBlank ? (
              <span className="px-2.5 py-0.5 bg-cyan-100 text-cyan-800 border border-cyan-200 rounded-full text-[11px] sm:text-xs font-bold flex items-center gap-1">
                <span>{question.questionType || "填空题"}</span>
                <span className="text-[10px] font-medium text-cyan-700">
                  ({question.points !== undefined ? question.points : isIeltsTextFill ? 1 : 5}分{isIeltsTextFill ? "" : " · 公式/数值"})
                </span>
              </span>
            ) : isMulti ? (
              <span className="px-2.5 py-0.5 bg-purple-100 text-purple-800 border border-purple-200 rounded-full text-[11px] sm:text-xs font-bold flex items-center gap-1">
                <span>{maxSelections ? `双选题 (限选${maxSelections}项)` : "多项选择题"}</span>
                <span className="text-[10px] font-medium text-purple-700">
                  ({question.points !== undefined ? question.points : 2}分)
                </span>
              </span>
            ) : (
              <span className="px-2.5 py-0.5 bg-slate-100 text-slate-700 border border-slate-200 rounded-full text-[11px] sm:text-xs font-medium flex items-center gap-1">
                <span>{question.questionType || "单项选择题"}</span>
                <span className="text-[10px] text-slate-500">
                  ({question.points !== undefined ? question.points : 1}分 · {optionKeys.length}选1)
                </span>
              </span>
            )}
          </div>

          {allowMark && (
            <button
              type="button"
              onClick={onToggleMark}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg text-xs font-medium transition ${
                isMarked
                  ? "bg-amber-100 text-amber-800 border border-amber-300"
                  : "text-slate-500 hover:text-slate-800 hover:bg-slate-100"
              }`}
            >
              <Flag className={`w-3.5 h-3.5 ${isMarked ? "fill-amber-500 text-amber-500" : ""}`} />
              <span>{isMarked ? "已标记" : "标记本题"}</span>
            </button>
          )}
        </div>

        {/* Question Stem */}
        <div className="text-base sm:text-lg text-slate-900 leading-relaxed mb-5 sm:mb-6 font-normal">
          <MathText content={question.content} />
        </div>

        {/* Question Image if present */}
        {question.image && (
          <div className="my-4 sm:my-5 p-2 sm:p-3 bg-slate-50 border border-slate-200 rounded-xl inline-block max-w-full">
            <img
              src={question.image}
              alt={`第 ${question.number} 题插图`}
              className="max-h-56 sm:max-h-64 max-w-full rounded object-contain"
            />
          </div>
        )}

        {/* Answer Input: Fill in blank vs Choice options */}
        {isFillBlank ? (
          isIeltsTextFill ? (
            <div className="space-y-2.5 pt-1">
              <label className="block text-xs font-semibold text-slate-600">
                请输入第 {question.number} 题答案（大小写不敏感）：
              </label>
              <input
                type="text"
                value={selectedAnswer}
                onChange={(e) => onSelectAnswer(e.target.value)}
                placeholder={`输入第 ${question.number} 空答案...`}
                autoComplete="off"
                spellCheck={false}
                className="w-full px-4 py-3 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition"
              />
            </div>
          ) : (
          <div className="space-y-3 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                输入你的答案（支持数值、分数如 1/3 或 LaTeX 如 \frac&#123;1&#125;&#123;3&#125;、\pi）：
              </label>
              <input
                type="text"
                value={selectedAnswer}
                onChange={(e) => onSelectAnswer(e.target.value)}
                placeholder="请输入最终答案，例如：1/3 或 \dfrac{\pi}{4}"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500 transition"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-400 mr-1">快捷符号:</span>
              {[
                { label: "分数 \\frac{}{}", insert: "\\frac{}{}" },
                { label: "根号 \\sqrt{}", insert: "\\sqrt{}" },
                { label: "π", insert: "\\pi" },
                { label: "e^", insert: "e^{}" },
                { label: "+C", insert: "+C" },
                { label: "ln", insert: "\\ln" },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  onClick={() => onSelectAnswer(`${selectedAnswer}${btn.insert}`)}
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-cyan-50 hover:border-cyan-300 text-slate-700 font-mono transition"
                >
                  {btn.label}
                </button>
              ))}
            </div>

            {selectedAnswer.trim() && (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-sm">
                <span className="text-xs font-semibold text-slate-500 mr-2">公式预览：</span>
                <MathText
                  content={
                    selectedAnswer.includes("$")
                      ? selectedAnswer
                      : /[\\^_{}]/.test(selectedAnswer)
                      ? `$${selectedAnswer}$`
                      : selectedAnswer
                  }
                />
              </div>
            )}
          </div>
          )
        ) : (() => {
          const optVals = optionKeys.map((k) => (question.options[k] || "").trim());
          const maxOptLen = optVals.reduce((mx, v) => Math.max(mx, v.length), 0);
          const isCompactTriple = optionKeys.length === 3 && maxOptLen <= 16;
          const isCompactGrid = !isCompactTriple && optionKeys.length >= 6 && maxOptLen <= 22;
          const containerCls = isCompactTriple
            ? "grid grid-cols-1 sm:grid-cols-3 auto-rows-fr gap-2.5 pt-1"
            : isCompactGrid
            ? "grid grid-cols-1 sm:grid-cols-2 auto-rows-fr gap-2.5 pt-1"
            : "grid grid-cols-1 auto-rows-fr gap-2.5 sm:gap-3 pt-1";
          const btnHeightCls = isCompactTriple || isCompactGrid
            ? "min-h-[52px] h-full px-3.5 py-3 items-center"
            : maxOptLen > 52
            ? "min-h-[64px] h-full px-3.5 sm:px-4 py-3 sm:py-3.5 items-center"
            : "min-h-[54px] h-full px-3.5 sm:px-4 py-3 items-center";

          return (
          <div className={containerCls}>
            {optionKeys.map((key) => {
              const optText = question.options[key];
              if (!optText && key !== "A" && key !== "B") return null;

              const isSelected = isMulti ? selectedArray.includes(key) : selectedAnswer === key;

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleOptionClick(key)}
                  className={`w-full text-left rounded-xl border flex gap-3 sm:gap-4 transition group cursor-pointer ${btnHeightCls} ${
                    isSelected
                      ? isMulti
                        ? "border-purple-600 bg-purple-50/70 text-purple-900 shadow-sm"
                        : "border-blue-600 bg-blue-50/70 text-blue-900 shadow-sm"
                      : "border-slate-200 hover:border-blue-300 hover:bg-slate-50/70 text-slate-800"
                  }`}
                >
                  <div
                    className={`w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center font-bold text-xs sm:text-sm flex-shrink-0 transition ${
                      isMulti ? "rounded-lg" : "rounded-full"
                    } ${
                      isSelected
                        ? isMulti
                          ? "bg-purple-600 text-white shadow-sm"
                          : "bg-blue-600 text-white shadow-sm"
                        : "bg-white border border-slate-300 text-slate-600 group-hover:border-blue-400 group-hover:text-blue-600"
                    }`}
                  >
                    {isSelected && isMulti ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : key}
                  </div>
                  <div className="flex-1 min-w-0 text-sm sm:text-base leading-relaxed">
                    <MathText content={optText || "(无内容)"} />
                  </div>
                </button>
              );
            })}
          </div>
          );
        })()}

        {isMulti && (
          <div className="mt-3 space-y-2">
            <div className="text-xs text-purple-700 bg-purple-50/60 p-2.5 rounded-xl border border-purple-100 flex items-center justify-between gap-2 flex-wrap">
              <span>
                当前已选：<strong>{selectedAnswer || "暂未选择"}</strong>
                {maxSelections ? ` (${selectedArray.length}/${maxSelections})` : ""}
              </span>
              <span className="text-[11px] text-purple-500">
                {maxSelections ? `最多选择 ${maxSelections} 项` : "点击选项可自由勾选或取消"}
              </span>
            </div>
            {limitHint && (
              <div className="text-xs text-amber-800 bg-amber-50 border border-amber-300 px-3 py-2 rounded-xl font-medium">
                ⚠️ {limitHint}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Navigation Footer */}
      <div className="flex items-center justify-between pt-8 mt-6 border-t border-slate-100">
        <button
          type="button"
          onClick={onPrev}
          disabled={!allowPrev || isFirst}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium transition ${
            !allowPrev || isFirst
              ? "text-slate-300 cursor-not-allowed"
              : "text-slate-700 hover:bg-slate-100"
          }`}
        >
          <ChevronLeft className="w-4 h-4" />
          <span>上一题</span>
        </button>

        <button
          type="button"
          onClick={onNext}
          className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 shadow-sm transition"
        >
          <span>{isLast ? "下一题 / 准备交卷" : "下一题"}</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default ExamQuestionCard;
