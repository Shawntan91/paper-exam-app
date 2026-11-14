"use client";

import React from "react";
import Link from "next/link";
import { ExamResult } from "@/types/exam";
import { formatTime } from "@/utils/timer";
import { CheckCircle, XCircle, AlertCircle, Clock, Award, RotateCcw, BookOpen } from "lucide-react";

interface ScoreOverviewProps {
  result: ExamResult;
}

export const ScoreOverview: React.FC<ScoreOverviewProps> = ({ result }) => {
  const isPracticeMode = result.answerMode === "practice";
  const isAiMode = result.answerMode === "ai";

  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-8 shadow-sm mb-8">
      {/* Title */}
      <div className="text-center mb-6 sm:mb-8">
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 mb-2">{result.title}</h2>
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <p className="text-xs sm:text-sm text-slate-500">
            {isPracticeMode
              ? "考试已完成（纯练习模式）"
              : isAiMode
              ? "考试已完成（AI 参考答案评分）"
              : "考试已完成（官方标准答案评分）"}
          </p>
          {(result as any).recalculatedByOfficialAnswer && (
            <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-full text-[11px] font-bold">
              已按官方答案重算
            </span>
          )}
        </div>
      </div>

      {/* Main Score Display */}
      {!isPracticeMode ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-6 max-w-2xl mx-auto mb-6 sm:mb-8 text-center">
          <div className="bg-blue-50/60 border border-blue-100 rounded-2xl p-4 sm:p-6">
            <div className="text-xs uppercase font-bold text-blue-600 tracking-wider mb-1">试卷得分</div>
            <div className="text-3xl sm:text-4xl font-black text-blue-700 font-mono">
              {result.score}
              <span className="text-base sm:text-lg text-slate-500 font-semibold result-score-denom"> / {result.totalScore}</span>
            </div>
            <div className="text-[11px] text-blue-500 mt-1 font-medium">
              得分率 {result.scoreRate !== undefined ? result.scoreRate : (result.totalScore > 0 ? Math.round((result.score / result.totalScore) * 100) : 0)}%
            </div>
          </div>

          <div className="bg-emerald-50/60 border border-emerald-100 rounded-2xl p-4 sm:p-6">
            <div className="text-xs uppercase font-bold text-emerald-600 tracking-wider mb-1">作答正确率</div>
            <div className="text-3xl sm:text-4xl font-black text-emerald-700 font-mono">
              {result.accuracyRate}%
            </div>
            <div className="text-[11px] text-emerald-600 mt-1 font-medium">
              答对 {result.correctCount} / 已答 {result.answeredCount} 题
            </div>
          </div>

          <div className="bg-purple-50/60 border border-purple-100 rounded-2xl p-4 sm:p-6">
            <div className="text-xs uppercase font-bold text-purple-600 tracking-wider mb-1">答题耗时</div>
            <div className="text-3xl sm:text-4xl font-black text-purple-700 font-mono">
              {formatTime(result.timeSpentSeconds)}
            </div>
            <div className="text-[11px] text-purple-500 mt-1 font-medium">
              平均 {result.avgSecondsPerQuestion || 0} 秒/题
            </div>
          </div>
        </div>
      ) : (
        <div className="max-w-md mx-auto mb-6 sm:mb-8 p-5 sm:p-6 bg-slate-50 rounded-2xl border border-slate-200 text-center">
          <div className="text-xs uppercase font-bold text-slate-500 tracking-wider mb-1">答题耗时</div>
          <div className="text-3xl sm:text-4xl font-black text-slate-800 font-mono mb-2">
            {formatTime(result.timeSpentSeconds)}
          </div>
          <p className="text-xs text-slate-500">仅练习模式不计算得分与正确率</p>
        </div>
      )}

      {/* Single vs Multiple Choice Points Breakdown */}
      {!isPracticeMode && result.singleChoiceTotal !== undefined && result.multipleChoiceTotal !== undefined && result.multipleChoiceTotal > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-3 -mt-3 mb-8 text-xs">
          <div className="px-4 py-2 bg-blue-50/80 border border-blue-200/60 rounded-xl text-slate-700 flex items-center gap-2 shadow-xs">
            <span className="w-2 h-2 rounded-full bg-blue-500"></span>
            <span>单选题（1分/题）：</span>
            <strong className="text-blue-700 font-mono text-sm">{result.singleChoiceScore}</strong>
            <span className="text-slate-400">/ {result.singleChoiceTotal} 分</span>
          </div>
          <div className="px-4 py-2 bg-purple-50/80 border border-purple-200/60 rounded-xl text-slate-700 flex items-center gap-2 shadow-xs">
            <span className="w-2 h-2 rounded-full bg-purple-500"></span>
            <span>多选题（2分/题）：</span>
            <strong className="text-purple-700 font-mono text-sm">{result.multipleChoiceScore}</strong>
            <span className="text-slate-400">/ {result.multipleChoiceTotal} 分</span>
          </div>
        </div>
      )}

      {/* Statistics Breakdown */}
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-3 max-w-3xl mx-auto p-3 sm:p-4 bg-slate-50 rounded-2xl border border-slate-100 text-center mb-6 sm:mb-8 text-sm">
        <div>
          <div className="text-[11px] sm:text-xs text-slate-400 mb-1">总题数</div>
          <div className="font-bold text-slate-800 text-base sm:text-lg">{result.totalQuestions}</div>
        </div>
        <div>
          <div className="text-[11px] sm:text-xs text-slate-400 mb-1">已作答</div>
          <div className="font-bold text-blue-600 text-base sm:text-lg">{result.answeredCount}</div>
        </div>
        <div>
          <div className="text-[11px] sm:text-xs text-slate-400 mb-1">正确</div>
          <div className="font-bold text-emerald-600 text-base sm:text-lg">
            {isPracticeMode ? "-" : result.correctCount}
          </div>
        </div>
        <div>
          <div className="text-[11px] sm:text-xs text-slate-400 mb-1">错误</div>
          <div className="font-bold text-red-600 text-base sm:text-lg">
            {isPracticeMode ? "-" : result.wrongCount}
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <div className="text-[11px] sm:text-xs text-slate-400 mb-1">未作答</div>
          <div className="font-bold text-amber-600 text-base sm:text-lg">{result.unansweredCount}</div>
        </div>
      </div>

      {/* AI Disclaimer Notice */}
      {isAiMode && (
        <div className="max-w-2xl mx-auto mb-6 sm:mb-8 p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-start gap-3 text-amber-900 text-xs leading-relaxed">
          <AlertCircle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div>
            <span className="font-bold">AI 参考答案评分免责声明：</span>
            本次成绩基于 AI 独立二次验证分析得出及人工核验结果，并非官方标准答案，仅供练习与自测参考，不代表官方考试成绩。
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 sm:gap-4">
        {result.wrongCount > 0 && !isPracticeMode && (
          <Link
            href={`/wrong/${result.examId}`}
            className="flex items-center justify-center gap-2 px-6 py-3 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-2xl shadow-sm transition text-center"
          >
            <BookOpen className="w-4 h-4" />
            <span>查看错题解析（{result.wrongCount} 题）</span>
          </Link>
        )}

        <Link
          href={`/settings?examId=${result.examId}`}
          className="flex items-center justify-center gap-2 px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-2xl transition text-center"
        >
          <RotateCcw className="w-4 h-4" />
          <span>再练一次</span>
        </Link>

        <Link
          href="/"
          className="flex items-center justify-center gap-2 px-6 py-3 border border-slate-300 hover:border-slate-400 text-slate-700 font-semibold rounded-2xl transition text-center"
        >
          <span>返回首页</span>
        </Link>
      </div>
    </div>
  );
};

export default ScoreOverview;
