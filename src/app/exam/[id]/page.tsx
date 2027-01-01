"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { Exam, ExamResult } from "@/types/exam";
import { OptionKey, Question } from "@/types/question";
import { loadExam, saveActiveExam, saveExamResult } from "@/utils/storage";
import { fetchSingleExamFromServer, pushExamToServer } from "@/utils/serverRecords";
import { getRemainingSeconds } from "@/utils/timer";
import Timer from "@/components/exam/Timer";
import ExamQuestionCard from "@/components/exam/ExamQuestionCard";
import QuestionNavigator from "@/components/exam/QuestionNavigator";
import ResumeExamModal from "@/components/exam/ResumeExamModal";
import IeltsExamLayout from "@/components/exam/ielts/IeltsExamLayout";
import { calculateExamResult } from "@/services/scoringService";
import { getBuiltinExamApiUrl } from "@/utils/examSubject";
import { recordExamSubmission } from "@/utils/studyTracker";
import { isExamIdUnlocked } from "@/utils/license";
import ActivationModal from "@/components/common/ActivationModal";
import { Send, CheckCircle2, AlertCircle, BookOpen, Loader2, Columns, Clock, Lock } from "lucide-react";
import Link from "next/link";

export default function ExamRoomPage() {
  const params = useParams();
  const router = useRouter();
  const examId = params?.id as string;

  const [exam, setExam] = useState<Exam | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [showResumeModal, setShowResumeModal] = useState(false);
  const [resumePausedAt, setResumePausedAt] = useState<number | null>(null);
  const [frozenResumeSeconds, setFrozenResumeSeconds] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState("");
  const [layoutMode, setLayoutMode] = useState<"ielts" | "standard">("standard");
  const [loadingServerExam, setLoadingServerExam] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [showStandardTimeAdjust, setShowStandardTimeAdjust] = useState(false);
  const [showMobileNavigator, setShowMobileNavigator] = useState(false);
  const [vipBlocked, setVipBlocked] = useState(false);
  const [showActivationModal, setShowActivationModal] = useState(false);

  const examRef = useRef<Exam | null>(null);
  examRef.current = exam;

  const handleSubmitExam = async (targetExam?: Exam, isAuto: boolean = false) => {
    const activeExam = targetExam || examRef.current;
    if (!activeExam || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitMessage(isAuto ? "⏰ 考试时间到，正在自动交卷..." : "正在提交试卷并核算成绩...");

    try {
      let finalExam = {
        ...activeExam,
        status: "submitted" as const,
        submittedAt: Date.now(),
      };

      if (finalExam.answerMode === "ai") {
        setSubmitMessage("正在启动 AI 独立二次验证分析参考答案...");
        try {
          const aiRes = await fetch("/api/ai-solve", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ questions: finalExam.questions }),
          });

          if (aiRes.ok) {
            const aiData = await aiRes.json();
            const results = aiData.results || {};

            finalExam.questions = finalExam.questions.map((q) => {
              const solve = results[q.number];
              if (solve) {
                return {
                  ...q,
                  aiAnswer: solve.answer,
                  aiConfidence: solve.confidence,
                  explanation: solve.reason,
                  isDisputed: solve.isDisputed,
                  aiSecondAnswer: solve.secondAnswer,
                };
              }
              return q;
            });
          }
        } catch (e) {
          console.warn("AI solve request error, using heuristics", e);
        }
      }

      const examResult = calculateExamResult(finalExam);
      saveActiveExam(finalExam, { skipServerSync: true });
      saveExamResult(examResult, { skipServerSync: true });

      setSubmitMessage("正在将成绩与错题同步保存至服务器主库...");
      await pushExamToServer({
        exam: finalExam,
        result: examResult,
        awaitConfirm: true,
      });

      router.replace(`/result/${finalExam.id}`);
    } catch (e) {
      console.error("Submission error", e);
      setIsSubmitting(false);
    }
  };

  const initExamState = useCallback((loaded: Exam) => {
    const isRetake = typeof window !== "undefined" && window.location.search.includes("retake=true");

    if (loaded.status === "submitted" && !isRetake) {
      router.replace(`/result/${loaded.id}`);
      return;
    }

    if (isRetake || loaded.status === "submitted") {
      loaded.status = "in_progress";
      loaded.answers = {};
      loaded.startTime = Date.now();
      loaded.currentQuestion = 0;
      saveActiveExam(loaded, { forceReset: true });
    }

    const answeredCount = Object.keys(loaded.answers || {}).length;

    // 如果该会话尚未作答任何题目，将开考时间重置为当前时刻，确保考生享受完整设定时长（避免闲置会话吞噬时间）
    if (answeredCount === 0) {
      loaded.startTime = Date.now();
      saveActiveExam(loaded);
    }

    const remaining = getRemainingSeconds(loaded.startTime || Date.now(), loaded.duration);
    if (remaining <= 0) {
      handleSubmitExam(loaded, true);
      return;
    }

    setExam(loaded);
    setCurrentIndex(loaded.currentQuestion || 0);

    const hasPassages = loaded.questions.some(
      (q) => (q.passageContent && q.passageContent.length > 30) || q.passageTitle
    );
    const isIeltsOrGmat =
      loaded.id.includes("ielts") ||
      loaded.title.includes("GMAT") ||
      loaded.title.includes("雅思") ||
      hasPassages;

    if (isIeltsOrGmat) {
      setLayoutMode("ielts");
    }

    if (answeredCount > 0 && Date.now() - (loaded.startTime || Date.now()) > 3000) {
      const now = Date.now();
      setResumePausedAt(now);
      setFrozenResumeSeconds(getRemainingSeconds(loaded.startTime || now, loaded.duration));
      setShowResumeModal(true);
    }
  }, [router]);

  useEffect(() => {
    if (!showStandardTimeAdjust && !showSubmitConfirm && !showMobileNavigator) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowStandardTimeAdjust(false);
        setShowSubmitConfirm(false);
        setShowMobileNavigator(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showStandardTimeAdjust, showSubmitConfirm, showMobileNavigator]);

  useEffect(() => {
    if (!examId) return;
    if (examId === "exam-mw0rratp-4i0a") {
      router.replace("/exam/kaoyan-english-2012");
      return;
    }

    if (!isExamIdUnlocked(examId)) {
      setVipBlocked(true);
      const handleVipUnlocked = () => {
        if (isExamIdUnlocked(examId)) {
          setVipBlocked(false);
          setShowActivationModal(false);
        }
      };
      window.addEventListener("vip-status-changed", handleVipUnlocked);
      return () => window.removeEventListener("vip-status-changed", handleVipUnlocked);
    }

    setVipBlocked(false);

    // 1. Try local/session/memory storage
    const loaded = loadExam(examId);
    if (loaded && loaded.questions && loaded.questions.length > 0) {
      initExamState(loaded);

      // For built-in IELTS Reading exams, silently refresh title & questions from the latest authoritative API
      // so users with older cached sessions immediately receive cleaned stems/options without losing their answers.
      const baseId = examId.replace(/-retake-.*$/, "");
      if (baseId.startsWith("ielts-reading-")) {
        const apiUrl = getBuiltinExamApiUrl(baseId);
        if (apiUrl) {
          let active = true;
          fetch(apiUrl)
            .then((res) => (res.ok ? res.json() : null))
            .then((freshData) => {
              if (!active || !freshData || !Array.isArray(freshData.questions) || freshData.questions.length === 0) return;
              const freshMap = new Map<string, Question>();
              const freshNumMap = new Map<number, Question>();
              freshData.questions.forEach((fq: Question) => {
                freshMap.set(fq.id, fq);
                freshNumMap.set(fq.number, fq);
              });
              setExam((prev) => {
                if (!prev) return prev;
                let changed = Boolean(freshData.title && prev.title !== freshData.title);
                const mergedQs = prev.questions.map((pq) => {
                  const fq = freshMap.get(pq.id) || freshNumMap.get(pq.originalNumber || pq.number);
                  if (!fq) return pq;
                  const keepShuffled = Boolean(pq.optionsShuffled);
                  const nextOpts = keepShuffled ? pq.options : fq.options;
                  if (
                    pq.content !== fq.content ||
                    pq.questionType !== fq.questionType ||
                    pq.explanation !== fq.explanation ||
                    JSON.stringify(pq.options) !== JSON.stringify(nextOpts)
                  ) {
                    changed = true;
                  }
                  return {
                    ...pq,
                    ...fq,
                    number: pq.number,
                    originalNumber: pq.originalNumber ?? fq.number,
                    options: nextOpts,
                    optionsShuffled: keepShuffled || undefined,
                  };
                });
                if (!changed) return prev;
                const updated: Exam = {
                  ...prev,
                  title: freshData.title || prev.title,
                  questions: mergedQs,
                };
                saveActiveExam(updated, { skipServerSync: true });
                return updated;
              });
            })
            .catch(() => {});
          return () => {
            active = false;
          };
        }
      }
      return;
    }

    // 1b. If uploaded exam was slimmed into IndexedDB, hydrate asynchronously before server fallback
    if (loaded && (!loaded.questions || loaded.questions.length === 0)) {
      const { inferExamSource } = require("@/utils/examSubject");
      const { loadExamAsync } = require("@/utils/storage");
      if (inferExamSource(loaded.id, loaded.source) === "uploaded") {
        let active = true;
        setLoadingServerExam(true);
        Promise.resolve(loadExamAsync(examId))
          .then((hydrated: Exam | null) => {
            if (!active) return;
            if (hydrated && hydrated.questions && hydrated.questions.length > 0) {
              initExamState(hydrated);
            } else {
              setLoadError("未能从本地离线库恢复该上传试卷题目，请重新上传原文件或从数据备份恢复。");
            }
          })
          .finally(() => {
            if (active) setLoadingServerExam(false);
          });
        return () => {
          active = false;
        };
      }
    }

    // 2. Server API fallback for built-in exams
    let isMounted = true;
    setLoadingServerExam(true);

    async function recoverExamFromServer() {
      try {
        // 先向服务器主表查询该用户是否已有该试卷的进度或已交卷记录，防止换设备直接访问 URL 时被空试卷覆盖
        let serverExam: Exam | null = loaded || null;
        if (!serverExam || !serverExam.answers || Object.keys(serverExam.answers).length === 0) {
          const srv = await fetchSingleExamFromServer(examId);
          if (!isMounted) return;
          if (srv?.exam) {
            serverExam = srv.exam;
            const isIeltsReadingId = examId.replace(/-retake-.*$/, "").startsWith("ielts-reading-");
            if (!isIeltsReadingId && Array.isArray(srv.exam.questions) && srv.exam.questions.length > 0) {
              initExamState(srv.exam);
              return;
            }
          } else if (srv?.result && !window.location.search.includes("retake=true")) {
            router.replace(`/result/${srv.result.examId || examId}`);
            return;
          }
        }

        let fetchedData: any = null;
        let defaultDuration = 60 * 60;

        const baseBuiltinId = examId.replace(/-retake-.*$/, "");
        const apiUrl = getBuiltinExamApiUrl(baseBuiltinId);
        if (apiUrl) {
          const res = await fetch(apiUrl);
          if (res.ok) {
            fetchedData = await res.json();
            if (fetchedData.duration) {
              defaultDuration = fetchedData.duration;
            } else if (fetchedData.durationMinutes) {
              defaultDuration = fetchedData.durationMinutes * 60;
            } else if (baseBuiltinId.startsWith("suda858")) {
              defaultDuration = Math.max(20, Math.ceil((fetchedData.questions?.length || 20) * 1.5)) * 60;
            } else if (
              baseBuiltinId.includes("xutao") ||
              baseBuiltinId.includes("xiaoba") ||
              baseBuiltinId.includes("xiaosi") ||
              baseBuiltinId.includes("politics2027")
            ) {
              defaultDuration = 50 * 60;
            } else if (baseBuiltinId.includes("math2027")) {
              defaultDuration = 90 * 60;
            } else if (baseBuiltinId.startsWith("gmat-")) {
              defaultDuration = Math.max(15, Math.ceil((fetchedData.questions?.length || 8) * 2.5)) * 60;
            }
          }
        }

        if (!isMounted) return;

        if (fetchedData && fetchedData.questions && fetchedData.questions.length > 0) {
          let hydratedQuestions = fetchedData.questions;
          if (serverExam?.questionIds && serverExam.questionIds.length > 0) {
            const qMap = new Map(hydratedQuestions.map((q: any) => [q.id, q]));
            const filtered = serverExam.questionIds.map((qid: string) => qMap.get(qid)).filter(Boolean);
            if (filtered.length > 0) hydratedQuestions = filtered;
          }
          const durationMinutes = Math.round((serverExam?.duration || defaultDuration) / 60) || 60;
          const { classifyExamSubject, inferExamSource } = require("@/utils/examSubject");
          const recoveredExam: Exam = {
            id: examId,
            subject: serverExam?.subject || classifyExamSubject(examId, fetchedData.title),
            source: inferExamSource(examId, serverExam?.source),
            title: baseBuiltinId.startsWith("ielts-reading-")
              ? fetchedData.title || serverExam?.title
              : serverExam?.title || fetchedData.title,
            originalFileName: serverExam?.originalFileName || `${fetchedData.title}.docx`,
            questions: hydratedQuestions,
            duration: serverExam?.duration || defaultDuration,
            startTime: serverExam?.startTime || Date.now(),
            answers: serverExam?.answers || {},
            markedQuestions: serverExam?.markedQuestions || [],
            currentQuestion: serverExam?.currentQuestion || 0,
            status: serverExam?.status || "in_progress",
            answerMode: serverExam?.answerMode || "official",
            settings: serverExam?.settings || {
              title: fetchedData.title,
              questionCount: hydratedQuestions.length,
              durationMinutes,
              allowPrev: true,
              allowMark: true,
              autoSubmit: true,
              shuffleQuestions: false,
              shuffleOptions: false,
              answerMode: "official",
            },
          };
          saveActiveExam(recoveredExam, { skipServerSync: true });
          initExamState(recoveredExam);
          return;
        }

        // If not recoverable from built-in APIs, show helpful error state with return home button
        setLoadError("未找到该试卷的答题记录，记录可能已清理或过期。请从首页重新选择或导入试卷。");
      } catch (err: any) {
        if (isMounted) {
          console.error("Failed to recover exam from server", err);
          setLoadError(err.message || "加载试卷失败，请重试");
        }
      } finally {
        if (isMounted) {
          setLoadingServerExam(false);
        }
      }
    }

    recoverExamFromServer();

    return () => {
      isMounted = false;
    };
  }, [examId, initExamState, vipBlocked]);

  const handleAdjustDuration = useCallback((additionalMinutes: number) => {
    setExam((prev) => {
      if (!prev) return null;
      const isStrict =
        (prev.id.includes("ielts") || prev.title.includes("雅思")) &&
        prev.answerMode !== "practice";
      if (isStrict) return prev;
      const currentDur = prev.duration || 60 * 60;
      const newDur = Math.max(60, currentDur + additionalMinutes * 60);
      const newDurationMinutes = Math.round(newDur / 60);
      const updated: Exam = {
        ...prev,
        duration: newDur,
        settings: prev.settings
          ? { ...prev.settings, durationMinutes: newDurationMinutes }
          : {
              title: prev.title,
              questionCount: prev.questions.length,
              durationMinutes: newDurationMinutes,
              allowPrev: true,
              allowMark: true,
              autoSubmit: true,
              shuffleQuestions: false,
              shuffleOptions: false,
              answerMode: prev.answerMode,
            },
      };
      saveActiveExam(updated);
      return updated;
    });
  }, []);

  const handleSetDuration = useCallback((newMinutes: number) => {
    setExam((prev) => {
      if (!prev) return null;
      const isStrict =
        (prev.id.includes("ielts") || prev.title.includes("雅思")) &&
        prev.answerMode !== "practice";
      if (isStrict) return prev;
      const newDur = Math.max(60, newMinutes * 60);
      const updated: Exam = {
        ...prev,
        duration: newDur,
        settings: prev.settings
          ? { ...prev.settings, durationMinutes: newMinutes }
          : {
              title: prev.title,
              questionCount: prev.questions.length,
              durationMinutes: newMinutes,
              allowPrev: true,
              allowMark: true,
              autoSubmit: true,
              shuffleQuestions: false,
              shuffleOptions: false,
              answerMode: prev.answerMode,
            },
      };
      saveActiveExam(updated);
      return updated;
    });
  }, []);

  // Answer selection: stores single choice ("A"), multi-choice ("ACD"), or synced IELTS pair letters
  const handleSelectAnswer = useCallback(
    (ans: string) => {
      if (!exam) return;
      const currentQ = exam.questions[currentIndex];
      if (!currentQ) return;

      const nextAnswers = {
        ...exam.answers,
      };

      const siblings = currentQ.pairGroupId
        ? exam.questions
            .filter((q) => q.pairGroupId === currentQ.pairGroupId)
            .sort((a, b) => a.number - b.number)
        : [];

      if (siblings.length >= 2) {
        const maxSel = currentQ.maxSelections || siblings.length;
        const letters = Array.from(
          new Set(
            ans
              .toUpperCase()
              .replace(/[^A-K]/g, "")
              .split("")
              .filter(Boolean)
          )
        )
          .sort()
          .slice(0, maxSel);
        siblings.forEach((sq, idx) => {
          if (letters[idx]) nextAnswers[sq.id] = letters[idx];
          else delete nextAnswers[sq.id];
        });
      } else if (!ans || ans.trim().length === 0) {
        delete nextAnswers[currentQ.id];
      } else {
        nextAnswers[currentQ.id] = ans;
      }

      const updatedExam: Exam = {
        ...exam,
        answers: nextAnswers,
        currentQuestion: currentIndex,
      };

      setExam(updatedExam);
      saveActiveExam(updatedExam);
    },
    [exam, currentIndex]
  );

  const handleToggleMark = useCallback(() => {
    if (!exam) return;
    const currentQ = exam.questions[currentIndex];
    if (!currentQ) return;

    const isMarked = exam.markedQuestions.includes(currentQ.id);
    const nextMarked = isMarked
      ? exam.markedQuestions.filter((id) => id !== currentQ.id)
      : [...exam.markedQuestions, currentQ.id];

    const updatedExam: Exam = {
      ...exam,
      markedQuestions: nextMarked,
    };

    setExam(updatedExam);
    saveActiveExam(updatedExam);
  }, [exam, currentIndex]);

  const handleSelectQuestionIndex = useCallback(
    (idx: number) => {
      if (!exam) return;
      setCurrentIndex(idx);
      setShowMobileNavigator(false);
      const updatedExam: Exam = {
        ...exam,
        currentQuestion: idx,
      };
      setExam(updatedExam);
      saveActiveExam(updatedExam);
    },
    [exam]
  );

  const handleNext = () => {
    if (!exam) return;
    if (currentIndex < exam.questions.length - 1) {
      handleSelectQuestionIndex(currentIndex + 1);
    } else {
      setShowSubmitConfirm(true);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      handleSelectQuestionIndex(currentIndex - 1);
    }
  };

  if (vipBlocked) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-slate-50 min-h-screen p-4">
        <div className="bg-white p-8 rounded-3xl border border-amber-200 shadow-lg max-w-md w-full text-center">
          <div className="w-14 h-14 bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-amber-200">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-xl font-black text-slate-900 mb-2">VIP 专属试卷</h2>
          <p className="text-slate-500 text-sm mb-6 leading-relaxed">
            该试卷属于 VIP 专享题库内容，激活卡密后即可解锁全站真题与模拟卷模考功能。
          </p>
          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => setShowActivationModal(true)}
              className="w-full px-5 py-3 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-xl text-sm font-bold transition shadow-md cursor-pointer"
            >
              立即输入卡密激活 VIP
            </button>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 w-full px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-semibold transition"
            >
              <span>返回主页面</span>
            </Link>
          </div>
        </div>
        <ActivationModal
          isOpen={showActivationModal}
          onClose={() => setShowActivationModal(false)}
          targetTitle="解锁全站 VIP 题库"
        />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-slate-50 min-h-screen p-4">
        <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm max-w-md w-full text-center">
          <div className="w-12 h-12 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center mx-auto mb-4 border border-amber-200">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 mb-2">未找到试卷数据</h2>
          <p className="text-slate-500 text-sm mb-6 leading-relaxed">{loadError}</p>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 w-full px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold transition shadow-sm"
          >
            <span>返回主页面</span>
          </Link>
        </div>
      </div>
    );
  }

  if (loadingServerExam || !exam) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-slate-50 min-h-screen">
        <div className="flex flex-col items-center gap-3 text-slate-600">
          <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          <span className="font-semibold text-sm">正在加载试卷题库数据...</span>
          <span className="text-xs text-slate-400">正在与云端服务器校验同步，请稍候</span>
        </div>
      </div>
    );
  }

  const currentQ = exam.questions[currentIndex];
  const answeredCount = Object.keys(exam.answers).length;
  const unansweredCount = exam.questions.length - answeredCount;
  const remainingSeconds = getRemainingSeconds(exam.startTime || Date.now(), exam.duration);

  const hasPassages = exam.questions.some(
    (q) => (q.passageContent && q.passageContent.length > 30) || q.passageTitle
  );
  const isStrictTiming =
    (exam.id.includes("ielts") || exam.title.includes("雅思")) &&
    exam.answerMode !== "practice";

  return (
    <div className="flex-1 flex flex-col bg-slate-50 min-h-screen">
      {layoutMode === "ielts" ? (
        <IeltsExamLayout
          exam={exam}
          currentIndex={currentIndex}
          onSelectQuestionIndex={handleSelectQuestionIndex}
          onSelectAnswer={handleSelectAnswer}
          onToggleMark={handleToggleMark}
          onPrev={handlePrev}
          onNext={handleNext}
          onSubmitClick={() => setShowSubmitConfirm(true)}
          onTimeUp={() => handleSubmitExam(undefined, true)}
          onToggleStandardLayout={() => setLayoutMode("standard")}
          onAdjustDuration={isStrictTiming ? undefined : handleAdjustDuration}
          onSetDuration={isStrictTiming ? undefined : handleSetDuration}
          strictTiming={isStrictTiming}
          timerPaused={showResumeModal}
        />
      ) : (
        <>
          {/* Top Exam Header */}
          <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 shadow-sm">
            <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
              <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-blue-600 text-white font-bold flex items-center justify-center text-xs flex-shrink-0">
                  考
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate max-w-[130px] xs:max-w-[180px] sm:max-w-none">
                    {exam.title}
                  </h2>
                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5 sm:gap-2">
                    <span className="font-semibold text-blue-600 sm:text-slate-500">
                      已答 {answeredCount} / {exam.questions.length}
                    </span>
                    <span className="hidden sm:inline">·</span>
                    <span className="hidden sm:inline">
                      {exam.answerMode === "official"
                        ? "官方答案模式"
                        : exam.answerMode === "ai"
                        ? "AI 判分模式"
                        : "练习模式"}
                    </span>
                    <span className="hidden md:inline">·</span>
                    <span className="hidden md:inline-flex items-center gap-1 text-emerald-600 font-medium bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      <span>选项实时记忆中</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
                {hasPassages && (
                  <button
                    type="button"
                    onClick={() => setLayoutMode("ielts")}
                    className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold rounded-xl transition shadow-xs"
                    title="切换为 1:1 雅思机考分屏模考界面"
                  >
                    <Columns className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">雅思机考分屏</span>
                  </button>
                )}

                <div className="relative flex items-center gap-1 sm:gap-1.5">
                  <Timer
                    startTime={exam.startTime || Date.now()}
                    durationSeconds={exam.duration}
                    paused={showResumeModal}
                    onTimeUp={() => handleSubmitExam(undefined, true)}
                  />
                  {isStrictTiming ? (
                    <span
                      title="严格模考模式已锁定标准考试时长，作答期间不可修改"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-[11px] font-bold"
                    >
                      <Lock className="w-3 h-3" />
                      <span className="hidden sm:inline">严格计时</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowStandardTimeAdjust(!showStandardTimeAdjust)}
                      title="调整或延长考试时间"
                      className="p-1 sm:p-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-800 transition cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-600" />
                    </button>
                  )}

                  {showStandardTimeAdjust && !isStrictTiming && (
                    <>
                      <div
                        className="fixed inset-0 z-40"
                        onClick={() => setShowStandardTimeAdjust(false)}
                        aria-hidden="true"
                      />
                      <div className="absolute top-full mt-2 right-0 w-60 bg-white border border-slate-200 rounded-2xl shadow-xl p-3 z-50 text-slate-800 animate-in fade-in zoom-in-95 duration-150">
                      <div className="text-xs font-bold text-slate-800 mb-2 pb-1.5 border-b border-slate-100 flex items-center justify-between">
                        <span>⏱️ 调整考试倒计时</span>
                        <button
                          type="button"
                          onClick={() => setShowStandardTimeAdjust(false)}
                          className="text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                        >
                          ✕
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 mb-2">
                        <button
                          type="button"
                          onClick={() => {
                            handleAdjustDuration(5);
                            setShowStandardTimeAdjust(false);
                          }}
                          className="px-2 py-1.5 bg-slate-50 hover:bg-blue-50 hover:text-blue-700 rounded-lg text-xs font-semibold transition border border-slate-200 cursor-pointer"
                        >
                          +5 分钟
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleAdjustDuration(10);
                            setShowStandardTimeAdjust(false);
                          }}
                          className="px-2 py-1.5 bg-slate-50 hover:bg-blue-50 hover:text-blue-700 rounded-lg text-xs font-semibold transition border border-slate-200 cursor-pointer"
                        >
                          +10 分钟
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleAdjustDuration(15);
                            setShowStandardTimeAdjust(false);
                          }}
                          className="px-2 py-1.5 bg-slate-50 hover:bg-blue-50 hover:text-blue-700 rounded-lg text-xs font-semibold transition border border-slate-200 cursor-pointer"
                        >
                          +15 分钟
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            handleSetDuration(180);
                            setShowStandardTimeAdjust(false);
                          }}
                          className="px-2 py-1.5 bg-purple-50 text-purple-700 hover:bg-purple-100 rounded-lg text-xs font-semibold transition border border-purple-200 cursor-pointer"
                        >
                          设为不限时
                        </button>
                      </div>
                    </div>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowSubmitConfirm(true)}
                  className="flex items-center gap-1 sm:gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-sm transition"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>交卷</span>
                </button>
              </div>
            </div>
          </header>

          {/* Main Exam View Area */}
          <main className="flex-1 max-w-7xl mx-auto w-full px-3 sm:px-6 py-4 sm:py-6 pb-28 lg:pb-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Question Card */}
            <div className="lg:col-span-8 w-full">
              {currentQ ? (
                <ExamQuestionCard
                  question={currentQ}
                  selectedAnswer={
                    currentQ.pairGroupId
                      ? Array.from(
                          new Set(
                            exam.questions
                              .filter((sq) => sq.pairGroupId === currentQ.pairGroupId)
                              .flatMap((sq) => (exam.answers[sq.id] || "").toUpperCase().split(""))
                              .filter((c) => /[A-K]/.test(c))
                          )
                        )
                          .sort()
                          .join("")
                      : exam.answers[currentQ.id]
                  }
                  isMarked={exam.markedQuestions.includes(currentQ.id)}
                  onSelectAnswer={handleSelectAnswer}
                  onToggleMark={handleToggleMark}
                  onPrev={handlePrev}
                  onNext={handleNext}
                  isFirst={currentIndex === 0}
                  isLast={currentIndex === exam.questions.length - 1}
                  allowPrev={exam.settings?.allowPrev ?? true}
                  allowMark={exam.settings?.allowMark ?? true}
                />
              ) : (
                <div className="p-8 bg-white rounded-2xl border text-center text-slate-400">
                  未找到题目
                </div>
              )}
            </div>

            {/* Desktop Question Navigator Palette */}
            <div className="hidden lg:block lg:col-span-4 w-full sticky top-24">
              <QuestionNavigator
                questions={exam.questions}
                currentIndex={currentIndex}
                answers={exam.answers}
                markedQuestions={exam.markedQuestions}
                onSelect={handleSelectQuestionIndex}
              />
            </div>
          </main>

          {/* Mobile Bottom Floating Action Bar (< lg) */}
          <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 py-2 flex items-center justify-between gap-2 shadow-lg">
            <button
              type="button"
              onClick={handlePrev}
              disabled={currentIndex === 0}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1 ${
                currentIndex === 0
                  ? "text-slate-300 cursor-not-allowed"
                  : "bg-slate-100 text-slate-700 active:bg-slate-200"
              }`}
            >
              上一题
            </button>

            <button
              type="button"
              onClick={() => setShowMobileNavigator(true)}
              className="px-3.5 py-2 bg-blue-50 active:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-2xs"
            >
              <span>📋 答题卡 ({answeredCount}/{exam.questions.length})</span>
            </button>

            <button
              type="button"
              onClick={handleNext}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 active:bg-blue-700 text-white transition shadow-xs flex items-center gap-1"
            >
              <span>{currentIndex === exam.questions.length - 1 ? "交卷" : "下一题"}</span>
            </button>
          </div>

          {/* Mobile Question Navigator Bottom Sheet Modal */}
          {showMobileNavigator && (
            <div
              role="dialog"
              aria-modal="true"
              className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150"
              onClick={() => setShowMobileNavigator(false)}
            >
              <div
                className="bg-white rounded-t-3xl border-t border-slate-200 p-4 max-h-[80vh] flex flex-col shadow-2xl animate-in slide-in-from-bottom duration-200"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between pb-3 mb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">📋 考试答题卡</span>
                    <span className="text-xs text-blue-600 font-semibold bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                      已答 {answeredCount} / {exam.questions.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowMobileNavigator(false)}
                    className="p-1 rounded-full bg-slate-100 text-slate-500 hover:text-slate-800"
                  >
                    ✕
                  </button>
                </div>
                <div className="overflow-y-auto max-h-[60vh] pb-4">
                  <QuestionNavigator
                    questions={exam.questions}
                    currentIndex={currentIndex}
                    answers={exam.answers}
                    markedQuestions={exam.markedQuestions}
                    onSelect={handleSelectQuestionIndex}
                  />
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Submit Confirmation Modal */}
      {showSubmitConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="submit-confirm-title"
          onClick={() => setShowSubmitConfirm(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6 border border-slate-200"
          >
            <h3 id="submit-confirm-title" className="text-lg font-bold text-slate-900 mb-2">确定要提交试卷吗？</h3>
            <p className="text-sm text-slate-600 mb-5">
              提交后将立即进行自动判分与成绩核算，无法再次修改答案。
            </p>

            <div className="bg-slate-50 rounded-xl p-4 mb-6 border border-slate-200 flex justify-around text-center text-sm">
              <div>
                <div className="text-xs text-slate-400">已作答</div>
                <div className="font-bold text-blue-600 text-lg">{answeredCount}</div>
              </div>
              <div className="border-r border-slate-200" />
              <div>
                <div className="text-xs text-slate-400">未作答</div>
                <div className="font-bold text-amber-600 text-lg">{unansweredCount}</div>
              </div>
              <div className="border-r border-slate-200" />
              <div>
                <div className="text-xs text-slate-400">标记题目</div>
                <div className="font-bold text-slate-700 text-lg">
                  {exam.markedQuestions.length}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowSubmitConfirm(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
              >
                继续答题
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSubmitConfirm(false);
                  handleSubmitExam();
                }}
                className="flex items-center gap-1.5 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm transition"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>确认交卷</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Resume Exam Modal */}
      <ResumeExamModal
        isOpen={showResumeModal}
        answeredCount={answeredCount}
        totalQuestions={exam.questions.length}
        remainingSeconds={
          showResumeModal && frozenResumeSeconds !== null ? frozenResumeSeconds : remainingSeconds
        }
        onResume={() => {
          if (exam && resumePausedAt) {
            const pausedMs = Math.max(0, Date.now() - resumePausedAt);
            const resumedExam: Exam = {
              ...exam,
              startTime: (exam.startTime || Date.now()) + pausedMs,
            };
            setExam(resumedExam);
            saveActiveExam(resumedExam);
          }
          setResumePausedAt(null);
          setFrozenResumeSeconds(null);
          setShowResumeModal(false);
        }}
        onRestart={() => {
          setResumePausedAt(null);
          setFrozenResumeSeconds(null);
          setShowResumeModal(false);
          const restarted: Exam = {
            ...exam,
            answers: {},
            markedQuestions: [],
            startTime: Date.now(),
            currentQuestion: 0,
          };
          setExam(restarted);
          saveActiveExam(restarted, { forceReset: true });
        }}
      />

      {/* Submitting Loading Overlay */}
      {isSubmitting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 text-center border border-slate-200">
            <Loader2 className="w-10 h-10 text-blue-600 animate-spin mx-auto mb-4" />
            <h4 className="font-bold text-slate-900 mb-1 text-base">正在交卷</h4>
            <p className="text-xs text-slate-500">{submitMessage}</p>
          </div>
        </div>
      )}
    </div>
  );
}
