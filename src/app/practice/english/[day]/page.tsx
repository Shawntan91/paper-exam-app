"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Header from "@/components/common/Header";
import ExamDurationModal from "@/components/exam/ExamDurationModal";
import MathText from "@/utils/katexRenderer";
import AiTutorModal from "@/components/tutor/AiTutorModal";
import { Question } from "@/types/question";
import { Exam } from "@/types/exam";
import { loadExam, saveActiveExam } from "@/utils/storage";
import {
  recordQuestionAttempt,
  getQuestionProgress,
  UserQuestionProgress,
  selectNextQuestion,
} from "@/utils/userProgress";
import {
  BookOpen,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Sparkles,
  Bot,
  Flame,
  Award,
  ChevronRight,
  FileText,
  HelpCircle,
  Layers,
  Columns,
} from "lucide-react";

interface EnglishDayDetail {
  id: string;
  day: number;
  title: string;
  subject: string;
  questionCount: number;
  articles: Array<{
    id: string;
    number: number;
    title: string;
    content: string;
    questionIds: string[];
  }>;
  questions: Question[];
}

export default function EnglishDayPracticePage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();

  const dayParam = params.day as string;
  const initialQid = searchParams.get("qid");

  const [dayData, setDayData] = useState<EnglishDayDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeQuestionIndex, setActiveQuestionIndex] = useState(0);
  const [userSelectedOpt, setUserSelectedOpt] = useState<string | null>(null);
  const [showAnswer, setShowAnswer] = useState(false);
  const [currentProgress, setCurrentProgress] = useState<UserQuestionProgress | null>(null);
  const [tutorOpen, setTutorOpen] = useState(false);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [showDurationModal, setShowDurationModal] = useState(false);

  useEffect(() => {
    fetchDayData();
  }, [dayParam]);

  useEffect(() => {
    if (!showCompleteModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowCompleteModal(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showCompleteModal]);

  const fetchDayData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/gmat-english?day=${dayParam}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setDayData(data);

      if (initialQid && data.questions) {
        const foundIdx = data.questions.findIndex((q: Question) => q.id === initialQid);
        if (foundIdx !== -1) {
          setActiveQuestionIndex(foundIdx);
          loadProgressForQuestion(data.questions[foundIdx].id);
          return;
        }
      }

      if (data.questions && data.questions.length > 0) {
        loadProgressForQuestion(data.questions[0].id);
      }
    } catch (e) {
      console.error("Failed to load day data", e);
    } finally {
      setLoading(false);
    }
  };

  const loadProgressForQuestion = (qid: string) => {
    const p = getQuestionProgress(qid);
    setCurrentProgress(p);
    setUserSelectedOpt(null);
    setShowAnswer(false);
  };

  const handleSelectQuestion = (index: number) => {
    if (!dayData || !dayData.questions[index]) return;
    setActiveQuestionIndex(index);
    loadProgressForQuestion(dayData.questions[index].id);
    if (typeof window !== "undefined") {
      const qid = dayData.questions[index].id;
      window.history.replaceState(null, "", `/practice/english/${dayParam}?qid=${qid}`);
      const card = document.getElementById("active-question-card");
      if (card) {
        card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }
  };

  const activeQuestion = dayData?.questions[activeQuestionIndex] || null;

  // Find article/passage for active question if any
  const currentArticle = dayData?.articles?.find(
    (a) => a.id === activeQuestion?.passageId || a.questionIds?.includes(activeQuestion?.id || "")
  );

  const handleChooseOption = (opt: string) => {
    if (!activeQuestion || showAnswer) return;
    setUserSelectedOpt(opt);
    setShowAnswer(true);

    const isCorrect = opt.toUpperCase() === (activeQuestion.officialAnswer || "").toUpperCase();
    const updated = recordQuestionAttempt({
      questionId: activeQuestion.id,
      isCorrect,
      answer: opt,
      subject: "考研英语",
      setId: dayData?.id || `english-day-${dayParam}`,
      question: activeQuestion,
      examTitle: dayData?.title || `考研英语 Day ${dayParam}`,
    });

    setCurrentProgress(updated);
  };

  const handleNextQuestion = () => {
    if (!dayData) return;
    if (activeQuestionIndex < dayData.questions.length - 1) {
      handleSelectQuestion(activeQuestionIndex + 1);
    } else {
      setShowCompleteModal(true);
    }
  };

  const handleStartIeltsExam = () => {
    setShowDurationModal(true);
  };

  const handleConfirmStartExam = (durationMinutes: number) => {
    if (!dayData) return;
    const examId = `gmat-day-${dayData.day}`;
    const existing = loadExam(examId);
    if (
      existing &&
      existing.status === "in_progress" &&
      Object.keys(existing.answers || {}).length > 0
    ) {
      setShowDurationModal(false);
      router.push(`/exam/${examId}`);
      return;
    }
    const activeExam: Exam = {
      id: examId,
      title: `GMAT 考研英语双轨集训 · ${dayData.title}`,
      questions: dayData.questions.map((q, idx) => ({
        ...q,
        number: idx + 1,
      })),
      duration: durationMinutes * 60,
      startTime: Date.now(),
      answers: {},
      markedQuestions: [],
      currentQuestion: 0,
      status: "in_progress",
      answerMode: "official",
      settings: {
        title: `GMAT 考研英语双轨集训 · ${dayData.title}`,
        questionCount: dayData.questions.length,
        durationMinutes,
        allowPrev: true,
        allowMark: true,
        autoSubmit: true,
        shuffleQuestions: false,
        shuffleOptions: false,
        answerMode: "official",
      },
    };
    saveActiveExam(activeExam);
    setShowDurationModal(false);
    router.push(`/exam/${examId}`);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Header />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {/* Top Navigation */}
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <Link
            href="/practice/english"
            className="inline-flex items-center space-x-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>返回 23 份集训目录</span>
          </Link>

          {dayData && (
            <div className="flex items-center gap-3">
              <span className="text-xs font-semibold text-slate-500 hidden md:inline">
                {dayData.title}
              </span>
              <button
                type="button"
                onClick={handleStartIeltsExam}
                className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition shadow-sm cursor-pointer"
                title="以雅思全真机考双栏分屏界面进入模拟考试"
              >
                <Columns className="w-3.5 h-3.5 text-amber-300" />
                <span>进入雅思机考界面模考</span>
              </button>
            </div>
          )}
        </div>

        {loading || !dayData ? (
          <div className="py-24 text-center text-slate-400">
            <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm">正在加载本单元训练内容...</p>
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row gap-6">
            {/* Left: Article / Reading Passage (if current question has one) or Question Navigator */}
            {currentArticle ? (
              <div className="w-full lg:w-5/12 bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm flex flex-col max-h-[820px] overflow-hidden">
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                  <div className="flex items-center space-x-2 text-emerald-800 font-extrabold text-sm">
                    <FileText className="w-4 h-4 text-emerald-600" />
                    <span>文章精读（共 {currentArticle.questionIds?.length || 3} 道小题）</span>
                  </div>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700">
                    {currentArticle.title}
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto pr-2 text-slate-700 text-sm leading-relaxed whitespace-pre-wrap font-serif">
                  {currentArticle.content}
                </div>
              </div>
            ) : null}

            {/* Right: Question Card & Socratic controls */}
            <div className={`flex-1 flex flex-col ${currentArticle ? "lg:w-7/12" : "w-full"}`}>
              {/* Question Number Stepper */}
              <div className="bg-white rounded-2xl p-3 border border-slate-200/80 shadow-sm mb-4 flex items-center space-x-2 overflow-x-auto">
                {dayData.questions.map((q, idx) => {
                  const p = getQuestionProgress(q.id);
                  let stateClass = "bg-slate-100 text-slate-600 hover:bg-slate-200";

                  if (p?.status === "MASTERED") {
                    stateClass = "bg-emerald-100 text-emerald-800 font-bold border border-emerald-300";
                  } else if (p?.status === "WRONG") {
                    stateClass = "bg-rose-100 text-rose-800 font-bold border border-rose-300";
                  } else if (p?.status === "CORRECT") {
                    stateClass = "bg-blue-100 text-blue-800 font-bold border border-blue-300";
                  }

                  if (idx === activeQuestionIndex) {
                    stateClass = "bg-emerald-600 text-white font-black shadow-md shadow-emerald-500/20";
                  }

                  return (
                    <button
                      key={q.id}
                      onClick={() => handleSelectQuestion(idx)}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-xs transition-all ${stateClass}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              {/* Active Question Box */}
              {activeQuestion && (
                <div
                  id="active-question-card"
                  key={activeQuestion.id}
                  className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200/80 shadow-sm flex flex-col justify-between"
                >
                  <div>
                    {/* Question Header */}
                    <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                      <div className="flex items-center space-x-2">
                        <span className="px-3 py-1 rounded-xl bg-emerald-600 text-white font-bold text-xs">
                          {activeQuestion.questionType || "逻辑单题"}
                        </span>
                        <span className="text-xs text-slate-400">
                          原题号：Q{activeQuestion.originalNumber}
                        </span>
                      </div>

                      <div className="flex items-center space-x-3">
                        {currentProgress ? (
                          currentProgress.status === "WRONG" ? (
                            <div className="flex items-center space-x-1.5 px-3 py-1 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                              <XCircle className="w-3.5 h-3.5 text-rose-500" />
                              <span>曾做错 · 已入错题库</span>
                            </div>
                          ) : currentProgress.status === "CORRECT" || currentProgress.status === "MASTERED" ? (
                            <div className="flex items-center space-x-1.5 px-3 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              <span>已答对</span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 font-medium">未作答</span>
                          )
                        ) : (
                          <span className="text-xs text-slate-400 font-medium">未作答</span>
                        )}

                        <button
                          onClick={() => setTutorOpen(true)}
                          className="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold hover:bg-indigo-100 transition-colors flex items-center space-x-1.5"
                        >
                          <Bot className="w-4 h-4 text-indigo-600" />
                          <span>AI 私教提问</span>
                        </button>
                      </div>
                    </div>

                    {/* Question Stem */}
                    <div className="text-base font-semibold text-slate-800 leading-relaxed mb-6">
                      <MathText text={activeQuestion.content} />
                    </div>

                    {/* Options (A-E) */}
                    {activeQuestion.options && (
                      <div className="space-y-3 mb-6">
                        {Object.entries(activeQuestion.options).map(([optKey, optVal]) => {
                          const isSelected = userSelectedOpt === optKey;
                          const isOfficial = (activeQuestion.officialAnswer || "").toUpperCase() === optKey;
                          let btnStyle = "border-slate-200 bg-white hover:border-emerald-400 hover:bg-emerald-50/30 text-slate-700";

                          if (showAnswer) {
                            if (isOfficial) {
                              btnStyle = "border-emerald-500 bg-emerald-50 text-emerald-900 font-bold";
                            } else if (isSelected && !isOfficial) {
                              btnStyle = "border-rose-400 bg-rose-50 text-rose-900";
                            } else {
                              btnStyle = "border-slate-200 bg-slate-50/60 text-slate-400 opacity-60";
                            }
                          }

                          return (
                            <button
                              key={optKey}
                              onClick={() => handleChooseOption(optKey)}
                              disabled={showAnswer}
                              className={`w-full p-3.5 rounded-2xl border-2 transition-all flex items-start space-x-3 text-left ${btnStyle}`}
                            >
                              <span
                                className={`w-7 h-7 rounded-xl font-black text-xs flex items-center justify-center shrink-0 mt-0.5 shadow-sm ${
                                  showAnswer && isOfficial
                                    ? "bg-emerald-600 text-white"
                                    : showAnswer && isSelected
                                    ? "bg-rose-500 text-white"
                                    : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {optKey}
                              </span>
                              <div className="flex-1 text-sm pt-0.5">
                                <MathText text={optVal || ""} />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Explanation */}
                    {showAnswer && (
                      <div className="p-5 rounded-2xl bg-emerald-50/60 border border-emerald-100 mb-6 animate-in fade-in duration-200">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-bold text-emerald-900 flex items-center space-x-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            <span>官方答案与破题思维链：</span>
                          </span>
                          <span className="text-xs font-extrabold px-2 py-0.5 rounded bg-emerald-200 text-emerald-900">
                            {activeQuestion.officialAnswer}
                          </span>
                        </div>
                        <div className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                          {activeQuestion.explanation || "暂无详细解析"}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Footer Action */}
                  <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                    <button
                      onClick={() => setTutorOpen(true)}
                      className="inline-flex items-center space-x-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-700"
                    >
                      <Bot className="w-4 h-4" />
                      <span>呼唤 AI 老师启发提问与分析</span>
                    </button>

                    <button
                      onClick={handleNextQuestion}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 transition-all shadow-md shadow-emerald-500/20 flex items-center space-x-1.5 cursor-pointer"
                    >
                      <span>
                        {activeQuestionIndex < dayData.questions.length - 1 ? "下一题" : "完成本单元"}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* Socratic AI Tutor Modal */}
      <AiTutorModal
        isOpen={tutorOpen}
        onClose={() => setTutorOpen(false)}
        question={activeQuestion}
        subject="考研英语"
        examTitle={dayData?.title}
        setId={dayData?.id}
        onNextQuestion={handleNextQuestion}
        fromMistakes={false}
      />

      {/* Day Unit Completion Modal */}
      {showCompleteModal && dayData && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setShowCompleteModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl border border-slate-200 text-center animate-in zoom-in-95 duration-200"
          >
            <div className="w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4 shadow-sm">
              <Award className="w-8 h-8" />
            </div>
            <h3 className="text-xl font-black text-slate-800 mb-1">
              🎉 恭喜完成 {dayData.title}！
            </h3>
            <p className="text-xs sm:text-sm text-slate-500 mb-6 leading-relaxed">
              本单元共 {dayData.questions.length} 道题目已全部练完。做错的题目已自动同步汇入【错题库】待强化掌握。
            </p>

            <div className="grid grid-cols-2 gap-3 mb-3">
              {Number(dayParam) < 23 && (
                <Link
                  href={`/practice/english/${Number(dayParam) + 1}`}
                  className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs font-bold transition shadow-sm flex items-center justify-center space-x-1 cursor-pointer"
                >
                  <span>进入 Day {Number(dayParam) + 1} 训练</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              )}
              <Link
                href="/mistakes?subject=考研英语"
                className={`w-full py-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-2xl text-xs font-bold transition flex items-center justify-center space-x-1 cursor-pointer ${
                  Number(dayParam) >= 23 ? "col-span-2" : ""
                }`}
              >
                <Flame className="w-4 h-4 text-orange-500" />
                <span>进入错题库连对消灭</span>
              </Link>
            </div>

            <button
              type="button"
              onClick={handleStartIeltsExam}
              className="w-full mb-5 py-3 bg-slate-900 hover:bg-black text-white rounded-2xl text-xs font-bold transition flex items-center justify-center space-x-1.5 cursor-pointer shadow-sm"
            >
              <Columns className="w-4 h-4 text-amber-300" />
              <span>以雅思全真机考双栏界面进行限时模考</span>
            </button>

            <div className="flex items-center justify-between text-xs pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setShowCompleteModal(false);
                  handleSelectQuestion(0);
                }}
                className="text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
              >
                从第 1 题重新复习
              </button>
              <Link
                href="/practice/english"
                className="text-emerald-700 hover:text-emerald-800 font-bold"
              >
                返回 23 份题库目录
              </Link>
            </div>
          </div>
        </div>
      )}

      {showDurationModal && dayData && (
        <ExamDurationModal
          isOpen={showDurationModal}
          onClose={() => setShowDurationModal(false)}
          title={`GMAT 考研英语双轨集训 · ${dayData.title}`}
          questionCount={dayData.questions.length}
          defaultMinutes={Math.max(15, Math.ceil(dayData.questions.length * 2.5))}
          onConfirm={handleConfirmStartExam}
        />
      )}
    </div>
  );
}
