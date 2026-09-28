"use client";

import React from "react";
import { Question } from "@/types/question";
import { Flag, CheckCircle } from "lucide-react";

interface QuestionNavigatorProps {
  questions: Question[];
  currentIndex: number;
  answers: Record<string, string>;
  markedQuestions: string[];
  onSelect: (index: number) => void;
}

export const QuestionNavigator: React.FC<QuestionNavigatorProps> = ({
  questions,
  currentIndex,
  answers,
  markedQuestions,
  onSelect,
}) => {
  const answeredCount = Object.keys(answers).length;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
        <h4 className="font-bold text-slate-900 text-sm">题号导航</h4>
        <div className="text-xs text-slate-500">
          已答 <span className="font-bold text-blue-600">{answeredCount}</span> / {questions.length}
        </div>
      </div>

      {/* Palette Grid */}
      <div className="grid grid-cols-5 gap-2 max-h-[380px] overflow-y-auto p-0.5">
        {questions.map((q, idx) => {
          const isAnswered = !!answers[q.id];
          const isMarked = markedQuestions.includes(q.id);
          const isCurrent = idx === currentIndex;

          let btnClasses = "border border-slate-200 text-slate-700 bg-white hover:bg-slate-50";

          if (isAnswered) {
            btnClasses = "bg-blue-600 text-white border-blue-600 hover:bg-blue-700 font-semibold";
          }

          if (isCurrent) {
            btnClasses += " ring-2 ring-blue-500 ring-offset-2";
          }

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => onSelect(idx)}
              className={`relative h-10 rounded-xl text-xs flex items-center justify-center transition ${btnClasses}`}
              title={`第 ${q.number} 题 ${isAnswered ? "(已答)" : "(未答)"} ${isMarked ? "(已标记)" : ""}`}
            >
              <span>{q.number}</span>
              {isMarked && (
                <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-amber-500 rounded-full flex items-center justify-center text-white text-[9px] shadow-sm">
                  ⚑
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Legend */}
      <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-around text-xs text-slate-500">
        <div className="flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-md bg-blue-600 inline-block" />
          <span>已答</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-md border border-slate-300 bg-white inline-block" />
          <span>未答</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-full bg-amber-500 text-white flex items-center justify-center text-[8px]">
            ⚑
          </span>
          <span>已标记</span>
        </div>
      </div>
    </div>
  );
};

export default QuestionNavigator;
