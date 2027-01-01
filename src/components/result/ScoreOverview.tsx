"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ExamResult } from "@/types/exam";
import { formatTime } from "@/utils/timer";
import { estimateIeltsReadingBand } from "@/utils/answerUtils";
import { CheckCircle, XCircle, AlertCircle, Clock, Award, RotateCcw, BookOpen } from "lucide-react";

interface ScoreOverviewProps {
  result: ExamResult;
}

export const ScoreOverview: React.FC<ScoreOverviewProps> = ({ result }) => {
  const router = useRouter();
  const [showRetakeChoiceModal, setShowRetakeChoiceModal] = useState(false);

  useEffect(() => {
    if (!showRetakeChoiceModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowRetakeChoiceModal(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showRetakeChoiceModal]);
  const isPracticeMode = result.answerMode === "practice";
  const isAiMode = result.answerMode === "ai";
  const isIeltsReading =
    result.subject === "ielts" ||
    result.examId?.startsWith("ielts-reading-") ||
    result.title?.includes("剑桥雅思");
  const estimatedIeltsBand =
    isIeltsReading && !isPracticeMode && result.totalScore >= 35
      ? estimateIeltsReadingBand(result.score)
      : null;

  // 动态按题型精确拆分分值统计（单选 / 多选 / 填空 / 完形），不再把填空题混入单选题统计
  const typeBreakdown = React.useMemo(() => {
    const details = result.questionDetails || [];
    if (details.length === 0) {
      return {
        single: { score: result.singleChoiceScore || 0, total: result.singleChoiceTotal || 0, each: 1 as number | null },
        multi: { score: result.multipleChoiceScore || 0, total: result.multipleChoiceTotal || 0, each: 2 as number | null },
        fill: { score: result.fillBlankScore || 0, total: result.fillBlankTotal || 0, each: null as number | null },
        cloze: { score: 0, total: 0, each: 0.5 as number | null },
      };
    }

    const calcBucket = (items: typeof details, fallbackPts: number) => {
      let score = 0;
      let total = 0;
      const ptsSet = new Set<number>();
      for (const d of items) {
        const mp = d.maxPoints ?? d.question?.points ?? fallbackPts;
        const ep = d.pointsEarned ?? (d.isCorrect ? mp : 0);
        total += mp;
        score += ep;
        ptsSet.add(mp);
      }
      return {
        score: Math.round(score * 10) / 10,
        total: Math.round(total * 10) / 10,
        each: ptsSet.size === 1 ? Array.from(ptsSet)[0] : null,
      };
    };

    const singleItems = details.filter(
      (d) => d.question?.type !== "multiple_choice" && d.question?.type !== "fill_in_blank" && !d.question?.isCloze
    );
    const multiItems = details.filter((d) => d.question?.type === "multiple_choice");
    const fillItems = details.filter((d) => d.question?.type === "fill_in_blank");
    const clozeItems = details.filter((d) => Boolean(d.question?.isCloze));

    return {
      single: calcBucket(singleItems, 1),
      multi: calcBucket(multiItems, 2),
      fill: calcBucket(fillItems, 1),
      cloze: calcBucket(clozeItems, 0.5),
    };
  }, [result]);

  const activeTypeBucketCount = [
    typeBreakdown.single.total > 0,
    typeBreakdown.multi.total > 0,
    typeBreakdown.fill.total > 0,
    typeBreakdown.cloze.total > 0,
  ].filter(Boolean).length;

  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-8 shadow-sm mb-8">
      {/* Title */}
      <div className="text-center mb-6 sm:mb-8">
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 mb-2">{result.title?.trim() || "未命名试卷"}</h2>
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
              <span className="text-base sm:text-lg text-slate-600 font-semibold result-score-denom"> / {result.totalScore}</span>
            </div>
            <div className="text-[11px] text-blue-500 mt-1 font-medium flex items-center justify-center gap-1.5 flex-wrap">
              <span>
                得分率 {result.scoreRate !== undefined ? result.scoreRate : (result.totalScore > 0 ? Math.round((result.score / result.totalScore) * 100) : 0)}%
              </span>
              {estimatedIeltsBand && (
                <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white font-bold text-[10px] shadow-2xs">
                  预估雅思 {estimatedIeltsBand} 分
                </span>
              )}
            </div>
          </div>

          <div className="bg-emerald-50/60 border border-emerald-100 rounded-2xl p-4 sm:p-6">
            <div className="text-xs uppercase font-bold text-emerald-600 tracking-wider mb-1">作答正确率</div>
            <div className="text-3xl sm:text-4xl font-black text-emerald-700 font-mono">
              {result.accuracyRate}%
            </div>
            <div className="text-[11px] text-emerald-600 mt-1 font-medium">
              答对 {result.correctCount} / 已答 {result.answeredCount} 题（分母：已作答题数）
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

      {/* Question Type Points Breakdown */}
      {!isPracticeMode && activeTypeBucketCount >= 2 && (
        <div className="flex flex-wrap items-center justify-center gap-3 -mt-3 mb-8 text-xs">
          {typeBreakdown.single.total > 0 && (
            <div className="px-4 py-2 bg-blue-50/80 border border-blue-200/60 rounded-xl text-slate-700 flex items-center gap-2 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-blue-500"></span>
              <span>
                {typeBreakdown.single.each ? `单选题（${typeBreakdown.single.each}分/题）：` : "单选题："}
              </span>
              <strong className="text-blue-700 font-mono text-sm">{typeBreakdown.single.score}</strong>
              <span className="text-slate-500">/ {typeBreakdown.single.total} 分</span>
            </div>
          )}
          {typeBreakdown.multi.total > 0 && (
            <div className="px-4 py-2 bg-purple-50/80 border border-purple-200/60 rounded-xl text-slate-700 flex items-center gap-2 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-purple-500"></span>
              <span>
                {typeBreakdown.multi.each ? `多选题（${typeBreakdown.multi.each}分/题）：` : "多选题："}
              </span>
              <strong className="text-purple-700 font-mono text-sm">{typeBreakdown.multi.score}</strong>
              <span className="text-slate-500">/ {typeBreakdown.multi.total} 分</span>
            </div>
          )}
          {typeBreakdown.fill.total > 0 && (
            <div className="px-4 py-2 bg-teal-50/80 border border-teal-200/60 rounded-xl text-slate-700 flex items-center gap-2 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-teal-500"></span>
              <span>
                {typeBreakdown.fill.each ? `填空题（${typeBreakdown.fill.each}分/题）：` : "填空题："}
              </span>
              <strong className="text-teal-700 font-mono text-sm">{typeBreakdown.fill.score}</strong>
              <span className="text-slate-500">/ {typeBreakdown.fill.total} 分</span>
            </div>
          )}
          {typeBreakdown.cloze.total > 0 && (
            <div className="px-4 py-2 bg-amber-50/80 border border-amber-200/60 rounded-xl text-slate-700 flex items-center gap-2 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-amber-500"></span>
              <span>
                {typeBreakdown.cloze.each ? `完形填空（${typeBreakdown.cloze.each}分/题）：` : "完形填空："}
              </span>
              <strong className="text-amber-700 font-mono text-sm">{typeBreakdown.cloze.score}</strong>
              <span className="text-slate-500">/ {typeBreakdown.cloze.total} 分</span>
            </div>
          )}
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

        <button
          type="button"
          onClick={() => setShowRetakeChoiceModal(true)}
          className="flex items-center justify-center gap-2 px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-2xl transition text-center cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          <span>再练一次</span>
        </button>

        <Link
          href={isIeltsReading ? "/ielts" : "/"}
          className="flex items-center justify-center gap-2 px-6 py-3 border border-slate-300 hover:border-slate-400 text-slate-700 font-semibold rounded-2xl transition text-center"
        >
          <span>{isIeltsReading ? "返回雅思真题中心" : "返回首页"}</span>
        </Link>
      </div>

      {/* Retake Mode Prompt Modal */}
      {showRetakeChoiceModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
          onClick={() => setShowRetakeChoiceModal(false)}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-sm w-full p-6 space-y-4 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">选择重考方式</h3>
                <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{result.title}</p>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
              推荐选择<strong className="text-slate-900">「全新重考」</strong>，将清空上次作答与剩余计时；如需参考历史作答继续修改，可选择「继续上次作答」。
            </p>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowRetakeChoiceModal(false);
                  router.push(`/settings?examId=${encodeURIComponent(result.examId)}&retake=true`);
                }}
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm transition cursor-pointer"
              >
                全新重考（清空作答与计时）
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowRetakeChoiceModal(false);
                  router.push(`/settings?examId=${encodeURIComponent(result.examId)}&continue=true`);
                }}
                className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition cursor-pointer"
              >
                继续上次作答（保留历史答案）
              </button>
              <button
                type="button"
                onClick={() => setShowRetakeChoiceModal(false)}
                className="w-full py-2 text-xs text-slate-400 hover:text-slate-600 transition cursor-pointer"
              >
                取消
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ScoreOverview;
