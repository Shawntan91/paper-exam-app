"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Header from "@/components/common/Header";
import ScoreOverview from "@/components/result/ScoreOverview";
import QuestionResultItem from "@/components/result/QuestionResultItem";
import ExportMistakesButton from "@/components/common/ExportMistakesButton";
import AiTutorModal from "@/components/tutor/AiTutorModal";
import { ExamResult } from "@/types/exam";
import { Question } from "@/types/question";
import { loadExamResult, updateStoredExamResultSilent, getRecentExams, RecentExamItem } from "@/utils/storage";
import { fetchSingleExamFromServer } from "@/utils/serverRecords";
import { convertQuestionDetailsToMistakes, getMistakeBank } from "@/utils/mistakeBank";
import {
  evaluateStrongestDimension,
  POLITICS_FIVE_DIMENSIONS,
  POLITICS_DIMENSION_RANGES,
  PoliticsDimension,
  classifyPoliticsDimensionByNumber,
  extractCanonicalPoliticsQuestionNumber,
} from "@/utils/examDiagnosis";
import { getBuiltinExamApiUrl, isBuiltinExamId, isLegacyIncomplete2012EnglishOne } from "@/utils/examSubject";
import { canonicalChoiceAnswer, gradePairedChoiceGroup, isFillBlankAnswerMatch, isPoliticsExamIdOrTitle } from "@/utils/answerUtils";
import {
  ArrowLeft,
  BookOpen,
  AlertCircle,
  Loader2,
  CheckCircle2,
  XCircle,
  Filter,
  Layers,
  ChevronRight,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import Link from "next/link";

export default function ResultPage() {
  const params = useParams();
  const router = useRouter();
  const examId = params?.id as string;

  const [result, setResult] = useState<ExamResult | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [filterMode, setFilterMode] = useState<"all" | "wrong" | "unanswered" | "correct">("all");
  const [tutorQuestion, setTutorQuestion] = useState<Question | null>(null);

  useEffect(() => {
    if (!examId) return;
    let active = true;

    const processLoadedResult = (loaded: ExamResult) => {
      if (!active) return;

      // Auto-heal any stored retest/custom result where a single combined 2-point IELTS multi-select question
      // previously had its effectiveAnswer truncated to 1 letter and awarded full 2/2 points on a 1-letter answer
      const hasTruncatedMultiPair = loaded.questionDetails?.some((qd) => {
        const q = qd.question;
        if (!q || q.type !== "multiple_choice") return false;
        const fullAns = canonicalChoiceAnswer(q.verifiedAnswer || q.officialAnswer || q.pairOfficialAnswers);
        const storedEff = canonicalChoiceAnswer(qd.effectiveAnswer);
        return fullAns.length >= 2 && storedEff.length === 1;
      });

      if (hasTruncatedMultiPair && loaded.answerMode !== "practice") {
        const isPol = isPoliticsExamIdOrTitle(loaded.examId, loaded.title, loaded.subject);
        const pairCounts = new Map<string, number>();
        for (const qd of loaded.questionDetails) {
          const gid = qd.question?.pairGroupId;
          if (gid) pairCounts.set(gid, (pairCounts.get(gid) || 0) + 1);
        }
        const fixedDetails = loaded.questionDetails.map((qd) => {
          const q = qd.question;
          if (!q || q.type !== "multiple_choice") return qd;
          if (q.pairGroupId && (pairCounts.get(q.pairGroupId) || 0) >= 2) return qd;
          const fullAns = canonicalChoiceAnswer(q.verifiedAnswer || q.officialAnswer || q.pairOfficialAnswers);
          if (fullAns.length < 2) return qd;

          const maxPts = qd.maxPoints ?? q.points ?? 2;
          const canonUser = canonicalChoiceAnswer(qd.userAnswer);
          const isUnans = canonUser.length === 0;
          let isCorr = false;
          let isPart = false;
          let earned = 0;

          if (!isUnans) {
            if (canonUser === fullAns) {
              isCorr = true;
              earned = maxPts;
            } else {
              const isIeltsPair =
                Boolean(q.pairOfficialAnswers) ||
                ((loaded.subject === "ielts" || q.id?.startsWith("ielts-") || q.subject?.includes("雅思")) &&
                  (q.maxSelections || 0) >= 2);
              const uLetters = canonUser.split("").slice(0, q.maxSelections || fullAns.length);
              const tLetters = fullAns.split("");
              if (isIeltsPair) {
                const matchedCount = uLetters.filter((c) => tLetters.includes(c)).length;
                if (matchedCount > 0 && matchedCount < tLetters.length) {
                  isPart = true;
                  earned = Math.round(((maxPts * matchedCount) / tLetters.length) * 10) / 10;
                }
              } else if (!isPol && uLetters.every((c) => tLetters.includes(c)) && uLetters.length < tLetters.length) {
                isPart = true;
                earned = Math.round((maxPts / 2) * 10) / 10;
              }
            }
          }

          return {
            ...qd,
            effectiveAnswer: fullAns,
            isCorrect: isCorr,
            isPartial: isPart,
            isUnanswered: isUnans,
            pointsEarned: earned,
            maxPoints: maxPts,
          };
        });

        let scScore = 0, scTotal = 0, mcScore = 0, mcTotal = 0, fbScore = 0, fbTotal = 0;
        for (const d of fixedDetails) {
          const mp = d.maxPoints ?? d.question?.points ?? 1;
          const ep = d.pointsEarned ?? (d.isCorrect ? mp : 0);
          if (d.question?.type === "fill_in_blank") {
            fbTotal += mp;
            fbScore += ep;
          } else if (d.question?.type === "multiple_choice") {
            mcTotal += mp;
            mcScore += ep;
          } else {
            scTotal += mp;
            scScore += ep;
          }
        }
        const newScore = Math.round((scScore + mcScore + fbScore) * 10) / 10;
        const newTotal = Math.round((scTotal + mcTotal + fbTotal) * 10) / 10;
        const newCorr = fixedDetails.filter((d) => d.isCorrect).length;
        const newUnans = fixedDetails.filter((d) => d.isUnanswered).length;
        const newAns = fixedDetails.length - newUnans;
        const newWrong = fixedDetails.filter((d) => !d.isCorrect && !d.isUnanswered).length;
        loaded = {
          ...loaded,
          score: newScore,
          totalScore: newTotal,
          scoreRate: newTotal > 0 ? Math.round((newScore / newTotal) * 100) : 0,
          accuracyRate: newAns > 0 ? Math.round((newCorr / newAns) * 100) : 0,
          answeredAccuracyRate: newAns > 0 ? Math.round((newCorr / newAns) * 100) : 0,
          answeredCount: newAns,
          correctCount: newCorr,
          wrongCount: newWrong,
          unansweredCount: newUnans,
          singleChoiceScore: scScore,
          singleChoiceTotal: scTotal,
          multipleChoiceScore: mcScore,
          multipleChoiceTotal: mcTotal,
          fillBlankScore: fbScore,
          fillBlankTotal: fbTotal,
          questionDetails: fixedDetails,
        };
        updateStoredExamResultSilent(loaded);
      }

      setResult(loaded);

      // 自动补齐缺失题目、真实选项与逐题深度解析（确保旧成绩单或本地缓存与最新权威真题题库 100% 对齐）
      const hasPlaceholderOptions = loaded.questionDetails?.some((qd) =>
        Object.values(qd.question?.options || {}).some(
          (v) => typeof v === "string" && v.includes("Paragraph / Subheading")
        )
      );
      const hasGenericExplanation = loaded.questionDetails?.some(
        (qd) =>
          !qd.question?.explanation ||
          qd.question.explanation.trim().length === 0 ||
          qd.question.explanation.includes("详见解析说明") ||
          qd.question.explanation.includes("本题围绕")
      );
      const isEnglish2012 =
        examId.includes("2012") ||
        (loaded.title && loaded.title.includes("2012") && loaded.title.includes("英语"));
      const isMissingQuestions =
        !loaded.isPartialSelection &&
        isLegacyIncomplete2012EnglishOne(examId, loaded) &&
        (loaded.questionDetails?.length || 0) < 45;

      const baseBuiltinId = examId.replace(/-retake-.*$/, "");
      const apiUrl = getBuiltinExamApiUrl(baseBuiltinId);
      const isBuiltInExam = Boolean(apiUrl) || isBuiltinExamId(baseBuiltinId) || isEnglish2012;

      const needsHydration = hasPlaceholderOptions || hasGenericExplanation || isMissingQuestions || isBuiltInExam;

      if (needsHydration && apiUrl) {
        (async () => {
          try {
            let freshQuestions: Question[] = [];
            const res = await fetch(apiUrl);
            if (res.ok) {
              const data = await res.json();
              freshQuestions = data.questions || [];
            }

            if (freshQuestions.length > 0) {
              const fqMap = new Map<string, Question>();
              const fqNumMap = new Map<number, Question>();
              freshQuestions.forEach((fq) => {
                fqMap.set(fq.id, fq);
                fqNumMap.set(fq.number, fq);
              });

              const dedupedByNum = new Map<number, typeof loaded.questionDetails[number]>();
              for (const qd of loaded.questionDetails) {
                const num = qd.question?.number;
                if (!num) continue;
                const existing = dedupedByNum.get(num);
                if (!existing || (!existing.userAnswer && qd.userAnswer)) {
                  dedupedByNum.set(num, qd);
                }
              }

              // Pre-grade linked unordered choice pairs (e.g. IELTS Choose TWO Q23-24) using user's stored answers
              const rawAnsById: Record<string, string | undefined> = {};
              const pairFreshMap = new Map<string, Question[]>();
              dedupedByNum.forEach((qd) => {
                const fq = (qd.question?.id ? fqMap.get(qd.question.id) : null) || (qd.question?.number ? fqNumMap.get(qd.question.number) : null);
                if (fq) rawAnsById[fq.id] = qd.userAnswer;
              });
              freshQuestions.forEach((fq) => {
                if (fq.pairGroupId && fq.pairOfficialAnswers) {
                  const arr = pairFreshMap.get(fq.pairGroupId) || [];
                  arr.push(fq);
                  pairFreshMap.set(fq.pairGroupId, arr);
                }
              });
              const hydratedPairGrades: Record<string, ReturnType<typeof gradePairedChoiceGroup>[string]> = {};
              pairFreshMap.forEach((groupQs) => {
                if (groupQs.length < 2) return;
                const sorted = [...groupQs].sort((a, b) => a.number - b.number);
                Object.assign(
                  hydratedPairGrades,
                  gradePairedChoiceGroup(
                    sorted.map((sq) => sq.id),
                    rawAnsById,
                    sorted[0].pairOfficialAnswers || "",
                    sorted[0].maxSelections || sorted.length
                  )
                );
              });

              const existingNums = new Set<number>();
              const newDetails = Array.from(dedupedByNum.values()).map((qd) => {
                const num = qd.question?.number;
                if (num) existingNums.add(num);
                const freshQ =
                  (isEnglish2012 && num ? fqNumMap.get(num) : null) ||
                  (qd.question?.id ? fqMap.get(qd.question.id) : null) ||
                  (num ? fqNumMap.get(num) : null);
                if (!freshQ) return qd;

                if (freshQ.pairGroupId && hydratedPairGrades[freshQ.id] && loaded.answerMode !== "practice") {
                  const pg = hydratedPairGrades[freshQ.id];
                  const maxPts = freshQ.points !== undefined ? freshQ.points : pg.maxPoints;
                  return {
                    ...qd,
                    userAnswer: pg.userAnswer,
                    effectiveAnswer: pg.effectiveAnswer,
                    isCorrect: pg.isCorrect,
                    isPartial: false,
                    isUnanswered: pg.isUnanswered,
                    maxPoints: maxPts,
                    pointsEarned: pg.isCorrect ? maxPts : 0,
                    question: {
                      ...qd.question,
                      ...freshQ,
                    },
                  };
                }

                // Preserve permuted options & remapped answers if options were shuffled in /settings
                const origOptVals = Object.values(freshQ.options || {}).filter(Boolean).sort().join("||");
                const localOptVals = Object.values(qd.question?.options || {}).filter(Boolean).sort().join("||");
                const isShuffled = Boolean(
                  loaded.optionsShuffled ||
                    qd.question?.optionsShuffled ||
                    (origOptVals &&
                      origOptVals === localOptVals &&
                      JSON.stringify(qd.question?.options || {}) !== JSON.stringify(freshQ.options || {}))
                );

                const freshOptions = isShuffled
                  ? qd.question.options
                  : freshQ.options && Object.keys(freshQ.options).length > 0
                  ? freshQ.options
                  : qd.question.options;
                const freshExp = freshQ.explanation || qd.question.explanation;
                const freshAnswer = isShuffled
                  ? qd.question.verifiedAnswer || qd.question.officialAnswer || qd.effectiveAnswer
                  : freshQ.verifiedAnswer || freshQ.officialAnswer || qd.question.officialAnswer || qd.effectiveAnswer;
                const isFillBlank = (qd.question?.type || freshQ.type) === "fill_in_blank";
                const maxPoints =
                  freshQ.points !== undefined
                    ? freshQ.points
                    : qd.maxPoints || (freshQ.isCloze ? 0.5 : isFillBlank ? 5 : freshQ.type === "multiple_choice" ? 2 : 1);
                const userAns = (qd.userAnswer || "").trim();
                const isUnans = !userAns || userAns === "未作答";

                let isCorr = false;
                let isPartial = false;
                let pointsEarned = 0;

                if (!isUnans && loaded.answerMode !== "practice" && freshAnswer) {
                  if (isFillBlank) {
                    isCorr = isFillBlankAnswerMatch(userAns, freshAnswer);
                    pointsEarned = isCorr ? maxPoints : 0;
                  } else {
                    const canonUser = canonicalChoiceAnswer(userAns);
                    const canonTarget = canonicalChoiceAnswer(freshAnswer);
                    isCorr = canonUser.length > 0 && canonTarget.length > 0 && canonUser === canonTarget;
                    pointsEarned = isCorr ? maxPoints : 0;
                    const isPoliticsExam = isPoliticsExamIdOrTitle(loaded.examId, loaded.title, loaded.subject);
                    if (!isPoliticsExam && !isCorr && freshQ.type === "multiple_choice" && canonUser.length > 0 && canonTarget.length > 0) {
                      const uLetters = canonUser.split("");
                      const tLetters = canonTarget.split("");
                      if (uLetters.every((c) => tLetters.includes(c)) && uLetters.length < tLetters.length) {
                        isPartial = true;
                        pointsEarned = Math.round((maxPoints / 2) * 10) / 10;
                      }
                    }
                  }
                }

                return {
                  ...qd,
                  effectiveAnswer: freshAnswer,
                  isCorrect: isCorr,
                  isPartial,
                  isUnanswered: isUnans,
                  maxPoints,
                  pointsEarned,
                  question: {
                    ...qd.question,
                    ...freshQ,
                    number: qd.question?.number ?? freshQ.number,
                    originalNumber: qd.question?.originalNumber ?? freshQ.number,
                    options: freshOptions,
                    optionsShuffled: isShuffled || qd.question?.optionsShuffled,
                    explanation: freshExp,
                    officialAnswer: freshAnswer,
                  },
                };
              });

              // 仅对历史残缺的 2012 英语一旧缓存补齐缺失题目；绝不把用户主动选择的“部分/范围练习”强行补成 0 分未作答
              if (isMissingQuestions && !loaded.isPartialSelection) {
                freshQuestions.forEach((fq) => {
                  if (!existingNums.has(fq.number)) {
                    newDetails.push({
                      question: fq,
                      userAnswer: "",
                      effectiveAnswer: fq.officialAnswer || "见题目设定",
                      isCorrect: false,
                      pointsEarned: 0,
                      maxPoints: fq.points !== undefined ? fq.points : fq.isCloze ? 0.5 : fq.type === "multiple_choice" ? 2 : 1,
                      isUnanswered: true,
                    });
                    existingNums.add(fq.number);
                  }
                });
              }

              // 按题号升序排序保证题号连续无跳号
              newDetails.sort((a, b) => (a.question?.number || 0) - (b.question?.number || 0));

              const recalcScore = Math.round(newDetails.reduce((s, d) => s + (d.pointsEarned || 0), 0) * 10) / 10;
              const recalcTotalScore = Math.round(newDetails.reduce((s, d) => s + (d.maxPoints || 1), 0) * 10) / 10;
              const recalcCorrect = newDetails.filter((d) => d.isCorrect).length;
              const recalcUnanswered = newDetails.filter((d) => d.isUnanswered).length;
              const recalcAnswered = newDetails.length - recalcUnanswered;
              const recalcWrong = newDetails.filter((d) => !d.isCorrect && !d.isUnanswered).length;
              const recalcRate = recalcTotalScore > 0 ? Math.round((recalcScore / recalcTotalScore) * 100) : 0;

              const updatedResult = {
                ...loaded,
                totalQuestions: newDetails.length,
                answeredCount: recalcAnswered,
                correctCount: recalcCorrect,
                wrongCount: recalcWrong,
                unansweredCount: recalcUnanswered,
                score: recalcScore,
                totalScore: recalcTotalScore,
                scoreRate: recalcRate,
                questionDetails: newDetails,
              };
              setResult(updatedResult);
              updateStoredExamResultSilent(updatedResult);
            }
          } catch (err) {
            console.error("Auto-hydrate explanations failed", err);
          }
        })();
      }
    };

    const localLoaded = loadExamResult(examId);
    if (localLoaded) {
      processLoadedResult(localLoaded);
      setIsLoaded(true);
    } else {
      void fetchSingleExamFromServer(examId).then((srv) => {
        if (!active) return;
        const hydrated = srv?.result || loadExamResult(examId);
        if (hydrated) {
          processLoadedResult(hydrated);
        }
        setIsLoaded(true);
      });
    }

    return () => {
      active = false;
    };
  }, [examId]);

  // Loading state
  if (!isLoaded) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-50 min-h-screen">
        <div className="flex items-center gap-2 text-slate-500 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <span>正在读取成绩报告...</span>
        </div>
      </div>
    );
  }

  // Friendly Empty State when result is missing (never silently bounce back to home)
  if (!result) {
    const cleanTarget = (examId || "").replace(/^ielts-/, "");
    const recentSummary: RecentExamItem | undefined =
      typeof window !== "undefined"
        ? getRecentExams().find(
            (r) => r.id === examId || r.id.replace(/^ielts-/, "") === cleanTarget
          )
        : undefined;
    const relatedMistakesCount =
      typeof window !== "undefined"
        ? getMistakeBank().filter(
            (m) => m.examId === examId || (m.examId || "").replace(/^ielts-/, "") === cleanTarget
          ).length
        : 0;

    return (
      <div className="flex-1 flex flex-col bg-slate-50 min-h-screen font-sans">
        <Header
          title="考试成绩报告"
          subtitle="成绩统计与作答复盘"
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

        <main className="flex-1 max-w-2xl mx-auto w-full px-4 sm:px-6 py-16 flex flex-col items-center justify-center">
          <div className="w-full bg-white rounded-3xl border border-slate-200/90 shadow-sm p-8 text-center">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto mb-4 shadow-xs">
              <AlertCircle className="w-7 h-7" />
            </div>

            <h2 className="text-xl font-bold text-slate-900 mb-2">未找到该场考试的完整成绩单</h2>
            <p className="text-sm text-slate-500 leading-relaxed max-w-md mx-auto mb-6">
              该场考试的详细作答缓存（<code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">{examId}</code>）可能未同步到当前浏览器，或曾被旧版清理。
            </p>

            {recentSummary && (
              <div className="mb-6 p-4 rounded-2xl bg-slate-50 border border-slate-200/90 text-left space-y-2">
                <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">历史记录摘要</div>
                <div className="text-sm font-bold text-slate-900">{recentSummary.title}</div>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  <span>
                    历史得分：
                    <strong className="text-emerald-700 font-bold">
                      {recentSummary.score !== undefined ? `${recentSummary.score} 分` : "暂无"}
                    </strong>
                  </span>
                  <span>·</span>
                  <span>题数：{recentSummary.questionCount || "-"} 题</span>
                  <span>·</span>
                  <span>
                    记录日期：
                    {recentSummary.updatedAt
                      ? new Date(recentSummary.updatedAt).toLocaleDateString("zh-CN")
                      : "-"}
                  </span>
                  {relatedMistakesCount > 0 && (
                    <>
                      <span>·</span>
                      <Link href="/mistakes" className="text-indigo-600 font-semibold hover:underline">
                        错题本已有 {relatedMistakesCount} 道关联错题 →
                      </Link>
                    </>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href="/upload"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-bold shadow-md shadow-indigo-500/20 transition"
              >
                <span>重新导入试卷 / 备份恢复</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
              <Link
                href="/"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold shadow-md shadow-blue-500/20 transition"
              >
                <span>返回题库首页</span>
              </Link>
              <Link
                href="/?tab=recents"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold transition"
              >
                <span>查看其他答题记录</span>
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Question counts
  const totalCount = result.questionDetails.length;
  const correctCount = result.questionDetails.filter((d) => d.isCorrect).length;
  const wrongCount = result.questionDetails.filter((d) => !d.isCorrect && !d.isUnanswered).length;
  const unansweredCount = result.questionDetails.filter((d) => d.isUnanswered).length;

  // Filtered list
  const filteredDetails = result.questionDetails.filter((d) => {
    if (filterMode === "wrong") return !d.isCorrect && !d.isUnanswered;
    if (filterMode === "unanswered") return d.isUnanswered;
    if (filterMode === "correct") return d.isCorrect;
    return true;
  });

  const handleScrollToQuestion = (qNumber: number) => {
    // If filtered out, switch to 'all' so it is visible
    if (filterMode !== "all") {
      setFilterMode("all");
    }
    setTimeout(() => {
      const el = document.getElementById(`question-${qNumber}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        // Pulse effect
        el.classList.add("ring-4", "ring-blue-400/50");
        setTimeout(() => {
          el.classList.remove("ring-4", "ring-blue-400/50");
        }, 1200);
      }
    }, 50);
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-50 min-h-screen font-sans">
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
        {(() => {
          const fallbackUpdatedAt =
            !result.submittedAt && typeof window !== "undefined"
              ? getRecentExams().find(
                  (r) =>
                    r.id === result.examId ||
                    r.id === examId ||
                    r.id.replace(/^ielts-/, "") === (result.examId || examId).replace(/^ielts-/, "")
                )?.updatedAt
              : undefined;
          const displaySubmittedAt = result.submittedAt || fallbackUpdatedAt;
          return (
            <div className="mb-3 flex items-center justify-between text-xs text-slate-500 px-1">
              <span>
                交卷时间：{displaySubmittedAt ? new Date(displaySubmittedAt).toLocaleString("zh-CN") : "暂无记录"}
              </span>
              <span className="font-mono text-slate-400">ID: {result.examId}</span>
            </div>
          );
        })()}
        {/* Score Overview Card */}
        <ScoreOverview result={result} />

        {/* Overall Diagnostic Summary Card (全卷知识维度与整体诊断) */}
        {totalCount > 0 && (() => {
          const is858 = result.examId.includes("suda858") || result.title.includes("858") || result.title.includes("材料");
          const isKaoyanEng =
            (result.examId.includes("kaoyan-english") || (result.title.includes("考研英语") && result.title.includes("一"))) &&
            !result.examId.includes("english2");
          const isPolitics =
            !is858 &&
            !isKaoyanEng &&
            isPoliticsExamIdOrTitle(result.examId, result.title, result.subject);
          const usePoliticsFiveDims =
            isPolitics &&
            (isBuiltinExamId(result.examId.replace(/-retake-.*$/, "")) ||
              totalCount >= 25 ||
              result.questionDetails.some(
                (d) =>
                  Boolean(d.question.originalNumber) ||
                  /-q\d+$/i.test(d.question.id || "")
              ));

          const buckets = new Map<
            string,
            { total: number; correct: number; wrong: number; score: number; maxScore: number }
          >();
          if (usePoliticsFiveDims) {
            for (const dimName of POLITICS_FIVE_DIMENSIONS) {
              buckets.set(dimName, { total: 0, correct: 0, wrong: 0, score: 0, maxScore: 0 });
            }
          }

          for (const d of result.questionDetails) {
            const text = `${d.question.passageTitle || ""} ${d.question.content || ""}`;
            let dim = "综合核心概念";
            if (is858) {
              if (/杂化|键合|离子键|共价键|电负性|分子|晶体|晶胞|点阵|晶系|密排|滑移|配位/.test(text)) dim = "晶体结构与化学键";
              else if (/缺陷|空位|位错|晶界|固溶|强化|塑性|变形/.test(text)) dim = "晶体缺陷与强化";
              else if (/扩散|菲克|Fick|激活能/.test(text)) dim = "扩散动力学";
              else if (/相图|相律|共晶|包晶|形核|过冷|热力学|铁碳|奥氏体|马氏体/.test(text)) dim = "相平衡与相变";
              else if (/玻璃|陶瓷|高分子|聚合物|烧结/.test(text)) dim = "非金属与高分子";
            } else if (isKaoyanEng) {
              const qn = d.question.originalNumber || d.question.number;
              if (qn >= 1 && qn <= 20) dim = "Section I Use of English (完形填空)";
              else if (qn >= 21 && qn <= 25) dim = "Section II Part A · Text 1";
              else if (qn >= 26 && qn <= 30) dim = "Section II Part A · Text 2";
              else if (qn >= 31 && qn <= 35) dim = "Section II Part A · Text 3";
              else if (qn >= 36 && qn <= 40) dim = "Section II Part A · Text 4";
              else dim = "Section II Part B · 新题型";
            } else if (usePoliticsFiveDims) {
              const qn = extractCanonicalPoliticsQuestionNumber(
                d.question.number,
                d.question.originalNumber,
                d.question.id
              );
              dim = classifyPoliticsDimensionByNumber(qn);
            } else if (d.question.passageTitle) {
              dim = d.question.passageTitle.trim();
            } else if (d.question.type === "multiple_choice") {
              dim = "多项选择题";
            } else {
              dim = "单项选择题";
            }
            const cur = buckets.get(dim) || { total: 0, correct: 0, wrong: 0, score: 0, maxScore: 0 };
            cur.total += 1;
            if (d.isCorrect) cur.correct += 1;
            else if (!d.isUnanswered) cur.wrong += 1;
            const qMax = d.maxPoints ?? (d.question.points !== undefined ? d.question.points : d.question.type === "multiple_choice" ? 2 : 1);
            cur.maxScore += qMax;
            cur.score += d.pointsEarned ?? (d.isCorrect ? qMax : 0);
            buckets.set(dim, cur);
          }
          const dimList = Array.from(buckets.entries()).filter(([, stat]) => stat.total > 0);
          const weakDims = dimList.filter(([, v]) => v.wrong > 0).sort((a, b) => (b[1].wrong / b[1].total) - (a[1].wrong / a[1].total));
          const acc = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;

          // Build 3-6 axes for SVG 能力雷达图
          const toShortRadarLabel = (name: string): string => {
            if (name === "毛中特与新思想") return "毛中特·新思想";
            if (name === "近代史纲要") return "近代史";
            if (name === "思修法基") return "思修";
            if (name.includes("完形填空") || name.includes("Use of English")) return "完形填空";
            const textMatch = name.match(/Text\s*(\d+)/i);
            if (textMatch) return `阅读 Text ${textMatch[1]}`;
            const passageMatch = name.match(/^Passage\s*(\d+)/i);
            if (passageMatch) return `第 ${passageMatch[1]} 篇`;
            if (name.includes("新题型") || name.includes("Part B")) return "新题型";
            return name.replace(/^Section\s+[IVX]+\s+Part\s+[AB]\s*·\s*/, "");
          };
          const radarAxes: { label: string; value: number }[] =
            dimList.length >= 3
              ? dimList.slice(0, 6).map(([name, stat]) => ({
                  label: toShortRadarLabel(name),
                  value: stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : 0,
                }))
              : (() => {
                  const answeredCount = correctCount + wrongCount;
                  const completionPct = totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;
                  const answeredAcc = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
                  const multiQs = result.questionDetails.filter((d) => d.question.type === "multiple_choice");
                  const singleQs = result.questionDetails.filter((d) => d.question.type !== "multiple_choice");
                  const singleAcc =
                    singleQs.length > 0
                      ? Math.round((singleQs.filter((d) => d.isCorrect).length / singleQs.length) * 100)
                      : acc;
                  const multiAcc =
                    multiQs.length > 0
                      ? Math.round((multiQs.filter((d) => d.isCorrect).length / multiQs.length) * 100)
                      : acc;
                  const firstHalf = result.questionDetails.slice(0, Math.ceil(totalCount / 2));
                  const secondHalf = result.questionDetails.slice(Math.ceil(totalCount / 2));
                  const frontAcc =
                    firstHalf.length > 0
                      ? Math.round((firstHalf.filter((d) => d.isCorrect).length / firstHalf.length) * 100)
                      : acc;
                  const backAcc =
                    secondHalf.length > 0
                      ? Math.round((secondHalf.filter((d) => d.isCorrect).length / secondHalf.length) * 100)
                      : acc;
                  return [
                    { label: "综合准确率", value: acc },
                    { label: "作答完成度", value: completionPct },
                    { label: multiQs.length > 0 ? "单选基础" : "前半程稳定度", value: multiQs.length > 0 ? singleAcc : frontAcc },
                    { label: multiQs.length > 0 ? "多选综合" : "后半程耐力", value: multiQs.length > 0 ? multiAcc : backAcc },
                    { label: "已答命中率", value: answeredAcc },
                  ];
                })();

          const wrongNumbers = result.questionDetails
            .filter((d) => !d.isCorrect && !d.isUnanswered)
            .map((d) => d.question.number);
          const strongestDim = [...dimList].sort(
            (a, b) => (b[1].total > 0 ? b[1].correct / b[1].total : 0) - (a[1].total > 0 ? a[1].correct / a[1].total : 0)
          )[0];

          const renderRadarSvg = () => {
            const n = radarAxes.length;
            const cx = 110;
            const cy = 100;
            const radius = 64;
            const getPoint = (idx: number, ratio: number) => {
              const angle = (Math.PI * 2 * idx) / n - Math.PI / 2;
              return {
                x: cx + Math.cos(angle) * radius * ratio,
                y: cy + Math.sin(angle) * radius * ratio,
              };
            };
            const dataPoints = radarAxes
              .map((ax, idx) => {
                const pt = getPoint(idx, Math.max(0.08, ax.value / 100));
                return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
              })
              .join(" ");

            return (
              <svg viewBox="-16 0 252 200" className="w-full max-w-[244px] h-auto mx-auto select-none" aria-label="能力雷达图">
                {[0.25, 0.5, 0.75, 1].map((lvl) => {
                  const pts = radarAxes
                    .map((_, idx) => {
                      const pt = getPoint(idx, lvl);
                      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
                    })
                    .join(" ");
                  return (
                    <polygon
                      key={lvl}
                      points={pts}
                      fill="none"
                      stroke="currentColor"
                      className="text-slate-200 dark-radar-grid"
                      strokeWidth="1"
                    />
                  );
                })}
                {radarAxes.map((ax, idx) => {
                  const outer = getPoint(idx, 1);
                  const lbl = getPoint(idx, 1.24);
                  const shortLbl = ax.label.length > 9 ? `${ax.label.slice(0, 8)}…` : ax.label;
                  return (
                    <g key={ax.label}>
                      <line
                        x1={cx}
                        y1={cy}
                        x2={outer.x}
                        y2={outer.y}
                        stroke="currentColor"
                        className="text-slate-200 dark-radar-grid"
                        strokeWidth="1"
                      />
                      <text
                        x={lbl.x}
                        y={lbl.y}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        className="fill-slate-600 text-[9px] font-bold"
                      >
                        {shortLbl}
                      </text>
                    </g>
                  );
                })}
                <polygon
                  points={dataPoints}
                  fill="rgba(79, 70, 229, 0.22)"
                  stroke="#4f46e5"
                  strokeWidth="2"
                />
                {radarAxes.map((ax, idx) => {
                  const pt = getPoint(idx, Math.max(0.08, ax.value / 100));
                  return <circle key={`dot-${ax.label}`} cx={pt.x} cy={pt.y} r="3" fill="#4f46e5" />;
                })}
              </svg>
            );
          };

          return (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 mb-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  <h4 className="text-sm font-bold text-slate-900">全卷能力维度、能力雷达图与 AI 诊断总览</h4>
                </div>
                <span className="text-xs font-medium text-slate-500">
                  全卷综合正确率 <strong className="text-slate-800">{acc}%</strong>（做对 {correctCount} / 全卷 {totalCount} 题，其中错 {wrongCount}、未答 {unansweredCount}）
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center mb-4">
                <div className="md:col-span-4 bg-slate-50/80 border border-slate-200/70 rounded-2xl p-3 flex flex-col items-center">
                  <div className="text-[11px] font-bold text-slate-500 mb-1">能力维度雷达图</div>
                  {renderRadarSvg()}
                </div>
                <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {dimList.map(([dimName, stat]) => {
                    const pct = stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : 0;
                    const politicsRange = usePoliticsFiveDims
                      ? POLITICS_DIMENSION_RANGES[dimName as PoliticsDimension]
                      : undefined;
                    return (
                      <div key={dimName} className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                        <div className="flex items-center justify-between text-xs mb-1 gap-2">
                          <span className="font-bold text-slate-800 truncate">{dimName}</span>
                          <span className="font-mono text-slate-600 shrink-0">
                            {stat.correct}/{stat.total}题 ({pct}%)
                            {usePoliticsFiveDims ? ` · ${stat.score}/${stat.maxScore}分` : ""}
                          </span>
                        </div>
                        {politicsRange && (
                          <div className="text-[10px] text-slate-400 mb-1.5">{politicsRange}</div>
                        )}
                        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${pct >= 80 ? "bg-emerald-500" : pct >= 50 ? "bg-amber-500" : "bg-red-500"}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="text-xs text-slate-700 bg-indigo-50/70 border border-indigo-100 rounded-xl px-4 py-3 leading-relaxed space-y-1.5">
                <div className="font-bold text-indigo-900">个性化 AI 诊断建议：</div>
                {wrongCount === 0 && unansweredCount === 0 ? (
                  <p>本次测评全部 {totalCount} 题回答正确（100%），各能力维度表现均衡扎实！建议开启计时冲刺更高难度真题或导出成绩归档。</p>
                ) : (
                  <ul className="list-disc pl-4 space-y-1">
                    {(() => {
                      const adv = evaluateStrongestDimension(dimList);
                      return adv.hasAdvantage ? (
                        <li>
                          <strong>优势板块：</strong>{adv.message}
                        </li>
                      ) : (
                        <li>
                          <strong>当前现状诊断：</strong>{adv.message}
                        </li>
                      );
                    })()}
                    {weakDims.length > 0 && (
                      <li>
                        <strong>优先提分靶向：</strong>失分主要集中在「{weakDims.slice(0, 2).map(([n]) => n).join("、")}」，错题题号：
                        {wrongNumbers.slice(0, 10).map((n) => `第${n}题`).join("、")}
                        {wrongNumbers.length > 10 ? ` 等共 ${wrongNumbers.length} 题` : ""}。建议优先复盘这些题目的选项排除逻辑。
                      </li>
                    )}
                    {unansweredCount > 0 && (
                      <li>
                        <strong>答题节奏提醒：</strong>尚有 {unansweredCount} 题未作答，正式考场中建议合理分配单题耗时，避免后半程仓促失分。
                      </li>
                    )}
                  </ul>
                )}
              </div>
            </div>
          );
        })()}

        {/* Question Navigator Matrix Card (题号导航矩阵) */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 mb-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-600" />
              <h4 className="text-sm font-bold text-slate-900">题号快速导航矩阵</h4>
              <span className="text-xs text-slate-400">（点击任意题号直接定位至题目解析）</span>
            </div>

            {/* Legend */}
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5 text-emerald-700">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                <span>正确 ({correctCount})</span>
              </span>
              <span className="flex items-center gap-1.5 text-red-700">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 inline-block" />
                <span>错题 ({wrongCount})</span>
              </span>
              {unansweredCount > 0 && (
                <span className="flex items-center gap-1.5 text-amber-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" />
                  <span>未答 ({unansweredCount})</span>
                </span>
              )}
            </div>
          </div>

          {/* Matrix Grid */}
          <div className="flex flex-wrap gap-2">
            {result.questionDetails.map((detail) => {
              const qNum = detail.question.number;
              const isCorr = detail.isCorrect;
              const isUnans = detail.isUnanswered;

              let btnColor = "bg-red-50 text-red-700 border-red-300 hover:bg-red-100";
              if (isCorr) {
                btnColor = "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100";
              } else if (isUnans) {
                btnColor = "bg-amber-50 text-amber-700 border-amber-300 hover:bg-amber-100";
              }

              return (
                <button
                  key={detail.question.id}
                  type="button"
                  onClick={() => handleScrollToQuestion(qNum)}
                  className={`w-9 h-9 rounded-xl border text-xs font-bold transition flex items-center justify-center cursor-pointer shadow-2xs ${btnColor}`}
                  title={`第 ${qNum} 题: ${isCorr ? "回答正确" : isUnans ? "未作答" : "回答错误"}`}
                >
                  {qNum}
                </button>
              );
            })}
          </div>
        </div>

        {/* Detailed Question Review List */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
            <h3 className="font-bold text-slate-900 text-lg flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-blue-600" />
              <span>题目作答明细清单</span>
              <span className="text-xs text-slate-400 font-normal">
                (当前展示 {filteredDetails.length} / 共 {totalCount} 题)
              </span>
            </h3>

            <div className="flex items-center gap-2">
              {result.wrongCount > 0 && (
                <ExportMistakesButton
                  items={convertQuestionDetailsToMistakes(
                    result.examId,
                    result.title,
                    result.questionDetails.filter((d) => !d.isCorrect && !d.isUnanswered && d.userAnswer && d.userAnswer !== "未作答")
                  )}
                  title={`考卷错题 - ${result.title}`}
                />
              )}
              {result.wrongCount > 0 && result.answerMode !== "practice" && (
                <Link
                  href={`/wrong/${result.examId}`}
                  className="text-xs font-semibold text-red-600 hover:text-red-700 bg-red-50 border border-red-200 px-3 py-1.5 rounded-xl transition"
                >
                  单独错题本 ({result.wrongCount}) →
                </Link>
              )}
            </div>
          </div>

          {/* In-page Filter Pills (原地过滤胶囊) */}
          <div className="flex items-center gap-2 p-1.5 bg-slate-200/80 rounded-2xl w-full sm:w-fit overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap">
            <button
              type="button"
              onClick={() => setFilterMode("all")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
                filterMode === "all"
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              全部 ({totalCount})
            </button>

            <button
              type="button"
              onClick={() => setFilterMode("wrong")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1 shrink-0 ${
                filterMode === "wrong"
                  ? "bg-red-600 text-white shadow-sm"
                  : "text-red-600 hover:bg-red-50"
              }`}
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>仅看错题 ({wrongCount})</span>
            </button>

            {unansweredCount > 0 && (
              <button
                type="button"
                onClick={() => setFilterMode("unanswered")}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1 shrink-0 ${
                  filterMode === "unanswered"
                    ? "bg-amber-500 text-white shadow-sm"
                    : "text-amber-700 hover:bg-amber-50"
                }`}
              >
                <AlertCircle className="w-3.5 h-3.5" />
                <span>未作答 ({unansweredCount})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setFilterMode("correct")}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1 shrink-0 ${
                filterMode === "correct"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-emerald-700 hover:bg-emerald-50"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>仅看做对 ({correctCount})</span>
            </button>
          </div>

          {/* List of Questions */}
          {filteredDetails.length > 0 ? (
            filteredDetails.map((detail, idx) => (
              <QuestionResultItem
                key={detail.question.id}
                detail={detail}
                index={idx}
                answerMode={result.answerMode}
                examId={result.examId}
                examTitle={result.title}
                onOpenTutor={(q) => setTutorQuestion(q)}
              />
            ))
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-400">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-60" />
              <p className="text-sm font-medium text-slate-600">当前筛选条件下暂无题目</p>
              <button
                type="button"
                onClick={() => setFilterMode("all")}
                className="mt-3 text-xs text-blue-600 font-bold hover:underline"
              >
                查看全部题目
              </button>
            </div>
          )}
        </div>
      </main>

      {/* AI Tutor Interactive Modal */}
      {tutorQuestion && (
        <AiTutorModal
          isOpen={!!tutorQuestion}
          onClose={() => setTutorQuestion(null)}
          question={tutorQuestion}
          subject={
            result.title.includes("858") || result.title.includes("材料")
              ? "苏州大学858材料学"
              : result.title.includes("英语")
              ? "考研英语"
              : result.title.includes("政治")
              ? "考研政治"
              : "考研专业课"
          }
          examTitle={result.title}
        />
      )}
    </div>
  );
}
