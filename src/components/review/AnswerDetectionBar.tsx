"use client";

import React from "react";
import { CheckCircle2, AlertTriangle, Bot, BookOpen } from "lucide-react";
import { AnswerMode } from "@/types/exam";

interface AnswerDetectionBarProps {
  hasOfficialAnswers: boolean;
  officialAnswerCount: number;
  selectedMode: AnswerMode;
  onSelectMode: (mode: AnswerMode) => void;
}

export const AnswerDetectionBar: React.FC<AnswerDetectionBarProps> = ({
  hasOfficialAnswers,
  officialAnswerCount,
  selectedMode,
  onSelectMode,
}) => {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm mb-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {hasOfficialAnswers ? (
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-emerald-100 text-emerald-700 rounded-xl">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-base">官方答案模式已就绪</span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                  检测到 {officialAnswerCount} 题标准答案
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                系统将优先严格采用试卷中附带的官方参考答案进行判分，AI 不得覆盖官方答案。
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-amber-100 text-amber-700 rounded-xl">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-base">未检测到标准答案</span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                  进入无答案模式
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                你仍然可以正常进行考试。考试结束后，系统可使用 AI 独立二次验证分析参考答案。
              </p>
            </div>
          </div>
        )}

        {/* Mode Selector */}
        {!hasOfficialAnswers && (
          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => onSelectMode("ai")}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition ${
                selectedMode === "ai"
                  ? "bg-white text-blue-700 shadow-sm font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Bot className="w-4 h-4 text-blue-600" />
              <span>A. AI 判定答案 (推荐)</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectMode("practice")}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition ${
                selectedMode === "practice"
                  ? "bg-white text-purple-700 shadow-sm font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <BookOpen className="w-4 h-4 text-purple-600" />
              <span>B. 只练习，不评分</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default AnswerDetectionBar;
