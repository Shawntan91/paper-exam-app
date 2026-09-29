"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Header from "@/components/common/Header";
import ScoreOverview from "@/components/result/ScoreOverview";
import QuestionResultItem from "@/components/result/QuestionResultItem";
import ExportMistakesButton from "@/components/common/ExportMistakesButton";
import { ExamResult } from "@/types/exam";
import { loadExamResult } from "@/utils/storage";
import { convertQuestionDetailsToMistakes } from "@/utils/mistakeBank";
import { ArrowLeft, BookOpen, AlertCircle, Loader2 } from "lucide-react";
import Link from "next/link";

export default function ResultPage() {
  const params = useParams();
  const router = useRouter();
  const examId = params?.id as string;

  const [result, setResult] = useState<ExamResult | null>(null);

  useEffect(() => {
    if (!examId) return;
    const loaded = loadExamResult(examId);
    if (!loaded) {
      router.replace("/");
      return;
    }
    setResult(loaded);
  }, [examId, router]);

  if (!result) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-50 min-h-screen">
        <div className="flex items-center gap-2 text-slate-500 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <span>正在加载成绩报告...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-slate-50 min-h-screen">
      <Header
        title="考试成绩报告"
        subtitle="成绩统计、用时分析与全卷回溯"
        rightElement={
          <Link
            href="/"
            className="flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 bg-white border border-slate-200 px-3 py-1.5 rounded-lg shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>返回首页</span>
          </Link>
        }
      />

      <main className="flex-1 max-w-5xl mx-auto w-full px-4 sm:px-6 py-8">
        {/* Score Overview Card */}
        <ScoreOverview result={result} />

        {/* Detailed Question Review List */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <h3 className="font-bold text-slate-900 text-lg flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-blue-600" />
              <span>题目作答明细清单</span>
            </h3>
            <div className="flex items-center gap-2">
              {result.wrongCount > 0 && (
                <ExportMistakesButton
                  items={convertQuestionDetailsToMistakes(
                    result.examId,
                    result.title,
                    result.questionDetails.filter((d) => !d.isCorrect)
                  )}
                  title={`考卷错题 - ${result.title}`}
                />
              )}
              {result.wrongCount > 0 && result.answerMode !== "practice" && (
                <Link
                  href={`/wrong/${result.examId}`}
                  className="text-xs font-semibold text-red-600 hover:text-red-700 bg-red-50 border border-red-200 px-3 py-1.5 rounded-xl transition"
                >
                  仅查看 {result.wrongCount} 道错题 →
                </Link>
              )}
            </div>
          </div>

          {result.questionDetails.map((detail, idx) => (
            <QuestionResultItem
              key={detail.question.id}
              detail={detail}
              index={idx}
              answerMode={result.answerMode}
              examId={result.examId}
            />
          ))}
        </div>
      </main>
    </div>
  );
}
