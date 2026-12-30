"use client";

import React from "react";
import { Question, OptionKey } from "@/types/question";
import { IeltsTheme, IeltsFontSize } from "@/types/ielts";
import MathText from "@/utils/katexRenderer";
import { ChevronLeft, ChevronRight, Flag, Check, HelpCircle } from "lucide-react";

interface IeltsQuestionPaneProps {
  question: Question;
  currentIndex: number;
  totalQuestions: number;
  selectedAnswer?: string;
  isMarked: boolean;
  onSelectAnswer: (ans: string) => void;
  onToggleMark: () => void;
  onPrev: () => void;
  onNext: () => void;
  isFirst: boolean;
  isLast: boolean;
  allowPrev?: boolean;
  theme: IeltsTheme;
  fontSize: IeltsFontSize;
  passageQuestionRangeText?: string;
}

export const IeltsQuestionPane: React.FC<IeltsQuestionPaneProps> = ({
  question,
  currentIndex,
  totalQuestions,
  selectedAnswer = "",
  isMarked,
  onSelectAnswer,
  onToggleMark,
  onPrev,
  onNext,
  isFirst,
  isLast,
  allowPrev = true,
  theme,
  fontSize,
  passageQuestionRangeText,
}) => {
  const ALL_OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
  const optionKeys: OptionKey[] = ALL_OPTION_KEYS.filter((k) => {
    const val = question.options[k];
    return val !== undefined && val !== null && val.trim() !== "";
  });
  const isMulti = question.type === "multiple_choice";
  const isFillBlank = question.type === "fill_in_blank";
  const selectedArray = selectedAnswer ? selectedAnswer.split("") : [];

  const handleOptionClick = (key: OptionKey) => {
    if (!isMulti) {
      onSelectAnswer(key);
    } else {
      let nextArray: string[];
      if (selectedArray.includes(key)) {
        nextArray = selectedArray.filter((k) => k !== key);
      } else {
        nextArray = [...selectedArray, key].sort();
      }
      onSelectAnswer(nextArray.join(""));
    }
  };

  // Theme styling
  const themeClasses = {
    standard: "bg-slate-50/50 text-slate-900 border-slate-200",
    inverted: "bg-[#181a1b] text-slate-100 border-slate-700",
    "yellow-black": "bg-[#ffffdd] text-black border-amber-300 font-sans",
    sepia: "bg-[#fbf0d9] text-[#433422] border-[#ebd4b0]",
  }[theme];

  const cardThemeClasses = {
    standard: "bg-white border-slate-200 shadow-sm",
    inverted: "bg-[#232729] border-slate-700 text-slate-100",
    "yellow-black": "bg-[#ffffe6] border-black text-black",
    sepia: "bg-[#f5ebd4] border-[#d8c29d] text-[#433422]",
  }[theme];

  const stemFontSize = {
    standard: "text-base",
    large: "text-lg",
    xlarge: "text-xl",
  }[fontSize];

  return (
    <div className={`h-full min-h-0 flex flex-col justify-between overflow-y-auto p-4 sm:p-7 pb-24 sm:pb-24 select-text transition-colors duration-200 ${themeClasses}`}>
      <div>
        {/* Section Directions Header */}
        <div className="mb-5 pb-3 border-b border-slate-200/80">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 whitespace-nowrap">
              {passageQuestionRangeText || `第 1 - ${totalQuestions} 题`}
            </h3>
            {question.isCloze ? (
              <span className="text-[11px] font-bold text-amber-700 bg-amber-100/80 border border-amber-300 px-2 py-0.5 rounded-md">
                完形填空（选择最佳词汇填入文中空格）
              </span>
            ) : isFillBlank ? (
              <span className="text-[11px] font-bold text-teal-700 bg-teal-100/80 border border-teal-300 px-2 py-0.5 rounded-md">
                填空题（请根据原文作答）
              </span>
            ) : isMulti ? (
              <span className="text-[11px] font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full">
                多项选择题（请选择两个或多个正确选项）
              </span>
            ) : (
              <span className="text-[11px] text-slate-500 font-medium">
                单项选择题：请在 <strong>{optionKeys.join("、")}</strong> 中选出最佳选项
              </span>
            )}
          </div>
        </div>

        {/* Main Question Card */}
        <div className={`rounded-2xl border p-4 sm:p-7 mb-4 transition-colors ${cardThemeClasses}`}>
          {/* Top question badge & Review Checkbox */}
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <div className="flex items-center flex-wrap gap-2 min-w-0">
              <span className="px-3 py-1 bg-slate-900 text-white font-mono font-bold rounded-lg text-sm whitespace-nowrap shrink-0">
                第 {question.number} 题
              </span>
              {question.isCloze && (
                <span className="px-2.5 py-1 bg-amber-100 text-amber-900 border border-amber-300 font-bold rounded-lg text-xs inline-flex items-center gap-1 whitespace-nowrap">
                  <span>📝 完形填空 · 第 {question.clozeBlankNumber || question.number} 空</span>
                </span>
              )}
              {question.questionType && (
                <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold rounded-lg text-xs whitespace-nowrap">
                  {question.questionType}
                </span>
              )}
              <span className="text-xs text-slate-400 whitespace-nowrap">
                (第 {currentIndex + 1} / 共 {totalQuestions} 题)
              </span>
            </div>

            {/* "Review" Checkbox */}
            <label className="flex items-center gap-2 cursor-pointer select-none bg-slate-100/80 hover:bg-slate-200/80 px-3 py-1.5 rounded-xl border border-slate-300/80 transition text-xs font-bold text-slate-700 whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={isMarked}
                onChange={onToggleMark}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-400 cursor-pointer"
              />
              <span className="flex items-center gap-1 whitespace-nowrap">
                <Flag className={`w-3.5 h-3.5 ${isMarked ? "fill-amber-500 text-amber-500" : "text-slate-500"}`} />
                <span>标记复查</span>
              </span>
            </label>
          </div>

          {/* Stem */}
          <div className={`font-medium leading-relaxed mb-6 ${stemFontSize}`}>
            <MathText
              content={
                !question.passageContent && question.content?.includes("\n")
                  ? question.content.split("\n").filter((p) => p.trim()).slice(-1)[0]
                  : question.content
              }
            />
          </div>

          {/* Image if any */}
          {question.image && (
            <div className="my-4 p-2 bg-slate-50 border rounded-xl inline-block max-w-full">
              <img
                src={question.image}
                alt={`Question ${question.number} illustration`}
                className="max-h-56 max-w-full rounded object-contain"
              />
            </div>
          )}

          {/* Options or Fill-in-the-blank Input */}
          {isFillBlank ? (
            <div className="pt-2 space-y-2.5">
              <label className="block text-xs font-bold text-slate-600">
                请输入第 {question.number} 题答案（大小写不敏感）：
              </label>
              <input
                type="text"
                value={selectedAnswer}
                onChange={(e) => onSelectAnswer(e.target.value)}
                placeholder={`输入第 ${question.number} 空答案...`}
                autoComplete="off"
                spellCheck={false}
                className={`w-full px-4 py-3.5 rounded-xl border-2 text-base font-medium outline-none transition ${
                  theme === "inverted"
                    ? "bg-[#1a1d1f] border-slate-600 text-slate-100 focus:border-blue-400"
                    : theme === "yellow-black"
                    ? "bg-[#fffff0] border-black text-black focus:border-amber-700"
                    : theme === "sepia"
                    ? "bg-[#fdf6e7] border-[#cbb28a] text-[#433422] focus:border-amber-700"
                    : "bg-slate-50 border-slate-300 text-slate-900 focus:bg-white focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                }`}
              />
              {selectedAnswer.trim() && (
                <div className="text-xs text-teal-700 font-medium">
                  已填写：<strong className="font-mono">{selectedAnswer}</strong>
                </div>
              )}
            </div>
          ) : (
          <div className="space-y-3 pt-2">
            {optionKeys.map((key) => {
              const optText = question.options[key];
              if (!optText && key !== "A" && key !== "B") return null;

              const isSelected = isMulti ? selectedArray.includes(key) : selectedAnswer === key;

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleOptionClick(key)}
                  className={`w-full text-left p-4 rounded-xl border flex items-start gap-4 transition group ${
                    isSelected
                      ? isMulti
                        ? "border-purple-600 bg-purple-50/80 text-purple-950 font-medium ring-1 ring-purple-600"
                        : "border-blue-600 bg-blue-50/80 text-blue-950 font-medium ring-1 ring-blue-600"
                      : "border-slate-300 hover:border-slate-400 hover:bg-slate-50/60 text-slate-800"
                  }`}
                >
                  {/* Option Badge */}
                  <div
                    className={`w-6 h-6 flex items-center justify-center font-bold text-xs flex-shrink-0 transition ${
                      isMulti ? "rounded" : "rounded-full"
                    } ${
                      isSelected
                        ? isMulti
                          ? "bg-purple-600 text-white shadow-sm"
                          : "bg-blue-600 text-white shadow-sm"
                        : "bg-white border border-slate-400 text-slate-700 group-hover:border-blue-500"
                    }`}
                  >
                    {isSelected && isMulti ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : key}
                  </div>

                  <div className="flex-1 text-sm pt-0.5 leading-relaxed">
                    <MathText content={optText || "(暂无选项内容)"} />
                  </div>
                </button>
              );
            })}
          </div>
          )}

          {isMulti && (
            <div className="mt-4 text-xs text-purple-700 bg-purple-50/60 p-2.5 rounded-xl border border-purple-200 flex items-center justify-between">
              <span>当前已选：<strong>{selectedAnswer || "未选择"}</strong></span>
              <span className="text-[11px] text-purple-500">本题为多选题，可选择多个选项</span>
            </div>
          )}
        </div>
      </div>

      {/* Pane Footer: Prev / Next buttons */}
      <div className="flex items-center justify-between pt-4 border-t border-slate-200/80">
        <button
          type="button"
          onClick={onPrev}
          disabled={!allowPrev || isFirst}
          className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition ${
            !allowPrev || isFirst
              ? "text-slate-300 cursor-not-allowed"
              : "bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 shadow-xs"
          }`}
        >
          <ChevronLeft className="w-4 h-4" />
          <span>上一题</span>
        </button>

        <button
          type="button"
          onClick={onNext}
          className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-black text-white transition shadow-sm"
        >
          <span>{isLast ? "检查并准备交卷" : "下一题"}</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default IeltsQuestionPane;
