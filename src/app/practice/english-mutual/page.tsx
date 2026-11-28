"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/common/Header";
import { Question } from "@/types/question";
import { Exam } from "@/types/exam";
import {
  saveDraftExam,
  saveActiveExam,
  importBatchExamsToRecents,
  getRecentExams,
  getExamStatusSummary,
} from "@/utils/storage";
import { isExamFree, getVipStatus, VipStatus } from "@/utils/license";
import ActivationModal from "@/components/common/ActivationModal";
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
  Download,
  Lock,
  Globe,
  PenTool,
  CheckSquare,
} from "lucide-react";

interface English2ExamItem {
  id: string;
  year: number;
  title: string;
  subtitle: string;
  moduleType: "cloze" | "reading" | "full";
  questionCount: number;
  totalPoints: number;
  duration: number;
  questions?: Question[];
}

export default function English2MutualPracticePage() {
  const router = useRouter();
  const [exams, setExams] = useState<English2ExamItem[]>([]);
  const [fullExams, setFullExams] = useState<English2ExamItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"all" | "cloze" | "reading" | "full">("all");
  const [loadingExamId, setLoadingExamId] = useState<string | null>(null);
  const [importingAll, setImportingAll] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [vipStatus, setVipStatus] = useState<VipStatus>({ isVip: false });
  const [activationModalOpen, setActivationModalOpen] = useState(false);
  const [activationTargetTitle, setActivationTargetTitle] = useState<string | undefined>();
  const [gmatDays, setGmatDays] = useState(23);

  const countQuestions = (list: English2ExamItem[]) =>
    list.reduce((sum, item) => sum + (item.questions?.length || item.questionCount || 0), 0);

  const clozeExams = exams.filter((e) => e.moduleType === "cloze");
  const readingExams = exams.filter((e) => e.moduleType === "reading");
  const fullExamsList = exams.filter((e) => e.moduleType === "full");

  const totalSets = exams.length || 15;
  const totalQuestions = exams.length ? countQuestions(exams) : 340;
  const clozeSets = exams.length ? clozeExams.length : 7;
  const clozeQuestions = exams.length ? countQuestions(clozeExams) : 140;
  const readingSets = exams.length ? readingExams.length : 6;
  const readingQuestions = exams.length ? countQuestions(readingExams) : 120;
  const fullSets = exams.length ? fullExamsList.length : 2;
  const fullQuestions = exams.length ? countQuestions(fullExamsList) : 80;

  const yearValues = exams.map((e) => e.year).filter((y) => y > 0);
  const minYear = yearValues.length ? Math.min(...yearValues) : 2010;
  const maxYear = yearValues.length ? Math.max(...yearValues) : 2021;

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3000);
  };

  useEffect(() => {
    setVipStatus(getVipStatus());
    fetchExams();
    fetch("/api/catalog-summary")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.gmat?.days) setGmatDays(data.gmat.days);
      })
      .catch(() => {});
  }, []);

  const fetchExams = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/english2-mutual?all=true");
      const data = await res.json();
      if (data.exams) {
        setExams(data.exams);
        setFullExams(data.exams);
      }
    } catch (e) {
      console.error("Failed to load english 2 exams", e);
      showToast("加载题库失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  };

  const filteredExams = exams.filter((e) => {
    if (activeTab === "all") return true;
    return e.moduleType === activeTab;
  });

  const handleStartExam = async (
    item: English2ExamItem,
    mode: "standard" | "ielts" | "review"
  ) => {
    const isFree = isExamFree("english2", item.id);
    if (!isFree && !vipStatus.isVip) {
      setActivationTargetTitle(item.title);
      setActivationModalOpen(true);
      return;
    }

    setLoadingExamId(item.id);
    try {
      let examData = item;
      if (!examData.questions || examData.questions.length === 0) {
        const res = await fetch(`/api/english2-mutual?id=${item.id}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "获取试卷内容失败");
        examData = data;
      }

      saveDraftExam({
        id: examData.id,
        title: examData.title,
        questions: examData.questions || [],
        originalFileName: `${examData.title}.docx`,
        answerMode: "official",
      });

      if (mode === "review") {
        router.push("/review");
        return;
      }

      const examId = mode === "ielts" ? `ielts-${examData.id}` : examData.id;

      const durationMinutes =
        Math.round(examData.duration / 60) ||
        (examData.questionCount <= 20 ? 20 : 60);

      const activeExam: Exam = {
        id: examId,
        title: examData.title,
        questions: examData.questions || [],
        duration: durationMinutes * 60,
        startTime: Date.now(),
        answers: {},
        markedQuestions: [],
        currentQuestion: 0,
        status: "in_progress",
        answerMode: "official",
        settings: {
          title: examData.title,
          questionCount: (examData.questions || []).length,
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
    } catch (e: any) {
      console.error("Failed to start exam", e);
      showToast(e.message || "开考失败，请重试");
    } finally {
      setLoadingExamId(null);
    }
  };

  const handleStartRandomExam = (layout: "standard" | "ielts") => {
    if (filteredExams.length === 0) return;
    const randomSet = filteredExams[Math.floor(Math.random() * filteredExams.length)];
    handleStartExam(randomSet, layout);
  };

  const handleImportAll = async () => {
    if (!vipStatus.isVip) {
      setActivationTargetTitle(
        `考研英语二历年精选真题题库 (全${totalSets}套·${totalQuestions}题)`
      );
      setActivationModalOpen(true);
      return;
    }

    setImportingAll(true);
    try {
      const res = await fetch("/api/english2-mutual?all=true");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "获取英语二题库失败");

      const batch = data.exams.map((exam: any) => ({
        id: exam.id,
        title: exam.title,
        questionCount: exam.questions.length,
        createdAt: Date.now(),
        status: "draft" as const,
        answerMode: "official" as const,
        questions: exam.questions,
      }));

      const batchQuestions = batch.reduce(
        (sum: number, item: any) => sum + (item.questionCount || 0),
        0
      );
      importBatchExamsToRecents(batch);
      showToast(`🎉 已成功将 ${batch.length} 套考研英语二精选题库（${batchQuestions}题）导入至最近试卷库！`);
    } catch (e: any) {
      console.error("Failed to import all exams", e);
      showToast(e.message || "导入失败");
    } finally {
      setImportingAll(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Header />

      {/* Floating Toast Notification */}
      {toastMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 bg-slate-900/90 text-white text-sm font-semibold rounded-full shadow-xl border border-slate-700 backdrop-blur transition-all flex items-center gap-2">
          <span>{toastMsg}</span>
        </div>
      )}

      {/* VIP Activation Modal */}
      <ActivationModal
        isOpen={activationModalOpen}
        onClose={() => setActivationModalOpen(false)}
        targetTitle={activationTargetTitle}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24">
        {/* Navigation Tabs (Switcher between English 1 GMAT and English 2 Mutual) */}
        <div className="flex flex-wrap items-center gap-2 mb-6 p-1.5 bg-slate-200/80 rounded-2xl w-fit">
          <Link
            href="/practice/english"
            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 transition flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>GMAT 考研双轨集训 ({gmatDays}天)</span>
          </Link>
          <div className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-white text-blue-700 shadow-sm flex items-center gap-1.5 border border-blue-200 whitespace-nowrap">
            <Sparkles className="w-4 h-4 text-blue-600" />
            <span>英语二历年精选题库 (互刷 {totalQuestions} 题)</span>
          </div>
        </div>

        {/* Hero Banner */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-700 via-indigo-800 to-purple-900 text-white p-6 sm:p-8 shadow-xl mb-8">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-2xl">
              <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-xs font-semibold tracking-wide border border-white/20 mb-3 text-blue-200">
                <Globe className="w-3.5 h-3.5" />
                <span>考研英语一做英语二 · 难度贴近互做原则 · {totalSets} 套 {totalQuestions} 题全解析</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
                考研英语二历年精选真题题库
              </h1>
              <p className="text-sm text-blue-100/90 mt-2 leading-relaxed">
                完型填空（{clozeSets}年{clozeQuestions}题）+ 传统阅读（{readingSets}年{readingSets * 4}篇{readingQuestions}题）+ 综合特训卷（{fullSets}套{fullQuestions}题），共 {minYear}~{maxYear} 年 {totalSets} 套 {totalQuestions} 题 ｜ 支持空格动态填词与雅思全真机考双栏分屏 ｜ 错题自动强化掌握
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleStartRandomExam("ielts")}
                className="px-5 py-3 rounded-2xl bg-white text-blue-900 font-bold text-sm hover:bg-blue-50 transition-all shadow-lg shadow-black/10 flex items-center space-x-2 cursor-pointer whitespace-nowrap"
              >
                <Columns className="w-4 h-4 text-blue-600" />
                <span>雅思机考随机模考</span>
              </button>

              <button
                type="button"
                onClick={handleImportAll}
                disabled={importingAll}
                className="px-5 py-3 rounded-2xl bg-blue-950/80 hover:bg-blue-900 border border-blue-400/40 text-white font-bold text-sm transition-all shadow-lg flex items-center space-x-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="w-4 h-4 text-blue-300" />
                <span>{importingAll ? "导入中..." : `一键存入我的题库 (全${totalSets}套)`}</span>
              </button>
            </div>
          </div>

          {/* Stats Bar */}
          <div className="mt-6 pt-5 border-t border-white/15 grid grid-cols-2 sm:grid-cols-4 gap-4 text-center sm:text-left">
            <div>
              <div className="text-xs text-blue-200">总题目数</div>
              <div className="text-xl font-black">{totalQuestions} 题</div>
            </div>
            <div>
              <div className="text-xs text-blue-200">完型填空专项</div>
              <div className="text-xl font-black">{clozeSets} 套 · {clozeQuestions} 题</div>
            </div>
            <div>
              <div className="text-xs text-blue-200">阅读与综合特训</div>
              <div className="text-xl font-black">{readingSets + fullSets} 套 · {readingQuestions + fullQuestions} 题</div>
            </div>
            <div>
              <div className="text-xs text-blue-200">机考适配</div>
              <div className="text-xl font-black">雅思双分栏高亮批注</div>
            </div>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("all")}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer whitespace-nowrap ${
                activeTab === "all"
                  ? "bg-blue-600 text-white shadow-sm"
                  : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              全部题库 ({totalSets} 套)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("cloze")}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer whitespace-nowrap ${
                activeTab === "cloze"
                  ? "bg-amber-600 text-white shadow-sm"
                  : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              完型填空专项 ({clozeSets} 套 · {clozeQuestions} 题)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("reading")}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer whitespace-nowrap ${
                activeTab === "reading"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              四篇阅读专项 ({readingSets} 套 · {readingQuestions} 题)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("full")}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer whitespace-nowrap ${
                activeTab === "full"
                  ? "bg-purple-600 text-white shadow-sm"
                  : "bg-white text-slate-700 hover:bg-slate-100 border border-slate-200"
              }`}
            >
              综合特训卷 ({fullSets} 套 · {fullQuestions} 题)
            </button>
          </div>

          <div className="text-xs text-slate-500">
            共显示 <strong className="text-slate-800">{filteredExams.length}</strong> 套试卷
          </div>
        </div>

        {/* Exams Grid */}
        {loading ? (
          <div className="py-20 text-center text-slate-500 text-sm">
            正在载入英语二题库数据...
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredExams.map((item) => {
              const isLoading = loadingExamId === item.id;
              const isFree = isExamFree("english2", item.id);
              const isUnlocked = isFree || vipStatus.isVip;
              const summary = getExamStatusSummary(item.id);
              const isSubmitted = summary.status === "submitted";
              const isInProgress = summary.status === "in_progress";

              const isCloze = item.moduleType === "cloze";
              const isReading = item.moduleType === "reading";
              const isFull = item.moduleType === "full";

              const badgeColor = isCloze
                ? "bg-amber-100 text-amber-800 border-amber-200"
                : isReading
                ? "bg-indigo-100 text-indigo-800 border-indigo-200"
                : "bg-purple-100 text-purple-800 border-purple-200";

              return (
                <div
                  key={item.id}
                  className={`rounded-2xl p-5 border transition-all flex flex-col justify-between group ${
                    isSubmitted
                      ? "bg-gradient-to-b from-emerald-50/80 via-white to-emerald-50/30 border-emerald-300 ring-1 ring-emerald-300/60 shadow-xs"
                      : isInProgress
                      ? "bg-gradient-to-b from-blue-50/70 to-white border-blue-300 ring-1 ring-blue-300/60 shadow-xs"
                      : "bg-white border-slate-200 shadow-sm hover:shadow-md hover:border-slate-300"
                  }`}
                >
                  <div>
                    {/* Header tags */}
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${badgeColor}`}
                        >
                          {isCloze
                            ? "完型填空 · 10分"
                            : isReading
                            ? "传统阅读 · 40分"
                            : "综合真题 · 50分"}
                        </span>
                        <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                          {item.year} 年
                        </span>
                      </div>

                      {isSubmitted ? (
                        <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-300 flex items-center gap-1 shadow-2xs">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>{summary.label}</span>
                        </span>
                      ) : isInProgress ? (
                        <span className="text-[10px] font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded-full border border-blue-300 flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                          <span>{summary.label}</span>
                        </span>
                      ) : isUnlocked ? (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          {isFree ? "免费试做" : "VIP 已解锁"}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                          <Lock className="w-2.5 h-2.5" />
                          <span>需卡密</span>
                        </span>
                      )}
                    </div>

                    {/* Title */}
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-600 transition leading-snug line-clamp-2 mb-2">
                      {item.title}
                    </h3>

                    {/* Subtitle / Topics */}
                    <p className="text-xs text-slate-600 leading-relaxed mb-4 line-clamp-2">
                      {item.subtitle}
                    </p>

                    {/* Question details */}
                    <div className="flex items-center gap-4 text-xs text-slate-500 mb-4 pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-1">
                        <FileCheck2 className="w-3.5 h-3.5 text-slate-400" />
                        <span>{item.questionCount} 题</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>约 {Math.round(item.duration / 60)} 分钟</span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Award className="w-3.5 h-3.5 text-slate-400" />
                        <span>满分 {item.totalPoints} 分</span>
                      </div>
                    </div>
                  </div>

                  {/* Action buttons */}
                  {isSubmitted ? (
                    <div className="grid grid-cols-3 gap-2">
                      <Link
                        href={`/result/${item.id}`}
                        className="py-2 px-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold text-center transition flex items-center justify-center gap-1 cursor-pointer shadow-xs"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>看成绩</span>
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleStartExam(item, "ielts")}
                        disabled={isLoading}
                        className="py-2 px-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold text-center transition flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Columns className="w-3 h-3 text-emerald-600" />
                        <span>机考重测</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartExam(item, "standard")}
                        disabled={isLoading}
                        className="py-2 px-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium text-center transition cursor-pointer"
                      >
                        <span>标准重测</span>
                      </button>
                    </div>
                  ) : isInProgress ? (
                    <div className="grid grid-cols-3 gap-2">
                      <Link
                        href={`/exam/${item.id}`}
                        className="col-span-2 py-2 px-1 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold text-center transition flex items-center justify-center gap-1 cursor-pointer shadow-xs"
                      >
                        <span>继续答题</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleStartExam(item, "review")}
                        disabled={isLoading}
                        className="py-2 px-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium text-center transition cursor-pointer"
                      >
                        <span>审题</span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => handleStartExam(item, "standard")}
                        disabled={isLoading}
                        className={`py-2 px-1 rounded-xl text-xs font-bold text-center transition flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50 ${
                          isUnlocked
                            ? "bg-blue-600 hover:bg-blue-700 text-white"
                            : "bg-amber-500 hover:bg-amber-600 text-white"
                        }`}
                        title={isUnlocked ? "开始标准模考" : "VIP 专属试卷，点击激活卡密"}
                      >
                        {isLoading ? (
                          <span className="animate-pulse">...</span>
                        ) : isUnlocked ? (
                          <>
                            <span>标准模考</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3 h-3" />
                            <span>解锁</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleStartExam(item, "ielts")}
                        disabled={isLoading}
                        className="py-2 px-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold text-center transition flex items-center justify-center gap-1 cursor-pointer"
                        title="以雅思全真机考双分栏界面进行模考（支持划线高亮与做笔记）"
                      >
                        <Columns className="w-3 h-3 text-emerald-600" />
                        <span>雅思机考</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleStartExam(item, "review")}
                        disabled={isLoading}
                        className="py-2 px-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-medium text-center transition cursor-pointer"
                        title="查看题干、篇章与官方参考答案"
                      >
                        <span>审题解析</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
