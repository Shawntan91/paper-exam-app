"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/common/Header";
import {
  BookOpen,
  Headphones,
  Globe,
  Download,
  CheckCircle2,
  FileCheck2,
  ChevronRight,
  Search,
  Clock,
  Award,
  RotateCcw,
  ArrowLeft,
  Sparkles,
} from "lucide-react";
import {
  getExamStatusSummary,
  getRecentExams,
  importBatchExamsToRecents,
  saveActiveExam,
  saveDraftExam,
} from "@/utils/storage";
import { Exam } from "@/types/exam";

interface IeltsExamSummary {
  id: string;
  book: number;
  testNumber: number;
  title: string;
  subtitle: string;
  moduleType: string;
  questionCount: number;
  totalPoints: number;
  duration: number;
}

const BOOKS = [15, 16, 17, 18, 19, 20, 21];

export default function IeltsCenterPage() {
  const router = useRouter();
  const [sectionTab, setSectionTab] = useState<"reading" | "listening">("reading");
  const [exams, setExams] = useState<IeltsExamSummary[]>([]);
  const [listeningExams, setListeningExams] = useState<any[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [bookFilter, setBookFilter] = useState<number | "all">("all");
  const [listeningBookFilter, setListeningBookFilter] = useState<number | "all">("all");
  const [searchText, setSearchText] = useState("");
  const [listeningSearchText, setListeningSearchText] = useState("");
  const [loadingExamId, setLoadingExamId] = useState<string | null>(null);
  const [importingAll, setImportingAll] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [statusTick, setStatusTick] = useState(0);
  const [retakeTarget, setRetakeTarget] = useState<IeltsExamSummary | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  };

  useEffect(() => {
    fetch("/api/ielts-reading?list=true")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data?.exams)) {
          setExams(data.exams);
        }
      })
      .catch((err) => console.error("Failed to load IELTS reading list", err))
      .finally(() => setLoadingList(false));

    fetch("/api/ielts-listening?list=true")
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data?.exams)) {
          setListeningExams(data.exams);
        }
      })
      .catch((err) => console.error("Failed to load IELTS listening list", err));

    const refresh = () => setStatusTick((n) => n + 1);
    window.addEventListener("storage", refresh);
    window.addEventListener("paper-recents-changed", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("paper-recents-changed", refresh);
    };
  }, []);

  useEffect(() => {
    if (!retakeTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setRetakeTarget(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [retakeTarget]);

  const badgeMap = useMemo(() => {
    void statusTick;
    const map: Record<
      string,
      { type: "submitted" | "in_progress" | "none"; label: string; score?: number; totalScore?: number; resultExamId?: string }
    > = {};
    if (typeof window === "undefined") return map;
    for (const ex of exams) {
      const summary = getExamStatusSummary(ex.id);
      if (summary?.status === "submitted") {
        map[ex.id] = {
          type: "submitted",
          label:
            summary.score !== undefined && summary.totalScore
              ? `${summary.score}/${summary.totalScore}分`
              : "已交卷",
          score: summary.score,
          totalScore: summary.totalScore,
          resultExamId: summary.resultExamId,
        };
      } else if (summary?.status === "in_progress") {
        map[ex.id] = {
          type: "in_progress",
          label:
            summary.answeredCount && summary.totalQuestions
              ? `进行中 ${summary.answeredCount}/${summary.totalQuestions}`
              : "进行中",
        };
      } else {
        map[ex.id] = { type: "none", label: "" };
      }
    }
    return map;
  }, [exams, statusTick]);

  const stats = useMemo(() => {
    let submitted = 0;
    let inProgress = 0;
    let bestScore: number | null = null;
    for (const ex of exams) {
      const b = badgeMap[ex.id];
      if (b?.type === "submitted") {
        submitted += 1;
        if (typeof b.score === "number") {
          bestScore = bestScore === null ? b.score : Math.max(bestScore, b.score);
        }
      } else if (b?.type === "in_progress") {
        inProgress += 1;
      }
    }
    return {
      total: exams.length,
      submitted,
      inProgress,
      bestScore,
    };
  }, [exams, badgeMap]);

  const filteredExams = useMemo(() => {
    const kw = searchText.trim().toLowerCase();
    return exams.filter((item) => {
      if (bookFilter !== "all" && item.book !== bookFilter) return false;
      if (!kw) return true;
      return (
        item.title.toLowerCase().includes(kw) ||
        item.subtitle.toLowerCase().includes(kw) ||
        `剑${item.book}`.includes(kw) ||
        `第${item.testNumber}套`.includes(kw) ||
        `test ${item.testNumber}`.includes(kw) ||
        `cambridge ${item.book}`.includes(kw)
      );
    });
  }, [exams, bookFilter, searchText]);

  const filteredListeningExams = useMemo(() => {
    const kw = listeningSearchText.trim().toLowerCase();
    return listeningExams.filter((item) => {
      if (listeningBookFilter !== "all" && item.book !== listeningBookFilter) return false;
      if (!kw) return true;
      return (
        String(item.title || "").toLowerCase().includes(kw) ||
        String(item.subtitle || "").toLowerCase().includes(kw) ||
        `剑${item.book}`.includes(kw) ||
        `第${item.testNumber}套`.includes(kw) ||
        `test ${item.testNumber}`.includes(kw) ||
        `cambridge ${item.book}`.includes(kw)
      );
    });
  }, [listeningExams, listeningBookFilter, listeningSearchText]);

  const listeningBooks = useMemo(() => {
    const set = new Set<number>();
    listeningExams.forEach((e) => {
      if (typeof e.book === "number") set.add(e.book);
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [listeningExams]);

  const handleStartExam = async (
    item: IeltsExamSummary,
    mode: "exam" | "review",
    opts?: { forceRestart?: boolean }
  ) => {
    setLoadingExamId(item.id);
    try {
      const res = await fetch(`/api/ielts-reading?id=${encodeURIComponent(item.id)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "获取雅思阅读试卷失败");

      saveDraftExam({
        id: data.id,
        subject: "ielts",
        source: "builtin",
        title: data.title,
        questions: data.questions,
        originalFileName: `${data.title}.md`,
        answerMode: "official",
      });

      if (mode === "review") {
        router.push("/review");
        return;
      }

      const activeExam: Exam = {
        id: data.id,
        subject: "ielts",
        source: "builtin",
        title: data.title,
        questions: data.questions,
        duration: data.duration || 3600,
        startTime: Date.now(),
        answers: {},
        markedQuestions: [],
        currentQuestion: 0,
        status: "in_progress",
        answerMode: "official",
        settings: {
          title: data.title,
          questionCount: data.questions.length,
          durationMinutes: Math.round((data.duration || 3600) / 60),
          allowPrev: true,
          allowMark: true,
          autoSubmit: true,
          shuffleQuestions: false,
          shuffleOptions: false,
          answerMode: "official",
        },
      };

      saveActiveExam(activeExam, { forceReset: opts?.forceRestart });
      router.push(`/exam/${data.id}`);
    } catch (e: any) {
      console.error("Failed to start IELTS exam", e);
      showToast(e.message || "开考失败，请重试");
    } finally {
      setLoadingExamId(null);
    }
  };

  const handleImportAll = async () => {
    setImportingAll(true);
    try {
      const res = await fetch("/api/ielts-reading?all=true");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "获取题库失败");

      const batch = data.exams.map((exam: any) => ({
        id: exam.id,
        subject: "ielts" as const,
        source: "builtin" as const,
        title: exam.title,
        questionCount: exam.questions.length,
        createdAt: Date.now(),
        status: "ready" as const,
        answerMode: "official" as const,
        questions: exam.questions,
      }));

      importBatchExamsToRecents(batch);
      getRecentExams();
      setStatusTick((n) => n + 1);
      showToast(`已将 ${batch.length} 套剑桥雅思阅读真题（剑15–21）存入「作答与题库」`);
    } catch (e: any) {
      showToast(e.message || "导入失败");
    } finally {
      setImportingAll(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-rose-50/40 via-slate-50 to-slate-100/70 pb-24">
      <Header
        title="剑桥雅思真题中心"
        subtitle="剑桥雅思学术类真题 · 剑 15–21 阅读分屏机考 + 听力精听训练"
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Back link */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-rose-700 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>返回题库大厅</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
            <Sparkles className="w-3.5 h-3.5" />
            全部剑桥真题免费开放
          </span>
        </div>

        {/* Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-rose-600 via-rose-700 to-amber-600 text-white p-6 sm:p-8 shadow-lg shadow-rose-900/10">
          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 backdrop-blur-sm border border-white/25 text-xs font-bold">
                <Globe className="w-3.5 h-3.5" />
                <span>剑桥雅思学术类真题 · 剑 15–21</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                剑桥雅思真题分屏机考专区
              </h2>
              <p className="text-sm text-rose-50/95 leading-relaxed">
                还原官方双栏机考体验：左栏原文支持划词高亮与批注、字体与护眼主题切换；右栏完整覆盖单选、双选（选两项）、判断题、观点题、段落/标题/人物匹配、选词填空与笔记/表格/摘要填空，交卷即判分并自动沉淀错题。
              </p>
            </div>

            {/* Live Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 shrink-0">
              <div className="bg-white/15 backdrop-blur-sm border border-white/20 rounded-2xl px-4 py-3 text-center">
                <div className="text-2xl font-black">{stats.total || 28}</div>
                <div className="text-[11px] text-rose-100 mt-0.5">阅读套卷</div>
              </div>
              <div className="bg-white/15 backdrop-blur-sm border border-white/20 rounded-2xl px-4 py-3 text-center">
                <div className="text-2xl font-black">{listeningExams.length || 28}</div>
                <div className="text-[11px] text-rose-100 mt-0.5">听力套卷</div>
              </div>
              <div className="bg-white/15 backdrop-blur-sm border border-white/20 rounded-2xl px-4 py-3 text-center">
                <div className="text-2xl font-black">{stats.submitted}</div>
                <div className="text-[11px] text-rose-100 mt-0.5">阅读已完成</div>
              </div>
              <div className="bg-white/15 backdrop-blur-sm border border-white/20 rounded-2xl px-4 py-3 text-center">
                <div className="text-2xl font-black">
                  {stats.bestScore !== null ? `${stats.bestScore}` : "—"}
                </div>
                <div className="text-[11px] text-rose-100 mt-0.5">阅读最高分</div>
              </div>
            </div>
          </div>
        </section>

        {/* Section Tabs: Reading vs Listening */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1.5 p-1.5 bg-white border border-slate-200 rounded-2xl shadow-2xs max-w-full overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setSectionTab("reading")}
              className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
                sectionTab === "reading"
                  ? "bg-rose-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span className="whitespace-nowrap">阅读真题</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full whitespace-nowrap shrink-0 ${
                  sectionTab === "reading" ? "bg-white/20 text-white" : "bg-rose-50 text-rose-700"
                }`}
              >
                剑15–21 · {stats.total || 28}套
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSectionTab("listening")}
              className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition flex items-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap shrink-0 ${
                sectionTab === "listening"
                  ? "bg-amber-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Headphones className="w-4 h-4 shrink-0" />
              <span className="whitespace-nowrap">听力真题</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded-full whitespace-nowrap shrink-0 ${
                  sectionTab === "listening" ? "bg-white/20 text-white" : "bg-amber-50 text-amber-700"
                }`}
              >
                {listeningBooks.length > 1
                  ? `剑${listeningBooks[0]}–${listeningBooks[listeningBooks.length - 1]} · ${listeningExams.length}套`
                  : `剑15–21 · ${listeningExams.length || 28}套`}
              </span>
            </button>
          </div>

          {sectionTab === "reading" && (
            <button
              type="button"
              onClick={handleImportAll}
              disabled={importingAll || exams.length === 0}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-900 hover:bg-black text-white rounded-xl text-xs sm:text-sm font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>
                {importingAll ? "正在导入..." : `一键存入我的题库 (全${stats.total || 28}套)`}
              </span>
            </button>
          )}
        </div>

        {/* Reading Section */}
        {sectionTab === "reading" && (
          <section className="space-y-5">
            {/* Filter & Search Bar */}
            <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => setBookFilter("all")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    bookFilter === "all"
                      ? "bg-rose-600 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                  }`}
                >
                  {loadingList ? "全部 28 套" : `全部 ${exams.length} 套`}
                </button>
                {BOOKS.map((bk) => (
                  <button
                    key={bk}
                    type="button"
                    onClick={() => setBookFilter(bk)}
                    className={`min-w-[58px] text-center px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      bookFilter === bk
                        ? "bg-rose-600 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                    }`}
                  >
                    剑 {bk}
                  </button>
                ))}
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="搜索篇名或主题关键词..."
                  className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-rose-400 focus:ring-2 focus:ring-rose-100 transition"
                />
              </div>
            </div>

            {/* Cards Grid */}
            {loadingList ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-44 rounded-2xl bg-white border border-slate-200 animate-pulse p-4"
                  />
                ))}
              </div>
            ) : filteredExams.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-slate-500 text-sm">
                没有找到匹配的雅思阅读套卷，试试清空搜索词或切换书号。
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {filteredExams.map((item) => {
                  const isLoading = loadingExamId === item.id;
                  const badge = badgeMap[item.id];
                  const isSubmitted = badge?.type === "submitted";
                  const isInProgress = badge?.type === "in_progress";
                  const passageNames = item.subtitle.split(" · ").filter(Boolean);

                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl p-4 border transition-all flex flex-col justify-between ${
                        isSubmitted
                          ? "bg-gradient-to-b from-emerald-50/75 via-white to-emerald-50/25 border-emerald-300 ring-1 ring-emerald-200 shadow-xs"
                          : isInProgress
                          ? "bg-gradient-to-b from-blue-50/70 to-white border-blue-300 ring-1 ring-blue-200 shadow-xs"
                          : "bg-white border-slate-200/90 hover:border-rose-300 hover:shadow-md shadow-2xs"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                          <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-black bg-rose-50 text-rose-800 border border-rose-200 whitespace-nowrap">
                            剑 {item.book} · 第 {item.testNumber} 套
                          </span>
                          {isSubmitted ? (
                            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>{badge.label}</span>
                            </span>
                          ) : isInProgress ? (
                            <span className="text-[10px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full border border-blue-300 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                              <span>{badge.label}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                              <Clock className="w-3 h-3" />
                              60 分钟 · 40 题
                            </span>
                          )}
                        </div>

                        <ul className="space-y-1 mb-4">
                          {passageNames.slice(0, 3).map((pName, idx) => (
                            <li
                              key={idx}
                              className="text-[11px] text-slate-600 flex items-start gap-1.5 leading-snug"
                            >
                              <span className="inline-flex items-center justify-center w-4 h-4 rounded bg-rose-50 text-[10px] font-bold text-rose-600 shrink-0 mt-0.5">
                                {idx + 1}
                              </span>
                              <span className="line-clamp-1">{pName}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      {isSubmitted ? (
                        <div className="grid grid-cols-2 gap-1.5 pt-2.5 border-t border-emerald-200/70">
                          <Link
                            href={`/result/${badge?.resultExamId || item.id}`}
                            className="py-2 px-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold text-center transition flex items-center justify-center gap-1"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            <span>看成绩</span>
                          </Link>
                          <button
                            type="button"
                            onClick={() => setRetakeTarget(item)}
                            disabled={isLoading}
                            className="py-2 px-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold text-center transition flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>重测</span>
                          </button>
                        </div>
                      ) : isInProgress ? (
                        <div className="grid grid-cols-2 gap-1.5 pt-2.5 border-t border-blue-200/70">
                          <Link
                            href={`/exam/${item.id}`}
                            className="py-2 px-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold text-center transition flex items-center justify-center gap-1"
                          >
                            <span>继续答题</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleStartExam(item, "review")}
                            disabled={isLoading}
                            className="py-2 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium text-center transition cursor-pointer"
                          >
                            审题
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-1.5 pt-2.5 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => handleStartExam(item, "exam")}
                            disabled={isLoading}
                            className="py-2 px-2 bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white rounded-xl text-xs font-bold text-center transition flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            {isLoading ? (
                              "..."
                            ) : (
                              <>
                                <span>分屏开考</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartExam(item, "review")}
                            disabled={isLoading}
                            className="py-2 px-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium text-center transition cursor-pointer"
                          >
                            审题
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Listening Section */}
        {sectionTab === "listening" && (
          <section className="space-y-4">
            <div className="bg-gradient-to-r from-amber-50 to-orange-50/70 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm text-amber-900">
              <div className="flex items-center gap-2 font-bold">
                <Headphones className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  剑桥雅思学术类听力真题（共 {listeningExams.length || 28} 套 · {(listeningExams.length || 28) * 4} 段原版音频 + 自动判分 + 听力原文）
                </span>
              </div>
              <span className="text-xs text-amber-700">支持 0.75–1.5 倍速 · 快进/快退 10 秒 · 交卷自动换算雅思分数</span>
            </div>

            {listeningBooks.length > 1 && (
              <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-4 shadow-2xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setListeningBookFilter("all")}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      listeningBookFilter === "all"
                        ? "bg-amber-600 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-amber-50 hover:text-amber-800"
                    }`}
                  >
                    全部 {listeningExams.length} 套
                  </button>
                  {listeningBooks.map((bk) => (
                    <button
                      key={bk}
                      type="button"
                      onClick={() => setListeningBookFilter(bk)}
                      className={`min-w-[58px] text-center px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                        listeningBookFilter === bk
                          ? "bg-amber-600 text-white shadow-xs"
                          : "bg-slate-100 text-slate-600 hover:bg-amber-50 hover:text-amber-800"
                      }`}
                    >
                      剑 {bk}
                    </button>
                  ))}
                </div>

                <div className="relative w-full lg:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={listeningSearchText}
                    onChange={(e) => setListeningSearchText(e.target.value)}
                    placeholder="搜索听力主题或关键词..."
                    className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-amber-400 focus:ring-2 focus:ring-amber-100 transition"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {filteredListeningExams.map((item) => {
                let savedScore: number | null = null;
                if (typeof window !== "undefined") {
                  try {
                    const raw = localStorage.getItem(`ielts_listening_${item.id}`);
                    if (raw) {
                      const p = JSON.parse(raw);
                      if (p.submitted && typeof p.score === "number") savedScore = p.score;
                    }
                  } catch {}
                }
                return (
                  <Link
                    key={item.id}
                    href={`/ielts/listening/${item.id}`}
                    className={`rounded-2xl p-4 border transition-all flex flex-col justify-between group ${
                      savedScore !== null
                        ? "bg-gradient-to-b from-emerald-50/75 via-white to-emerald-50/25 border-emerald-300 shadow-xs"
                        : "bg-white border-slate-200/90 hover:border-amber-300 hover:shadow-md shadow-2xs"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-black bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                          剑 {item.book} · 第 {item.testNumber} 套
                        </span>
                        {savedScore !== null ? (
                          <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300">
                            {savedScore}/{item.totalPoints}分
                          </span>
                        ) : (
                          <span className="text-[10px] font-semibold text-slate-500 whitespace-nowrap">
                            4 部分 · 40 题
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 mb-1.5 group-hover:text-amber-700 transition">
                        {item.title}
                      </h4>
                      <p className="text-[11px] text-slate-500 leading-relaxed line-clamp-2 min-h-[2.75rem] mb-4">
                        {item.subtitle}
                      </p>
                    </div>
                    <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-amber-700">
                      <span className="inline-flex items-center gap-1">
                        <Headphones className="w-3.5 h-3.5" />
                        {savedScore !== null ? "复盘 / 重做" : "开始听力"}
                      </span>
                      <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition" />
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>

      {/* Retake Confirmation Modal */}
      {retakeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h4 className="text-base font-black text-slate-900">确认重测？</h4>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              重测「<strong>{retakeTarget.title}</strong>」会重置该套上次作答进度与页面缓存成绩，历史错题本记录仍会保留。
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRetakeTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = retakeTarget;
                  setRetakeTarget(null);
                  handleStartExam(target, "exam", { forceRestart: true });
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                确认重测
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toastMsg && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full bg-slate-900 text-white text-xs sm:text-sm font-bold shadow-xl">
          {toastMsg}
        </div>
      )}
    </div>
  );
}
