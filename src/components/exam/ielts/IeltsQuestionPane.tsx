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
  const ALL_OPTION_KEYS: OptionKey[] = ["A", "B", "C", "D", "E", "F", "G", "H"];
  const optionKeys: OptionKey[] = ALL_OPTION_KEYS.filter((k) => {
    const val = question.options[k];
    return val !== undefined && val !== null && val.trim() !== "";
  });
  const isMulti = question.type === "multiple_choice";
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
    <div className={`h-full flex flex-col justify-between overflow-y-auto p-5 sm:p-7 select-text transition-colors duration-200 ${themeClasses}`}>
      <div>
        {/* IELTS Section Directions Header */}
        <div className="mb-5 pb-3 border-b border-slate-200/80">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              {passageQuestionRangeText || `Questions 1 - ${totalQuestions}`}
            </h3>
            {question.isCloze ? (
              <span className="text-[11px] font-bold text-amber-700 bg-amber-100/80 border border-amber-300 px-2 py-0.5 rounded-md">
                完形填空（选择最佳词汇填入文中空格）
              </span>
            ) : isMulti ? (
              <span className="text-[11px] font-bold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full">
                Multiple Choice (Choose Two or More)
              </span>
            ) : (
              <span className="text-[11px] text-slate-500 font-medium">
                Choose the correct letter, <strong>{optionKeys.length > 4 ? "A, B, C, D or E" : "A, B, C or D"}</strong>.
              </span>
            )}
          </div>
        </div>

        {/* Main Question Card */}
        <div className={`rounded-2xl border p-6 sm:p-7 mb-4 transition-colors ${cardThemeClasses}`}>
          {/* Top question badge & Review Checkbox */}
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-slate-900 text-white font-mono font-bold rounded-lg text-sm">
                Question {question.number}
              </span>
              {question.isCloze && (
                <span className="px-2.5 py-1 bg-amber-100 text-amber-900 border border-amber-300 font-bold rounded-lg text-xs flex items-center gap-1">
                  <span>📝 完形填空 · 第 {question.clozeBlankNumber || question.number} 空</span>
                </span>
              )}
              {question.questionType && (
                <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold rounded-lg text-xs">
                  {question.questionType}
                </span>
              )}
              <span className="text-xs text-slate-400">
                ({currentIndex + 1} of {totalQuestions})
              </span>
            </div>

            {/* Official IELTS "Review" Checkbox */}
            <label className="flex items-center gap-2 cursor-pointer select-none bg-slate-100/80 hover:bg-slate-200/80 px-3 py-1.5 rounded-xl border border-slate-300/80 transition text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={isMarked}
                onChange={onToggleMark}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-400 cursor-pointer"
              />
              <span className="flex items-center gap-1">
                <Flag className={`w-3.5 h-3.5 ${isMarked ? "fill-amber-500 text-amber-500" : "text-slate-500"}`} />
                <span>Review</span>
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

          {/* Options */}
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
                    <MathText content={optText || "(No option text)"} />
                  </div>
                </button>
              );
            })}
          </div>

          {isMulti && (
            <div className="mt-4 text-xs text-purple-700 bg-purple-50/60 p-2.5 rounded-xl border border-purple-200 flex items-center justify-between">
              <span>Selected: <strong>{selectedAnswer || "None"}</strong></span>
              <span className="text-[11px] text-purple-500">You can select multiple options</span>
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
          <span>Previous Question</span>
        </button>

        <button
          type="button"
          onClick={onNext}
          className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-black text-white transition shadow-sm"
        >
          <span>{isLast ? "Next / Review Test" : "Next Question"}</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default IeltsQuestionPane;
