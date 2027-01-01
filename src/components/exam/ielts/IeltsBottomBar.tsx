"use client";

import React, { useEffect, useRef } from "react";
import { IeltsPassageGroup, IeltsTheme } from "@/types/ielts";
import { formatQuestionNumberSpan } from "@/utils/ieltsStorage";
import { ChevronLeft, ChevronRight, Flag, Check } from "lucide-react";

interface IeltsBottomBarProps {
  passageGroups: IeltsPassageGroup[];
  activePassageIndex: number;
  onSelectPassage: (groupIndex: number) => void;
  currentIndex: number;
  onSelectQuestionIndex: (index: number) => void;
  totalQuestions: number;
  answers: Record<string, string>;
  markedQuestions: string[];
  questionIds: string[];
  onPrev: () => void;
  onNext: () => void;
  isFirst: boolean;
  isLast: boolean;
  theme: IeltsTheme;
}

export const IeltsBottomBar: React.FC<IeltsBottomBarProps> = ({
  passageGroups,
  activePassageIndex,
  onSelectPassage,
  currentIndex,
  onSelectQuestionIndex,
  totalQuestions,
  answers,
  markedQuestions,
  questionIds,
  onPrev,
  onNext,
  isFirst,
  isLast,
  theme,
}) => {
  const answeredCount = Object.keys(answers).length;
  const markedCount = markedQuestions.length;
  const activeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeBtnRef.current?.scrollIntoView({
      behavior: "smooth",
      inline: "nearest",
      block: "nearest",
    });
  }, [currentIndex]);

  return (
    <footer className="w-full bg-slate-900 text-white border-t border-slate-800 select-none z-30 flex-shrink-0 shadow-lg">
      <div className="max-w-[1920px] mx-auto px-3 sm:px-5 py-2 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2 sm:gap-3 min-h-[56px]">
        {/* Left: Passage Tabs (e.g. Passage 1, Passage 2, Passage 3) */}
        <div className="flex items-center gap-1.5 overflow-x-auto min-w-0 max-w-full md:max-w-[42%] lg:max-w-[44%] pb-1 md:pb-0 scrollbar-none shrink-0">
          {passageGroups.map((group, gIdx) => {
            const isActive = gIdx === activePassageIndex;
            const spanLabel = formatQuestionNumberSpan(group.questionNumbers, false);

            // Count answered in this group
            const groupAnswered = group.questionIndices.filter((idx) => {
              const qId = questionIds[idx];
              return qId && answers[qId];
            }).length;

            const rawTitle = group.passageTitle || `第 ${gIdx + 1} 篇`;
            const ieltsMatch = rawTitle.match(/^Passage\s+(\d+)\s*[:：]\s*(.+)$/i);
            const listeningMatch = rawTitle.match(
              /^(?:.*·\s*)?第\s*([1-4])\s*部分(?:[（(]([^）)]+)[）)]|\s*[:：·]\s*(.+))?$/
            );
            const shortLabel = ieltsMatch
              ? `第 ${ieltsMatch[1]} 篇`
              : listeningMatch
              ? `第 ${listeningMatch[1]} 部分`
              : rawTitle;
            const subTitle = ieltsMatch
              ? ieltsMatch[2]
              : listeningMatch
              ? listeningMatch[2] || listeningMatch[3] || ""
              : "";

            return (
              <button
                key={group.passageId || gIdx}
                type="button"
                title={`${rawTitle} (${spanLabel})`}
                onClick={() => onSelectPassage(gIdx)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 flex-shrink-0 whitespace-nowrap ${
                  isActive
                    ? "bg-blue-600 text-white shadow-sm"
                    : "bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700"
                }`}
              >
                <span className="shrink-0">{shortLabel}</span>
                {subTitle && (
                  <span className="hidden 2xl:inline max-w-[110px] truncate opacity-85 font-medium">
                    {subTitle}
                  </span>
                )}
                <span className={`text-[10px] px-1.5 py-0.2 rounded font-mono shrink-0 ${
                  isActive ? "bg-blue-700 text-blue-100" : "bg-slate-900 text-slate-400"
                }`}>
                  {spanLabel}
                </span>
                {groupAnswered === group.questionIndices.length && group.questionIndices.length > 0 && (
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" title="该篇题目已全答" />
                )}
              </button>
            );
          })}
        </div>

        {/* Center / Right: Question Squares Palette & Arrows */}
        <div className="flex items-center gap-2 sm:gap-4 overflow-x-auto min-w-0 max-w-full md:flex-1 md:justify-end">
          {/* Question Status Matrix */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none py-1">
            {questionIds.map((qId, idx) => {
              const isCurrent = idx === currentIndex;
              const isAnswered = !!answers[qId];
              const isMarked = markedQuestions.includes(qId);
              const qNum = idx + 1;

              return (
                <button
                  key={qId}
                  ref={isCurrent ? activeBtnRef : undefined}
                  type="button"
                  onClick={() => onSelectQuestionIndex(idx)}
                  title={`第 ${qNum} 题 | ${isAnswered ? "已作答" : "未作答"}${isMarked ? " | 已标记复查" : ""}`}
                  className={`relative w-8 h-8 rounded-lg flex items-center justify-center text-xs font-mono font-bold transition flex-shrink-0 ${
                    isCurrent
                      ? "ring-2 ring-blue-400 bg-blue-500 text-white shadow-md z-10"
                      : isAnswered
                      ? "bg-slate-700 text-slate-100 hover:bg-slate-600 border border-slate-600"
                      : "bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-slate-200 border border-slate-700"
                  }`}
                >
                  <span>{qNum}</span>

                  {/* Review Flag Badge: Top-right yellow marker exactly like IELTS on Computer */}
                  {isMarked && (
                    <span className="absolute -top-1 -right-1 w-3 h-3 bg-amber-400 text-slate-950 rounded-full flex items-center justify-center text-[8px] font-bold shadow-xs">
                      !
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Navigation Arrows */}
          <div className="flex items-center gap-1 flex-shrink-0 border-l border-slate-800 pl-2">
            <button
              type="button"
              onClick={onPrev}
              disabled={isFirst}
              title="上一题 (Alt+P)"
              className={`p-1.5 rounded-lg transition ${
                isFirst
                  ? "text-slate-600 cursor-not-allowed"
                  : "text-slate-300 hover:text-white hover:bg-slate-800"
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onNext}
              title={isLast ? "交卷" : "下一题 (Alt+N)"}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default IeltsBottomBar;
