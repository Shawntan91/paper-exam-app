"use client";

import React, { useEffect, useState, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Header from "@/components/common/Header";
import QuestionResultItem from "@/components/result/QuestionResultItem";
import ExportMistakesButton from "@/components/common/ExportMistakesButton";
import { ExamResult } from "@/types/exam";
import { loadExamResult } from "@/utils/storage";
import { convertQuestionDetailsToMistakes } from "@/utils/mistakeBank";
import { ArrowLeft, BookX, Filter, RotateCcw, Loader2 } from "lucide-react";
import Link from "next/link";

export default function WrongQuestionsPage() {
  const params = useParams();
  const router = useRouter();
  const examId = params?.id as string;

  const [result, setResult] = useState<ExamResult | null>(null);
  const [filterType, setFilterType] = useState<"all_wrong" | "wrong_only" | "unanswered">("all_wrong");

  useEffect(() => {
    if (!examId) return;
    const loaded = loadExamResult(examId);
    if (!loaded) {
      router.replace("/");
      return;
    }
    setResult(loaded);
  }, [examId, router]);

  const filteredQuestions = useMemo(() => {
    if (!result) return [];
    if (filterType === "wrong_only") {
      return result.questionDetails.filter((d) => !d.isCorrect && !d.isUnanswered);
    }
    if (filterType === "unanswered") {
      return result.questionDetails.filter((d) => d.isUnanswered);
    }
    // all_wrong: includes both wrong answers and unanswered
    return result.questionDetails.filter((d) => !d.isCorrect);
  }, [result, filterType]);

  const exportMistakes = useMemo(() => {
    if (!result) return [];
    return convertQuestionDetailsToMistakes(
      result.examId,
      result.title,
      filteredQuestions
    );
  }, [result, filteredQuestions]);

  if (!result) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-50 min-h-screen">
        <div className="flex items-center gap-2 text-slate-500 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <span>正在加载错题本...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-slate-50 min-h-screen">
      <Header
        title="错题分析与解析"
        subtitle={`试卷：${result.title}`}
        rightElement={
          <Link
            href={`/result/${result.examId}`}
            className="flex items-center gap-1.5 text-xs text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 px-3 py-1.5 rounded-xl shadow-sm transition"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>返回成绩单</span>
          </Link>
        }
      />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-8">
        {/* Banner */}
        <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center">
              <BookX className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">错题强化复习</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                共记录 <strong className="text-red-600 font-bold">{result.wrongCount}</strong> 道错题，
                <strong className="text-amber-600 font-bold">{result.unansweredCount}</strong> 道未答题目
              </p>
            </div>
          </div>

          {/* Filters */}
          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl text-xs font-medium">
            <button
              type="button"
              onClick={() => setFilterType("all_wrong")}
              className={`px-3 py-1.5 rounded-lg transition ${
                filterType === "all_wrong"
                  ? "bg-white text-slate-900 shadow-sm font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              全部不正确 ({result.wrongCount + result.unansweredCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterType("wrong_only")}
              className={`px-3 py-1.5 rounded-lg transition ${
                filterType === "wrong_only"
                  ? "bg-white text-red-600 shadow-sm font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              答错题目 ({result.wrongCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterType("unanswered")}
              className={`px-3 py-1.5 rounded-lg transition ${
                filterType === "unanswered"
                  ? "bg-white text-amber-600 shadow-sm font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              未答题目 ({result.unansweredCount})
            </button>
          </div>
        </div>

        {/* Toolbar: Stats & Export */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6 bg-white border border-slate-200/80 px-4 py-3 rounded-2xl shadow-xs">
          <div className="text-xs text-slate-500">
            当前展示 <strong className="text-slate-800 font-bold">{filteredQuestions.length}</strong> 道题目
          </div>
          <div className="flex items-center gap-2">
            <ExportMistakesButton
              items={exportMistakes}
              title={`错题本 - ${result.title}`}
            />
            <Link
              href="/mistakes"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition"
            >
              <span>进入全局错题库 →</span>
            </Link>
          </div>
        </div>

        {/* List of Wrong Questions */}
        {filteredQuestions.length > 0 ? (
          <div className="space-y-4">
            {filteredQuestions.map((detail, idx) => (
              <QuestionResultItem
                key={detail.question.id}
                detail={detail}
                index={idx}
                answerMode={result.answerMode}
                examId={result.examId}
              />
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-slate-500">
            <div className="text-3xl mb-3">🎉</div>
            <h4 className="text-lg font-bold text-slate-800 mb-1">该分类下没有题目</h4>
            <p className="text-xs text-slate-400">你已经完美掌握了这部分知识！</p>
          </div>
        )}

        {/* Bottom Actions */}
        <div className="mt-8 flex items-center justify-center gap-4">
          <Link
            href={`/settings?examId=${result.examId}`}
            className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold text-sm shadow-md shadow-blue-500/20 transition"
          >
            <RotateCcw className="w-4 h-4" />
            <span>基于原试卷重新练习</span>
          </Link>
          <Link
            href="/"
            className="px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-medium text-sm transition"
          >
            返回首页
          </Link>
        </div>
      </main>
    </div>
  );
}
