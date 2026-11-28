"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/common/Header";
import ExamDurationModal from "@/components/exam/ExamDurationModal";
import { Question } from "@/types/question";
import { Exam } from "@/types/exam";
import { saveActiveExam, getExamStatusSummary } from "@/utils/storage";
import {
  calculateSetProgressStats,
  selectNextQuestion,
} from "@/utils/userProgress";
import {
  BookOpen,
  Sparkles,
  Flame,
  Award,
  ChevronRight,
  Clock,
  Shuffle,
  FileCheck2,
  Calendar,
  Layers,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Columns,
  Play,
} from "lucide-react";

interface EnglishDayItem {
  id: string;
  day: number;
  title: string;
  subject: string;
  questionCount: number;
  articles: any[];
  questions: Question[];
}

export default function EnglishPracticeIndexPage() {
  const router = useRouter();
  const [days, setDays] = useState<EnglishDayItem[]>([]);
  const [english2Questions, setEnglish2Questions] = useState(340);
  const [loading, setLoading] = useState(true);
  const [statsMap, setStatsMap] = useState<Record<string, any>>({});
  const [selectedDayForModal, setSelectedDayForModal] = useState<EnglishDayItem | null>(null);

  useEffect(() => {
    fetchEnglishDays();
    fetch("/api/catalog-summary")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.english2?.questions) {
          setEnglish2Questions(data.english2.questions);
        }
      })
      .catch(() => {});
  }, []);

  const fetchEnglishDays = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/gmat-english?all=true");
      const data = await res.json();
      if (data.exams) {
        setDays(data.exams);
        refreshStats(data.exams);
      }
    } catch (e) {
      console.error("Failed to load english days", e);
    } finally {
      setLoading(false);
    }
  };

  const refreshStats = (allDays: EnglishDayItem[]) => {
    const map: Record<string, any> = {};
    for (const d of allDays) {
      map[d.id] = calculateSetProgressStats(d.questions);
    }
    setStatsMap(map);
  };

  const handleRandomPracticeAll = () => {
    if (days.length === 0) return;
    const allQuestions = days.flatMap((d) => d.questions);
    const nextQ = selectNextQuestion(allQuestions, {
      subject: "考研英语",
    });
    if (nextQ) {
      const parentDay = days.find((d) => d.questions.some((q) => q.id === nextQ.id));
      if (parentDay) {
        router.push(`/practice/english/${parentDay.day}?qid=${nextQ.id}`);
      }
    }
  };

  const handleStartIeltsExam = (d: EnglishDayItem) => {
    setSelectedDayForModal(d);
  };

  const handleConfirmStartExam = (durationMinutes: number) => {
    if (!selectedDayForModal) return;
    const d = selectedDayForModal;
    const examId = `gmat-ielts-${d.day}-${Date.now().toString(36)}`;
    const activeExam: Exam = {
      id: examId,
      title: `GMAT 考研英语双轨集训 · ${d.title}`,
      questions: d.questions.map((q, idx) => ({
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
        title: `GMAT 考研英语双轨集训 · ${d.title}`,
        questionCount: d.questions.length,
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
    setSelectedDayForModal(null);
    router.push(`/exam/${examId}`);
  };

  const handleStartRandomIeltsExam = () => {
    if (days.length === 0) return;
    const randomDay = days[Math.floor(Math.random() * days.length)];
    handleStartIeltsExam(randomDay);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Header />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Navigation Tabs (Switcher between English 1 GMAT and English 2 Mutual) */}
        <div className="flex flex-wrap items-center gap-2 mb-6 p-1.5 bg-slate-200/80 rounded-2xl w-fit">
          <div className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-white text-emerald-800 shadow-sm flex items-center gap-1.5 border border-emerald-200 whitespace-nowrap">
            <Sparkles className="w-4 h-4 text-emerald-600" />
            <span>GMAT 考研双轨集训 ({days.length || 23}天)</span>
          </div>
          <Link
            href="/practice/english-mutual"
            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 transition flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>英语二历年精选题库 (互刷 {english2Questions} 题)</span>
          </Link>
        </div>

        {/* Banner */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-emerald-700 via-teal-700 to-cyan-800 text-white p-6 sm:p-8 shadow-xl mb-8">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-2xl">
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-xs font-semibold tracking-wide border border-white/20 mb-3 text-emerald-200">
                <Sparkles className="w-3.5 h-3.5" />
                <span>GMAT 逻辑 × 阅读 · 考研英语一双轨集训 {days.length || 23} 天精编题库</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                考研英语 {days.length || 23} 天双轨精编题库
              </h1>
              <p className="text-sm text-emerald-100/90 mt-2 leading-relaxed">
                {(() => {
                  const totalDays = days.length || 23;
                  const totalArticles = days.length
                    ? days.reduce((s, d) => s + (d.articles?.length || 0), 0)
                    : 23;
                  const logicCount = days.length
                    ? days.reduce(
                        (s, d) =>
                          s + d.questions.filter((q) => !q.passageId && !q.passageContent).length,
                        0
                      )
                    : 115;
                  const totalQuestions = days.length
                    ? days.reduce((s, d) => s + d.questions.length, 0)
                    : 194;
                  return `严格保留 ${totalDays} 份原版训练单元 ｜ 共 ${totalQuestions} 题（${logicCount} 道逻辑单题 + ${totalArticles} 篇阅读精读长难篇章） ｜ 支持雅思机考双栏分屏模考 ｜ 错题连对3次掌握`;
                })()}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleRandomPracticeAll}
                className="px-5 py-3 rounded-2xl bg-white text-emerald-900 font-bold text-sm hover:bg-emerald-50 transition-all shadow-lg shadow-black/10 flex items-center space-x-2 cursor-pointer"
              >
                <Shuffle className="w-4 h-4 text-emerald-600" />
                <span>智能随机刷题</span>
              </button>
              <button
                onClick={handleStartRandomIeltsExam}
                className="px-5 py-3 rounded-2xl bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-400/40 text-white font-bold text-sm transition-all shadow-lg flex items-center space-x-2 cursor-pointer"
                title="以雅思全真机考双栏界面进行模拟考试"
              >
                <Columns className="w-4 h-4 text-amber-300" />
                <span>雅思机考全真模考</span>
              </button>
            </div>
          </div>
        </div>

        {/* 23 Days Grid */}
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-800">23 份集训单元总览</h2>
            <p className="text-xs text-slate-500 mt-1">
              每份题库包含独立的题目数量、完成进度、正确率、错题数、未做数与已完成数。
            </p>
          </div>
        </div>

        {loading ? (
          <div className="py-20 text-center text-slate-400">
            <div className="w-8 h-8 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm">正在加载英语集训题库...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {days.map((d) => {
              const stat = statsMap[d.id] || {
                total: d.questionCount,
                completed: 0,
                unattempted: d.questionCount,
                wrongCount: 0,
                accuracyRate: 0,
                progressRate: 0,
              };

              const examSummary = getExamStatusSummary(`gmat-day-${d.day}`);
              const isExamSubmitted = examSummary.status === "submitted";

              return (
                <div
                  key={d.id}
                  className={`bg-white rounded-3xl p-6 border shadow-sm hover:shadow-md transition-all flex flex-col justify-between group ${
                    isExamSubmitted || stat.completed > 0
                      ? "border-emerald-300 ring-1 ring-emerald-300/50"
                      : "border-slate-200/80"
                  }`}
                >
                  <div>
                    {/* Badge */}
                    <div className="flex items-center justify-between mb-3">
                      <span className="px-3 py-1 rounded-xl bg-emerald-50 text-emerald-700 font-extrabold text-xs">
                        Day {d.day.toString().padStart(2, "0")} / 23 份
                      </span>
                      {isExamSubmitted ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold border border-emerald-300 flex items-center gap-1 shadow-2xs">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>{examSummary.label}</span>
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-slate-400">
                          {d.questionCount} 道精选题目
                        </span>
                      )}
                    </div>

                    {/* Title */}
                    <h3 className="text-base font-bold text-slate-800 group-hover:text-emerald-600 transition-colors mb-2 leading-snug line-clamp-2">
                      {d.title}
                    </h3>

                    {/* Progress Bar */}
                    <div className="mt-4 mb-3">
                      <div className="flex items-center justify-between text-xs font-medium text-slate-500 mb-1.5">
                        <span>完成进度</span>
                        <span>{stat.completed} / {d.questionCount} 题 ({stat.progressRate}%)</span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                        <div
                          className="bg-emerald-600 h-2 rounded-full transition-all duration-500"
                          style={{ width: `${stat.progressRate}%` }}
                        />
                      </div>
                    </div>

                    {/* 6-Field Statistics Grid */}
                    <div className="grid grid-cols-3 gap-2 py-3 px-3 bg-slate-50/70 rounded-2xl text-center text-xs mb-4">
                      <div>
                        <div className="text-slate-400 font-medium">已完成</div>
                        <div className="font-bold text-slate-700 mt-0.5">{stat.completed} 题</div>
                      </div>
                      <div>
                        <div className="text-slate-400 font-medium">未做</div>
                        <div className="font-bold text-slate-600 mt-0.5">{stat.unattempted} 题</div>
                      </div>
                      <div>
                        <div className="text-slate-400 font-medium">错题待强化</div>
                        <div className="font-bold text-rose-600 mt-0.5">{stat.wrongCount} 题</div>
                      </div>
                      <div className="pt-2 border-t border-slate-200/60 col-span-1">
                        <div className="text-slate-400 font-medium">正确率</div>
                        <div className="font-bold text-emerald-600 mt-0.5">{stat.accuracyRate}%</div>
                      </div>
                      <div className="pt-2 border-t border-slate-200/60 col-span-2">
                        <div className="text-slate-400 font-medium">题型组成</div>
                        <div className="font-bold text-slate-700 mt-0.5 truncate">
                          {d.articles?.length > 0 ? "逻辑单题 + 阅读精读" : "阅读高难精读"}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className={`grid gap-2 mt-2 ${isExamSubmitted ? "grid-cols-3" : "grid-cols-2"}`}>
                    <Link
                      href={`/practice/english/${d.day}`}
                      className="py-2.5 px-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors flex items-center justify-center space-x-1"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-slate-500" />
                      <span>每日刷题</span>
                    </Link>
                    {isExamSubmitted && (
                      <Link
                        href={`/result/${examSummary.resultExamId || `gmat-day-${d.day}`}`}
                        className="py-2.5 px-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shadow-sm flex items-center justify-center space-x-1"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>看成绩</span>
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => handleStartIeltsExam(d)}
                      className={`py-2.5 px-2 rounded-xl text-xs font-bold transition-colors shadow-sm flex items-center justify-center space-x-1 cursor-pointer ${
                        isExamSubmitted
                          ? "bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200"
                          : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20"
                      }`}
                    >
                      <Columns className="w-3.5 h-3.5" />
                      <span>{isExamSubmitted ? "重考" : "雅思机考"}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {selectedDayForModal && (
          <ExamDurationModal
            isOpen={!!selectedDayForModal}
            onClose={() => setSelectedDayForModal(null)}
            title={`GMAT 考研英语双轨集训 · ${selectedDayForModal.title}`}
            questionCount={selectedDayForModal.questions.length}
            defaultMinutes={Math.max(15, Math.ceil(selectedDayForModal.questions.length * 2.5))}
            onConfirm={handleConfirmStartExam}
          />
        )}
      </main>
    </div>
  );
}
