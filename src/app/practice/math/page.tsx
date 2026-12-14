"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/common/Header";
import MathText from "@/utils/katexRenderer";
import AiTutorModal from "@/components/tutor/AiTutorModal";
import { Question } from "@/types/question";
import { Exam } from "@/types/exam";
import { loadExam, saveActiveExam } from "@/utils/storage";
import {
  recordQuestionAttempt,
  getQuestionProgress,
  selectNextQuestion,
  calculateSetProgressStats,
  UserQuestionProgress,
} from "@/utils/userProgress";
import {
  BookOpen,
  CheckCircle2,
  XCircle,
  Sparkles,
  RotateCcw,
  Bot,
  Play,
  ArrowRight,
  Flame,
  Award,
  ChevronRight,
  Layers,
  Clock,
  HelpCircle,
  FileCheck2,
  Check,
  X,
  Shuffle,
} from "lucide-react";

interface MathSet {
  id: string;
  set: number;
  title: string;
  subject: string;
  questionCount: number;
  choiceCount: number;
  blankCount: number;
  durationMinutes: number;
  totalPoints: number;
  questions: Question[];
}

export default function MathPracticePage() {
  const router = useRouter();
  const [sets, setSets] = useState<MathSet[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSetId, setActiveSetId] = useState<string | null>(null);
  const [activeQuestion, setActiveQuestion] = useState<Question | null>(null);
  const [userBlankInput, setUserBlankInput] = useState("");
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);
  const [currentProgress, setCurrentProgress] = useState<UserQuestionProgress | null>(null);
  const [tutorOpen, setTutorOpen] = useState(false);
  const [statsMap, setStatsMap] = useState<Record<string, any>>({});

  useEffect(() => {
    fetchSets();
  }, []);

  useEffect(() => {
    const onHydrate = () => {
      if (sets.length > 0) refreshStats(sets);
    };
    window.addEventListener("user-progress-changed", onHydrate);
    window.addEventListener("paper-server-hydrated", onHydrate);
    return () => {
      window.removeEventListener("user-progress-changed", onHydrate);
      window.removeEventListener("paper-server-hydrated", onHydrate);
    };
  }, [sets]);

  const fetchSets = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/math2027?all=true");
      const data = await res.json();
      if (data.exams) {
        setSets(data.exams);
        refreshStats(data.exams);
      }
    } catch (e) {
      console.error("Failed to load math sets", e);
    } finally {
      setLoading(false);
    }
  };

  const refreshStats = (allSets: MathSet[]) => {
    const map: Record<string, any> = {};
    for (const s of allSets) {
      map[s.id] = calculateSetProgressStats(s.questions);
    }
    setStatsMap(map);
  };

  const handleStartExam = (set: MathSet) => {
    const examId = set.id || `math2027-set-${set.set}`;
    const existing = loadExam(examId);
    if (
      existing &&
      existing.status === "in_progress" &&
      Object.keys(existing.answers || {}).length > 0
    ) {
      router.push(`/exam/${examId}`);
      return;
    }
    const durationMinutes = set.durationMinutes || 55;
    const activeExam: Exam = {
      id: examId,
      title: set.title,
      questions: set.questions,
      duration: durationMinutes * 60,
      startTime: Date.now(),
      answers: {},
      markedQuestions: [],
      currentQuestion: 0,
      status: "in_progress",
      answerMode: "official",
      settings: {
        title: set.title,
        questionCount: set.questions.length,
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
    router.push(`/exam/${examId}`);
  };

  const handleSelectSetForPractice = (set: MathSet) => {
    setActiveSetId(set.id);
    const nextQ = selectNextQuestion(set.questions, {
      subject: "考研数学",
      setId: set.id,
    });
    setQuestion(nextQ);
  };

  const handleRandomPracticeAll = () => {
    if (sets.length === 0) return;
    const allQuestions = sets.flatMap((s) => s.questions);
    const nextQ = selectNextQuestion(allQuestions, {
      subject: "考研数学",
    });
    if (nextQ) {
      const parentSet = sets.find((s) => s.questions.some((q) => q.id === nextQ.id));
      if (parentSet) setActiveSetId(parentSet.id);
      setQuestion(nextQ);
    }
  };

  const setQuestion = (q: Question | null) => {
    setActiveQuestion(q);
    setUserBlankInput("");
    setSelectedChoice(null);
    setShowExplanation(false);
    if (q) {
      setCurrentProgress(getQuestionProgress(q.id));
    } else {
      setCurrentProgress(null);
    }
  };

  const handleNextQuestion = () => {
    if (!activeSetId) {
      handleRandomPracticeAll();
      return;
    }
    const currentSet = sets.find((s) => s.id === activeSetId);
    if (!currentSet) return;

    const nextQ = selectNextQuestion(currentSet.questions, {
      subject: "考研数学",
      setId: activeSetId,
      excludeIds: activeQuestion ? [activeQuestion.id] : [],
    });
    setQuestion(nextQ);
  };

  // Choice question submission
  const handleChoiceSelect = (opt: string) => {
    if (!activeQuestion || showExplanation) return;
    setSelectedChoice(opt);
    setShowExplanation(true);

    const isCorrect = opt.toUpperCase() === (activeQuestion.officialAnswer || "").toUpperCase();
    const currentSet = sets.find((s) => s.id === activeSetId);
    const updated = recordQuestionAttempt({
      questionId: activeQuestion.id,
      isCorrect,
      answer: opt,
      subject: "考研数学",
      setId: activeSetId || "math2027",
      question: activeQuestion,
      examTitle: currentSet?.title || "2027考研数学特训",
    });
    setCurrentProgress(updated);
    refreshStats(sets);
  };

  // Blank question self-judgment
  const handleBlankJudge = (isCorrect: boolean) => {
    if (!activeQuestion) return;
    const currentSet = sets.find((s) => s.id === activeSetId);
    const updated = recordQuestionAttempt({
      questionId: activeQuestion.id,
      isCorrect,
      answer: userBlankInput || (isCorrect ? "已掌握" : "未做对"),
      subject: "考研数学",
      setId: activeSetId || "math2027",
      question: activeQuestion,
      examTitle: currentSet?.title || "2027考研数学特训",
    });
    setCurrentProgress(updated);
    refreshStats(sets);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Header />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Banner */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-700 via-indigo-700 to-indigo-900 text-white p-6 sm:p-8 shadow-xl mb-8">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-2xl">
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-xs font-semibold tracking-wide border border-white/20 mb-3 text-amber-300">
                <Sparkles className="w-3.5 h-3.5" />
                <span>2027 考研数学（二）客观题专项强化 10 套卷 · 160 题精析</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                考研数学特训客观题专库
              </h1>
              <p className="text-sm text-blue-100/90 mt-2 leading-relaxed">
                高等数学 + 线性代数 ｜ 100道单选题 + 60道填空题 ｜ 填空自主核对 ｜ 错题连对3次掌握机制 ｜ 支持 AI 启发式私教答疑
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleRandomPracticeAll}
                className="px-5 py-3 rounded-2xl bg-white text-blue-900 font-bold text-sm hover:bg-blue-50 transition-all shadow-lg shadow-black/10 flex items-center space-x-2"
              >
                <Shuffle className="w-4 h-4 text-blue-600" />
                <span>全套题库智能随机刷题</span>
              </button>
            </div>
          </div>
        </div>

        {/* If Active Practice Question is Loaded */}
        {activeQuestion ? (
          <div
            id="active-math-question-card"
            key={activeQuestion.id}
            className="bg-white rounded-3xl shadow-xl border border-slate-200/80 overflow-hidden mb-12 animate-in fade-in duration-300"
          >
            {/* Header of Question */}
            <div className="px-6 py-4 bg-slate-100/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center space-x-3">
                <span className="px-3 py-1 rounded-xl bg-blue-600 text-white font-bold text-xs">
                  {activeQuestion.type === "single_choice" ? "单选题" : "填空题"}
                </span>
                <span className="text-sm font-bold text-slate-700">
                  第 {activeQuestion.number} 题 · {activeQuestion.points || 5} 分
                </span>
                <span className="text-xs text-slate-500">
                  来源：{activeQuestion.source || "2027数学特训"}
                </span>
              </div>

              <div className="flex items-center space-x-3">
                {/* Standard Question Status Badge */}
                {currentProgress ? (
                  currentProgress.status === "WRONG" ? (
                    <div className="flex items-center space-x-1.5 px-3 py-1 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                      <XCircle className="w-3.5 h-3.5 text-rose-500" />
                      <span>曾做错 · 已入错题库</span>
                    </div>
                  ) : currentProgress.status === "CORRECT" || currentProgress.status === "MASTERED" ? (
                    <div className="flex items-center space-x-1.5 px-3 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      <span>已掌握 / 已答对</span>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400 font-medium">未作答</span>
                  )
                ) : (
                  <span className="text-xs text-slate-400 font-medium">未作答</span>
                )}

                {/* AI Tutor Button */}
                <button
                  onClick={() => setTutorOpen(true)}
                  className="px-3.5 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold hover:bg-indigo-100 transition-colors flex items-center space-x-1.5"
                >
                  <Bot className="w-4 h-4 text-indigo-600" />
                  <span>AI 私教启发提问</span>
                </button>

                <button
                  onClick={() => setActiveQuestion(null)}
                  className="px-3 py-1.5 rounded-xl border border-slate-300 text-slate-600 text-xs font-bold hover:bg-slate-50 transition-colors"
                >
                  返回套卷列表
                </button>
              </div>
            </div>

            {/* Question Body */}
            <div className="p-6 sm:p-8">
              <div className="text-base sm:text-lg font-semibold text-slate-800 leading-relaxed mb-6">
                <MathText text={activeQuestion.content} />
              </div>

              {/* Single Choice Options */}
              {activeQuestion.type === "single_choice" && activeQuestion.options && (
                <div className="space-y-3 mb-8">
                  {Object.entries(activeQuestion.options).map(([optKey, optVal]) => {
                    const isSelected = selectedChoice === optKey;
                    const isOfficial = (activeQuestion.officialAnswer || "").toUpperCase() === optKey;
                    let btnStyle = "border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/40 text-slate-700";

                    if (showExplanation) {
                      if (isOfficial) {
                        btnStyle = "border-emerald-500 bg-emerald-50 text-emerald-900 font-bold";
                      } else if (isSelected && !isCorrectAnswer(selectedChoice, activeQuestion.officialAnswer)) {
                        btnStyle = "border-rose-400 bg-rose-50 text-rose-900";
                      } else {
                        btnStyle = "border-slate-200 bg-slate-50/60 text-slate-400 opacity-60";
                      }
                    }

                    return (
                      <button
                        key={optKey}
                        onClick={() => handleChoiceSelect(optKey)}
                        disabled={showExplanation}
                        className={`w-full p-4 rounded-2xl border-2 transition-all flex items-center space-x-3 text-left ${btnStyle}`}
                      >
                        <span
                          className={`w-8 h-8 rounded-xl font-black text-sm flex items-center justify-center shrink-0 shadow-sm ${
                            showExplanation && isOfficial
                              ? "bg-emerald-600 text-white"
                              : showExplanation && isSelected
                              ? "bg-rose-500 text-white"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {optKey}
                        </span>
                        <div className="flex-1 text-sm sm:text-base">
                          <MathText text={optVal || ""} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Fill In The Blank Interface (Manual Self-Judgment) */}
              {activeQuestion.type === "fill_in_blank" && (
                <div className="mb-8 p-6 rounded-2xl bg-slate-50 border border-slate-200">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                      ✍️ 考生作答区（填空题）
                    </span>
                    <span className="text-xs text-slate-400">
                      填空题支持人工核对自判，不强制字符串完全一致
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 mb-4">
                    <input
                      type="text"
                      value={userBlankInput}
                      onChange={(e) => setUserBlankInput(e.target.value)}
                      placeholder="写下你的计算结果（可草稿）"
                      disabled={showExplanation}
                      className="flex-1 px-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 bg-white"
                    />
                    {!showExplanation ? (
                      <button
                        onClick={() => setShowExplanation(true)}
                        className="px-6 py-3 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 transition-colors shadow-md shadow-blue-500/20"
                      >
                        显示参考答案与核对
                      </button>
                    ) : null}
                  </div>

                  {/* Manual Judgment Controls */}
                  {showExplanation && (
                    <div className="mt-4 p-4 rounded-xl bg-white border border-slate-200">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                          <div className="text-xs font-semibold text-slate-500 mb-1">
                            参考标准答案：
                          </div>
                          <div className="text-lg font-black text-blue-600">
                            <MathText text={activeQuestion.officialAnswer || "见详细推导"} />
                          </div>
                        </div>

                        <div className="flex items-center space-x-3">
                          <span className="text-xs font-bold text-slate-500">请核对自判：</span>
                          <button
                            onClick={() => handleBlankJudge(true)}
                            className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-all shadow-sm flex items-center space-x-1.5"
                          >
                            <Check className="w-4 h-4" />
                            <span>我做对了</span>
                          </button>
                          <button
                            onClick={() => handleBlankJudge(false)}
                            className="px-4 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 transition-all shadow-sm flex items-center space-x-1.5"
                          >
                            <X className="w-4 h-4" />
                            <span>我做错了</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Step-by-Step Detailed Explanation */}
              {showExplanation && (
                <div className="p-6 rounded-2xl bg-blue-50/50 border border-blue-100 mb-6 animate-in fade-in duration-200">
                  <div className="flex items-center justify-between mb-3 pb-2 border-b border-blue-200/60">
                    <div className="flex items-center space-x-2 text-blue-900 font-bold text-sm">
                      <BookOpen className="w-4 h-4 text-blue-600" />
                      <span>全解全析与命题易错陷阱</span>
                    </div>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                      标准答案：{activeQuestion.officialAnswer}
                    </span>
                  </div>

                  <div className="text-sm text-slate-700 leading-relaxed space-y-2">
                    <MathText text={activeQuestion.explanation || "暂无详细解析"} />
                  </div>
                </div>
              )}

              {/* Bottom Action Bar */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                <button
                  onClick={() => setTutorOpen(true)}
                  className="inline-flex items-center space-x-2 text-indigo-600 hover:text-indigo-700 font-bold text-xs"
                >
                  <Bot className="w-4 h-4" />
                  <span>不懂本题考点？让 AI 启发式带练</span>
                </button>

                <button
                  onClick={handleNextQuestion}
                  className="px-6 py-3 rounded-xl bg-blue-600 text-white font-bold text-sm hover:bg-blue-700 transition-all shadow-md shadow-blue-500/20 flex items-center space-x-2"
                >
                  <span>下一题 (智能选题)</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* 10 Sets List Section */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-800">客观题 10 套卷全景目录</h2>
            <p className="text-xs text-slate-500 mt-1">
              每套含 10 道单选题 + 6 道填空题，满分 80 分。可选择“全真模考”或“智能专项刷题”。
            </p>
          </div>
        </div>

        {loading ? (
          <div className="py-20 text-center text-slate-400">
            <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm">正在加载客观题试卷题库...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {sets.map((set) => {
              const stat = statsMap[set.id] || {
                completed: 0,
                total: set.questionCount,
                accuracyRate: 0,
                wrongCount: 0,
                progressRate: 0,
              };

              return (
                <div
                  key={set.id}
                  className="bg-white rounded-3xl p-6 border border-slate-200/80 shadow-sm hover:shadow-md transition-all flex flex-col justify-between group"
                >
                  <div>
                    {/* Badge & Number */}
                    <div className="flex items-center justify-between mb-3">
                      <span className="px-3 py-1 rounded-xl bg-blue-50 text-blue-700 font-extrabold text-xs">
                        SET - {set.set.toString().padStart(2, "0")}
                      </span>
                      <span className="text-xs font-semibold text-slate-400 flex items-center space-x-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{set.durationMinutes} 分钟</span>
                      </span>
                    </div>

                    {/* Title */}
                    <h3 className="text-base font-bold text-slate-800 group-hover:text-blue-600 transition-colors mb-2 leading-snug line-clamp-2">
                      {set.title}
                    </h3>

                    {/* Progress Bar */}
                    <div className="mt-4 mb-3">
                      <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-1.5">
                        <span>完成进度</span>
                        <span>{stat.completed} / {set.questionCount} 题 ({stat.progressRate}%)</span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div
                          className="bg-blue-600 h-2 rounded-full transition-all duration-500"
                          style={{ width: `${stat.progressRate}%` }}
                        />
                      </div>
                    </div>

                    {/* Mini stats */}
                    <div className="grid grid-cols-3 gap-2 py-3 px-3 bg-slate-50/60 rounded-2xl text-center text-xs mb-4">
                      <div>
                        <div className="text-slate-400 font-medium">正确率</div>
                        <div className="font-bold text-slate-700 mt-0.5">{stat.accuracyRate}%</div>
                      </div>
                      <div>
                        <div className="text-slate-400 font-medium">待强化错题</div>
                        <div className="font-bold text-rose-600 mt-0.5">{stat.wrongCount} 题</div>
                      </div>
                      <div>
                        <div className="text-slate-400 font-medium">满分</div>
                        <div className="font-bold text-blue-600 mt-0.5">{set.totalPoints} 分</div>
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center space-x-2 pt-2 border-t border-slate-100">
                    <button
                      onClick={() => handleSelectSetForPractice(set)}
                      className="flex-1 py-2.5 rounded-xl bg-blue-50 text-blue-700 text-xs font-bold hover:bg-blue-100 transition-colors flex items-center justify-center space-x-1"
                    >
                      <span>智能刷题</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleStartExam(set)}
                      className="flex-1 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition-colors shadow-sm flex items-center justify-center space-x-1"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>全真模考</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Socratic AI Tutor Modal */}
      <AiTutorModal
        isOpen={tutorOpen}
        onClose={() => setTutorOpen(false)}
        question={activeQuestion}
        subject="考研数学"
        examTitle={sets.find((s) => s.id === activeSetId)?.title}
        setId={activeSetId || "math2027"}
        onNextQuestion={handleNextQuestion}
        fromMistakes={false}
      />
    </div>
  );
}

function isCorrectAnswer(user?: string | null, official?: string | null) {
  if (!user || !official) return false;
  return user.trim().toUpperCase() === official.trim().toUpperCase();
}
